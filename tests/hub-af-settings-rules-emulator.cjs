'use strict';
// Never connects to a real Firebase project. Requires a prestarted local emulator
// and locally installed @firebase/rules-unit-testing + firebase; no automatic install.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const enabled=process.env.RUN_AF_SETTINGS_RULES_EMULATOR==='1';
test('settings rule emulator: owner, schema, atomic prior, stale revision, existing records',{skip:!enabled},async()=>{
 const endpoint=process.env.FIRESTORE_EMULATOR_HOST??'';
 assert.match(endpoint,/^(127\.0\.0\.1|localhost):[0-9]{2,5}$/,'loopback emulator required');
 const [host,port]=endpoint.split(':');const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing'),{doc,setDoc,getDoc,serverTimestamp,writeBatch,getDocs,collection,deleteDoc}=require('firebase/firestore');
 const env=await initializeTestEnvironment({projectId:'demo-af-settings-rules',firestore:{host,port:Number(port),rules:fs.readFileSync(path.join(__dirname,'../firestore.af-settings.candidate.rules'),'utf8')}});
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),record=(revision,parentRevision,values)=>({format:'pokerogue.hub.af-settings',schema:1,revision,parentRevision,values,updatedAt:serverTimestamp()});
 try{await env.clearFirestore();const a=env.authenticatedContext('alice').firestore(),b=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore(),head=db=>doc(db,'users/alice/afSettings/profile'),prev=db=>doc(db,'users/alice/afSettings/previous');
 await assertFails(setDoc(head(a),record(id(1),null,{running:true})));await assertFails(setDoc(head(a),record(id(1),null,{hours:25})));await assertFails(setDoc(head(b),record(id(1),null,{heal:false})));
 await assertSucceeds(setDoc(head(a),record(id(1),null,{heal:false,hours:8})));await assertSucceeds(getDoc(head(a)));await assertFails(getDoc(head(b)));await assertFails(getDoc(head(anon)));await assertFails(getDocs(collection(a,'users/alice/afSettings')));await assertFails(deleteDoc(head(a)));
 const old=(await getDoc(head(a))).data();
 await assertFails(setDoc(prev(a),old));await assertFails(setDoc(head(a),record(id(2),id(1),{heal:false,hours:9})));
 let batch=writeBatch(a);batch.set(prev(a),old);batch.set(head(a),record(id(2),id(1),{heal:false,hours:9}));await assertSucceeds(batch.commit());
 assert.equal((await getDoc(prev(a))).data().revision,id(1));
 const current=(await getDoc(head(a))).data();
 for(const [parent,values] of [[id(1),{heal:true,hours:10}],[id(2),{hours:10}],[id(2),{heal:false,hours:9}],[id(2),{heal:false,hours:10,queue:[]}]]){
   batch=writeBatch(a);batch.set(prev(a),current);batch.set(head(a),record(id(3),parent,values));await assertFails(batch.commit());
 }
 await assertSucceeds(setDoc(doc(a,'users/alice/records/main'),{payload:'{}',updatedAt:serverTimestamp()}));await assertFails(getDoc(doc(b,'users/alice/records/main')));await assertFails(setDoc(doc(a,'users/alice/afSettings/other'),record(id(4),null,{heal:true})));
 }finally{await env.cleanup();}
});
