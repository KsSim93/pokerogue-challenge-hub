'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),driver=require('../src/hub-af-cycle-driver.js');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},now=()=>1800000000000;
 const binding={cycleId:uuid(1),deviceId:uuid(2),sessionId:uuid(3),receiverId:uuid(4)};
 const current={proposalId:uuid(5),observationId:uuid(6),speciesId:142,savedAt:now()-1000};
 const cfg={storage,deviceId:binding.deviceId,accountBinding:uuid(7),now};
 const raw=JSON.stringify({format:'pokerogue.hub.cycle.checkpoint',version:1,binding,current,completed:[1],phase:'waitingSave',reason:null,at:now()});
 return {cfg,raw,m,current,binding};
}
test('checkpoint durable read-only re-open, separate account and device, no automatic replay',()=>{
 const f=fixture(),s=driver.checkpointStore(f.cfg);s.write(f.raw);
 const restored=driver.checkpointStore(f.cfg),view=restored.read();assert.equal(view.current,142);assert.equal(view.resumeAllowed,false);assert.equal(view.historical,true);
 assert.equal(driver.checkpointStore({...f.cfg,accountBinding:uuid(8)}).read(),null);
 assert.equal(driver.checkpointStore({...f.cfg,deviceId:uuid(9)}).read(),null);
 const r=restored.reconcile(()=>({deviceId:f.binding.deviceId,sessionId:uuid(10),sameAccount:true,queued:[142],receipts:[f.current]}));
 assert.equal(r.automaticReplay,false);assert.equal(r.reconciliation,'manual-review-required');
});
test('bad or stale checkpoint cannot overwrite valid record; uncertain write fails closed',()=>{
 const f=fixture(),s=driver.checkpointStore(f.cfg);s.write(f.raw);
 assert.throws(()=>s.write('invalid'));assert.equal(s.read().current,142);
 const old=JSON.parse(f.raw);old.at-=1;assert.throws(()=>s.write(JSON.stringify(old)),/HISTORY_REPLAY/);
 const broken=driver.checkpointStore({...f.cfg,storage:{getItem:()=>null,setItem:()=>{}}});assert.throws(()=>broken.write(f.raw),/HISTORY_WRITE_UNCERTAIN/);
});

test('expired old checkpoint remains unreadable but a fresh valid checkpoint replaces it',()=>{
 const f=fixture();let t=f.cfg.now();const s=driver.checkpointStore({...f.cfg,now:()=>t});s.write(f.raw);
 t+=86400000;assert.equal(s.read().current,142);t++;assert.equal(s.read(),null);
 assert.throws(()=>s.write(f.raw),/CHECKPOINT/);assert.throws(()=>s.reconcile(()=>null),/CHECKPOINT/);
 const fresh=JSON.parse(f.raw);fresh.at=t;fresh.current={...fresh.current,savedAt:t-10,speciesId:7};
 s.write(JSON.stringify(fresh));assert.equal(s.read().current,7);assert.equal(s.read().resumeAllowed,false);
});
test('timestamp-only comparison never accepts corrupt, wrong-device, or future previous records',()=>{
 for(const mutate of [p=>{p.at+=1},p=>{p.binding.deviceId=uuid(9)},p=>{p.current.savedAt=p.at+1}]){
  const f=fixture(),s=driver.checkpointStore(f.cfg);s.write(f.raw);
  const bad=JSON.parse(f.raw);mutate(bad);const key=[...f.m.keys()][0],envelope=JSON.parse(f.m.get(key));envelope.records[0]=JSON.stringify(bad);const encoded=JSON.stringify(envelope);f.m.set(key,encoded);
  assert.throws(()=>s.write(f.raw),/CHECKPOINT/);assert.equal(f.m.get(key),encoded);
 }
});

test('multiple cycles survive restart, latest update is deduplicated, old history remains display-only',()=>{
 const f=fixture();let t=f.cfg.now();const cfg={...f.cfg,now:()=>t},s=driver.checkpointStore(cfg);
 s.write(f.raw);const next=JSON.parse(f.raw);t+=1000;next.at=t;next.binding.cycleId=uuid(20);next.current={...next.current,speciesId:7};s.write(JSON.stringify(next));
 t+=1000;next.at=t;next.completed=[1,7];next.phase='finished';next.version=2;next.uncertain=null;s.write(JSON.stringify(next));
 t+=86400001;const restored=driver.checkpointStore(cfg);assert.equal(restored.read(),null);assert.throws(()=>restored.reconcile(()=>null),/CHECKPOINT/);
 const rows=restored.list();assert.deepEqual(rows.map(x=>x.current),[7,142]);assert.deepEqual(rows[0].completed,[1,7]);assert.ok(rows.every(x=>x.historical&&!x.resumeAllowed));assert.equal(rows[1].uncertain,'waitingSave');
 assert.ok(Object.isFrozen(rows));assert.deepEqual(driver.checkpointStore({...cfg,accountBinding:uuid(8)}).list(),[]);assert.deepEqual(driver.checkpointStore({...cfg,deviceId:uuid(9)}).list(),[]);
});
test('legacy raw record is preserved and migrated only on a new validated write',()=>{
 const f=fixture(),key='pokerogue.hub.cycle.history.v1:'+f.cfg.accountBinding+':'+f.cfg.deviceId;f.m.set(key,f.raw);
 const s=driver.checkpointStore(f.cfg);assert.equal(s.list().length,1);assert.equal(s.read().current,142);
 const n=JSON.parse(f.raw);n.binding.cycleId=uuid(20);n.current.speciesId=7;s.write(JSON.stringify(n));
 assert.equal(f.m.get(key),f.raw);assert.deepEqual(s.list().map(x=>x.current),[7,142]);
 assert.throws(()=>s.write(f.raw),/HISTORY_REPLAY/);
});
test('archive is bounded to 50 cycles and rejects corrupt duplicate records without overwriting',()=>{
 const f=fixture(),s=driver.checkpointStore(f.cfg);
 for(let i=0;i<51;i++){const p=JSON.parse(f.raw);p.binding.cycleId=uuid(100+i);p.current.speciesId=i+1;s.write(JSON.stringify(p));}
 assert.equal(s.list().length,50);assert.equal(s.list()[0].current,51);assert.equal(s.list()[49].current,2);
 const key=[...f.m.keys()][0],p=JSON.parse(f.m.get(key));p.records[1]=p.records[0];const invalid=JSON.stringify(p);f.m.set(key,invalid);
 assert.throws(()=>s.list(),/HISTORY_FORMAT/);assert.equal(s.read(),null);assert.throws(()=>s.write(f.raw),/HISTORY_FORMAT/);assert.equal(f.m.get(key),invalid);
});
