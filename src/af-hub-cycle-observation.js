/* Trusted userscript-only P2 observation channel. No DOM events or account proof.
 * Independent live grant and AF exclusive lock are supplied by the caller. */
(function(root,factory){const a=factory(typeof module==='object'&&module.exports?require('./af-hub-cycle-mailbox.js'):root.AfHubCycleMailbox);if(typeof module==='object'&&module.exports)module.exports=a;else root.AfHubCycleObservation=a;})(globalThis,function(mail){
'use strict';
const ids=['cycleId','deviceId','sessionId','receiverId'],uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0,exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const liveKeys=[...ids,'environmentId','sameAccount','hubConsent','afConsent','slot','queuePriority','autoRestart','manualFocus','editing','until','queued','queueRevision','currentComplete','schedulerObservationId','schedulerState'];
function create({binding,gm,readGrant,now=Date.now,role}={}){
 check(exact(binding,ids)&&ids.every(k=>uuid(binding[k]))&&['af','hub'].includes(role)&&typeof gm?.get==='function'&&typeof gm?.set==='function'&&typeof readGrant==='function','CONFIG');
 binding=Object.freeze({...binding});const key='af.hub.cycle.mailbox.v1.'+binding.cycleId+'.observation',retired=key.replace(/observation$/,'retired');
 let sequence=0,commandSequence=0,lastRaw=null,lastAt=-1,clock=-1,closed=false,trustKey=null;
 function auth(){
  const t=now(),g=readGrant();check(!closed&&nat(t)&&t>=clock&&gm.get(retired,null)==null,'CLOSED');check(gm.get(key.replace(/observation$/,'cancelled'),null)==null,'CANCELLED');clock=t;
  const k=mail.trust(g,gm,binding,t);check(k&&(!trustKey||k===trustKey),'GRANT');trustKey=k;
  check(g?.afConsent===true&&g.hubConsent===true&&g.singleOwner===true&&ids.every(k=>g[k]===binding[k])&&nat(g.until)&&g.until>t&&g.until<=t+25000,'GRANT');
  return {t,g};
 }
 function parse(raw,{t,g}){
  check(typeof raw==='string'&&raw.length<=8192,'SIZE');const x=JSON.parse(raw),l=x.live;
  check(exact(x,['version','binding','sequence','commandSequence','at','live','progress'])&&x.version===1&&exact(x.binding,ids)&&ids.every(k=>x.binding[k]===binding[k])&&nat(x.sequence)&&x.sequence>0&&nat(x.commandSequence)&&nat(x.at)&&x.at<=t,'PACKET');
  check(exact(l,g.trustMode==='user-confirmed-browser'?[...liveKeys,'trustMode','pairId']:liveKeys)&&ids.every(k=>l[k]===binding[k])&&l.environmentId==='authorized-local'&&l.sameAccount===g.sameAccount&&l.trustMode===g.trustMode&&l.pairId===g.pairId&&l.hubConsent===true&&l.afConsent===true&&l.slot===3&&typeof l.queuePriority==='boolean'&&typeof l.autoRestart==='boolean'&&typeof l.manualFocus==='boolean'&&typeof l.editing==='boolean'&&typeof l.currentComplete==='boolean'&&nat(l.until)&&l.until>x.at&&l.until<=x.at+25000&&Array.isArray(l.queued)&&l.queued.length<=50&&l.queued.every(n=>nat(n)&&n>0)&&new Set(l.queued).size===l.queued.length&&typeof l.queueRevision==='string'&&l.queueRevision.length>0&&l.queueRevision.length<=256&&((l.schedulerObservationId===null&&l.schedulerState===null)||(uuid(l.schedulerObservationId)&&['queued','running'].includes(l.schedulerState))),'LIVE');
  check(x.progress===null||typeof x.progress==='string'&&x.progress.length<=2048,'PROGRESS');
  if(t-x.at>=15000||l.until<=t)return null;
  return {...x,live:{...l,until:Math.min(l.until,g.until)}};
 }
 if(role==='af')check(gm.get(key,null)==null,'OLD_OBSERVATION');
 function publish(live,progress,cmdSeq){
  check(role==='af'&&nat(cmdSeq)&&cmdSeq>=commandSequence,'SEQUENCE');const a=auth();
  const raw=JSON.stringify({version:1,binding,sequence:sequence+1,commandSequence:cmdSeq,at:a.t,live,progress:progress??null});
  check(parse(raw,a),'STALE');gm.set(key,raw);check(gm.get(key,null)===raw,'WRITE_UNCERTAIN');
  sequence++;commandSequence=cmdSeq;return true;
 }
 function read(){
  check(role==='hub','ROLE');const a=auth(),raw=gm.get(key,null);if(raw==null)return null;
  const x=parse(raw,a);if(!x)return null;
  check(x.sequence>=sequence&&x.commandSequence>=commandSequence&&x.at>=lastAt,'REPLAY');
  if(x.sequence===sequence)check(raw===lastRaw,'REPLAY');
  sequence=x.sequence;commandSequence=x.commandSequence;lastAt=x.at;lastRaw=raw;return x;
 }
 return Object.freeze({publish,read,stop:()=>{closed=true;}});
}
return Object.freeze({create});
});
