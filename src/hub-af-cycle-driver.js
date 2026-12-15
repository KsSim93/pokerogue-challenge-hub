/* Trusted HUB command driver. Uses existing mailbox, observation and state machine.
 * No authority from page events; caller independently verifies grant and UI consent. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./af-hub-cycle-mailbox.js'):root.AfHubCycleMailbox,typeof module==='object'&&module.exports?require('./af-hub-cycle-observation.js'):root.AfHubCycleObservation,typeof module==='object'&&module.exports?require('./hub-af-cycle.js'):root.HubAfCycle);if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCycleDriver=api;})(globalThis,function(mail,observation,cycle){
'use strict';
function create({binding,gm,readGrant,receipt,goalKeys,maxJobs,deadline,validate,catalog,idFactory,now=Date.now,saveCheckpoint=()=>{},onStatus=()=>{}}){
 const cfg={binding,gm,readGrant,now,role:'hub'},endpoint=mail.create(cfg),observer=observation.create(cfg);
 let core=null,live=null,pending=null,buffer=null,lastProgress=null,lastCheckpoint=null,lastPacket=null,closed=false,reason=null,busy=false,phase='connecting',clock=-1,next=null;
 const status=()=>Object.freeze({phase:closed?'stopped':phase,reason,cycle:core?.status()??null,next,progress:lastPacket});
 const report=()=>{try{onStatus(status());}catch{}};
 const stop=code=>{if(closed)return null;closed=true;reason=code;try{core?.stop();persist();}catch{}if(!endpoint.stop())reason='CANCEL_UNCERTAIN';observer.stop();report();return null;};
 function persist(){if(!core)return;const raw=core.checkpoint();if(raw!==lastCheckpoint){saveCheckpoint(raw);lastCheckpoint=raw;}}
 function tick(){
  if(closed||busy)return null;busy=true;
  try{
   const t=now(),g=readGrant();if(!Number.isSafeInteger(t)||t<clock||t>=deadline)return stop('EXPIRED');clock=t;
   if(!g||!mail.trust(g,gm,binding,t)||g.hubConsent!==true||g.afConsent!==true||g.singleOwner!==true||!Object.keys(binding).every(k=>g[k]===binding[k])||!Number.isSafeInteger(g.until)||g.until<=t||g.until>t+25000)return stop('GRANT');
   if(!endpoint.checkLive())return stop(endpoint.status().reason??'TRANSPORT');
   const o=observer.read();live=o?.live??null;
   if(pending){
     if(t>=pending.expiresAt)return stop('TIMEOUT');
     if(buffer===null){buffer=endpoint.poll();if(endpoint.status().closed)return stop(endpoint.status().reason);}
     if(buffer===null||!o||o.commandSequence!==pending.sequence)return null;
     const kind=pending.kind,result=buffer;pending=null;buffer=null;
     if(kind==='capture'){const row=core.offerSnapshot(result);next=row?.speciesId??null;}
     if(kind==='send'){core.acknowledgeSaved(result);next=null;lastProgress=null;lastPacket=null;}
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
     lastProgress=o.progress;const accepted=core.receiveProgress(o.progress);if(accepted)lastPacket=Object.freeze({speciesId:accepted.speciesId,state:accepted.state,goals:accepted.goals?Object.freeze({...accepted.goals}):null});persist();
   }
   if(['halted','finished'].includes(core.status().phase)){persist();return stop(core.status().reason);}
   const c=core.takeCommand();
   if(c){pending=c;phase=c.kind;persist();if(!endpoint.send(c))return stop(endpoint.status().reason??'SEND_FAILED');}
   else{core.tick();phase=core.status().phase;persist();}
   if(['halted','finished'].includes(core.status().phase))return stop(core.status().reason);
   report();return status();
  }catch(e){return stop(e?.code??'DRIVER_ERROR');}finally{busy=false;}
 }
 return Object.freeze({tick,status,stop:(code='USER_STOP')=>stop(code)});
}
// Read-only projection of independently supplied historical views. No IDs,
// receipt payloads or grant material are exposed to the page.
function historyRows(value){
 const rows=Array.isArray(value)?value:value==null?[]:[value];
 if(rows.length>50)throw Error('HISTORY_FORMAT');
 return rows.map(v=>{
  if(v?.historical!==true||v.resumeAllowed!==false||!Number.isSafeInteger(v.current)||v.current<=0||!Array.isArray(v.completed)||v.completed.length>10||
     !v.completed.every(x=>Number.isSafeInteger(x)&&x>0)||new Set(v.completed).size!==v.completed.length||
     !Number.isSafeInteger(v.observedAt)||v.observedAt<0||v.observedAt>8640000000000000||
     !['monitoring','capture','waitingSnapshot','send','waitingSave','start','waitingStart','halted','finished'].includes(v.previousPhase)||
     ![null,'waitingSave','waitingStart'].includes(v.uncertain)||
     (['waitingSave','waitingStart'].includes(v.previousPhase)?v.uncertain!==v.previousPhase:v.previousPhase!=='halted'&&v.uncertain!==null))throw Error('HISTORY_FORMAT');
  return Object.freeze({current:v.current,completed:v.completed.length,at:v.observedAt,phase:v.previousPhase,uncertain:v.uncertain});
 });
}
// UI is deliberately not an authority source. A trusted userscript supplies
// readReadiness/createDriver; the page-only mount supplies neither.
function mount({panel,win,readReadiness=()=>null,createDriver=null,readHistory=()=>null,now=Date.now}={}){
 if(!panel||!win)throw Error('UI_CONFIG');
 const $=id=>panel.querySelector('#'+id);
 const consent=$('cycleConsent'),start=$('cycleStart'),stop=$('cycleStop'),jobs=$('cycleJobs'),minutes=$('cycleMinutes'),note=$('cycleStatus'),current=$('cycleCurrent'),next=$('cycleNext'),progress=$('cycleProgress'),history=$('cycleHistory');
 if([consent,start,stop,jobs,minutes,note,current,next,progress,history].some(x=>!x))throw Error('UI_CONFIG');
 const historyDetails=$('cycleHistoryDetails'),historyList=$('cycleHistoryList');
 let historySignature=null,active=null,activeContext=null,approval=null,timer=null,closed=false,last=null;
 const label={connecting:'연결 대기',monitoring:'파밍 관측',capture:'도감 수집',send:'예약 저장',start:'실행 확인',waitingSnapshot:'도감 응답 대기',waitingSave:'저장 응답 대기',waitingStart:'실행 응답 대기',finished:'완료',halted:'중지',stopped:'중지'};
 const reasons={JOB_LIMIT:'설정 횟수 완료',USER_STOP:'사용자 중지',CANCELLED:'상대 연결 종료',CANCEL_UNCERTAIN:'상대 중지 확인 불가 · AF 직접 확인',EXPIRED:'시간 제한',GRANT:'승인 또는 계정 검증 만료',MANUAL_CONTROL:'수동 조작 우선',NO_VERIFIED_CANDIDATE:'다음 대상 없음',TIMEOUT:'응답 만료'};
 function config(){const maxJobs=Number(jobs.value),m=Number(minutes.value);return Number.isInteger(maxJobs)&&maxJobs>=1&&maxJobs<=10&&Number.isInteger(m)&&m>=1&&m<=60?{maxJobs,minutes:m}:null;}
 function ready(){try{const r=readReadiness();return r?.verified===true&&typeof r.contextKey==='string'&&r.contextKey.length>0&&r.contextKey.length<=256&&typeof createDriver==='function'?r:null;}catch{return null;}}
 function report(){
  const r=ready(),cfg=config(),v=active?.status()??last;
  if(!active&&(!r||!cfg||approval!==JSON.stringify([r.contextKey,cfg]))) {approval=null;consent.checked=false;}
  consent.disabled=closed||!!active||!r||!cfg;jobs.disabled=minutes.disabled=closed||!!active;
  start.disabled=closed||!!active||!r||!cfg||!approval||!consent.checked;stop.disabled=!active;
  note.textContent=v?(label[v.phase]??'관측 상태')+(v.reason?' · '+(reasons[v.reason]??v.reason):''):r?'계정·연결 확인 · 승인 후 시작':'계정 및 AF 실행 연결 검증 전 · 자동 순환 잠금';
  current.textContent=v?.cycle?.current?'#'+v.cycle.current:'—';next.textContent=v?.next?'#'+v.next:'—';
  const goals=v?.progress?.goals;progress.textContent=goals?Object.entries(goals).map(([k,done])=>({ability0:'일반 1',ability1:'일반 2',hidden:'숨특'}[k]??k)+': '+(done?'완료':'미해금')).join(' / '):'—';
  let rows=[],failed=false;
  try{rows=historyRows(readHistory());}catch{failed=true;}
  const latest=rows[0];
  history.textContent=failed?'이전 순환 기록 조회 실패 · 기록을 변경하지 않았습니다':latest?'이전 순환 '+rows.length+'회 · 최근 #'+latest.current+' · 완료 '+latest.completed+'마리 · 재승인 필요 (자동 재실행 없음)'+(rows.some(v=>v.uncertain)?' · 저장/실행 응답 미확인: AF 예약 직접 확인':''):'이전 순환 기록 없음';
  if(historyDetails&&historyList){
   const signature=JSON.stringify(rows);
   historyDetails.hidden=failed||rows.length===0;
   if(signature!==historySignature){
    const fragment=historyList.ownerDocument.createDocumentFragment();
    for(const v of rows){
     const li=historyList.ownerDocument.createElement('li');
     li.textContent=new Date(v.at).toISOString().replace('T',' ').slice(0,16)+' UTC · #'+v.current+' · 완료 '+v.completed+'마리 · '+(label[v.phase]??'관측 상태')+(v.uncertain?' · '+(v.uncertain==='waitingSave'?'저장':'실행')+' 응답 미확인':'')+' · 재실행 불가';
     fragment.append(li);
    }
    historyList.replaceChildren(fragment);historySignature=signature;
   }
  }
 }
 function end(code='USER_STOP'){
  if(active){try{active.stop(code);}catch{}last=active.status();active=null;activeContext=null;}
  if(timer!==null)win.clearInterval(timer);timer=null;approval=null;consent.checked=false;report();
 }
 function tick(){
  if(!active)return;
  if(ready()?.contextKey!==activeContext)return end('GRANT');
  try{active.tick();last=active.status();if(last.phase==='stopped')return end();report();}
  catch{return end('DRIVER_ERROR');}
 }
 function invalidate(){approval=null;consent.checked=false;report();}
 consent.onchange=e=>{const r=ready(),cfg=config();approval=e.isTrusted&&consent.checked&&r&&cfg?JSON.stringify([r.contextKey,cfg]):null;report();};
 jobs.onchange=minutes.onchange=invalidate;
 start.onclick=e=>{
  if(!e.isTrusted||start.disabled||active||closed)return;
  const r=ready(),cfg=config();if(!r||!cfg||!consent.checked||approval!==JSON.stringify([r.contextKey,cfg]))return invalidate();
  approval=null;consent.checked=false;
  try{active=createDriver({maxJobs:cfg.maxJobs,deadline:now()+cfg.minutes*60000,contextKey:r.contextKey});last=null;if(!active)throw Error('DRIVER');activeContext=r.contextKey;timer=win.setInterval(tick,500);tick();}
  catch{active=null;last={phase:'stopped',reason:'DRIVER_ERROR'};end();}
 };
 stop.onclick=e=>{if(e.isTrusted)end();};
 const onHide=()=>end();win.addEventListener('pagehide',onHide);
 report();
 return Object.freeze({refresh:report,dispose:()=>{closed=true;end();win.removeEventListener('pagehide',onHide);}});
}
// A historical view scoped to the independently verified account AND device.
// No checkpoint grants execution rights; read() returns a display view only.
function checkpointStore({storage,deviceId,accountBinding,now=Date.now}={}){
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
 if(!uuid(deviceId)||!uuid(accountBinding)||typeof storage?.getItem!=='function'||typeof storage?.setItem!=='function')throw Error('HISTORY_CONFIG');
 const suffix=accountBinding+':'+deviceId,legacy='pokerogue.hub.cycle.history.v1:'+suffix,key='pokerogue.hub.cycle.history.v2:'+suffix;
 const format='pokerogue.hub.cycle.history',limit=50;
 // Historical display may outlive the reconciliation freshness window. Validate
 // against the actual clock first; using the recorded clock for display only
 // does not authorize reconciliation, commands, or restored consent.
 function entry(raw,t){
   const at=cycle.checkpointTimestamp(raw,{deviceId,now:t}),id=JSON.parse(raw).binding.cycleId;
   return {raw,id,at,view:cycle.inspectCheckpoint(raw,{deviceId,now:at})};
 }
 function load(t){
   const encoded=storage.getItem(key);
   if(encoded===null){const old=storage.getItem(legacy);return old===null?[]:[entry(old,t)];}
   if(typeof encoded!=='string'||encoded.length>1000000)throw Error('HISTORY_FORMAT');
   let p;try{p=JSON.parse(encoded);}catch{throw Error('HISTORY_FORMAT');}
   if(!p||Object.keys(p).length!==3||p.format!==format||p.version!==2||!Array.isArray(p.records)||p.records.length<1||p.records.length>limit)throw Error('HISTORY_FORMAT');
   const records=p.records.map(raw=>entry(raw,t));
   if(new Set(records.map(x=>x.id)).size!==records.length||records.some((x,i)=>i>0&&x.at<records[i-1].at))throw Error('HISTORY_FORMAT');
   return records;
 }
 function write(raw){
   const t=now(),next=cycle.inspectCheckpoint(raw,{deviceId,now:t}),incoming=entry(raw,t),records=load(t),last=records[records.length-1];
   if(last&&next.observedAt<last.at)throw Error('HISTORY_REPLAY');
   const oldIndex=records.findIndex(x=>x.id===incoming.id);
   if(oldIndex>=0&&oldIndex!==records.length-1)throw Error('HISTORY_REPLAY');
   if(oldIndex>=0)records[oldIndex]=incoming;else records.push(incoming);
   const encoded=JSON.stringify({format,version:2,records:records.slice(-limit).map(x=>x.raw)});
   storage.setItem(key,encoded);if(storage.getItem(key)!==encoded)throw Error('HISTORY_WRITE_UNCERTAIN');
 }
 function read(){try{const t=now(),rows=load(t),last=rows[rows.length-1];return last?cycle.inspectCheckpoint(last.raw,{deviceId,now:t}):null;}catch{return null;}}
 function list(){const rows=load(now());return Object.freeze(rows.map(x=>x.view).reverse());}
 function reconcile(readStored){const t=now(),rows=load(t),last=rows[rows.length-1];return last?cycle.reconcileCheckpoint(last.raw,{deviceId,now:t,readStored}):null;}
 return Object.freeze({write,read,list,reconcile});
}
return Object.freeze({create,mount,checkpointStore,historyRows});
});
