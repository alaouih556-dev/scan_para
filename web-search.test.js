import test from 'node:test';
import assert from 'node:assert/strict';
import {webSearch} from './lib/web-search.js';
import {makeWebHandler} from './api/web-search.js';
test('web search only allows exact code results; suggestions not confirmed inventory',async()=>{
 const result=await webSearch('3455540004532','mock',async()=>({ok:true,json:async()=>({organic:[{title:'Santarome Sublimes Cheveux Anti-Chute 30 comprimés',link:'https://example.com/3455540004532',snippet:'EAN 3455540004532'},{title:'Different code',link:'https://wrong.example',snippet:'34555400045320'},{title:'Unmatched',link:'https://unmatched.example'}]})}));
 assert.equal(result.status,'suggestions');assert.equal(result.candidates.length,1);assert.match(result.candidates[0].title,/Santarome/);
});
test('no paid web API call without configured access code',async()=>{let called=false;const res={setHeader(){},status(n){this.code=n;return this},json(v){this.data=v;return this}};await makeWebHandler(async()=>{called=true},{SERPER_API_KEY:'key',SEARCH_ACCESS_CODE:'secret'})({method:'GET',headers:{},query:{code:'3455540004532'}},res);assert.equal(res.code,401);assert.equal(called,false)});
test('disabled web API has manual fallback',async()=>{const res={setHeader(){},status(n){this.code=n;return this},json(v){this.data=v;return this}};await makeWebHandler(()=>{throw Error('unexpected')},{})({method:'GET',headers:{},query:{code:'3455540004532'}},res);assert.equal(res.data.status,'disabled')});
