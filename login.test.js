import test from 'node:test';
import assert from 'node:assert/strict';
import {loginIdentity} from './public/login.js';
test('simple username, no email alias',()=>{assert.equal(loginIdentity(' Laarbi '),'laarbi');assert.equal(loginIdentity('admin'),'admin')});
test('invalid input rejected',()=>{assert.throws(()=>loginIdentity('agent 1'));assert.throws(()=>loginIdentity('hi@example.com'))});
