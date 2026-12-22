import {lookup} from '../lib/lookup.js';
export function makeHandler(lookupFn=lookup){
  return async function handler(req,res){
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({status:'method_not_allowed'})}
    const code=String(req.query?.code||'');
    try{const result=await lookupFn(code);return res.status(result.status==='invalid'?400:200).json(result)}
    catch{return res.status(503).json({status:'unavailable'})}
  }
}
export default makeHandler();
