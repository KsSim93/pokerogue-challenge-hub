'use strict';
const assert=require('node:assert/strict');
const api=require('../src/hub-af-farm-status.js');
function suite(api,assert){
 const now=Date.parse('2026-12-14T00:00:00.000Z'),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),iso=n=>new Date(now+n).toISOString();
 const row=n=>({observationId:id(n),speciesId:1,state:'active',startedAt:iso(-60000),completedAt:null,elapsedMs:12000,baseCandy:0,candy:10});
 const fixture=()=>({format:api.FORMAT,version:1,snapshotId:id(9),capturedAt:iso(0),source:{afVersion:'0.9.3.19-r4',sessionId:id(8),sequence:1},identityStatus:'unverified',active:[row(1)],completed:[{...row(2),state:'completed',completedAt:iso(-1000)}]});
 const parse=p=>api.parse(JSON.stringify(p),now),bad=(code,mut)=>{const p=fixture();mut(p);assert.throws(()=>parse(p),e=>e.code===code)};
 const cases=[
 ['known zero and completed',()=>{const p=parse(fixture());assert.equal(api.candyDelta(p.active[0]),10);assert.equal(p.completed[0].state,'completed')}],
 ['unknown and negative delta',()=>{assert.equal(api.candyDelta({...row(1),baseCandy:null}),null);assert.equal(api.candyDelta({...row(1),baseCandy:20}),-10)}],
 ['wrong version',()=>bad('HEADER',p=>p.version=2)],
 ['private extra key',()=>bad('SOURCE',p=>p.source.email='example.invalid')],
 ['duplicate across arrays',()=>bad('DUPLICATE',p=>p.completed[0].observationId=p.active[0].observationId)],
 ['stale',()=>bad('CLOCK',p=>p.capturedAt=iso(-86400001))],
 ['future',()=>bad('CLOCK',p=>p.capturedAt=iso(300001))],
 ['invalid completion time',()=>bad('ROW_CLOCK',p=>p.completed[0].completedAt=iso(1))],
 ['invalid active completion',()=>bad('STATE',p=>p.active[0].completedAt=iso(0))],
 ['negative candy',()=>bad('ROW',p=>p.active[0].candy=-1)],
 ['too many rows',()=>bad('ROWS',p=>p.active=Array.from({length:51},(_,i)=>row(i+100)))],
 ['invalid sequence',()=>bad('SOURCE',p=>p.source.sequence=0)],
 ['size and syntax',()=>{assert.throws(()=>api.parse('가'.repeat(22000),now),e=>e.code==='SIZE');assert.throws(()=>api.parse('{',now),e=>e.code==='JSON')}]
 ];
 for(const [name,fn] of cases)fn();
 return cases.length;
}
console.log(suite(api,assert)+' farm-status tests passed');
