import {serverConfig} from '../lib/server-auth.js';
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 return res.status(200).json({configured:!!serverConfig()});
}
