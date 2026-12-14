/* AF read-only monitoring transport candidate. No execution/queue command API.
 * Separate explicit consent and Firebase auth; never supply game credentials.
 * No offline write queue. Only fixed typed observations, not raw game objects. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HubAfMonitor=factory();})(globalThis,function(){
'use strict';
const format='pokerogue.hub.af-monitor',ttl=90000,maxAge=60000,goalKeys=['ability0','ability1','hidden','passive','cost','nature','candy'];
const fields=['state','wave','speciesId','goals','candyHave','candyNeed','candyDelta','voucherDelta','queueRemaining','queueCompleted','lastCompletedSpeciesId','error'];
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const nat=(x,hi)=>Number.isSafeInteger(x)&&x>=0&&x<=hi;
const opt=(x,hi)=>x===null||nat(x,hi);
const delta=x=>x===null||Number.isSafeInteger(x)&&Math.abs(x)<=100000000;
const states=['idle','running','stopped','restarting','error'],errors=['none','engine','safety','connection','unknown'];
function observation(x){
 check(exact(x,fields)&&states.includes(x.state)&&opt(x.wave,200)&&opt(x.speciesId,100000)&&exact(x.goals,goalKeys)&&goalKeys.every(k=>nat(x.goals[k],3))&&opt(x.candyHave,100000000)&&opt(x.candyNeed,100000000)&&delta(x.candyDelta)&&delta(x.voucherDelta)&&opt(x.queueRemaining,50)&&opt(x.queueCompleted,100000000)&&opt(x.lastCompletedSpeciesId,100000)&&errors.includes(x.error),'OBSERVATION');
 return Object.freeze({...x,goals:Object.freeze({...x.goals})});
}
function decode(x){
 check(exact(x,['format','version','publisher','sequence','observedAt','updatedAt',...fields])&&x.format===format&&x.version===1&&uuid(x.publisher)&&nat(x.sequence,2147483647)&&x.sequence>0&&typeof x.observedAt?.toMillis==='function'&&typeof x.updatedAt?.toMillis==='function','DOCUMENT');
 const observedAt=x.observedAt.toMillis(),updatedAt=x.updatedAt.toMillis();
 check(nat(observedAt,Number.MAX_SAFE_INTEGER)&&nat(updatedAt,Number.MAX_SAFE_INTEGER)&&observedAt>=updatedAt-maxAge&&observedAt<=updatedAt+5000,'TIMESTAMP');
 return Object.freeze({publisher:x.publisher,sequence:x.sequence,observedAt,updatedAt,sample:observation(Object.fromEntries(fields.map(k=>[k,x[k]])))});
}
function freshness(data,now=Date.now()){
 if(!data)return 'missing';
 if(!nat(now,Number.MAX_SAFE_INTEGER)||now+5000<data.updatedAt||now+5000<data.observedAt)return 'clock-unknown';
 return now-data.updatedAt>=ttl||now-data.observedAt>=ttl?'stale':'recent';
}
function create({db,auth,sdk,role,enabled=false,consent=()=>false,now=Date.now,idFactory=()=>crypto.randomUUID()}={}){
 check(db&&auth&&['reader','publisher'].includes(role)&&typeof consent==='function'&&typeof now==='function'&&typeof sdk?.doc==='function'&&typeof sdk?.getDocFromServer==='function','CONFIG');
 if(role==='publisher')check(typeof sdk.runTransaction==='function'&&typeof sdk.serverTimestamp==='function'&&typeof sdk.Timestamp?.fromMillis==='function','CONFIG');
 const uid=()=>{const u=auth.currentUser?.uid;check(typeof u==='string'&&u.length>0&&u.length<=128&&!u.includes('/'),'AUTH');return u;};
 check(enabled===true,'DISABLED');const owner=uid(),ref=sdk.doc(db,'users',owner,'afMonitor','latest');
 let closed=false,busy=false,seq=0,lastObserved=-1;
 const publisher=role==='publisher'?idFactory():null;if(role==='publisher')check(uuid(publisher),'PUBLISHER');
 function guard(){check(!closed&&uid()===owner&&consent(owner,role)===true,'CONSENT_OR_ACCOUNT');}
 async function read(){
  guard();const snap=await sdk.getDocFromServer(ref);guard();check(!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites,'OFFLINE');
  const data=snap.exists()?decode(snap.data()):null;return Object.freeze({data,status:freshness(data,now())});
 }
 async function publish(sample,observedAt){
  guard();check(role==='publisher'&&!busy,'ROLE_OR_BUSY');
  const clean=observation(sample),t=now();check(nat(t,Number.MAX_SAFE_INTEGER)&&nat(observedAt,Number.MAX_SAFE_INTEGER)&&observedAt>=t-maxAge&&observedAt<=t+5000&&observedAt>=lastObserved&&seq<2147483647,'STALE_SAMPLE');
  const sequence=seq+1;busy=true;
  try{
   await sdk.runTransaction(db,async tx=>{
    guard();const snap=await tx.get(ref);guard();
    const old=snap.exists()?decode(snap.data()):null;
    check(!old||(old.publisher===publisher?sequence>old.sequence&&observedAt>=old.observedAt:now()-old.updatedAt>=ttl),'PUBLISHER_BUSY_OR_REPLAY');
    check(now()-observedAt<=maxAge,'STALE_SAMPLE');
    tx.set(ref,{format,version:1,publisher,sequence,...clean,observedAt:sdk.Timestamp.fromMillis(observedAt),updatedAt:sdk.serverTimestamp()});
   });seq=sequence;lastObserved=observedAt;guard();return true;
  }finally{busy=false;}
 }
 // Deletion is explicit and scoped to this publisher. If offline, last sample expires.
 async function revoke(){
  check(role==='publisher'&&!busy,'ROLE_OR_BUSY');guard();closed=true;busy=true;
  try{await sdk.runTransaction(db,async tx=>{check(uid()===owner,'ACCOUNT_CHANGED');const snap=await tx.get(ref);check(uid()===owner,'ACCOUNT_CHANGED');if(snap.exists()&&decode(snap.data()).publisher===publisher)tx.delete(ref);});}
  finally{busy=false;}
 }
 return Object.freeze(role==='reader'?{read,close:()=>{closed=true;}}:{publish,revoke,close:()=>{closed=true;}});
}
return Object.freeze({create,observation,decode,freshness,goalKeys,ttl});
});
