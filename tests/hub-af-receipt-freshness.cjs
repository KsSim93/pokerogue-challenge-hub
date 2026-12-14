'use strict';
const api=require('../src/hub-af-receipt-freshness.js');
function suite(api){
 const passed=[],eq=(x,y)=>{if(x!==y)throw Error('expected '+y+', got '+x)},test=(n,f)=>{f();passed.push(n)};
 const now=Date.parse('2026-12-11T02:00:00.000Z'),at=age=>new Date(now-age).toISOString();
 const d=(r,c,opts={})=>api.describe({receivedAt:r,capturedAt:c,now,...opts});
 test('no receipt',()=>{const x=d(null,null);eq(x.status,'NO_RECEIPT');eq(x.receivedAgeMs,null)});
 test('recent and independent ages',()=>{const x=d(at(1000),at(8000));eq(x.status,'RECENT_RECEIPT');eq(x.receivedAgeMs,1000);eq(x.capturedAgeMs,8000)});
 test('old receipt exact boundary',()=>eq(d(at(900000),at(1000)).status,'AGED'));
 test('old capture even with recent receipt',()=>eq(d(at(1000),at(900000)).status,'AGED'));
 test('one millisecond below threshold',()=>eq(d(at(899999),at(899999)).status,'RECENT_RECEIPT'));
 test('future receipt',()=>eq(d(at(-1),at(0)).status,'CLOCK_UNCERTAIN'));
 test('future capture',()=>eq(d(at(0),at(-1)).status,'CLOCK_UNCERTAIN'));
 test('invalid capture',()=>eq(d(at(0),'2026-02-30T00:00:00.000Z').status,'CAPTURE_UNKNOWN'));
 test('invalid receipt',()=>eq(d('invalid',at(0)).status,'NO_RECEIPT'));
 test('custom display threshold',()=>eq(d(at(1000),at(1000),{staleAfterMs:1000}).status,'AGED'));
 test('invalid display threshold',()=>{let threw=false;try{d(at(0),at(0),{staleAfterMs:0})}catch{threw=true}eq(threw,true)});
 test('relative labels',()=>{for(const [ms,s] of [[null,'미확인'],[-1,'미확인'],[0,'0초 전'],[59999,'59초 전'],[60000,'1분 전'],[3660000,'1시간 1분 전'],[90000000,'1일 1시간 전']])eq(api.formatAge(ms),s)});
 return passed;
}
console.log(suite(api).length+' tests passed');
