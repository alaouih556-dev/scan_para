import test from 'node:test';
import assert from 'node:assert/strict';
import {lookup} from './lib/lookup.js';
import {makeHandler} from './api/lookup.js';
test('invalid barcode',async()=>assert.equal((await lookup('abc')).status,'invalid'));
test('cosmetics lookup',async()=>{const result=await lookup('1234567890123',async()=>({ok:true,json:async()=>({product:{product_name_fr:'Gel nettoyant',brands:'Marque'}})}));assert.equal(result.product.name,'Gel nettoyant')});
test('food fallback',async()=>{let n=0;const result=await lookup('1234567890124',async()=>++n===1?{ok:false,status:404}:{ok:true,json:async()=>({product:{product_name:'Complément'}})});assert.equal(result.product.source,'Open Food Facts')});
test('vercel handler',async()=>{const received={};const res={setHeader:(k,v)=>received[k]=v,status(n){received.status=n;return this},json(data){received.data=data;return this}};await makeHandler(async code=>({status:'found',product:{name:code}}))({method:'GET',query:{code:'12345678'}},res);assert.equal(received.status,200);assert.equal(received.data.product.name,'12345678')});
