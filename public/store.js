// REST client for Supabase. Public key is safe only with the supplied RLS policies.
const SESSION='parastock-v4-session';
const DEMO='parastock-v4-demo';
export class Store {
 constructor(config){this.config=config;this.session=null;this.demo=false;this.profile=null;this.refreshing=null;}
 async restore(){try{const s=JSON.parse(localStorage.getItem(SESSION)||'null');if(s?.access_token&&this.config.configured){this.session=s;await this.getProfile();return true}}catch{this.session=null;localStorage.removeItem(SESSION)}return false}
 async auth(path,body){const res=await fetch(this.config.url.replace(/\/$/,'')+'/auth/v1/'+path,{method:'POST',headers:{apikey:this.config.key,'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await res.json();if(!res.ok)throw Error(j.msg||j.message||'Connexion refusée');return j}
 setSession(s){this.session={...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)};localStorage.setItem(SESSION,JSON.stringify(this.session))}
 async token(){if(!this.session)throw Error('Connexion requise');if(this.session.expires_at<Date.now()/1000+45){if(!this.refreshing)this.refreshing=this.auth('token?grant_type=refresh_token',{refresh_token:this.session.refresh_token}).then(s=>this.setSession(s)).finally(()=>this.refreshing=null);await this.refreshing}return this.session.access_token}
 async login(email,password){if(!this.config.configured)throw Error('Configurez Supabase sur Vercel ou essayez la démo.');this.demo=false;this.setSession(await this.auth('token?grant_type=password',{email,password}));try{await this.getProfile()}catch(e){this.session=null;localStorage.removeItem(SESSION);throw e}return this.profile}
 async getProfile(){const rows=await this.rest('profiles?select=id,display_name,role,active&id=eq.'+encodeURIComponent(this.session.user.id));if(!rows[0]?.active)throw Error('Compte non autorisé. Contactez l’administrateur.');this.profile=rows[0];return this.profile}
 async logout(){if(!this.demo&&this.session){try{await fetch(this.config.url+'/auth/v1/logout',{method:'POST',headers:{apikey:this.config.key,Authorization:'Bearer '+await this.token()}})}catch{}}this.session=null;this.profile=null;this.demo=false;localStorage.removeItem(SESSION)}
 async rest(path,body){const headers={apikey:this.config.key,Authorization:'Bearer '+await this.token(),'Content-Type':'application/json'};const res=await fetch(this.config.url.replace(/\/$/,'')+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const j=await res.json();if(!res.ok)throw Error(j.message||'Sauvegarde refusée');return j}
 async pages(path){const rows=[];for(let offset=0;;offset+=500){const page=await this.rest(path+'&limit=500&offset='+offset);rows.push(...page);if(page.length<500)return rows;}}
 startDemo(role='admin'){this.demo=true;this.profile={id:'demo-'+role,display_name:role==='admin'?'Admin démo':'Agent démo',role,active:true};this.session=null}
 demoData(){try{return JSON.parse(localStorage.getItem(DEMO)||'{"products":[],"events":[]}')}catch{return {products:[],events:[]}}}
 saveDemo(d){localStorage.setItem(DEMO,JSON.stringify(d))}
 async products(){return this.demo?this.demoData().products:await this.pages('products?select=*&order=code.asc')}
 async count(code,delta,product={},request=crypto.randomUUID()){
  const args={p_request:request,p_code:code,p_delta:delta,p_name:product.name||'',p_brand:product.brand||'',p_image_url:product.image_url||'',p_source:product.source||'Manuel'};
  if(!this.demo){const r=await this.rest('rpc/apply_count',args);return Array.isArray(r)?r[0]:r}
  const d=this.demoData();let p=d.products.find(x=>x.code===code);
  if(d.events.some(e=>e.id===request))return p;
  if(!p){if(!product.name||delta<1)throw Error('Produit inconnu');p={code,name:product.name,brand:product.brand||'',image_url:product.image_url||'',source:product.source||'Manuel',quantity:0};d.products.push(p)}
  if(p.quantity+delta<0)throw Error('Quantité insuffisante');
  if(delta<0&&this.profile.role!=='admin'&&d.events.filter(e=>e.code===code&&e.actor_id===this.profile.id).reduce((s,e)=>s+e.delta,0)+delta<0)throw Error('Vous ne pouvez retirer que vos propres unités');
  p.quantity+=delta;p.updated_at=new Date().toISOString();d.events.unshift({id:request,actor_id:this.profile.id,actor_name:this.profile.display_name,code,product_name:p.name,delta,action:'count',created_at:p.updated_at});this.saveDemo(d);return p
 }
 async edit(code,product,request=crypto.randomUUID()){
  if(!this.demo){const r=await this.rest('rpc/edit_product',{p_request:request,p_code:code,p_name:product.name,p_brand:product.brand||'',p_image_url:product.image_url||''});return Array.isArray(r)?r[0]:r}
  const d=this.demoData(),p=d.products.find(x=>x.code===code);if(!p)throw Error('Produit introuvable');if(d.events.some(e=>e.id===request))return p;
  Object.assign(p,product,{updated_at:new Date().toISOString()});d.events.unshift({id:request,actor_id:this.profile.id,actor_name:this.profile.display_name,code,product_name:p.name,delta:0,action:'edit',created_at:p.updated_at});this.saveDemo(d);return p
 }
 async history(all=false){if(this.demo){const e=this.demoData().events;return (this.profile.role==='admin'?e:e.filter(x=>x.actor_id===this.profile.id)).slice(0,all?undefined:100)}return all?this.pages('inventory_events?select=*&order=created_at.desc,id.asc'):this.rest('inventory_events?select=*&order=created_at.desc,id.asc&limit=100')}
 async summary(){if(this.profile.role!=='admin')throw Error('Administration uniquement');if(!this.demo)return this.rest('rpc/agent_summary',{});const e=this.demoData().events;return ['admin','agent'].map(role=>({actor_id:'demo-'+role,display_name:role==='admin'?'Admin démo':'Agent démo',role,active:true,net_units:e.filter(x=>x.actor_id==='demo-'+role).reduce((n,x)=>n+x.delta,0),scans:e.filter(x=>x.actor_id==='demo-'+role&&x.delta>0).length}))}
 async lookup(code){if(this.demo){const {known}=await import('./catalog.js');const p=known[code];return p?{status:p.review?'review':'found',product:p,reason:p.review?'Vérifiez le nom sur l’emballage.':''}:{status:'not_found'}}const r=await fetch('/api/lookup?code='+encodeURIComponent(code),{headers:{Authorization:'Bearer '+await this.token()},signal:AbortSignal.timeout(28000)});if(!r.ok)throw Error(r.status===401?'Session expirée ou accès refusé':'Recherche indisponible');return r.json()}
 async upload(file){if(this.demo){const reader=new FileReader();return new Promise((r,j)=>{reader.onload=()=>r(reader.result);reader.onerror=j;reader.readAsDataURL(file)})}const path=this.profile.id+'/'+crypto.randomUUID()+'.jpg';const url=this.config.url+'/storage/v1/object/product-photos/'+path;const r=await fetch(url,{method:'POST',headers:{apikey:this.config.key,Authorization:'Bearer '+await this.token(),'Content-Type':'image/jpeg','x-upsert':'false'},body:file});if(!r.ok)throw Error('Photo non enregistrée');return this.config.url+'/storage/v1/object/public/product-photos/'+path}
}
