'use strict';
// Requires Firebase emulator and @firebase/rules-unit-testing + firebase dev dependencies.
// Fail closed: only explicit loopback emulator and demo project, never live credentials.
const fs=require('node:fs'),path=require('node:path');
const endpoint=/^(127\.0\.0\.1|localhost):(\d{1,5})$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
if(!endpoint||+endpoint[2]<1||+endpoint[2]>65535)throw Error('Explicit loopback FIRESTORE_EMULATOR_HOST required');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,deleteDoc,serverTimestamp,Timestamp,getDocFromServer,runTransaction,writeBatch}=require('firebase/firestore');
const assert=require('node:assert/strict'),cloud=require('../src/hub-af-settings-cloud.js');
const uid='alice',projectId='demo-pokerogue-hub-cloud-dex';
const revision='00000000-0000-4000-8000-000000000001',nextRevision='00000000-0000-4000-8000-000000000002';
const data=(extra={})=>({format:'pokerogue.hub.cloud-dex',version:1,catalogRevision:'a'.repeat(40),revision,payload:'{}',updatedAt:serverTimestamp(),...extra});
(async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host:endpoint[1],port:+endpoint[2],rules:fs.readFileSync(path.join(__dirname,'../docs/af-integration/draft.2/firestore-dex-candidate.rules'),'utf8')}});
 try{
  await env.clearFirestore();
  const a=env.authenticatedContext(uid).firestore(),b=env.authenticatedContext('bob').firestore(),u=env.unauthenticatedContext().firestore();
  const dex=(db,id=uid)=>doc(db,'users',id,'personalDex','draft2');
  const legacy=db=>doc(db,'users',uid,'records','main');
  await assertFails(getDoc(dex(u)));
  await assertFails(getDoc(dex(b)));
  await assertFails(setDoc(dex(u),data()));
  await assertFails(setDoc(dex(b),data()));
  await assertFails(setDoc(doc(a,'users',uid,'personalDex','other'),data()));
  await assertFails(setDoc(dex(a),data({extra:true})));
  await assertFails(setDoc(dex(a),data({format:'wrong'})));
  await assertFails(setDoc(dex(a),data({version:2})));
  await assertFails(setDoc(dex(a),data({revision:'invalid'})));
  await assertFails(setDoc(dex(a),data({catalogRevision:'invalid'})));
  await assertFails(setDoc(dex(a),data({payload:''})));
  await assertFails(setDoc(dex(a),data({payload:'가'.repeat(233334)})));
  await assertFails(setDoc(dex(a),data({updatedAt:Timestamp.fromMillis(1)})));
  await assertSucceeds(setDoc(dex(a),data({payload:'x'.repeat(700000)})));
  await assertSucceeds(getDoc(dex(a)));
  await assertFails(getDocs(collection(a,'users',uid,'personalDex')));
  await assertFails(setDoc(dex(a),data()));
  await assertSucceeds(setDoc(dex(a),data({revision:nextRevision})));
  await assertFails(deleteDoc(dex(b)));
  await assertSucceeds(deleteDoc(dex(a)));
  await assertSucceeds(setDoc(legacy(a),{payload:'{}',updatedAt:serverTimestamp()}));
  await assertSucceeds(getDoc(legacy(a)));
  await assertFails(getDoc(legacy(b)));
  await assertFails(deleteDoc(legacy(a)));
  const settings=(db,id=uid)=>doc(db,'users',id,'afSettings','profile');
  const profile=(extra={})=>({format:'pokerogue.hub.af-settings',schema:1,revision,parentRevision:null,values:{heal:false,interval:1200,natureMode:'off'},updatedAt:serverTimestamp(),...extra});
  await assertFails(getDoc(settings(u)));
  await assertFails(getDoc(settings(b)));
  await assertFails(setDoc(settings(u),profile()));
  await assertFails(setDoc(settings(b),profile()));
  await assertFails(setDoc(doc(a,'users',uid,'afSettings','other'),profile()));
  for(const extra of [
    {values:{}},{values:{running:true}},{values:{token:'secret'}},{values:{queue:[]}},
    {values:{heal:0}},{values:{interval:0}},{values:{hours:25}},{values:{maxWave:150.5}},
    {values:{natureMode:'other'}},{values:{biomeMode:'other'}},{values:{heal:{value:false}}},
    {schema:2},{revision:'invalid'},{parentRevision:nextRevision},{extra:true},{updatedAt:Timestamp.fromMillis(1)}
  ])await assertFails(setDoc(settings(a),profile(extra)));
  await assertSucceeds(setDoc(settings(a),profile()));
  const previous=(db,id=uid)=>doc(db,'users',id,'afSettings','previous');
  const saved=(await assertSucceeds(getDoc(settings(a)))).data();
  assert.equal((await assertSucceeds(getDoc(previous(a)))).exists(),false);
  await assertFails(getDoc(previous(b)));await assertFails(getDoc(previous(u)));
  await assertFails(setDoc(previous(a),saved));await assertFails(setDoc(previous(b),saved));
  if(saved.values.heal!==false||saved.values.interval!==1200)throw Error('settings lost');
  await assertFails(getDocs(collection(a,'users',uid,'afSettings')));
  await assertFails(setDoc(settings(a),profile({revision:nextRevision})));
  await assertFails(setDoc(settings(a),profile({parentRevision:revision})));
  await assertFails(setDoc(settings(a),profile({revision:nextRevision,parentRevision:revision,values:{heal:true}})));
  const next=profile({revision:nextRevision,parentRevision:revision,values:{...saved.values,biomeMode:'training'}});
  await assertFails(setDoc(settings(a),next));
  const badArchive=writeBatch(a);badArchive.set(previous(a),{...saved,values:{heal:true}});badArchive.set(settings(a),next);await assertFails(badArchive.commit());
  const archive=writeBatch(a);archive.set(previous(a),saved);archive.set(settings(a),next);await assertSucceeds(archive.commit());
  assert.deepEqual((await getDocFromServer(previous(a))).data(),saved);
  await assertFails(setDoc(previous(a),saved));await assertFails(deleteDoc(previous(a)));
  await assertFails(setDoc(settings(a),profile({revision:'00000000-0000-4000-8000-000000000003',parentRevision:revision})));
  await assertFails(deleteDoc(settings(a)));await assertFails(deleteDoc(settings(b)));
  await assertSucceeds(getDoc(legacy(a)));
  const auth={currentUser:{uid}},sdk={doc,getDocFromServer,runTransaction,serverTimestamp};
  let seq=20;const idFactory=()=> '00000000-0000-4000-8000-'+String(++seq).padStart(12,'0');
  const ca=cloud.create({db:a,auth,sdk,idFactory}),cb=cloud.create({db:a,auth,sdk,idFactory});
  const initial=await ca.read();assert.equal(initial.revision,nextRevision);assert.equal(initial.values.heal,false);
  const history=await ca.readPrevious({expectedRevision:initial.revision});assert.equal(history.profile.revision,revision);assert.equal(history.authorized,false);assert.equal(history.historical,true);
  const update=await ca.save({expectedRevision:initial.revision,selected:{hours:6},confirmed:true});
  assert.equal(update.profile.values.heal,false);assert.equal(update.profile.values.hours,6);assert.equal(update.profile.parentRevision,initial.revision);
  await assert.rejects(cb.save({expectedRevision:initial.revision,selected:{heal:true},confirmed:true}),/CONFLICT/);
  const replaced=await ca.readPrevious({expectedRevision:update.profile.revision});assert.equal(replaced.profile.revision,initial.revision);assert.deepEqual(replaced.profile.values,initial.values);
  await assert.rejects(ca.readPrevious({expectedRevision:initial.revision}),/CONFLICT/);
  const unchanged=await cb.save({expectedRevision:update.profile.revision,selected:{hours:6},confirmed:true});assert.equal(unchanged.state,'unchanged');
  assert.deepEqual(await ca.readPrevious({expectedRevision:update.profile.revision}),replaced);
  assert.equal((await getDocFromServer(previous(a))).data().revision,initial.revision);
  auth.currentUser={uid:'bob'};await assert.rejects(ca.read());auth.currentUser=null;await assert.rejects(ca.read(),/AUTH/);
  const fresh=cloud.create({db:b,auth:{currentUser:{uid:'bob'}},sdk,idFactory});assert.equal(await fresh.read(),null);
  const first=await fresh.save({expectedRevision:null,selected:{heal:false},confirmed:true});assert.deepEqual(first.profile.values,{heal:false});assert.equal(await fresh.readPrevious({expectedRevision:first.profile.revision}),null);
  assert.equal((await getDocFromServer(settings(a))).data().values.hours,6);
  console.log('Actual modular Firebase SDK transaction, stale revision, UID separation and sparse settings PASS');
  console.log('Existing dex/record and #39 settings isolation, type and revision rules passed (loopback emulator)');
  // Remote monitoring candidate: actual SDK, UID isolation, typed payload, lease and stale observation.
  const monitor=require('../src/hub-af-monitor.js'),mon=(db,id=uid)=>doc(db,'users',id,'afMonitor','latest');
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

 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
