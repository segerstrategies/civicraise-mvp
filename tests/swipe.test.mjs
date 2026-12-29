import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyAxis,resolveSwipe,swipeThreshold,swipeOffset} from '../lib/swipe.ts';
test('right supports and left opposes only after the width-adjusted threshold',()=>{
 assert.equal(resolveSwipe(140,12,375,'horizontal'),'SUPPORT');
 assert.equal(resolveSwipe(-140,-12,375,'horizontal'),'OPPOSE');
 assert.equal(resolveSwipe(70,0,375,'horizontal'),null);
 assert.equal(resolveSwipe(90,0,1200,'horizontal'),null);
 assert.equal(resolveSwipe(160,0,1200,'horizontal'),'SUPPORT');
});
test('vertical intent, diagonals, tiny movement and invalid coordinates cannot save a position',()=>{
 assert.equal(classifyAxis(5,4),'pending');
 assert.equal(classifyAxis(5,30),'vertical');
 assert.equal(classifyAxis(90,85),'vertical');
 assert.equal(classifyAxis(50,10),'horizontal');
 assert.equal(resolveSwipe(140,110,375,'horizontal'),null);
 assert.equal(resolveSwipe(160,0,375,'vertical'),null);
 assert.equal(resolveSwipe(160,0,375,'pending'),null);
 assert.equal(resolveSwipe(NaN,0,375,'horizontal'),null);
});
test('swipe threshold has sensible bounds and the drag is visually constrained',()=>{
 assert.equal(swipeThreshold(100),72);assert.equal(swipeThreshold(1000),140);
 assert.equal(swipeOffset(1000,375),243.75);assert.equal(swipeOffset(-1000,375),-243.75);
});
