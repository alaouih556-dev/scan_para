import test from 'node:test';import assert from 'node:assert/strict';import {loginIdentity} from './public/login.js';
test('simple username to internal account',()=>{assert.equal(loginIdentity(' Laarbi '),'laarbi@paramazar.example');assert.equal(loginIdentity('admin'),'admin@paramazar.example')});
test('existing email stays valid',()=>assert.equal(loginIdentity('Admin@Example.com'),'admin@example.com'));
test('invalid username rejected',()=>assert.throws(()=>loginIdentity('agent 1')));
