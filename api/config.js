export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const url=process.env.SUPABASE_URL||'',key=process.env.SUPABASE_ANON_KEY||'';
 // Never publish a service-role or secret key.
 if(key.startsWith('sb_secret_')|| (key.split('.').length===3&&(()=>{try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon'}catch{return true}})()))return res.status(500).json({configured:false});
 return res.status(200).json({configured:!!(url&&key),url,key});
}
