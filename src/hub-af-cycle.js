/* Bounded local-only P2 cycle orchestration. Commands are consumed once by a
 * trusted adapter; this core has no GM, game, network or storage authority. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./hub-af-queue-feedback.js'):root.HubAfQueueFeedback,typeof module==='object'&&module.exports?require('./hub-af-ability-plan-v3.js'):root.HubAfAbilityPlanV3);if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCycle=api;})(globalThis,function(feedback,ability){
 'use strict';
 const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 const pos=n=>nat(n)&&n>0;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const bindingKeys=['cycleId','deviceId','sessionId','receiverId'];
 const receiptKeys=['proposalId','observationId','speciesId','savedAt'];
 const fail=code=>{throw Object.assign(Error(code),{code});};
 const check=(ok,code)=>{if(!ok)fail(code);};
 const validReceipt=r=>exact(r,receiptKeys)&&uuid(r.proposalId)&&uuid(r.observationId)&&r.proposalId!==r.observationId&&pos(r.speciesId)&&nat(r.savedAt);
 const idList=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(pos)&&new Set(a).size===a.length;
 const validGoals=g=>Array.isArray(g)&&g.length>=1&&g.length<=3&&new Set(g).size===g.length&&g.every(x=>['ability0','ability1','hidden'].includes(x))&&g.some(x=>x==='ability0'||x==='ability1');
 const closed=s=>s==='halted'||s==='finished';
 function create({binding,receipt,goalKeys,maxJobs=3,deadline,readLive,validate,catalog,idFactory,now=Date.now}={}){
   check(exact(binding,bindingKeys)&&bindingKeys.every(k=>uuid(binding[k]))&&validReceipt(receipt)&&validGoals(goalKeys),'BINDING');
   check(Number.isInteger(maxJobs)&&maxJobs>=1&&maxJobs<=10&&typeof now==='function'&&typeof readLive==='function'&&typeof validate==='function'&&typeof idFactory==='function','CONFIG');
   const started=now();check(nat(started)&&nat(deadline)&&deadline>started&&deadline-started<=3600000&&receipt.savedAt<=started,'CLOCK');
   binding=Object.freeze({...binding});goalKeys=Object.freeze([...goalKeys]);let current=Object.freeze({...receipt});
   let phase='monitoring',reason=null,seq=0,command=null,until=null,pending=null,completed=[],visited=new Set([receipt.speciesId]),observationIds=new Set([receipt.observationId]),proposalIds=new Set([receipt.proposalId]),lastClock=started,uncertain=null;
   const setPhase=(value)=>{phase=value;};
   function halt(code,finished=false){if(!closed(phase)){reason=code;phase=finished?'finished':'halted';command=null;pending=null;until=null;}return null;}
   let trustKey=null;
   function authorized(){
     const t=now();check(nat(t)&&t>=lastClock&&t<deadline,'EXPIRED');lastClock=t;
     const live=readLive();
     check(live?.environmentId==='authorized-local'&&(live.sameAccount===true&&live.trustMode===undefined&&live.pairId===undefined||live.sameAccount===false&&live.trustMode==='user-confirmed-browser'&&uuid(live.pairId))&&live.hubConsent===true&&live.afConsent===true&&
       bindingKeys.every(k=>live[k]===binding[k])&&nat(live.until)&&live.until>t&&live.until<=t+25000,'DISCONNECTED');
     const k=live.sameAccount?'legacy-local':'browser:'+live.pairId;check(!trustKey||k===trustKey,'DISCONNECTED');trustKey=k;
     check(live.queuePriority===true&&live.autoRestart===true&&live.manualFocus===false&&live.editing===false,'MANUAL_CONTROL');
     check(idList(live.queued,50)&&typeof live.queueRevision==='string'&&live.queueRevision.length>0&&live.queueRevision.length<=256,'QUEUE');
     return {live,t};
   }
   const lease=r=>{const {live}=authorized();return {...r,...binding,consent:true,sameAccount:live.sameAccount,localConsent:true,...(live.trustMode?{trustMode:live.trustMode,pairId:live.pairId,environmentId:live.environmentId}:{}),until:live.until};};
   const registration=r=>({...r,deviceId:binding.deviceId,sessionId:binding.sessionId,receiverId:binding.receiverId,state:'saved',goalKeys:[...goalKeys],feedbackVersion:2});
   let rx=feedback.channel(registration(current),()=>lease(current),now);
   const initial=authorized();check(initial.live.queued.includes(current.speciesId),'QUEUE');
   const guarded=fn=>{if(closed(phase))return null;try{const a=authorized();if(until!==null&&a.t>=until)return halt('TIMEOUT');return fn(a);}catch(e){return halt(e?.code??'ERROR');}};
   const issue=(kind,data={},limit=deadline)=>{until=Math.min(lastClock+120000,deadline,limit);check(until>lastClock,'EXPIRED');command=Object.freeze({cycleId:binding.cycleId,sequence:++seq,kind,...data,expiresAt:until});setPhase(kind);};
   function receiveProgress(raw){return guarded(({live,t})=>{
     check(phase==='monitoring'&&live.queued.includes(current.speciesId),'STATE');
     const p=rx.receive(raw);
     if(p.state==='failed')return halt(p.reason);
     if(p.state!=='completed')return p;
     completed.push(current.speciesId);
     if(visited.size>=maxJobs)return halt('JOB_LIMIT',true);
     issue('capture',{after:p.at,observationId:current.observationId});return p;
   });}
   function takeCommand(){return guarded(({live,t})=>{
     if(!command)return null;
     const c=command;
     if(c.kind==='send')check(live.queueRevision===pending.queueRevision&&same(live.queued,pending.queued),'QUEUE_CHANGED');
     if(c.kind==='start')check(live.queued.includes(current.speciesId)&&live.queueRevision===pending.savedRevision,'QUEUE_CHANGED');
     command=null; // Keep the original issuance deadline; dispatch cannot renew it.
     setPhase(c.kind==='capture'?'waitingSnapshot':c.kind==='send'?'waitingSave':'waitingStart');
      if(c.kind==='send'||c.kind==='start')uncertain=phase;
     if(c.kind==='send'){pending.sentAt=t;pending.until=until;}
     return c;
   });}
   function offerSnapshot(raw){return guarded(({live,t})=>{
     check(phase==='waitingSnapshot','STATE');
     check(live.queued.includes(current.speciesId),'QUEUE_CHANGED');
     const row=rx.recommendNextAbility({raw,validate,catalog,queued:live.queued,completed:[...visited]});
     if(!row)return halt('NO_VERIFIED_CANDIDATE',true);
     check(!visited.has(row.speciesId)&&!live.queued.includes(row.speciesId),'DUPLICATE');
     const plan=ability.build({raw,validate,catalog,now:t,idFactory,speciesId:row.speciesId,normalMask:row.normalMask,hidden:row.hidden,confirm:true});
     const parsed=ability.parse(plan,{catalog,now:t});
     check(!proposalIds.has(parsed.proposalId),'REPLAY');proposalIds.add(parsed.proposalId);
     pending={proposalId:parsed.proposalId,speciesId:row.speciesId,queued:[...live.queued],queueRevision:live.queueRevision,snapshotId:row.snapshotId};
     until=null;issue('send',{proposalId:parsed.proposalId,speciesId:row.speciesId,raw:plan,snapshotId:row.snapshotId,
       expectedQueued:Object.freeze([...pending.queued]),expectedQueueRevision:pending.queueRevision},row.expiresAt);
     return row;
   });}
   function acknowledgeSaved(reply){return guarded(({live,t})=>{
     check(phase==='waitingSave'&&pending&&reply?.state==='saved','SAVE_FAILED');
     const r=reply.receipt;
     check(validReceipt(r)&&r.proposalId===pending.proposalId&&r.speciesId===pending.speciesId&&r.savedAt>=pending.sentAt&&r.savedAt<=t&&
       !observationIds.has(r.observationId)&&!visited.has(r.speciesId),'RECEIPT');
     // The adapter must provide the independently observed post-write queue.
     check(same(live.queued,[...pending.queued,r.speciesId])&&live.queueRevision!==pending.queueRevision,'QUEUE_CHANGED');
     rx=feedback.fromSaved(reply,{proposalId:pending.proposalId,speciesId:pending.speciesId,receiverId:binding.receiverId,
       sessionId:binding.sessionId,deviceId:binding.deviceId,goalKeys:[...goalKeys],feedbackVersion:2,until:pending.until},()=>lease(r),now);
     current=Object.freeze({...r});visited.add(r.speciesId);observationIds.add(r.observationId);
     pending.savedRevision=live.queueRevision;uncertain=null;until=null;issue('start',{speciesId:r.speciesId,receipt:current,expectedQueueRevision:live.queueRevision});
     return current;
   });}
   function acknowledgeStart(result){return guarded(({live})=>{
     check(phase==='waitingStart'&&exact(result,['observationId','speciesId','state'])&&
       result.observationId===current.observationId&&result.speciesId===current.speciesId&&['running','queued'].includes(result.state)&&
       live.schedulerObservationId===current.observationId&&live.schedulerState===result.state&&live.queued.includes(current.speciesId)&&live.queueRevision===pending.savedRevision,'START_FAILED');
     pending=null;uncertain=null;until=null;setPhase('monitoring');return true;
   });}
   function status(){return Object.freeze({phase,reason,cycleId:binding.cycleId,sequence:seq,current:current.speciesId,completed:Object.freeze([...completed]),registered:visited.size,maxJobs,deadline});}
   function checkpoint(){return JSON.stringify({format:'pokerogue.hub.cycle.checkpoint',version:2,binding:{...binding},current:{...current},completed:[...completed],phase,reason,at:lastClock,uncertain});}
   return Object.freeze({receiveProgress,takeCommand,offerSnapshot,acknowledgeSaved,acknowledgeStart,
     tick:()=>guarded(()=>status()),stop:()=>halt('USER_STOP'),status,checkpoint});
 }
 // P3 display only. No restored consent, no command, no automatic continuation.
 function decodeCheckpoint(raw,{deviceId,now=Date.now()}={}){
   check(typeof raw==='string'&&raw.length<=8192&&uuid(deviceId)&&nat(now),'CHECKPOINT');
   let p;try{p=JSON.parse(raw);}catch{fail('CHECKPOINT');}
   const keys=['format','version','binding','current','completed','phase','reason','at'];
    const legacy=p?.version===1;
    check((legacy?exact(p,keys):p?.version===2&&exact(p,[...keys,'uncertain']))&&p.format==='pokerogue.hub.cycle.checkpoint'&&
     exact(p.binding,bindingKeys)&&bindingKeys.every(k=>uuid(p.binding[k]))&&p.binding.deviceId===deviceId&&validReceipt(p.current)&&
     idList(p.completed,10)&&nat(p.at)&&p.at<=now&&p.current.savedAt<=p.at&&
     ['monitoring','capture','waitingSnapshot','send','waitingSave','start','waitingStart','halted','finished'].includes(p.phase)&&
     (p.reason===null||typeof p.reason==='string'&&p.reason.length<=80),'CHECKPOINT');
    const waiting=['waitingSave','waitingStart'];
    if(legacy)p.uncertain=waiting.includes(p.phase)?p.phase:null;
    else check((p.uncertain===null||waiting.includes(p.uncertain))&&
      (waiting.includes(p.phase)?p.uncertain===p.phase:p.phase==='halted'||p.uncertain===null),'CHECKPOINT');
   return p;
 }
 // Timestamp-only validation for replacement/replay checks; no historical or resume authority.
 function checkpointTimestamp(raw,opts){return decodeCheckpoint(raw,opts).at;}
 function inspectCheckpoint(raw,{deviceId,now=Date.now()}={}){
   const p=decodeCheckpoint(raw,{deviceId,now});check(now-p.at<=86400000,'CHECKPOINT');
   return Object.freeze({state:'reapproval-required',historical:true,resumeAllowed:false,current:p.current.speciesId,
     completed:Object.freeze([...p.completed]),previousPhase:p.phase,previousReason:p.reason,observedAt:p.at,uncertain:p.uncertain});
 }
 // P3 read-only reconciliation against independently observed AF storage.
 // A checkpoint cannot grant permission or resolve an uncertain write by itself.
 function reconcileCheckpoint(raw,{deviceId,now=Date.now(),readStored}={}){
   const view=inspectCheckpoint(raw,{deviceId,now});
   check(typeof readStored==='function','RECONCILE');
   const record=JSON.parse(raw),observed=readStored();
   const base={...view,resumeAllowed:false,automaticReplay:false};
   if(!observed||observed.deviceId!==deviceId||observed.sameAccount!==true||
      !uuid(observed.sessionId)||!idList(observed.queued,50)||!Array.isArray(observed.receipts)||observed.receipts.length>50||
      !observed.receipts.every(validReceipt)||new Set(observed.receipts.map(r=>r.speciesId)).size!==observed.receipts.length||
      new Set(observed.receipts.map(r=>r.observationId)).size!==observed.receipts.length||
      new Set(observed.receipts.map(r=>r.proposalId)).size!==observed.receipts.length||
      !observed.receipts.every(r=>observed.queued.includes(r.speciesId)&&r.savedAt<=now))
     return Object.freeze({...base,reconciliation:'unverified'});
   const saved=observed.receipts.find(r=>r.speciesId===record.current.speciesId);
   if(!saved||receiptKeys.some(k=>saved[k]!==record.current[k]))
     return Object.freeze({...base,reconciliation:view.uncertain!==null?'manual-review-required':'receipt-mismatch'});
   // The pending proposal is intentionally not persisted in v1; a matching
   // previous receipt cannot prove whether a later save or start happened.
   const uncertain=view.uncertain!==null;
   return Object.freeze({...base,reconciliation:uncertain?'manual-review-required':'receipt-matched',
     sessionChanged:observed.sessionId!==record.binding.sessionId});
 }
 return Object.freeze({create,inspectCheckpoint,reconcileCheckpoint,checkpointTimestamp});
});
