import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from './public/store.js';
import {makeHandler,authorize} from './api/lookup.js';
const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
test('demo shares inventory between demo roles, idempotent count and correction rights',async()=>{data.clear();const s=new Store({configured:false});s.startDemo('agent');const product={name:'Test',brand:'Test'};await s.count('4006381333931',3,product,'same');await s.count('4006381333931',3,product,'same');assert.equal((await s.products())[0].quantity,3);await assert.rejects(s.count('4006381333931',-4),/Quantité/);await s.count('4006381333931',-1);s.startDemo('admin');assert.equal((await s.products())[0].quantity,2);assert.equal((await s.summary()).find(r=>r.role==='agent').net_units,2);await s.edit('4006381333931',{name:'Corrigé'});assert.equal((await s.products())[0].name,'Corrigé')});
test('agent cannot remove units belonging to other agent/admin',async()=>{data.clear();const s=new Store({});s.startDemo('admin');await s.count('4006381333931',4,{name:'Test'});s.startDemo('agent');await assert.rejects(s.count('4006381333931',-1),/propres unités/);await assert.rejects(s.summary(),/Administration/)});
test('lookup requires membership session',async()=>{
const res={setHeader(){},status(n){this.code=n;return this},json(j){this.body=j;return this}};
await makeHandler(()=>{throw Error('must not call')})({method:'GET',headers:{}},res);
assert.equal(res.code,401);
assert.equal(await authorize({headers:{cookie:'paramazar_session='+'a'.repeat(64)}},{SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_mock'},async()=>({ok:true,json:async()=>({active:true})})),true);
});
