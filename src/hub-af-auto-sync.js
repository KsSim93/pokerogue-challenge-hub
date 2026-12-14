/* HUB v1.2.2 auto-consent adapter. No GM, storage or network access. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfAutoSync=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const EVENTS=Object.freeze(Object.fromEntries(['hello','ready','request','revoke'].map(k=>[k,'pokerogue-hub:af-dex:auto-'+k+':v1'])));
 const KEY='af.dex.hub.v1.auto-consent',MAX_OUTER=7*1024*1024;
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
 const exact=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 function decodeObject(raw,limit,fields){
   if(typeof raw!=='string'||raw.length>limit)return null;
   let n=0;for(const c of raw){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;if(n>limit)return null}
   try{const x=JSON.parse(raw);return exact(x,fields)?x:null}catch{return null}
 }
 // Candidate receive allowlist only; not proof of official service permission.
 // Environment IDs are assertions, not authentication; AF must enforce the actual permitted environment.
 const eligibleEnvironment=id=>id==='authorized-local'||id==='pokerogue-web';
 function create(api,{parse,inspect,apply,protect=()=>false,idFactory,now=()=>Date.now(),allowAutomatic=true}){
   let consent=null,lastConsent=null,binding=null,operation=null,appliedBinding=null,reason='OFF';
   const core=api.create({parse:t=>{
     const p=parse(t);
     if(operation==='auto'&&(!p.starters?.length||!p.dexSpecies?.length||!eligibleEnvironment(p.source?.environmentId)))throw Error('automatic capture not eligible');
     return p;
   },inspect,apply:(report,p)=>{
     if(operation==='auto'&&protect())throw Error('editing protected');
     apply(report,p,operation==='auto');
     appliedBinding={senderSessionId:p.source.sessionId,deviceId:p.source.deviceId,environmentId:p.source.environmentId};
   },idFactory,now});
   const ack=(x,status)=>({protocol:api.PROTOCOL,version:api.VERSION,receiverId:x.receiverId,requestId:x.requestId,snapshotId:x.snapshotId,senderSessionId:x.senderSessionId,sequence:x.sequence,status,cloudCommitted:false});
   const ready=()=>core.ready(),state=()=>core.state();
   const canApprove=()=>allowAutomatic===true&&!operation&&ready().enabled&&eligibleEnvironment(binding?.environmentId)&&state().count>0&&state().count<api.MAX_RECEIPTS;
   const autoReady=()=>({protocol:api.PROTOCOL,version:api.VERSION,receiverId:ready().receiverId,enabled:consent!==null,mode:'auto-preview-v1',consentId:consent, senderSessionId:consent?binding.senderSessionId:null,deviceId:consent?binding.deviceId:null,environmentId:consent?binding.environmentId:null});
   const autoState=()=>({enabled:consent!==null,canApprove:canApprove()&&!consent,reason});
   function revoke(why='OFF'){consent=null;reason=why;return autoReady();}
   function approve(){
     if(!canApprove()||consent)throw Error('automatic approval unavailable');
     if(protect())throw Error('editing protected');
     const id=idFactory();
     if(!uuid(id)||id===lastConsent||id===ready().receiverId)throw Error('consent UUID unavailable');
     consent=lastConsent=id;reason='APPROVED';return autoReady();
   }
   function arm(){if(operation)throw Error('receipt in progress');revoke();binding=null;return core.arm();}
   function disarm(){if(operation)throw Error('receipt in progress');revoke();binding=null;return core.disarm();}
   function run(raw,mode){
     const x=api.decode(raw);if(!x)return null;
     if(operation)return ack(x,'APPLY_FAILED');
     operation=mode;appliedBinding=null;
     let result;
     try{result=core.receive(raw);}finally{operation=null;}
     if(result?.status==='PREVIEW_APPLIED'&&appliedBinding)binding=appliedBinding;
     appliedBinding=null;
     if(state().count>=api.MAX_RECEIPTS)revoke('REARM_REQUIRED');
     return result;
   }
   function receive(raw){return run(raw,'manual')}
   function receiveAuto(outer){
     const x=decodeObject(outer,MAX_OUTER,['consentId','raw']);if(!x||!uuid(x.consentId))return null;
     const req=api.decode(x.raw);if(!req)return null;
     // Stale approval or other receiver cannot cancel a newer approval.
     if(allowAutomatic!==true||!consent||x.consentId!==consent||req.receiverId!==ready().receiverId)return ack(req,'NOT_ARMED');
     if(req.senderSessionId!==binding.senderSessionId){revoke('SESSION_MISMATCH');return ack(req,'SESSION_MISMATCH')}
     if(operation)return ack(req,'APPLY_FAILED');
     const result=run(x.raw,'auto');
     if(result&&!['PREVIEW_APPLIED','DUPLICATE_PREVIEW'].includes(result.status))revoke(result.status);
     return result;
   }
   function receiveRevoke(raw){
     const x=decodeObject(raw,1000,['protocol','version','receiverId','consentId']);
     if(!x||x.protocol!==api.PROTOCOL||x.version!==api.VERSION||!consent||x.receiverId!==ready().receiverId||x.consentId!==consent)return false;
     revoke('REVOKED');return true;
   }
   return Object.freeze({arm,disarm,ready,state,receive,autoReady,autoState,approve,revoke,receiveAuto,receiveRevoke});
 }
 return Object.freeze({EVENTS,KEY,MAX_OUTER,create});
});
