import {timingSafeEqual} from 'node:crypto';
import {webSearch} from '../lib/web-search.js';
function same(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&timingSafeEqual(x,y)}
export function makeWebHandler(search=webSearch,env=process.env){
  return async function handler(req,res){
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='GET')return res.status(405).json({status:'method_not_allowed'});
    if(!env.SERPER_API_KEY||!env.SEARCH_ACCESS_CODE)return res.status(200).json({status:'disabled'});
    if(!same(req.headers['x-search-code'],env.SEARCH_ACCESS_CODE))return res.status(401).json({status:'locked'});
    const code=String(req.query?.code||'');
    if(!/^\d{8,14}$/.test(code))return res.status(400).json({status:'invalid'});
    const result=await search(code,env.SERPER_API_KEY);
    return res.status(200).json(result);
  }
}
export default makeWebHandler();
