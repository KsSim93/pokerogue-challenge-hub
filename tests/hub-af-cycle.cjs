'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const cycle=require('../src/hub-af-cycle.js'),feedback=require('../src/hub-af-queue-feedback.js'),ability=require('../src/hub-af-ability-plan-v3.js'),local=require('../src/hub-af-local-dex.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const schema=JSON.parse(scripts[0][2]),catalog=JSON.parse(scripts[1][2]).species;
const load=s=>{const m={exports:{}};new Function('module',s)(m);return m.exports;};
const validator=load(scripts[3][2]),report=load(scripts[4][2]);
const validate=raw=>local.validate(raw,{parse:t=>validator.parse(t,schema),inspect:d=>report.inspect(d,catalog)});
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function setup(maxJobs=3){
 let now=1800000000000,serial=100,rev=1,obs=200,packetSeq=0,dexSeq=0;
 const binding={cycleId:uid(1),deviceId:uid(2),sessionId:uid(3),receiverId:uid(4)};
 const goals=['ability0','ability1','hidden'],queued=[142],flags={hubConsent:true,afConsent:true,sameAccount:true,queuePriority:true,autoRestart:true,manualFocus:false,editing:false};
 const unlocked=new Map([[142,0],[4,0],[1,0],[7,1]]);
 let current={proposalId:uid(5),observationId:uid(6),speciesId:142,savedAt:now},schedulerObservationId=current.observationId,schedulerState='running';
 const readLive=()=>({...binding,...flags,environmentId:'authorized-local',until:now+20000,queued:[...queued],queueRevision:String(rev),schedulerObservationId,schedulerState});
 const row=(id)=>({speciesId:id,speciesKey:catalog[id].key,starterRootId:id,owned:true,candy:0,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:[0,1,2].map(slot=>({slot,applicable:true,unlocked:!!(unlocked.get(id)&(1<<slot))})),natures:null,eggMoves:null,cost:{base:id===4?2:3,actualClassic:id===4?2:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spe:null,spd:null}});
 const snapshot=()=>{const ids=[1,4,7,142],starters=ids.map(row);for(const r of starters)delete r.ivs.spe;return JSON.stringify({schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:uid(++serial),capturedAt:new Date(now).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId:'authorized-local',deviceId:binding.deviceId,sessionId:binding.sessionId,sequence:++dexSeq},account:{bindingId:null,identityStatus:'unverified',bindingGeneration:null},baseRevision:null,coverage:{mode:'partial',starterIds:ids,dexSpeciesIds:ids,reason:'synthetic'},starters,dexSpecies:ids.map(id=>({speciesId:id,speciesKey:catalog[id].key,starterRootId:id,caught:true,forms:null}))});};
 const core=cycle.create({binding,receipt:current,goalKeys:goals,maxJobs,deadline:now+3600000,readLive,validate,catalog,idFactory:()=>uid(++serial),now:()=>now});
 function progress(mask,reason=null){unlocked.set(current.speciesId,mask);const r={...current,...binding,goalKeys:goals,feedbackVersion:2,state:'saved'};const tx=feedback.channel(r,()=>({...r,consent:true,sameAccount:true,until:now+20000}),()=>now);return core.receiveProgress(tx.encode(++packetSeq,packetSeq*1000,true,reason?null:{candy:0,need:0,complete:mask===7,rows:goals.map((key,i)=>({key,done:!!(mask&(1<<i))}))},reason));}
 function capture(){const cmd=core.takeCommand();assert.equal(cmd.kind,'capture');assert.equal(core.takeCommand(),null);now+=1000;return core.offerSnapshot(snapshot());}
 function save(cmd,mutate=x=>x){const parsed=ability.parse(cmd.raw,{catalog,now});assert.equal(parsed.items[0].speciesId,cmd.speciesId);assert.equal(cmd.expectedQueueRevision,String(rev));assert.deepEqual(cmd.expectedQueued,queued);
   const item=parsed.items[0],r=ability.preview(cmd.raw,{catalog,now,live:{owned:true,speciesId:item.speciesId,rootId:item.speciesId,speciesKey:item.speciesKey,target:catalog[item.speciesId].name,baseCost:item.baseCost,actualClassic:item.actualClassic,reductionStage:item.reductionStage,abilities:row(item.speciesId).abilities},items:queued.map(speciesId=>({speciesId})),seen:new Set(),ready:true});
   queued.push(r.job.speciesId);rev++;current={proposalId:parsed.proposalId,observationId:uid(++obs),speciesId:r.job.speciesId,savedAt:now};packetSeq=0;
   return core.acknowledgeSaved(mutate({id:parsed.proposalId,receiver:binding.receiverId,until:cmd.expiresAt,state:'saved',receipt:{...current}}));}
 function start(){const cmd=core.takeCommand();assert.equal(cmd.kind,'start');assert.equal(core.takeCommand(),null);schedulerObservationId=cmd.receipt.observationId;schedulerState='queued';return core.acknowledgeStart({observationId:schedulerObservationId,speciesId:cmd.speciesId,state:'queued'});}
 return {core,progress,capture,save,start,flags,queued,binding,snapshot,mutateQueue:()=>rev++,advance:n=>now+=n,clock:()=>now};
}
test('P2 반복 순환: 실제 v3 계획·회신·도감 검증 코어, 두 차례 저장/실행 명령, 한도 종료',()=>{
 const f=setup();assert.equal(f.progress(1).state,'active');assert.equal(f.core.takeCommand(),null);assert.equal(f.progress(3).state,'active');
 assert.equal(f.progress(7).state,'completed');assert.equal(f.capture().speciesId,4);const a=f.core.takeCommand();assert.equal(a.kind,'send');assert.equal(f.core.takeCommand(),null);assert.equal(f.save(a).speciesId,4);assert.equal(f.start(),true);
 f.advance(1000);f.progress(7);assert.equal(f.capture().speciesId,1);const b=f.core.takeCommand();assert.equal(f.save(b).speciesId,1);assert.equal(f.start(),true);
 f.advance(1000);f.progress(7);assert.deepEqual(f.queued,[142,4,1]);assert.equal(f.core.status().phase,'finished');assert.equal(f.core.status().reason,'JOB_LIMIT');assert.deepEqual(f.core.status().completed,[142,4,1]);assert.equal(f.core.takeCommand(),null);
});
test('P2 변경/철회/실패/시간 초과: 자동 저장 재시도 및 명령 중복 금지',()=>{
 for(const key of ['hubConsent','afConsent','sameAccount','queuePriority','autoRestart']){const f=setup();f.progress(7);f.flags[key]=false;assert.equal(f.core.takeCommand(),null);assert.equal(f.core.status().phase,'halted');}
 for(const key of ['manualFocus','editing']){const f=setup();f.progress(7);f.flags[key]=true;assert.equal(f.core.takeCommand(),null);assert.equal(f.core.status().reason,'MANUAL_CONTROL');}
 const f=setup();f.progress(7);f.capture();f.mutateQueue();assert.equal(f.core.takeCommand(),null);assert.equal(f.core.status().reason,'QUEUE_CHANGED');
 const g=setup();g.progress(7);g.capture();const a=g.core.takeCommand();assert.equal(g.save(a,r=>({...r,receipt:{...r.receipt,proposalId:uid(999)}})),null);assert.equal(g.core.status().reason,'RECEIPT');assert.equal(g.core.takeCommand(),null);
 const p=setup();p.progress(0,'RUN_FAILED');assert.equal(p.core.status().reason,'RUN_FAILED');assert.equal(p.core.takeCommand(),null);
 const q=setup();q.progress(7);q.core.takeCommand();q.advance(120000);assert.equal(q.core.tick(),null);assert.equal(q.core.status().reason,'TIMEOUT');
});
test('P3 checkpoint는 새 연결의 표시 전용이며 재승인/재검증 없이 재시작하지 않음',()=>{
 const f=setup();f.progress(7);f.capture();f.core.takeCommand();const raw=f.core.checkpoint();
 const record=cycle.inspectCheckpoint(raw,{deviceId:f.binding.deviceId,now:f.clock()});assert.equal(record.resumeAllowed,false);assert.equal(record.previousPhase,'waitingSave');assert.deepEqual(record.completed,[142]);
 assert.throws(()=>cycle.inspectCheckpoint(raw,{deviceId:uid(90),now:f.clock()}),/CHECKPOINT/);
 assert.throws(()=>cycle.inspectCheckpoint(raw,{deviceId:f.binding.deviceId,now:f.clock()+86400001}),/CHECKPOINT/);
 const changed=JSON.parse(raw);changed.completed=[142,142];assert.throws(()=>cycle.inspectCheckpoint(JSON.stringify(changed),{deviceId:f.binding.deviceId,now:f.clock()}),/CHECKPOINT/);
 f.core.stop();assert.equal(f.core.takeCommand(),null);
});

test('P2 명령 발급부터 만료: 미전송 명령, 지연 전송 및 지연 실행은 새 제한 시간을 받지 않음',()=>{
 const a=setup();a.progress(7);a.advance(120000);assert.equal(a.core.takeCommand(),null);assert.equal(a.core.status().reason,'TIMEOUT');
 const b=setup();b.progress(7);b.capture();b.advance(119000);const cmd=b.core.takeCommand();assert.equal(cmd.kind,'send');assert.equal(cmd.expiresAt,b.clock()+1000);b.advance(1000);assert.equal(b.core.tick(),null);assert.equal(b.core.status().reason,'TIMEOUT');assert.equal(b.core.takeCommand(),null);
 const c=setup();c.progress(7);c.capture();c.advance(119000);const sent=c.core.takeCommand();assert.equal(c.save(sent).speciesId,4);c.advance(120000);assert.equal(c.core.takeCommand(),null);assert.equal(c.core.status().reason,'TIMEOUT');
 const e=setup();e.progress(7);e.capture();e.advance(119000);const old=e.core.takeCommand();e.advance(1000);assert.equal(e.save(old),null);assert.equal(e.core.status().reason,'TIMEOUT');assert.equal(e.core.takeCommand(),null);
});

test('P3 저장 receipt 대조는 동일 계정 관측과 정확한 식별자를 요구하고 자동 실행권을 복원하지 않음',()=>{
 const f=setup();f.progress(7);const raw=f.core.checkpoint(),saved=JSON.parse(raw).current;
 const observed={deviceId:f.binding.deviceId,sessionId:uid(71),sameAccount:true,queued:[142],receipts:[saved]};
 const reconcile=o=>cycle.reconcileCheckpoint(raw,{deviceId:f.binding.deviceId,now:f.clock(),readStored:()=>o});
 assert.equal(reconcile(observed).reconciliation,'receipt-matched');assert.equal(reconcile(observed).sessionChanged,true);
 assert.equal(reconcile(observed).resumeAllowed,false);assert.equal(reconcile(observed).automaticReplay,false);
 assert.equal(reconcile({...observed,sameAccount:false}).reconciliation,'unverified');
 assert.equal(reconcile({...observed,receipts:[{...saved,observationId:uid(98)}]}).reconciliation,'receipt-mismatch');
 assert.equal(reconcile({...observed,receipts:[saved,saved]}).reconciliation,'unverified');
 f.capture();f.core.takeCommand();const pending=f.core.checkpoint();
 const p=cycle.reconcileCheckpoint(pending,{deviceId:f.binding.deviceId,now:f.clock(),readStored:()=>observed});
 assert.equal(p.reconciliation,'manual-review-required');assert.equal(p.automaticReplay,false);
});

test('P2 불확실 저장/실행 응답은 중지·만료·거부 후에도 이력에 남고 자동 재생하지 않음',()=>{
 const inspect=f=>cycle.inspectCheckpoint(f.core.checkpoint(),{deviceId:f.binding.deviceId,now:f.clock()});
 const a=setup();a.progress(7);a.capture();a.core.takeCommand();a.advance(120000);a.core.tick();
 assert.equal(inspect(a).previousPhase,'halted');assert.equal(inspect(a).uncertain,'waitingSave');
 const observed={deviceId:a.binding.deviceId,sessionId:uid(71),sameAccount:true,queued:[142],receipts:[JSON.parse(a.core.checkpoint()).current]};
 const result=cycle.reconcileCheckpoint(a.core.checkpoint(),{deviceId:a.binding.deviceId,now:a.clock(),readStored:()=>observed});
 assert.equal(result.reconciliation,'manual-review-required');assert.equal(result.automaticReplay,false);assert.equal(result.resumeAllowed,false);
 assert.equal(a.core.takeCommand(),null);
 const b=setup();b.progress(7);b.capture();const sent=b.core.takeCommand();b.save(sent,x=>({...x,state:'rejected'}));
 assert.equal(inspect(b).uncertain,'waitingSave');
 const c=setup();c.progress(7);c.capture();c.save(c.core.takeCommand());
 assert.equal(inspect(c).uncertain,null);c.core.takeCommand();c.core.stop();
 assert.equal(inspect(c).uncertain,'waitingStart');assert.equal(c.core.takeCommand(),null);
 const d=setup();d.progress(7);d.capture();d.save(d.core.takeCommand());d.start();d.core.stop();
 assert.equal(inspect(d).uncertain,null);
 const e=setup();e.progress(7);e.capture();e.core.stop();
 assert.equal(inspect(e).uncertain,null);
 const old=JSON.parse(a.core.checkpoint());old.version=1;old.phase='waitingSave';delete old.uncertain;
 assert.equal(cycle.inspectCheckpoint(JSON.stringify(old),{deviceId:a.binding.deviceId,now:a.clock()}).uncertain,'waitingSave');
 const bad=JSON.parse(a.core.checkpoint());bad.phase='monitoring';
 assert.throws(()=>cycle.inspectCheckpoint(JSON.stringify(bad),{deviceId:a.binding.deviceId,now:a.clock()}),/CHECKPOINT/);
});
