'use strict';
// Requires Firebase emulator and @firebase/rules-unit-testing + firebase dev dependencies.
// Fail closed: only explicit loopback emulator and demo project, never live credentials.
const fs=require('node:fs'),path=require('node:path');
const endpoint=/^(127\.0\.0\.1|localhost):(\d{1,5})$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
if(!endpoint||+endpoint[2]<1||+endpoint[2]>65535)throw Error('Explicit loopback FIRESTORE_EMULATOR_HOST required');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,deleteDoc,serverTimestamp,Timestamp}=require('firebase/firestore');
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
  console.log('24 Firestore rules assertions passed (loopback emulator)');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
