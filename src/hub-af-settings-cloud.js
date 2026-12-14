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
 const x=JSON.parse(raw);check(obj(x)&&x.schema===1,'LOCAL');return values(x.values);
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
function create({db,auth,sdk,idFactory=()=>crypto.randomUUID()}={}){
 check(db&&auth&&['doc','getDocFromServer','runTransaction','serverTimestamp'].every(k=>typeof sdk?.[k]==='function')&&typeof idFactory==='function','CONFIG');
 let busy=false;
 const uid=()=>{const u=auth.currentUser?.uid;check(typeof u==='string'&&u.length>0&&u.length<=128&&!u.includes('/'),'AUTH');return u;};
 const assertUser=u=>check(uid()===u,'ACCOUNT_CHANGED');
 const ref=u=>sdk.doc(db,'users',u,'afSettings','profile');
 async function read(){
   const u=uid(),snap=await sdk.getDocFromServer(ref(u));assertUser(u);
   check(!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites,'OFFLINE');
   return snap.exists()?decodeRemote(snap.data()):null;
 }
 // A caller must present the actual observed revision and explicitly selected
 // sparse fields. A missing local profile cannot trigger an upload.
 async function save({expectedRevision,selected,confirmed=false}={}){
   check(confirmed===true&&!busy&&(expectedRevision===null||uuid(expectedRevision)),'CONFIRM');
   const patch=values(selected),u=uid(),r=ref(u),revision=idFactory();
   check(uuid(revision)&&revision!==expectedRevision,'REVISION');busy=true;
   try{
     const result=await sdk.runTransaction(db,async tx=>{
       assertUser(u);const snap=await tx.get(r);assertUser(u);
       const old=snap.exists()?decodeRemote(snap.data()):null;
       check((old?.revision??null)===expectedRevision,'CONFLICT');
       const merged={...old?.values,...patch};values(merged);
       if(old&&same(old.values,merged))return {state:'unchanged',revision:old.revision};
       tx.set(r,{format,schema:1,revision,parentRevision:expectedRevision,values:merged,updatedAt:sdk.serverTimestamp()});
       return {state:'written',revision};
     });
     assertUser(u);
     const actual=await read();
     assertUser(u);
     check(actual?.revision===result.revision&&Object.keys(patch).every(k=>actual.values[k]===patch[k]),'WRITE_UNCERTAIN');
     return Object.freeze({state:result.state,profile:actual});
   }finally{busy=false;}
 }
 return Object.freeze({read,save});
}
return Object.freeze({create,decodeLocal,decodeRemote,values,differences,reconcile});
});
