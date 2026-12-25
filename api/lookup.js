import {lookup} from '../lib/lookup.js';
import {request} from '../lib/server-auth.js';
export async function authorize(req,env=process.env,fetcher=fetch){
 try{const profile=await request(req,'profile',{},env,fetcher);return profile?.active===true}catch{return false}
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
