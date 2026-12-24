import test from 'node:test';
import assert from 'node:assert/strict';
import {quantityDelta} from './public/quantity.js';
test('quantity can increase, decrease or be zero',()=>{assert.equal(quantityDelta(3,'15'),12);assert.equal(quantityDelta(10,'4'),-6);assert.equal(quantityDelta(5,'0'),-5)});
test('invalid and fractional entries rejected',()=>{for(const v of ['','-1','2.5','1e3','1000000','abc'])assert.throws(()=>quantityDelta(2,v))});
test('concurrent counts preserved: target 20 from 10, other agent adds 3',()=>{const delta=quantityDelta(10,'20');assert.equal(13+delta,23)});
