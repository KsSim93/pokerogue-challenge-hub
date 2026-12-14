/* Trusted HUB command driver. Uses existing mailbox, observation and state machine.
 * No authority from page events; caller independently verifies grant and UI consent. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./af-hub-cycle-mailbox.js'):root.AfHubCycleMailbox,typeof module==='object'&&module.exports?require('./af-hub-cycle-observation.js'):root.AfHubCycleObservation,typeof module==='object'&&module.exports?require('./hub-af-cycle.js'):root.HubAfCycle);if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCycleDriver=api;})(globalThis,function(mail,observation,cycle){
'use strict';
function create({binding,gm,readGrant,receipt,goalKeys,maxJobs,deadline,validate,catalog,idFactory,now=Date.now,saveCheckpoint=()=>{},onStatus=()=>{}}){
 const cfg={binding,gm,readGrant,now,role:'hub'},endpoint=mail.create(cfg),observer=observation.create(cfg);
 let core=null,live=null,pending=null,buffer=null,lastProgress=null,lastCheckpoint=null,closed=false,reason=null,busy=false,phase='connecting',clock=-1,next=null;
 const status=()=>Object.freeze({phase:closed?'stopped':phase,reason,cycle:core?.status()??null,next});
 const report=()=>{try{onStatus(status());}catch{}};
 const stop=code=>{if(closed)return null;closed=true;reason=code;try{core?.stop();persist();}catch{}if(!endpoint.stop())reason='CANCEL_UNCERTAIN';observer.stop();report();return null;};
 function persist(){if(!core)return;const raw=core.checkpoint();if(raw!==lastCheckpoint){saveCheckpoint(raw);lastCheckpoint=raw;}}
 function tick(){
  if(closed||busy)return null;busy=true;
  try{
   const t=now(),g=readGrant();if(!Number.isSafeInteger(t)||t<clock||t>=deadline)return stop('EXPIRED');clock=t;
   if(!g||g.sameAccount!==true||g.hubConsent!==true||g.afConsent!==true||g.singleOwner!==true||!Object.keys(binding).every(k=>g[k]===binding[k])||!Number.isSafeInteger(g.until)||g.until<=t||g.until>t+25000)return stop('GRANT');
   if(!endpoint.checkLive())return stop(endpoint.status().reason??'TRANSPORT');
   const o=observer.read();live=o?.live??null;
   if(pending){
     if(t>=pending.expiresAt)return stop('TIMEOUT');
     if(buffer===null){buffer=endpoint.poll();if(endpoint.status().closed)return stop(endpoint.status().reason);}
     if(buffer===null||!o||o.commandSequence!==pending.sequence)return null;
     const kind=pending.kind,result=buffer;pending=null;buffer=null;
     if(kind==='capture'){const row=core.offerSnapshot(result);next=row?.speciesId??null;}
     if(kind==='send'){core.acknowledgeSaved(result);next=null;lastProgress=null;}
     if(kind==='start')core.acknowledgeStart(result);
     persist();
   }
   if(!o)return null; // unsafe game phase: no commands without fresh observation
   if(!core){if(o.commandSequence!==0)return stop('OLD_OBSERVATION');core=cycle.create({binding,receipt,goalKeys,maxJobs,deadline,readLive:()=>live,validate,catalog,idFactory,now});phase='monitoring';persist();}
   if(['halted','finished'].includes(core.status().phase)){persist();return stop(core.status().reason);}
   if(core.status().phase==='monitoring'&&o.progress!==null&&o.progress!==lastProgress){
     const packet=JSON.parse(o.progress);
     // A delayed packet from the previous job must not advance the new one.
     if(packet.speciesId!==core.status().current)return stop('PROGRESS_BINDING');
     lastProgress=o.progress;core.receiveProgress(o.progress);persist();
   }
   if(['halted','finished'].includes(core.status().phase)){persist();return stop(core.status().reason);}
   const c=core.takeCommand();
   if(c){pending=c;phase=c.kind;persist();if(!endpoint.send(c))return stop(endpoint.status().reason??'SEND_FAILED');}
   else{core.tick();phase=core.status().phase;persist();}
   if(['halted','finished'].includes(core.status().phase))return stop(core.status().reason);
   report();return status();
  }catch(e){return stop(e?.code??'DRIVER_ERROR');}finally{busy=false;}
 }
 return Object.freeze({tick,status,stop:()=>stop('USER_STOP')});
}
return Object.freeze({create});
});
