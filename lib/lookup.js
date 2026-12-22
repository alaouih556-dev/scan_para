const cache=new Map();
let lastUPC=0;
const validCode=code=>/^[0-9]{8,14}$/.test(code);
function normalize(p,source){const name=String(p.product_name_fr||p.product_name||p.product_name_en||p.title||'').trim();return name?{name,brand:String(p.brands||p.brand||'').trim(),source}:null}
export async function lookup(code,fetcher=fetch){
  if(!validCode(code))return {status:'invalid'};
  if(cache.has(code))return cache.get(code);
  let unavailable=false;
  for(const [host,source] of [['world.openbeautyfacts.org','Open Beauty Facts'],['world.openfoodfacts.org','Open Food Facts']]){
    try{
      const r=await fetcher('https://'+host+'/api/v2/product/'+code+'?fields=product_name,product_name_fr,product_name_en,brands',{headers:{'User-Agent':'ParaStock/1.0 (inventory prototype)'},signal:AbortSignal.timeout(6500)});
      if(r.status===404)continue;
      if(!r.ok){unavailable=true;continue}
      const j=await r.json(),p=j.product&&normalize(j.product,source);
      if(p){const result={status:'found',product:p};if(cache.size>=2000)cache.delete(cache.keys().next().value);cache.set(code,result);return result}
    }catch{unavailable=true}
  }
  if(Date.now()-lastUPC>=10000){
    lastUPC=Date.now();
    try{
      const r=await fetcher('https://api.upcitemdb.com/prod/trial/lookup?upc='+code,{signal:AbortSignal.timeout(6500)});
      if(r.ok){const j=await r.json(),p=j.items?.[0]&&normalize(j.items[0],'UPCitemdb');if(p){const result={status:'found',product:p};if(cache.size>=2000)cache.delete(cache.keys().next().value);cache.set(code,result);return result}}
      else if(r.status!==404)unavailable=true;
    }catch{unavailable=true}
  }else unavailable=true;
  return {status:unavailable?'unavailable':'not_found'};
}
