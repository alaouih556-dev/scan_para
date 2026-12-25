import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSessionHandler} from './api/session.js';
import {serverConfig,tokenFrom,upload} from './lib/server-auth.js';
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_mock'};
const token='a'.repeat(64), profile={id:'123',role:'agent',active:true,display_name:'Test'};
const response=()=>({headers:{},setHeader(n,v){this.headers[n]=v},status(n){this.code=n;return this},json(j){this.body=j;return this}});
const req=(action,payload={},cookie)=>({method:'POST',headers:{'content-type':'application/json',host:'scanpara.vercel.app',origin:'https://scanpara.vercel.app',cookie},body:{action,payload}});
const fake=(data)=>({ok:true,json:async()=>data});
test('secret kept server-side and not used as bearer for modern key',()=>{
 assert.deepEqual(serverConfig(env).headers,{apikey:'sb_secret_mock'});
 assert.equal(serverConfig({SUPABASE_URL:env.SUPABASE_URL,SUPABASE_SECRET_KEY:'sb_publishable_mock'}),null);
});
test('login creates HttpOnly cookie, never returns token or password',async()=>{
 const res=response(), handler=makeSessionHandler(env,async(url,options)=>{
  assert.match(url,/paramazar_login$/);assert.equal(JSON.parse(options.body).p_username,'admin');
  return fake({ok:true,token,profile});
 });
 await handler(req('login',{username:'admin',password:'mock-password'}),res);
 assert.equal(res.code,200);assert.deepEqual(res.body,profile);assert.match(res.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Strict/);
 assert.equal(tokenFrom({headers:{cookie:res.headers['Set-Cookie']}}),token);
});
test('missing session never calls DB',async()=>{
 const res=response();await makeSessionHandler(env,async()=>{assert.fail('DB not called')})(req('products'),res);assert.equal(res.code,401);
});
test('cross-site requests denied',async()=>{
 const res=response(),r=req('login',{username:'admin',password:'pass'});r.headers.origin='https://evil.example';
 await makeSessionHandler(env,async()=>{assert.fail('DB not called')})(r,res);assert.equal(res.code,403);
});
test('profile permission enforced by verified SQL session; no client actor parameter trusted',async()=>{
 const res=response();await makeSessionHandler(env,async(url,o)=>{
  const body=JSON.parse(o.body);assert.equal(body.p_token,token);assert.equal(body.p_action,'summary');
  return {ok:false,json:async()=>({message:'Administration uniquement'})};
 })(req('summary',{actor_id:'admin'},'paramazar_session='+token),res);assert.equal(res.code,403);
});
test('logout revokes database session and clears cookie',async()=>{
 const res=response();await makeSessionHandler(env,async(url,o)=>{assert.equal(JSON.parse(o.body).p_action,'logout');return fake(true)})(req('logout',{},'paramazar_session='+token),res);assert.equal(res.code,200);assert.match(res.headers['Set-Cookie'],/Max-Age=0/);
});
test('photo goes through authenticated proxy',async()=>{
 const calls=[], bytes=Buffer.from([255,216,255,0,255,217]);
 const result=await upload(req('upload',{},'paramazar_session='+token),'data:image/jpeg;base64,'+bytes.toString('base64'),env,async(url,o)=>{calls.push(url);if(url.includes('rpc'))return fake(profile);assert.deepEqual(o.body,bytes);return fake({})});
 assert.match(result.url,/product-photos\/123\//);assert.equal(calls.length,2);
});
