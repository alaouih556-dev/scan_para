import test from 'node:test';
import assert from 'node:assert/strict';
import {lookup,compare} from './lib/lookup.js';
import {validGTIN} from './public/catalog.js';
import {makeHandler} from './api/lookup.js';
test('checks barcode checksum',()=>{assert.equal(validGTIN('3606000537699'),true);assert.equal(validGTIN('3606000537698'),false)});
test('demo blocked',async()=>assert.equal((await lookup('123456789012')).status,'demo'));
test('correct conflicting Plantil listing',async()=>{const r=await lookup('6118000180913');assert.equal(r.status,'review');assert.match(r.product.name,/CEDOL/)});
test('all four verified products returned',async()=>{for(const c of ['3606000537699','3606000537361','1210000900005','3455540004532'])assert.equal((await lookup(c,async()=>({ok:false,status:404}))).status,'found')});
test('two compatible sources auto confirm',()=>{assert.equal(compare([{name:'CeraVe Hydrating Cleanser 355 ml',source:'one',brand:'CeraVe'},{name:'CeraVe Hydrating Cleanser 355 ml',source:'two'}]).status,'found')});
test('different identity or size goes to review',()=>{assert.equal(compare([{name:'Plantil Finny Glycérine',source:'one'},{name:'CEDOL 400 mg',source:'two'}]).status,'review');assert.equal(compare([{name:'CeraVe Hydrating Cleanser 355 ml',source:'one'},{name:'CeraVe Hydrating Cleanser 236 ml',source:'two'}]).status,'review')});
test('one source requires review',()=>assert.equal(compare([{name:'Pure Encapsulations Vitamine C',source:'one'}]).status,'review'));
test('search automatic with server key, no access code',async()=>{
 const calls=[];const fake=async(url,opts)=>{calls.push(url);if(url.includes('serper'))return {ok:true,json:async()=>({organic:[{title:'Crème Hydratante Test 100 ml',link:'https://example.org/4006381333931',snippet:'4006381333931'},{title:'Crème Hydratante Test 100 ml',link:'https://example.net/4006381333931'}]})};return {ok:false,status:404}};
 const result=await lookup('4006381333931',fake,{SERPER_API_KEY:'mock'});
 assert.equal(result.status,'found');assert.ok(calls.some(url=>url.includes('serper')));
});
test('authenticated endpoint works without a separate search code',async()=>{let result;const res={setHeader(){},status(n){this.code=n;return this},json(j){result=j;return this}};await makeHandler(code=>lookup(code,async()=>({ok:false,status:404})),async()=>true)({method:'GET',query:{code:'3455540004532'}},res);assert.equal(result.status,'found')});
