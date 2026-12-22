/* #39 Settings-only Firebase modular SDK client. No credentials or execution state.
 * Caller supplies the initialized SDK/auth and a fresh user-approved operation.
 * No automatic upload, default materialization, or offline write queue. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HubAfSettingsCloud=factory();})(globalThis,function(){
'use strict';
const format='pokerogue.hub.af-settings',uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const bool=x=>typeof x==='boolean',number=(lo,hi)=>(x)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi;
const fields=Object.freeze({interval:number(300,5000),hours:number(1,24),maxWave:x=>Number.isInteger(x)&&x>=1&&x<=199,heal:bool,revive:bool,autoSwitch:bool,collect:bool,protectRare:bool,rotate:bool,mystery:bool,natureMode:x=>['fit','major','all','off'].includes(x),biomeMode:x=>['balanced','survival','collection','training','random','first'].includes(x)});
const check=(v,c)=>{if(!v)throw Object.assign(Error(c),{code:c});};
const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
function values(x){
 check(obj(x)&&Object.keys(x).length>0&&Object.keys(x).every(k=>Object.hasOwn(fields,k)&&fields[k](x[k])),'VALUES');
 return Object.freeze({...x});
}
function decodeLocal(raw){
 check(typeof raw==='string'&&raw.length<=8192,'LOCAL');
 const x=JSON.parse(raw);check(obj(x)&&Object.keys(x).length===2&&x.schema===1&&Object.hasOwn(x,'values'),'LOCAL');return values(x.values);
}
function decodeRemote(x){
 check(obj(x)&&Object.keys(x).length===6&&x.format===format&&x.schema===1&&uuid(x.revision)&&(x.parentRevision===null||uuid(x.parentRevision)&&x.parentRevision!==x.revision)&&typeof x.updatedAt?.toMillis==='function','REMOTE');
 const at=x.updatedAt.toMillis();check(Number.isFinite(at)&&at>=0,'REMOTE');
 return Object.freeze({revision:x.revision,parentRevision:x.parentRevision,values:values(x.values),updatedAt:at});
}
// Sparse comparison: absence is not a false/default value.
function differences(local,remote){
 const l=local===null?null:values(local),r=remote===null?null:values(remote);
 return Object.freeze(Object.keys(fields).filter(k=>Object.hasOwn(l??{},k)||Object.hasOwn(r??{},k)).map(k=>{
  const a=Object.hasOwn(l??{},k),b=Object.hasOwn(r??{},k);
  return Object.freeze({key:k,local:a?l[k]:null,remote:b?r[k]:null,state:!a?'remote-only':!b?'local-only':l[k]===r[k]?'same':'different'});
 }));
}
// An explicitly selected AF export is a file observation, not an account/device proof.
 // Show absence distinctly from defaults; no baseline or write authorization is created.
 function compareAfExport(raw,{editor=null,remote=null,remoteObserved=remote!==null}={}){
  const af=decodeLocal(raw),e=editor===null?null:values(editor),r=remote===null?null:values(remote);
  check(typeof remoteObserved==='boolean'&&(remoteObserved||r===null),'OBSERVATION');
  const rows=Object.keys(fields).filter(k=>Object.hasOwn(af,k)||Object.hasOwn(e??{},k)||Object.hasOwn(r??{},k)).map(key=>{
   const at=o=>Object.hasOwn(o??{},key)?o[key]:null;
   const a=at(af),b=at(e),c=at(r);
   return Object.freeze({key,af:a,editor:b,remote:c,editorState:e===null?'unobserved':a===b?'same':a===null?'editor-only':b===null?'af-only':'different',remoteState:!remoteObserved?'unobserved':a===c?'same':a===null?'remote-only':c===null?'af-only':'different'});
  });
  return Object.freeze({source:'user-selected-file',verifiedAccount:false,authorized:false,rows:Object.freeze(rows)});
 }
 // Pure three-way planner. Caller must independently prove consent, device/account
// binding, common baseline, CAS and verified local backup. Never writes.
function reconcile({baseline=null,local=null,remote=null}={}){
 const l=local===null?null:values(local),r=remote===null?null:values(remote),b=baseline===null?null:values(baseline);
 const result=(state,upload={},restore={},conflicts=[])=>Object.freeze({state,upload:Object.freeze(upload),restore:Object.freeze(restore),conflicts:Object.freeze(conflicts),authorized:false});
 if(!l||!r)return result(b?'profile-missing':'bootstrap-required');
 if(!b)return result(same(l,r)?'aligned':'bootstrap-required');
 const upload={},restore={},conflicts=[];
 for(const k of Object.keys(fields)){
  const a=Object.hasOwn(l,k),c=Object.hasOwn(r,k),prior=Object.hasOwn(b,k);
  if(prior&&(!a||!c)){conflicts.push(k);continue;}
  if(a===c&&(!a||l[k]===r[k]))continue;
  const lc=a!==prior||(a&&l[k]!==b[k]),rc=c!==prior||(c&&r[k]!==b[k]);
  if(lc&&rc){conflicts.push(k);continue;}
  if(lc&&a)upload[k]=l[k];else if(rc&&c)restore[k]=r[k];else conflicts.push(k);
 }
 if(conflicts.length)return result('conflict',{}, {},conflicts);
 return result(Object.keys(upload).length||Object.keys(restore).length?'ready':'aligned',upload,restore);
}
// Historical common baseline, not an execution or write grant. A trusted
// caller must supply freshly observed AF settings and server profile, not
// editor/default values. Storage is scoped by project, Google UID and AF device.
function baselineStore({storage,readContext,now=Date.now}={}){
 check(typeof storage?.getItem==='function'&&typeof storage?.setItem==='function'&&typeof readContext==='function'&&typeof now==='function','BASELINE_CONFIG');
 const scope=()=>{
  const c=readContext();check(c?.verified===true&&typeof c.projectId==='string'&&/^[a-z0-9-]{1,128}$/.test(c.projectId)&&typeof c.uid==='string'&&c.uid.length>0&&c.uid.length<=128&&!c.uid.includes('/')&&uuid(c.deviceId)&&uuid(c.sessionId)&&Number.isSafeInteger(c.epoch)&&c.epoch>=0,'BASELINE_CONTEXT');
  return Object.freeze({projectId:c.projectId,uid:c.uid,deviceId:c.deviceId,sessionId:c.sessionId,epoch:c.epoch});
 };
 const key=c=>'pokerogue.hub.af-settings.baseline.v1:'+JSON.stringify([c.projectId,c.uid,c.deviceId]);
 const guard=c=>check(same(c,scope()),'BASELINE_CONTEXT_CHANGED');
 const time=()=>{const t=now();check(Number.isSafeInteger(t)&&t>=0,'BASELINE_TIME');return t;};
 const parse=(raw,t)=>{
  check(typeof raw==='string'&&raw.length<=8192,'BASELINE');
  const x=JSON.parse(raw);check(obj(x)&&Object.keys(x).length===4&&x.schema===1&&uuid(x.revision)&&Number.isSafeInteger(x.verifiedAt)&&x.verifiedAt>=0&&x.verifiedAt<=t,'BASELINE');
  return Object.freeze({schema:1,revision:x.revision,verifiedAt:x.verifiedAt,values:values(x.values)});
 };
 function read(){
  const c=scope(),raw=storage.getItem(key(c));guard(c);
  const baseline=raw===null?null:parse(raw,time());
  return Object.freeze({context:c,expected:raw,baseline});
 }
 // The plan remains read-only. Existing history is not permission to sync.
 function plan({observation,local,remote}={}){
  const c=scope();check(observation&&same(observation.context,c)&&storage.getItem(key(c))===observation.expected,'BASELINE_CONFLICT');
  const b=observation.expected===null?null:parse(observation.expected,time());
  guard(c);
  if(remote!==null){check(uuid(remote?.revision),'REMOTE');const r=values(remote.values);check(!b||b.revision!==remote.revision||same(b.values,r),'BASELINE_REVISION');}
  return Object.freeze({baselineRevision:b?.revision??null,remoteRevision:remote?.revision??null,plan:reconcile({baseline:b?.values??null,local,remote:remote?.values??null}),authorized:false});
 }
 // Only explicit confirmation of equality advances the common baseline.
 // No cloud/AF writes. LocalStorage is not an atomic cross-tab CAS: readback
 // protects evidence only; future write operations still need independent CAS.
 function remember({observation,local,remote,confirmed=false}={}){
  check(confirmed===true&&observation&&uuid(remote?.revision),'BASELINE_CONFIRM');
  const c=scope(),t=time();check(same(observation.context,c)&&storage.getItem(key(c))===observation.expected,'BASELINE_CONFLICT');
  const l=values(local),r=values(remote.values);check(same(l,r),'BASELINE_NOT_ALIGNED');
  const old=observation.expected===null?null:parse(observation.expected,t);
  check(!old||old.revision!==remote.revision||same(old.values,r),'BASELINE_REVISION');
  if(old?.revision===remote.revision&&same(old.values,r)){guard(c);return old;}
  const next=JSON.stringify({schema:1,revision:remote.revision,verifiedAt:t,values:r});
  guard(c);check(storage.getItem(key(c))===observation.expected,'BASELINE_CONFLICT');
  storage.setItem(key(c),next);check(storage.getItem(key(c))===next,'BASELINE_WRITE_UNCERTAIN');guard(c);
  return parse(next,t);
 }
 return Object.freeze({read,plan,remember});
}
function create({db,auth,sdk,session=null,idFactory=()=>crypto.randomUUID()}={}){
 check(db&&auth&&['doc','getDocFromServer','runTransaction','serverTimestamp'].every(k=>typeof sdk?.[k]==='function')&&typeof idFactory==='function','CONFIG');
 check(session===null||typeof session==='function','CONFIG');
 // Real SDK instances require a project/epoch/session guard; pure legacy mocks can omit it.
 check(!db.app?.options?.projectId||typeof session==='function','SESSION_REQUIRED');
 let busy=false;
 const uid=()=>{const u=auth.currentUser?.uid;check(typeof u==='string'&&u.length>0&&u.length<=128&&!u.includes('/'),'AUTH');return u;};
 const context=()=>{const u=uid();if(!session)return {uid:u,epoch:null,projectId:null};const x=session();check(x?.uid===u&&Number.isSafeInteger(x.epoch)&&x.epoch>=0&&typeof x.projectId==='string'&&x.projectId===db.app?.options?.projectId,'SESSION_CHANGED');return {uid:u,epoch:x.epoch,projectId:x.projectId};};
 const guard=c=>{check(uid()===c.uid,'ACCOUNT_CHANGED');check(same(c,context()),'SESSION_CHANGED');};
 const ref=c=>{guard(c);return sdk.doc(db,'users',c.uid,'afSettings','profile');};
 const previousRef=c=>{guard(c);return sdk.doc(db,'users',c.uid,'afSettings','previous');};
 async function readProfile(c,r){
   guard(c);const snap=await sdk.getDocFromServer(r);guard(c);
   check(snap.metadata?.fromCache===false&&snap.metadata?.hasPendingWrites===false,'OFFLINE');
   return snap.exists()?decodeRemote(snap.data()):null;
 }
 async function read(){const c=context();return readProfile(c,ref(c));}
 // One historical server snapshot, never an execution or write grant.
 // Re-read the head so a concurrent revision change cannot produce a mismatched pair.
 async function readPrevious({expectedRevision}={}){
   check(uuid(expectedRevision),'REVISION');
   const c=context(),head=await readProfile(c,ref(c));
   check(head?.revision===expectedRevision,'CONFLICT');
   const old=await readProfile(c,previousRef(c)),again=await readProfile(c,ref(c));
   check(again?.revision===head.revision&&again.parentRevision===head.parentRevision&&again.updatedAt===head.updatedAt&&same(again.values,head.values),'CONFLICT');
   if(!head.parentRevision){check(old===null,'HISTORY_MISMATCH');return null;}
   // Profiles written before history support may have no previous snapshot.
   if(!old)return null;
   check(old.revision===head.parentRevision&&old.updatedAt<=head.updatedAt,'HISTORY_MISMATCH');
   return Object.freeze({profile:old,headRevision:head.revision,historical:true,authorized:false});
 }
 // A caller must present the actual observed revision and explicitly selected
 // sparse fields. A missing local profile cannot trigger an upload.
 async function save({expectedRevision,selected,confirmed=false}={}){
   check(confirmed===true&&!busy&&(expectedRevision===null||uuid(expectedRevision)),'CONFIRM');
   const patch=values(selected),c=context(),r=ref(c),revision=idFactory();
   check(uuid(revision)&&revision!==expectedRevision,'REVISION');busy=true;
   try{
     const result=await sdk.runTransaction(db,async tx=>{
       guard(c);const snap=await tx.get(r);guard(c);
       check(snap.metadata?.fromCache===false&&snap.metadata?.hasPendingWrites===false,'OFFLINE');
       const old=snap.exists()?decodeRemote(snap.data()):null;
       check((old?.revision??null)===expectedRevision,'CONFLICT');
       const merged={...old?.values,...patch};values(merged);
       if(old&&same(old.values,merged))return {state:'unchanged',revision:old.revision};
       if(old)tx.set(previousRef(c),snap.data());
       guard(c);tx.set(r,{format,schema:1,revision,parentRevision:expectedRevision,values:merged,updatedAt:sdk.serverTimestamp()});guard(c);
       return {state:'written',revision};
     });
     guard(c);
     const actual=await readProfile(c,r);
     guard(c);
     check(actual?.revision===result.revision&&Object.keys(patch).every(k=>actual.values[k]===patch[k]),'WRITE_UNCERTAIN');
     return Object.freeze({state:result.state,profile:actual});
   }finally{busy=false;}
 }
 return Object.freeze({read,save,readPrevious});
}
return Object.freeze({create,decodeLocal,decodeRemote,values,differences,compareAfExport,reconcile,baselineStore});
});
