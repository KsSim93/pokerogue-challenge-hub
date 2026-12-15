'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cloud=require('../src/hub-af-settings-cloud.js');
test('sparse local settings, explicit false and strict allowlist',()=>{
 assert.deepEqual(cloud.decodeLocal('{"schema":1,"values":{"heal":false,"interval":1200}}'),{heal:false,interval:1200});
 for(const raw of [null,'{"schema":1,"values":{}}','{"schema":1,"values":{"running":true}}','{"schema":1,"values":{"heal":0}}','{"schema":2,"values":{"heal":true}}'])assert.throws(()=>cloud.decodeLocal(raw));
});
test('no silent upload and no offline fallback',async()=>{
 let calls=0;const sdk={doc:()=>({}),getDocFromServer:async()=>{throw Error('offline')},runTransaction:async()=>{calls++;},serverTimestamp:()=>({})};
 const c=cloud.create({db:{},auth:{currentUser:{uid:'alice'}},sdk,idFactory:()=> '00000000-0000-4000-8000-000000000001'});
 await assert.rejects(c.save({expectedRevision:null,selected:{heal:false}}),/CONFIRM/);
 await assert.rejects(c.save({expectedRevision:null,selected:{},confirmed:true}),/VALUES/);
 await assert.rejects(c.read(),/offline/);assert.equal(calls,0);
});

test('sparse settings diff and first connection never manufacture defaults or authorize writes',()=>{
 assert.deepEqual(cloud.differences({heal:false},{revive:true}),[{key:'heal',local:false,remote:null,state:'local-only'},{key:'revive',local:null,remote:true,state:'remote-only'}]);
 for(const x of [{local:{heal:false},remote:null},{local:null,remote:{heal:false}},{local:{heal:false},remote:{heal:true}}]){const p=cloud.reconcile(x);assert.equal(p.state,'bootstrap-required');assert.deepEqual(p.upload,{});assert.deepEqual(p.restore,{});assert.equal(p.authorized,false);}
 assert.equal(cloud.reconcile({local:{heal:false},remote:{heal:false}}).state,'aligned');
});
test('known common baseline: non-overlapping edits produce sparse plan only',()=>{
 const p=cloud.reconcile({baseline:{heal:true,revive:true},local:{heal:false,revive:true,interval:1200},remote:{heal:true,revive:false,natureMode:'off'}});
 assert.equal(p.state,'ready');assert.deepEqual(p.upload,{interval:1200,heal:false});assert.deepEqual(p.restore,{revive:false,natureMode:'off'});assert.equal(p.authorized,false);
 assert.equal(cloud.reconcile({baseline:{heal:true},local:{heal:false},remote:{heal:false}}).state,'aligned');
});
test('overlapping change, deleted field, missing profile, or unknown setting fail closed',()=>{
 for(const p of [cloud.reconcile({baseline:{interval:1000,heal:true},local:{interval:1200,heal:false},remote:{interval:1600,heal:true}}),cloud.reconcile({baseline:{heal:true,revive:true},local:{heal:false},remote:{heal:true,revive:true}})]){assert.equal(p.state,'conflict');assert.deepEqual(p.upload,{});assert.deepEqual(p.restore,{});}
 assert.equal(cloud.reconcile({baseline:{heal:true},local:{heal:true},remote:null}).state,'profile-missing');
 assert.throws(()=>cloud.reconcile({local:{running:true},remote:{heal:false}}),/VALUES/);
});

function baselineFixture(){
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 let t=10000,context={verified:true,projectId:'hub-demo',uid:'alice',deviceId:id(1),sessionId:id(2),epoch:1};
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},readContext=()=>context;
 const store=cloud.baselineStore({storage,readContext,now:()=>t});
 return {id,m,storage,store,readContext,change:p=>{context={...context,...p};},advance:n=>{t+=n;}};
}
test('baseline requires explicit verified equal sparse settings and never grants writes',()=>{
 const f=baselineFixture(),o=f.store.read(),remote={revision:f.id(3),values:{heal:false,interval:1200}};
 assert.equal(o.baseline,null);
 assert.throws(()=>f.store.remember({observation:o,local:remote.values,remote}),/BASELINE_CONFIRM/);
 assert.throws(()=>f.store.remember({observation:o,local:{heal:false},remote,confirmed:true}),/BASELINE_NOT_ALIGNED/);
 const saved=f.store.remember({observation:o,local:{interval:1200,heal:false},remote,confirmed:true});
 assert.equal(saved.revision,remote.revision);assert.deepEqual(saved.values,remote.values);
 const plan=f.store.plan({observation:f.store.read(),local:{heal:true,interval:1200},remote:{revision:f.id(4),values:{heal:false,interval:1500}}});
 assert.equal(plan.authorized,false);assert.equal(plan.baselineRevision,remote.revision);assert.deepEqual(plan.plan.upload,{heal:true});assert.deepEqual(plan.plan.restore,{interval:1500});
 assert.throws(()=>f.store.remember({observation:o,local:remote.values,remote,confirmed:true}),/BASELINE_CONFLICT/);
});
test('baseline is scoped to project account device; new session can read history but cannot reuse old observation',()=>{
 const f=baselineFixture(),remote={revision:f.id(3),values:{heal:false}};
 const original=f.store.read();f.store.remember({observation:original,local:remote.values,remote,confirmed:true});
 const old=f.store.read();
 for(const change of [{uid:'bob'},{uid:'alice',deviceId:f.id(9)},{deviceId:f.id(1),projectId:'other'}]){
  f.change(change);assert.equal(f.store.read().baseline,null);
 }
 f.change({projectId:'hub-demo',sessionId:f.id(8),epoch:2});assert.equal(f.store.read().baseline.revision,remote.revision);
 assert.throws(()=>f.store.plan({observation:old,local:remote.values,remote}),/BASELINE_CONFLICT/);
 f.change({verified:false});assert.throws(()=>f.store.read(),/BASELINE_CONTEXT/);
});
test('baseline conflicts and write uncertainty preserve fail-closed behavior',()=>{
 const f=baselineFixture(),remote={revision:f.id(3),values:{heal:false,interval:1200}};
 f.store.remember({observation:f.store.read(),local:remote.values,remote,confirmed:true});
 const old=f.store.read();
 assert.throws(()=>f.store.remember({observation:old,local:{heal:true},remote:{revision:remote.revision,values:{heal:true}},confirmed:true}),/BASELINE_REVISION/);
 assert.throws(()=>f.store.plan({observation:old,local:{heal:true},remote:{revision:remote.revision,values:{heal:true}}}),/BASELINE_REVISION/);
 const plan=f.store.plan({observation:old,local:{heal:false,interval:1300},remote:{revision:f.id(4),values:{heal:true,interval:1400}}});
 assert.equal(plan.plan.state,'conflict');assert.deepEqual(plan.plan.upload,{});assert.deepEqual(plan.plan.restore,{});
 const broken=cloud.baselineStore({storage:{getItem:f.storage.getItem,setItem:()=>{}},readContext:f.readContext,now:()=>10000});
 assert.throws(()=>broken.remember({observation:broken.read(),local:{heal:true},remote:{revision:f.id(4),values:{heal:true}},confirmed:true}),/BASELINE_WRITE_UNCERTAIN/);
 for(const k of f.m.keys())f.m.set(k,'{"schema":1}');
 assert.throws(()=>f.store.read(),/BASELINE/);
});

test('previous snapshot is read-only, bound to the observed head and server metadata',async()=>{
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),profile=(revision,parentRevision,at,heal)=>({format:'pokerogue.hub.af-settings',schema:1,revision,parentRevision,values:{heal},updatedAt:{toMillis:()=>at}});
 const head=profile(id(2),id(1),2000,true),old=profile(id(1),null,1000,false);
 let rows={profile:head,previous:old},reads=0,calls=0,metadata={fromCache:false,hasPendingWrites:false},change=false;
 const auth={currentUser:{uid:'alice'}},sdk={doc:(_db,...p)=>p.at(-1),getDocFromServer:async k=>{reads++;const v=rows[k];if(change&&reads%3===0)return {metadata,exists:()=>true,data:()=>profile(id(3),id(2),3000,true)};return {metadata,exists:()=>!!v,data:()=>v};},runTransaction:()=>{calls++;throw Error('unexpected')},serverTimestamp:()=>({})};
 const c=cloud.create({db:{},auth,sdk});
 const got=await c.readPrevious({expectedRevision:id(2)});assert.equal(got.profile.revision,id(1));assert.deepEqual(got.profile.values,{heal:false});assert.equal(got.authorized,false);assert.ok(Object.isFrozen(got));
 rows.previous=profile(id(3),null,1000,false);await assert.rejects(c.readPrevious({expectedRevision:id(2)}),/HISTORY_MISMATCH/);
 rows.previous=old;reads=0;change=true;await assert.rejects(c.readPrevious({expectedRevision:id(2)}),/CONFLICT/);change=false;
 metadata={fromCache:true,hasPendingWrites:false};await assert.rejects(c.readPrevious({expectedRevision:id(2)}),/OFFLINE/);
 metadata={fromCache:false,hasPendingWrites:false};rows.previous=null;assert.equal(await c.readPrevious({expectedRevision:id(2)}),null);
 assert.equal(calls,0);
});

test('AF export comparison is sparse read-only and not verified authority',()=>{
 const raw='{"schema":1,"values":{"heal":false,"interval":1200}}',editor={heal:true,revive:false},remote={heal:false,interval:1000,biomeMode:'balanced'};
 const p=cloud.compareAfExport(raw,{editor,remote});assert.equal(p.source,'user-selected-file');assert.equal(p.verifiedAccount,false);assert.equal(p.authorized,false);
 assert.deepEqual(p.rows.find(x=>x.key==='heal'),{key:'heal',af:false,editor:true,remote:false,editorState:'different',remoteState:'same'});
 assert.deepEqual(p.rows.find(x=>x.key==='revive'),{key:'revive',af:null,editor:false,remote:null,editorState:'editor-only',remoteState:'same'});
 assert.equal(p.rows.find(x=>x.key==='biomeMode').remoteState,'remote-only');assert.equal(cloud.compareAfExport(raw).rows[0].remoteState,'unobserved');
 assert.deepEqual(editor,{heal:true,revive:false});assert.ok(Object.isFrozen(p.rows));assert.ok(Object.isFrozen(p.rows[0]));
 for(const raw of ['{"schema":1,"values":{"heal":false},"token":"x"}','{"schema":1,"values":{"running":true}}','{"schema":1,"values":{}}'])assert.throws(()=>cloud.compareAfExport(raw));
});

test('confirmed empty remote is distinct from unobserved remote',()=>{
 const raw='{"schema":1,"values":{"heal":false}}';
 const missing=cloud.compareAfExport(raw,{remote:null,remoteObserved:true});assert.equal(missing.rows[0].remote,null);assert.equal(missing.rows[0].remoteState,'af-only');
 assert.equal(cloud.compareAfExport(raw,{remote:null,remoteObserved:false}).rows[0].remoteState,'unobserved');
 assert.throws(()=>cloud.compareAfExport(raw,{remote:{heal:false},remoteObserved:false}),/OBSERVATION/);
});
