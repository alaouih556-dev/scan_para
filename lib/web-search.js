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
      if(!['https:','http:'].includes(parsed.protocol)||seen.has(parsed.hostname))continue;
      seen.add(parsed.hostname);
      candidates.push({title:title.slice(0,200),source:parsed.hostname,url:parsed.href});
      if(candidates.length>=5)break;
    }
    const result={status:candidates.length?'suggestions':'not_found',candidates};
    if(cache.size>=1000)cache.delete(cache.keys().next().value);cache.set(code,result);
    return result;
  }catch{return {status:'unavailable'}}
}
