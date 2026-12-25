// Same-origin Vercel API. The real session is an HttpOnly cookie.
const SESSION='parastock-v4-session';
const DEMO='parastock-v4-demo';
export class Store {
 constructor(config){this.config=config;this.demo=false;this.profile=null;}
 async restore(){
  if(!this.config.configured)return false;
  // Remove the obsolete V4 Supabase Auth token from local storage.
  localStorage.removeItem(SESSION);
  try{this.profile=await this.call('profile');return !!this.profile?.active}catch{this.profile=null;return false}
 }
 async call(action,payload={}){
  const r=await fetch('/api/session',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(18000)});
  const j=await r.json();if(!r.ok)throw Error(j.message||'Opération refusée');return j;
 }
 async login(username,password){if(!this.config.configured)throw Error('Configurez Supabase sur Vercel.');this.demo=false;this.profile=await this.call('login',{username,password});return this.profile}
 async logout(){try{if(!this.demo)await this.call('logout')}catch{}finally{this.profile=null;this.demo=false;localStorage.removeItem(SESSION)}}
 async pages(action){const rows=[];for(let offset=0;;offset+=500){const page=await this.call(action,{offset,limit:500});rows.push(...page);if(page.length<500)return rows;}}
 startDemo(role='admin'){this.demo=true;this.profile={id:'demo-'+role,display_name:role==='admin'?'Admin démo':'Agent démo',role,active:true}}
 demoData(){try{return JSON.parse(localStorage.getItem(DEMO)||'{"products":[],"events":[]}')}catch{return {products:[],events:[]}}}
 saveDemo(d){localStorage.setItem(DEMO,JSON.stringify(d))}
 async products(){return this.demo?this.demoData().products:await this.pages('products')}
 async count(code,delta,product={},request=crypto.randomUUID()){
  const args={p_request:request,p_code:code,p_delta:delta,p_name:product.name||'',p_brand:product.brand||'',p_image_url:product.image_url||'',p_source:product.source||'Manuel'};
  if(!this.demo){const r=await this.call('count',args);return Array.isArray(r)?r[0]:r}
  const d=this.demoData();let p=d.products.find(x=>x.code===code);
  if(d.events.some(e=>e.id===request))return p;
  if(!p){if(!product.name||delta<1)throw Error('Produit inconnu');p={code,name:product.name,brand:product.brand||'',image_url:product.image_url||'',source:product.source||'Manuel',quantity:0};d.products.push(p)}
  if(p.quantity+delta<0)throw Error('Quantité insuffisante');
  if(delta<0&&this.profile.role!=='admin'&&d.events.filter(e=>e.code===code&&e.actor_id===this.profile.id).reduce((s,e)=>s+e.delta,0)+delta<0)throw Error('Vous ne pouvez retirer que vos propres unités');
  p.quantity+=delta;p.updated_at=new Date().toISOString();d.events.unshift({id:request,actor_id:this.profile.id,actor_name:this.profile.display_name,code,product_name:p.name,delta,action:'count',created_at:p.updated_at});this.saveDemo(d);return p
 }
 async edit(code,product,request=crypto.randomUUID()){
  if(!this.demo){const r=await this.call('edit',{p_request:request,p_code:code,p_name:product.name,p_brand:product.brand||'',p_image_url:product.image_url||''});return Array.isArray(r)?r[0]:r}
  const d=this.demoData(),p=d.products.find(x=>x.code===code);if(!p)throw Error('Produit introuvable');if(d.events.some(e=>e.id===request))return p;
  Object.assign(p,product,{updated_at:new Date().toISOString()});d.events.unshift({id:request,actor_id:this.profile.id,actor_name:this.profile.display_name,code,product_name:p.name,delta:0,action:'edit',created_at:p.updated_at});this.saveDemo(d);return p
 }
 async history(all=false){if(this.demo){const e=this.demoData().events;return (this.profile.role==='admin'?e:e.filter(x=>x.actor_id===this.profile.id)).slice(0,all?undefined:100)}return all?this.pages('history'):this.call('history',{limit:100})}
 async summary(){if(this.profile.role!=='admin')throw Error('Administration uniquement');if(!this.demo)return this.call('summary');const e=this.demoData().events;return ['admin','agent'].map(role=>({actor_id:'demo-'+role,display_name:role==='admin'?'Admin démo':'Agent démo',role,active:true,net_units:e.filter(x=>x.actor_id==='demo-'+role).reduce((n,x)=>n+x.delta,0),scans:e.filter(x=>x.actor_id==='demo-'+role&&x.delta>0).length}))}
 async lookup(code){if(this.demo){const {known}=await import('./catalog.js');const p=known[code];return p?{status:p.review?'review':'found',product:p,reason:p.review?'Vérifiez le nom sur l’emballage.':''}:{status:'not_found'}}const r=await fetch('/api/lookup?code='+encodeURIComponent(code),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(28000)});if(!r.ok)throw Error(r.status===401?'Session expirée ou accès refusé':'Recherche indisponible');return r.json()}
 async upload(file){
  const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
  if(this.demo)return data;
  return (await this.call('upload',{data})).url;
 }
}
