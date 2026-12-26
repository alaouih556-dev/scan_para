const cache=new Map();
export async function webSearch(code,key,fetcher=fetch){
  if(!/^\d{8,14}$/.test(code))return {status:'invalid'};
  if(!key)return {status:'disabled'};
  if(cache.has(code))return cache.get(code);
  try{
    const response=await fetcher('https://google.serper.dev/search',{
      method:'POST',headers:{'X-API-KEY':key,'Content-Type':'application/json'},
      body:JSON.stringify({q:'"'+code+'" parapharmacie',gl:'ma',hl:'fr',num:10}),
      signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)return {status:'unavailable'};
    const data=await response.json();
    const candidates=[],seen=new Set(),exact=new RegExp('(^|\\D)'+code+'(?!\\d)');
    for(const item of (Array.isArray(data.organic)?data.organic:[])){
      const title=String(item.title||'').trim(),snippet=String(item.snippet||''),link=String(item.link||'');
      if(!title||!exact.test(title+' '+snippet+' '+link))continue;
      let parsed;try{parsed=new URL(link)}catch{continue}
      if(!['https:','http:'].includes(parsed.protocol)||seen.has(parsed.hostname.replace(/^www\./,'')))continue;
      seen.add(parsed.hostname.replace(/^www\./,''));
      candidates.push({title:title.slice(0,200),source:parsed.hostname.replace(/^www\./,''),url:parsed.href,image_url:typeof item.imageUrl==='string'&&item.imageUrl.startsWith('https://')?item.imageUrl:''});
      if(candidates.length>=5)break;
    }
    // Images are accepted only when the image result itself includes the exact GTIN
    // and its landing page matches an already identified product page.
    if(candidates.length&&!candidates.some(c=>c.image_url))try{
      const ir=await fetcher('https://google.serper.dev/images',{method:'POST',headers:{'X-API-KEY':key,'Content-Type':'application/json'},body:JSON.stringify({q:'"'+code+'"',gl:'ma',hl:'fr',num:10}),signal:AbortSignal.timeout(5000)});
      if(ir.ok){const ij=await ir.json();for(const item of ij.images||[]){if(!exact.test([item.title,item.link,item.imageUrl].join(' ')))continue;const c=candidates.find(c=>c.url===item.link);if(c&&typeof item.imageUrl==='string'&&item.imageUrl.startsWith('https://'))c.image_url=item.imageUrl;}}
    }catch{}
    const result={status:candidates.length?'suggestions':'not_found',candidates};
    if(cache.size>=1000)cache.delete(cache.keys().next().value);cache.set(code,result);
    return result;
  }catch{return {status:'unavailable'}}
}
