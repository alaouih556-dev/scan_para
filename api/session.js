import {ApiError,loginBucket,request,rpc,sessionCookie,upload} from '../lib/server-auth.js';
const actions=new Set(['profile','products','count','edit','history','summary','logout','upload','create_account']);
export function makeSessionHandler(env=process.env,fetcher=fetch){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
  // JSON + same-site cookies + strict Origin checks prevent cross-site requests.
  if(!/^application\/json(?:;|$)/i.test(req.headers?.['content-type']||''))return res.status(415).json({message:'Format non autorisé'});
  if(req.headers?.origin && req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({message:'Origine non autorisée'});
  try{
   const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
   if(!body||typeof body!=='object'||Array.isArray(body))throw new ApiError(400,'Données invalides');
   const {action,payload={}}=body;
   if(action==='login'){
    const username=String(payload.username||'').trim().toLowerCase(),password=payload.password;
    if(!/^[a-z0-9][a-z0-9._-]{0,62}$/.test(username)||typeof password!=='string'||!password||Buffer.byteLength(password)>72)throw new ApiError(401,'Identifiant ou mot de passe incorrect');
    const result=await rpc('paramazar_login',{p_username:username,p_password:password,p_bucket:loginBucket(req)},env,fetcher);
    if(!result?.ok||!/^[0-9a-f]{64}$/.test(result.token||''))throw new ApiError(401,'Identifiant ou mot de passe incorrect, ou compte temporairement bloqué');
    res.setHeader('Set-Cookie',sessionCookie(result.token,86400));
    return res.status(200).json(result.profile);
   }
   if(!actions.has(action))throw new ApiError(400,'Action inconnue');
   if(action==='logout'){
    try{await request(req,'logout',{},env,fetcher)}finally{res.setHeader('Set-Cookie',sessionCookie())}
    return res.status(200).json(true);
   }
   const result=action==='upload'?await upload(req,payload.data,env,fetcher):await request(req,action,payload,env,fetcher);
   return res.status(200).json(result);
  }catch(e){
   return res.status(e instanceof ApiError?e.status:503).json({message:e instanceof ApiError?e.message:'Service indisponible'});
  }
 };
}
export default makeSessionHandler();
