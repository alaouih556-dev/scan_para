import {createHash,randomUUID} from 'node:crypto';
export const COOKIE='paramazar_session';
export function serverConfig(env=process.env){
 const url=String(env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=String(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'');
 let valid=key.startsWith('sb_secret_');
 if(!valid){try{valid=JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='service_role'}catch{}}
 if(!valid||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url))return null;
 const headers={apikey:key};
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
 return {url,headers};
}
export class ApiError extends Error{constructor(status,message){super(message);this.status=status}}
export function tokenFrom(req){
 const match=String(req.headers?.cookie||'').match(/(?:^|;\s*)paramazar_session=([a-f0-9]{64})(?:;|$)/);
 return match?.[1]||null;
}
export function sessionCookie(token='',age=0){
 return COOKIE+'='+token+'; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
}
export function loginBucket(req){
 // Vercel's forwarded client address, not an input from the login form.
 const ip=String(req.headers?.['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
 return createHash('sha256').update(ip).digest('hex');
}
const safeMessages=new Set(['Quantité insuffisante','Un agent ne peut retirer que ses propres unités','Référence inconnue','Données invalides','Identifiant déjà utilisé','Nom obligatoire','Produit introuvable','Administration uniquement','Compte non autorisé']);
export async function rpc(name,args,env=process.env,fetcher=fetch){
 const cfg=serverConfig(env);
 if(!cfg)throw new ApiError(503,'Configuration serveur incomplète');
 const r=await fetcher(cfg.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{...cfg.headers,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});
 const j=await r.json();
 if(!r.ok){
  if(j.code==='PT401')throw new ApiError(401,'Session expirée. Reconnectez-vous.');
  if(j.code==='PT403'||j.message==='Administration uniquement')throw new ApiError(403,'Administration uniquement');
  if(safeMessages.has(j.message))throw new ApiError(400,j.message);
  throw new ApiError(503,'Base de données indisponible ou migration manquante');
 }
 return j;
}
export async function request(req,action,payload={},env=process.env,fetcher=fetch){
 const token=tokenFrom(req);
 if(!token)throw new ApiError(401,'Connexion requise');
 return rpc('paramazar_request',{p_token:token,p_action:action,p_payload:payload},env,fetcher);
}
export async function upload(req,data,env=process.env,fetcher=fetch){
 const profile=await request(req,'profile',{},env,fetcher);
 if(typeof data!=='string'||data.length>4000000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data))throw new ApiError(400,'Photo JPEG invalide');
 const bytes=Buffer.from(data.slice(23),'base64');
 if(bytes.length<4||bytes.length>3000000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw new ApiError(400,'Photo JPEG invalide');
 const cfg=serverConfig(env),path=profile.id+'/'+randomUUID()+'.jpg';
 const r=await fetcher(cfg.url+'/storage/v1/object/product-photos/'+path,{method:'POST',headers:{...cfg.headers,'Content-Type':'image/jpeg','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new ApiError(503,'Photo non enregistrée');
 return {url:cfg.url+'/storage/v1/object/public/product-photos/'+path};
}
