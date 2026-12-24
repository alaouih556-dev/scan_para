import {lookup} from '../lib/lookup.js';
export async function authorize(req,env=process.env,fetcher=fetch){
 const key=env.SUPABASE_ANON_KEY,url=env.SUPABASE_URL,auth=req.headers?.authorization;
 if(!key||!url||!auth?.startsWith('Bearer '))return false;
 try{
  const r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/is_member',{method:'POST',headers:{apikey:key,Authorization:auth,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6000)});
  return r.ok&&(await r.json())===true
 }catch{return false}
}
export function makeHandler(lookupFn=lookup,authFn=authorize){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({status:'method_not_allowed'});
  if(!await authFn(req))return res.status(401).json({status:'unauthorized'});
  try{const result=await lookupFn(String(req.query?.code||''));return res.status(result.status==='invalid'?400:200).json(result)}catch{return res.status(503).json({status:'unavailable'})}
 }
}
export default makeHandler();
