/* Preview transport only: no credentials, persistence, network or cloud access. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfBridge=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const EVENTS=Object.freeze({hello:'pokerogue-hub:af-preview:hello:v1',ready:'pokerogue-hub:af-preview:ready:v1',request:'pokerogue-hub:af-preview:request:v1',ack:'pokerogue-hub:af-preview:ack:v1'});
  const PROTOCOL='pokerogue.af.preview.bridge',MAX=3*1024*1024,MAX_PAYLOAD=2*1024*1024;
  const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
  const allowed=url=>['https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/','https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/index.html'].includes(url);
  const exact=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(o,k));
  function decode(raw){
    if(typeof raw!=='string'||raw.length>MAX||new TextEncoder().encode(raw).length>MAX)return null;
    try{const x=JSON.parse(raw);if(!exact(x,['protocol','version','receiverId','requestId','snapshotId','senderSessionId','sequence','payload'])||x.protocol!==PROTOCOL||x.version!==1||![x.receiverId,x.requestId,x.snapshotId,x.senderSessionId].every(uuid)||!Number.isSafeInteger(x.sequence)||x.sequence<1||typeof x.payload!=='string'||x.payload.length>MAX_PAYLOAD||new TextEncoder().encode(x.payload).length>MAX_PAYLOAD)return null;return x}catch{return null}
  }
  function create({parse,apply,idFactory,now=()=>Date.now()}){
    let receiverId=null,sender=null,last=null,ids=new Set(),count=0;
    const disarm=()=>{receiverId=null;sender=null;last=null;ids.clear();count=0};
    const arm=()=>{disarm();const id=idFactory();if(!uuid(id))throw Error('receiver UUID unavailable');receiverId=id;return ready()};
    const ready=()=>({protocol:PROTOCOL,version:1,receiverId,enabled:receiverId!==null,mode:'preview-only'});
    const ack=(x,status)=>({protocol:PROTOCOL,version:1,receiverId:x.receiverId,requestId:x.requestId,snapshotId:x.snapshotId,senderSessionId:x.senderSessionId,sequence:x.sequence,status,cloudCommitted:false});
    function receive(raw){
      const x=decode(raw);if(!x)return null;
      if(!receiverId||x.receiverId!==receiverId)return ack(x,'NOT_ARMED');
      if(sender&&x.senderSessionId!==sender)return ack(x,'SESSION_MISMATCH');
      if(last&&x.sequence===last.sequence){
        if(x.snapshotId===last.snapshotId&&x.payload===last.payload&&x.requestId===last.requestId)return ack(x,'DUPLICATE_PREVIEW');
        return ack(x,'CONFLICT');
      }
      if(last&&x.sequence<last.sequence)return ack(x,'STALE');
      if(ids.has(x.snapshotId)||ids.has(x.requestId)||x.snapshotId===x.requestId)return ack(x,'CONFLICT');
      if(count>=256)return ack(x,'REARM_REQUIRED');
      let parsed;
      try{parsed=parse(x.payload);const captured=Date.parse(parsed.capturedAt);
        if(!Number.isFinite(captured)||captured>now()+300000||(last&&captured<Date.parse(last.capturedAt)))return ack(x,'STALE');
        if(parsed.warnings.length||parsed.summary.mapped!==parsed.summary.observed)return ack(x,'VALIDATION_WARNING');
      }catch{return ack(x,'VALIDATION_FAILED')}
      try{apply(parsed)}catch{return ack(x,'APPLY_FAILED')}
      sender=x.senderSessionId;last={sequence:x.sequence,snapshotId:x.snapshotId,requestId:x.requestId,payload:x.payload,capturedAt:parsed.capturedAt};ids.add(x.snapshotId);ids.add(x.requestId);count++;
      return ack(x,'PREVIEW_APPLIED');
    }
    return {arm,disarm,ready,receive};
  }
  return {EVENTS,PROTOCOL,allowed,create,decode};
});
