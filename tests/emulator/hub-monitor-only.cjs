'use strict';
// Requires Firebase emulator and @firebase/rules-unit-testing + firebase dev dependencies.
// Fail closed: only explicit loopback emulator and demo project, never live credentials.
const fs=require('node:fs'),path=require('node:path');
const endpoint=/^(127\.0\.0\.1|localhost):(\d{1,5})$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
if(!endpoint||+endpoint[2]<1||+endpoint[2]>65535)throw Error('Explicit loopback FIRESTORE_EMULATOR_HOST required');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,deleteDoc,serverTimestamp,Timestamp,getDocFromServer,runTransaction}=require('firebase/firestore');
const assert=require('node:assert/strict'),cloud=require('../../src/hub-af-settings-cloud.js');
const uid='alice',projectId='demo-pokerogue-hub-monitor-only';
const revision='00000000-0000-4000-8000-000000000001',nextRevision='00000000-0000-4000-8000-000000000002';
(async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host:endpoint[1],port:+endpoint[2],rules:fs.readFileSync(path.join(__dirname,'../../docs/af-integration/draft.2/firestore-monitor-only-candidate.rules'),'utf8')}});
 try{
  await env.clearFirestore();
  const a=env.authenticatedContext(uid).firestore(),b=env.authenticatedContext('bob').firestore(),u=env.unauthenticatedContext().firestore();
  const legacy=db=>doc(db,'users',uid,'records','main'),record={payload:JSON.stringify({challenges:{water:{done:true}},team:[]}),updatedAt:serverTimestamp()};
  await assertSucceeds(setDoc(legacy(a),record));
  assert.equal((await assertSucceeds(getDoc(legacy(a)))).data().payload,record.payload);
  await assertFails(getDoc(legacy(b)));await assertFails(getDoc(legacy(u)));await assertFails(deleteDoc(legacy(a)));
  await assertFails(setDoc(legacy(a),{...record,extra:true}));
  const dex=db=>doc(db,'users',uid,'personalDex','draft2'),settings=db=>doc(db,'users',uid,'afSettings','profile');
  await assertFails(getDoc(dex(a)));await assertFails(getDoc(settings(a)));
  await assertFails(setDoc(dex(a),{format:'pokerogue.hub.cloud-dex',version:1,catalogRevision:'a'.repeat(40),revision,payload:'{}',updatedAt:serverTimestamp()}));
  await assertFails(setDoc(settings(a),{format:'pokerogue.hub.af-settings',schema:1,revision,parentRevision:null,values:{heal:false},updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(a,'users',uid,'afCommands','latest'),{command:'start',updatedAt:serverTimestamp()}));
  // Remote monitoring candidate: actual SDK, UID isolation, typed payload, lease and stale observation.
  const monitor=require('../../src/hub-af-monitor.js'),mon=(db,id=uid)=>doc(db,'users',id,'afMonitor','latest');
  const sample={state:'running',wave:50,speciesId:142,goals:{ability0:1,ability1:3,hidden:0,passive:0,cost:0,nature:0,candy:2},candyHave:24,candyNeed:40,candyDelta:4,voucherDelta:1,queueRemaining:2,queueCompleted:1,lastCompletedSpeciesId:248,error:'none'};
  const packet=(extra={})=>({format:'pokerogue.hub.af-monitor',version:1,publisher:revision,sequence:1,...sample,observedAt:Timestamp.now(),updatedAt:serverTimestamp(),...extra});
  await assertFails(getDoc(mon(u)));await assertFails(getDoc(mon(b)));
  await assertFails(setDoc(mon(u),packet()));await assertFails(setDoc(mon(b),packet()));
  await assertFails(setDoc(doc(a,'users',uid,'afMonitor','other'),packet()));
  for(const extra of [{token:'secret'},{save:{}},{command:'start'},{wave:201},{goals:{...sample.goals,secret:1}},{error:'raw error or credential'},{state:'start'},{observedAt:Timestamp.fromMillis(1)},{updatedAt:Timestamp.fromMillis(1)}])await assertFails(setDoc(mon(a),packet(extra)));
  await assertSucceeds(setDoc(mon(a),packet()));
  await assertFails(getDocs(collection(a,'users',uid,'afMonitor')));
  await assertFails(setDoc(mon(a),packet()));
  await assertFails(setDoc(mon(a),packet({publisher:nextRevision,sequence:2})));
  await assertSucceeds(setDoc(mon(a),packet({sequence:2})));
  await assertFails(deleteDoc(mon(b)));await assertSucceeds(deleteDoc(mon(a)));
  const ma={currentUser:{uid}},ms={doc,getDocFromServer,runTransaction,serverTimestamp,Timestamp};
  const pub=monitor.create({role:'publisher',enabled:true,db:a,auth:ma,sdk:ms,consent:()=>true,idFactory:()=>revision});
  const reader=monitor.create({role:'reader',enabled:true,db:a,auth:ma,sdk:ms,consent:()=>true});
  assert.equal(reader.publish,undefined);assert.equal(pub.read,undefined);
  await pub.publish(sample,Date.now());
  const observed=await reader.read();assert.equal(observed.status,'recent');assert.deepEqual(observed.data.sample,sample);
  assert.equal(monitor.freshness(observed.data,observed.data.updatedAt+90001),'stale');
  const other=monitor.create({role:'reader',enabled:true,db:b,auth:{currentUser:{uid:'bob'}},sdk:ms,consent:()=>true});
  assert.equal((await other.read()).status,'missing');
  await assert.rejects(pub.publish({...sample,token:'secret'},Date.now()),/OBSERVATION/);
  await assert.rejects(pub.publish(sample,Date.now()-120000),/STALE_SAMPLE/);
  ma.currentUser={uid:'bob'};await assert.rejects(reader.read(),/CONSENT_OR_ACCOUNT/);ma.currentUser={uid};
  await pub.revoke();assert.equal((await reader.read()).status,'missing');
  console.log('AF monitor actual modular SDK: owner isolation, fixed observation, freshness, writer lease, read-only role and revoke PASS');

  assert.equal((await assertSucceeds(getDoc(legacy(a)))).data().payload,record.payload);
  console.log('MONITOR-ONLY candidate: existing records preserved; dex/settings/commands denied; actual SDK monitor PASS');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
