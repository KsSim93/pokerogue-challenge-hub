/* HUB v1.2.1 isolated draft.2 bridge core; not wired to deployed pages. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfDexBridge=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
'use strict';
const PROTOCOL='pokerogue.af.dex.bridge',VERSION=1,MAX_PAYLOAD=2097152,MAX_ENVELOPE=3145728,MAX_RECEIPTS=256;
const EVENTS=Object.freeze(Object.fromEntries(['hello','ready','request','ack'].map(k=>[k,'pokerogue-hub:af-dex:'+k+':v1'])));
const KEYS=Object.freeze({lease:'af.dex.hub.v1.lease',pending:'af.dex.hub.v1.pending',ack:'af.dex.hub.v1.ack'});
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const allowed=u=>typeof u==='string'&&/^https:\/\/kssim93\.github\.io\/pokerogue-challenge-hub\/preview\/v1\.2\/draft2\.html(?:[?#][^\r\n]*)?$/.test(u);
const within=(s,max)=>{if(typeof s!=='string'||s.length>max)return false;let n=0;for(const ch of s){const c=ch.codePointAt(0);n+=c<128?1:c<2048?2:c<65536?3:4;if(n>max)return false;}return true;};
const fields=['protocol','version','receiverId','requestId','snapshotId','senderSessionId','sequence','payload'];
function decode(raw){if(!within(raw,MAX_ENVELOPE))return null;try{const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==fields.length||!fields.every(k=>Object.prototype.hasOwnProperty.call(x,k))||x.protocol!==PROTOCOL||x.version!==VERSION||![x.receiverId,x.requestId,x.snapshotId,x.senderSessionId].every(uuid)||!Number.isSafeInteger(x.sequence)||x.sequence<1||!within(x.payload,MAX_PAYLOAD))return null;return x;}catch{return null;}}
 // apply must be synchronous and atomic; UI adapter must preserve previous preview on throw.
function create({parse,inspect,apply,idFactory,now=()=>Date.now()}){
let receiverId=null,previousReceiver=null,lock=null,last=null,ids=new Set(),count=0,busy=false,epoch=0;
const ready=()=>({protocol:PROTOCOL,version:VERSION,receiverId,enabled:receiverId!==null,mode:'preview-only'});
function disarm(){epoch++;receiverId=null;lock=null;last=null;ids.clear();count=0;return ready();}
function arm(){disarm();const id=idFactory();if(!uuid(id)||id===previousReceiver)throw Error('receiver UUID unavailable');receiverId=previousReceiver=id;return ready();}
const ack=(x,status)=>({protocol:PROTOCOL,version:VERSION,receiverId:x.receiverId,requestId:x.requestId,snapshotId:x.snapshotId,senderSessionId:x.senderSessionId,sequence:x.sequence,status,cloudCommitted:false});
const state=()=>({enabled:receiverId!==null,count,lastReceivedAt:last?.receivedAt??null,capturedAt:last?.capturedAt??null,afVersion:last?.afVersion??null});
function receive(raw){
const x=decode(raw);if(!x)return null;
if(!receiverId||x.receiverId!==receiverId)return ack(x,'NOT_ARMED');
if(busy)return ack(x,'APPLY_FAILED');
if(lock&&x.senderSessionId!==lock.sessionId)return ack(x,'SESSION_MISMATCH');
if(last&&x.sequence===last.sequence)return ack(x,x.snapshotId===last.snapshotId&&x.requestId===last.requestId&&x.payload===last.payload?'DUPLICATE_PREVIEW':'CONFLICT');
if(last&&x.sequence<last.sequence)return ack(x,'STALE');
if(ids.has(x.snapshotId)||ids.has(x.requestId)||x.snapshotId===x.requestId)return ack(x,'CONFLICT');
if(count>=MAX_RECEIPTS)return ack(x,'REARM_REQUIRED');
let p,r,t,receivedAt;
try{
p=parse(x.payload);
if(p.schema!=='pokerogue.af.dex'||p.schemaVersion!==1||p.contractRevision!=='draft.2'||p.account?.identityStatus!=='unverified'||p.account.bindingId!==null||p.account.bindingGeneration!==null||p.baseRevision!==null||p.coverage?.mode!=='partial')return ack(x,'VALIDATION_FAILED');
const s=p.source;
if(!uuid(s?.deviceId)||!uuid(s.sessionId)||typeof s.environmentId!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(s.environmentId)||p.snapshotId!==x.snapshotId||s.sessionId!==x.senderSessionId||s.sequence!==x.sequence)return ack(x,'VALIDATION_FAILED');
if(lock&&(s.deviceId!==lock.deviceId||s.environmentId!==lock.environmentId))return ack(x,'SESSION_MISMATCH');
t=Date.parse(p.capturedAt);const n=now();if(!Number.isFinite(t)||!Number.isFinite(n)||t>n+300000||(last&&t<last.capturedMs))return ack(x,'STALE');receivedAt=new Date(n).toISOString();
r=inspect(p);if(!Array.isArray(r?.warnings)||!r.starterStats||!r.dexStats)return ack(x,'VALIDATION_FAILED');
// Unknown game revision is inherent to the agreed unverified snapshot; preserve its warning in the UI.
const blocking=r.warnings.some(w=>!(w.scope==='snapshot'&&w.speciesId===null&&w.code==='GAME_REVISION_UNKNOWN'&&p.source.gameRevision===null));
if(blocking||r.starterStats.mapped!==r.starterStats.observed||r.dexStats.mapped!==r.dexStats.observed)return ack(x,'VALIDATION_WARNING');
}catch{return ack(x,'VALIDATION_FAILED');}
const before=epoch,binding={sessionId:p.source.sessionId,deviceId:p.source.deviceId,environmentId:p.source.environmentId},receipt={sequence:x.sequence,snapshotId:x.snapshotId,requestId:x.requestId,payload:x.payload,capturedMs:t,capturedAt:p.capturedAt,receivedAt,afVersion:p.source.afVersion};
busy=true;try{apply(r,p);}catch{return ack(x,'APPLY_FAILED');}finally{busy=false;}
if(epoch!==before||receiverId!==x.receiverId)return ack(x,'NOT_ARMED');
lock=binding;last=receipt;ids.add(x.snapshotId);ids.add(x.requestId);count++;return ack(x,'PREVIEW_APPLIED');
}
return Object.freeze({arm,disarm,ready,state,receive});
}
return Object.freeze({PROTOCOL,VERSION,EVENTS,KEYS,MAX_PAYLOAD,MAX_ENVELOPE,MAX_RECEIPTS,allowed,decode,create});
});
