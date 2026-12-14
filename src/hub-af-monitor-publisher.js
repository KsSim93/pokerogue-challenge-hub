/* PC-only, read-only AF monitor publisher UI. Firebase identity is never sent to AF.
 * GM samples cross the page boundary only after both explicit trusted clicks.
 * Treat the sample as untrusted observation, not game/server authentication. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HubAfMonitorPublisher=factory();})(globalThis,function(){
'use strict';
const EVENT='pokerogue-hub:af-monitor:sample:v1',STOP='pokerogue-hub:af-monitor:stop:v1';
function mount({doc,win,api,enabled=false,session,createPublisher,now=Date.now}={}){
 const on=doc.getElementById('afMonitorPublishOn'),off=doc.getElementById('afMonitorPublishOff'),status=doc.getElementById('afMonitorPublishStatus');
 if(!on||!off||!status||typeof api?.observation!=='function'||typeof session!=='function'||typeof createPublisher!=='function')throw Error('PUBLISHER_UI_CONFIG');
 let active=null,publisher=null,busy=false,generation=0,last=-1,lastSuccess=-1,timer=null;
 const same=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.projectId===b.projectId&&a.epoch===b.epoch;
 const live=()=>!!active&&same(active,session());
 const buttons=()=>{on.disabled=!enabled||!session()||!!active;off.disabled=!active;};
 function detach(){try{doc.dispatchEvent(new win.CustomEvent(STOP));}catch{}}
 function reset(message,explicit=false){
  const p=publisher,canRevoke=explicit&&live()&&!busy;
  // End relay immediately. Only the still-valid owner can attempt the scoped delete.
  generation++;detach();if(timer!==null){win.clearInterval(timer);timer=null;}
  let deletion=null;try{if(canRevoke)deletion=p?.revoke();else p?.close();}catch{try{p?.close();}catch{}}
  active=null;publisher=null;busy=false;last=lastSuccess=-1;
  status.textContent=!enabled?'개발 후보 · 송신 비활성':message??(session()?'현재 Google 계정 · 송신 시작 필요':'Google 로그인 필요');buttons();
  if(deletion){const g=generation;Promise.resolve(deletion).catch(()=>{if(g===generation)status.textContent='송신 중지 · 서버 마지막 기록은 만료 대기';});}
 }
 async function receive(e){
  if(!enabled||!active||busy)return;
  if(!live()){reset('계정 변경 · 송신 중지');return;}
  let packet,sample,t=now();
  try{
   if(typeof e.detail!=='string'||e.detail.length>2048)return;
   packet=JSON.parse(e.detail);
   if(!packet||typeof packet!=='object'||Object.keys(packet).length!==2||!Number.isSafeInteger(packet.observedAt)||packet.observedAt<t-60000||packet.observedAt>t+5000||packet.observedAt<=last)return;
   if(lastSuccess>=0&&t-lastSuccess<8000)return;
   sample=api.observation(packet.sample);
  }catch{return;}
  const g=generation;busy=true;last=packet.observedAt;
  try{
   await publisher.publish(sample,packet.observedAt);
   if(g!==generation)return;
   if(!live()){reset('계정 변경 · 송신 중지');return;}
   lastSuccess=now();status.textContent='Firebase 상태 송신 성공 · '+new Date(lastSuccess).toLocaleTimeString('ko-KR');
  }catch{
   if(g===generation){if(!live())reset('계정 변경 · 송신 중지');else status.textContent='서버 송신 실패 · 다음 새 관측 대기';}
  }finally{if(g===generation)busy=false;}
 }
 on.onclick=e=>{
  if(e?.isTrusted!==true||on.disabled||active)return;
  const x=session();if(!enabled||!x){detach();return;}
  try{
   active=x;publisher=createPublisher(()=>live());buttons();status.textContent='AF의 직접 전송 승인 대기';
   const started=now();
   timer=win.setInterval(()=>{if(!live())reset('계정 변경 · 송신 중지');else if(now()-(lastSuccess<0?started:lastSuccess)>=90000)status.textContent='AF 연결 또는 서버 송신 확인 필요 · 최신 상태 미수신';},5000);
  }catch{reset('송신 준비 실패');}
 };
 off.onclick=e=>{if(e?.isTrusted===true)reset('사용자 송신 중지',true);};
 doc.addEventListener(EVENT,receive);
 win.addEventListener('pagehide',()=>reset('페이지 종료 · 송신 중지'));
 win.addEventListener('pageshow',buttons);
 reset();return Object.freeze({reset});
}
return Object.freeze({mount,EVENT,STOP});
});
