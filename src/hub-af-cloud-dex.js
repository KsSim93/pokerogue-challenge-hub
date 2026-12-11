/* Explicit authenticated cloud archive controller; no automatic persistence. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCloudDex=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const FORMAT='pokerogue.hub.cloud-dex',VERSION=1,MAX_PAYLOAD=700000;
 const fail=code=>{throw Object.assign(Error(code),{code})};
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
 const rev=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
 const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.prototype.hasOwnProperty.call(x,v));
 const size=x=>{let n=0;for(const c of x){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;if(n>MAX_PAYLOAD)return n}return n};
 const equal=(a,b)=>a===null||b===null?a===b:a.format===b.format&&a.version===b.version&&a.catalogRevision===b.catalogRevision&&a.revision===b.revision&&a.payload===b.payload&&a.updatedAt.seconds===b.updatedAt.seconds&&a.updatedAt.nanoseconds===b.updatedAt.nanoseconds;
 const validSession=x=>!!x&&typeof x.projectId==='string'&&/^[a-z][a-z0-9-]{2,62}$/.test(x.projectId)&&typeof x.uid==='string'&&/^[^/\u0000-\u001f]{1,128}$/.test(x.uid)&&x.uid!=='.'&&x.uid!=='..'&&Number.isSafeInteger(x.epoch)&&x.epoch>=0;
 const same=(a,b)=>validSession(b)&&a.projectId===b.projectId&&a.uid===b.uid&&a.epoch===b.epoch;
 function create({session,transport,validate,catalogRevision,idFactory}){
   if(typeof session!=='function'||typeof validate!=='function'||typeof idFactory!=='function'||typeof transport?.read!=='function'||typeof transport?.transact!=='function'||!rev(catalogRevision))fail('UNAVAILABLE');
   let observed=null,staged=null,busy=false,generation=0;
   const reset=()=>{observed=null;staged=null;generation++};
   function begin(){if(busy)fail('BUSY');const s=session();if(!validSession(s))fail('AUTH_REQUIRED');const ctx={projectId:s.projectId,uid:s.uid,epoch:s.epoch,generation};busy=true;return ctx}
   function guard(c){if(c.generation!==generation||!same(c,session()))fail('SESSION_CHANGED')}
   function payload(raw){if(typeof raw!=='string'||!raw.length||raw.length>MAX_PAYLOAD||size(raw)>MAX_PAYLOAD)fail('PAYLOAD_SIZE');return validate(raw)}
   function decode(d){
     if(d===null)return null;
     if(!exact(d,['format','version','catalogRevision','revision','payload','updatedAt'])||d.format!==FORMAT||d.version!==VERSION||!rev(d.catalogRevision)||!uuid(d.revision)||!exact(d.updatedAt,['seconds','nanoseconds'])||!Number.isSafeInteger(d.updatedAt.seconds)||d.updatedAt.seconds<0||d.updatedAt.seconds>253402300799||!Number.isSafeInteger(d.updatedAt.nanoseconds)||d.updatedAt.nanoseconds<0||d.updatedAt.nanoseconds>=1000000000)fail('INVALID_REMOTE');
     if(d.catalogRevision!==catalogRevision)fail('CATALOG_REVISION');
     payload(d.payload);return JSON.parse(JSON.stringify(d));
   }
   function describe(d){if(d===null)return {exists:false};const p=JSON.parse(d.payload);return {exists:true,revision:d.revision,capturedAt:p.capturedAt,afVersion:p.source.afVersion,environmentId:p.source.environmentId,bytes:size(d.payload),updatedAt:{...d.updatedAt}}}
   function token(){const t=idFactory();if(!uuid(t))fail('UUID_REQUIRED');return t}
   async function observe(){
     const c=begin();observed=null;staged=null;
     try{const d=decode(await transport.read(c));guard(c);const t=token();observed={c,d,t};return {token:t,...describe(d)}}finally{busy=false}
   }
   function requireObservation(t){if(!observed||t!==observed.t)fail('OBSERVE_REQUIRED');guard(observed.c);return observed}
   function prepareUpload({observationToken,raw}={}){
     if(busy)fail('BUSY');staged=null;const o=requireObservation(observationToken);payload(raw);
     const p=JSON.parse(raw),t=token();if(t===o.t)fail('UUID_REQUIRED');
     staged={o,raw,t};return {token:t,remote:describe(o.d),candidate:{capturedAt:p.capturedAt,afVersion:p.source.afVersion,environmentId:p.source.environmentId,bytes:size(raw)}};
   }
   async function upload({token:t,confirm=false,sameGameAccount=false,replace=false}={}){
     if(busy)fail('BUSY');if(!confirm||!sameGameAccount)fail('CONFIRM_REQUIRED');
     const s=staged;if(!s||t!==s.t)fail('PREPARE_REQUIRED');const o=requireObservation(s.o.t);
     if(o.d!==null&&!replace)fail('REPLACE_REQUIRED');
     const c=begin();staged=null;observed=null;
     try{
       guard(c);payload(s.raw);const id=token();if(id===o.d?.revision)fail('UUID_REQUIRED');
       const next={format:FORMAT,version:VERSION,catalogRevision,revision:id,payload:s.raw};
       await transport.transact(c,remote=>{guard(c);const old=decode(remote);if(!equal(old,o.d))fail('REMOTE_CHANGED');guard(c);return {kind:'set',record:next}});
       guard(c);return {status:'UPLOADED',revision:id,requiresObserve:true};
     }finally{busy=false}
   }
   async function download({observationToken,confirm=false}={}){
     if(busy)fail('BUSY');if(!confirm)fail('CONFIRM_REQUIRED');const o=requireObservation(observationToken);
     if(o.d===null)fail('NO_REMOTE');const c=begin();staged=null;observed=null;
     try{const d=decode(await transport.read(c));guard(c);if(!equal(d,o.d))fail('REMOTE_CHANGED');return {status:'DOWNLOADED',payload:d.payload,metadata:describe(d)}}finally{busy=false}
   }
   async function remove({observationToken,confirm=false}={}){
     if(busy)fail('BUSY');if(!confirm)fail('CONFIRM_REQUIRED');const o=requireObservation(observationToken);
     if(o.d===null)fail('NO_REMOTE');const c=begin();staged=null;observed=null;
     try{await transport.transact(c,remote=>{guard(c);if(!equal(decode(remote),o.d))fail('REMOTE_CHANGED');guard(c);return {kind:'delete'}});guard(c);return {status:'DELETED',requiresObserve:true}}finally{busy=false}
   }
   return Object.freeze({observe,prepareUpload,upload,download,remove,invalidate:reset,state:()=>({busy,observed:!!observed,prepared:!!staged})});
 }
 return Object.freeze({FORMAT,VERSION,MAX_PAYLOAD,create});
});
