import {known,demoCodes,validGTIN} from '../public/catalog.js';
import {webSearch} from './web-search.js';
const cache=new Map();let lastUPC=0,searchCount=0,searchWindow=Date.now();
const normalize=(p,source)=>{const name=String(p.product_name_fr||p.product_name||p.product_name_en||p.title||'').trim();return name?{name,brand:String(p.brands||p.brand||'').trim(),source,image_url:String(p.image_front_url||p.image_url||p.images?.[0]||'')}:null};
const ignored=new Set(['avec','pour','with','from','normal','skin','peaux','product','produit','prix','parapharmacie','pharmacie','maroc','shop','online','acheter','buy','vente','the','and','les','des','de','du','la','le','of','for','en','sur','inci','beauty','officiel']);
const words=s=>new Set(String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>(w.length>=3||/^b[0-9]$/.test(w))&&!ignored.has(w)&&!/^[0-9]+$/.test(w)));
const measure=s=>[...String(s).toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|fl\s*oz|oz|g|gr|kg|comprim[eé]s?|g[eé]lules?|capsules?|cps)\b/g)].map(m=>[Number(m[1].replace(',','.')),m[2].replace(/\s/g,'').replace(/^gr$/,'g').replace(/^(comprim[eé]s?|cps)$/,'comp').replace(/^(g[eé]lules?|capsules?)$/,'caps')]);
function agrees(a,b){
 const A=words(a.name),B=words(b.name),common=[...A].filter(w=>B.has(w)).length;
 if(common<2||common/Math.min(A.size||1,B.size||1)<.58)return false;
 const x=measure(a.name),y=measure(b.name);
 const variant=s=>String(s).toLowerCase().match(/\b(?:spf|fps)\s*(\d+)/)?.[1];
 if(variant(a.name)!==variant(b.name)&&(variant(a.name)||variant(b.name)))return false;
 const core=s=>words(s.replace(/\b(?:ultra|reparateur|reparatrice|apaisant|apaisante|baume|balm|repairing|soothing|cream|creme)\b/gi,''));
 const ca=core(a.name),cb=core(b.name);
 if(ca.size&&cb.size&&![...ca].some(w=>cb.has(w)))return false;
 for(const [n,u] of x)for(const [m,v] of y)if(u===v&&Math.abs(n-m)>Math.max(1,n*.04))return false;
 const brandsA=words(a.brand),brandsB=words(b.brand);
 if(brandsA.size&&brandsB.size&&![...brandsA].some(w=>brandsB.has(w)))return false;
 return true
}
function cleanTitle(title,code){return title.replaceAll(code,'').replace(/\s+(?:[|–—]| - )\s*(?:prix|pharmacie|parapharmacie|acheter|vente|site|amazon|ebay|inci beauty|target|promo|[a-z]+\.ma|[a-z]+\.fr).*$/i,'').trim().replace(/\s+/g,' ').slice(0,180)}
const recognized = host=>/(^|\.)(vidal\.fr|parapharma\.ma|dermabeauty\.ma|paraproximite\.ma|easypara\.fr|pharmacielafayette\.com|parapharmacielafayette\.com|target\.com|barcodespider\.com|upcitemdb\.com|mamt\.ma|pharma360\.fr)$/.test(host);
const inferBrand=name=>['La Roche-Posay','CeraVe','Bioderma','Avène','Uriage','Vichy','SVR','Eucerin','Mustela','Ducray','Nuxe','Caudalie','Topicrem','A-Derma','Cetaphil','ISDIN'].find(b=>{const n=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ');const k=b.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ');return (' '+n+' ').includes(' '+k+' ')})||'';
export function compare(candidates){
 // Group only pairwise-compatible results; one vote per source/domain.
 const groups=[];
 candidates=candidates.map(c=>c&&({...c,brand:c.brand||inferBrand(c.name)}));
 for(const c of candidates){if(!c?.name||words(c.name).size<2)continue;const group=groups.find(g=>g.every(x=>agrees(x,c)));if(group){if(!group.some(x=>x.source===c.source))group.push(c)}else groups.push([c])}
 groups.sort((a,b)=>b.length-a.length);
 const top=groups[0];if(!top)return {status:'not_found'};
 const preferred=top.slice().sort((a,b)=>(Number(Boolean(b.brand))+Number(Boolean(b.trusted)))-(Number(Boolean(a.brand))+Number(Boolean(a.trusted))))[0];
 const product={name:preferred.name,brand:preferred.brand||top.find(c=>c.brand)?.brand||'',source:top.map(c=>c.source).join(' + '),url:preferred.url||'',image_url:top.find(c=>/^https:\/\//.test(c.image_url||''))?.image_url||''};
 // A lone name is not independently confirmed; disagreeing evidence is never ignored.
 if(top.length>=2&&groups.length===1)return {status:'found',product};
 return {status:'review',product,reason:groups.length>1?'Sources contradictoires. Comparez le nom avec l’emballage.':'Une seule source exploitable. Vérifiez le nom sur l’emballage.'};
}
async function dbLookup(host,source,code,fetcher){
 try{const r=await fetcher('https://'+host+'/api/v2/product/'+code+'?fields=code,product_name,product_name_fr,product_name_en,brands,image_front_url,image_url',{headers:{'User-Agent':'ParaStock/3.0 (inventory)'},signal:AbortSignal.timeout(6500)});if(!r.ok)return null;const j=await r.json();return j.product&&(!j.product.code||String(j.product.code)===code)?normalize(j.product,source):null}catch{return null}
}
async function upcLookup(code,fetcher){if(Date.now()-lastUPC<10000)return null;lastUPC=Date.now();try{const r=await fetcher('https://api.upcitemdb.com/prod/trial/lookup?upc='+code,{signal:AbortSignal.timeout(6500)});if(!r.ok)return null;const j=await r.json();const item=j.items?.find(p=>[p.ean,p.upc,p.gtin].some(v=>v&&String(v).replace(/^0+/,'')===code.replace(/^0+/,'')));return item?normalize(item,'UPCitemdb'):null}catch{return null}}
export async function lookup(code,fetcher=fetch,env=process.env){
 if(!validGTIN(code))return {status:'invalid'};
 if(demoCodes.has(code))return {status:'demo'};
 if(known[code]){
   const k=known[code];if(k.review)return {status:'review',product:k,reason:'Ce code est associé à CEDOL dans le guide marocain, mais une autre fiche l’attribue à Plantil. Vérifiez l’emballage.'};
   // The verified label remains authoritative; only a compatible exact-code API result may supply a photo.
   if(cache.has(code))return cache.get(code);
   const matches=await Promise.all([dbLookup('world.openbeautyfacts.org','Open Beauty Facts',code,fetcher),dbLookup('world.openfoodfacts.org','Open Food Facts',code,fetcher)]);
   const image=matches.find(m=>m&&agrees(k,m)&&/^https:\/\//.test(m.image_url||''))?.image_url||'';
   const result={status:'found',product:{...k,image_url:image}};cache.set(code,result);return result;
 }
 if(cache.has(code))return cache.get(code);
 // Best-effort per warm instance cap; not a global quota.
 if(Date.now()-searchWindow>86400000){searchCount=0;searchWindow=Date.now()}
 const useWeb=Boolean(env.SERPER_API_KEY)&&searchCount<Math.min(1000,Math.max(1,Number(env.WEB_DAILY_LIMIT)||200));
 if(useWeb)searchCount++;
 const [beauty,food,upc,web]=await Promise.all([
 dbLookup('world.openbeautyfacts.org','Open Beauty Facts',code,fetcher),
 dbLookup('world.openfoodfacts.org','Open Food Facts',code,fetcher),
 upcLookup(code,fetcher),
 useWeb?webSearch(code,env.SERPER_API_KEY,fetcher):Promise.resolve({status:'disabled'})
 ]);
 const candidates=[beauty,food,upc].filter(Boolean);
 for(const c of web.candidates||[]){const name=cleanTitle(c.title,code);if(name)candidates.push({name,brand:inferBrand(name),image_url:c.image_url||'',source:c.source,url:c.url,trusted:recognized(c.source)})}
 const result=compare(candidates);
 if(result.status==='found'){if(cache.size>=2000)cache.delete(cache.keys().next().value);cache.set(code,result)}
 return result;
}
