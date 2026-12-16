/* Remote monitor reader only. No page-triggered publishing or game commands. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HubAfMonitorUI=factory();})(globalThis,function(){
'use strict';
const stateNames={idle:'대기',running:'실행 중',stopped:'중지',restarting:'재시작 중',error:'오류'},errorNames={none:'없음',engine:'엔진',safety:'안전 중지',connection:'연결',unknown:'미확인'};
const goalNames={ability0:'일반 특성 1',ability1:'일반 특성 2',hidden:'숨은 특성',passive:'패시브',cost:'코스트',nature:'성격',candy:'사탕'},goalStatus=['미지정','미확인','진행 중','완료'];
function mount({doc,win,api,enabled=false,session,createReader,now=Date.now,interval=10000}={}){
 const $=id=>doc.getElementById('afMonitor'+id),on=$('On'),off=$('Off'),status=$('Status'),updated=$('Updated'),sample=$('Sample');
 const run=$('Run'),target=$('Target'),counts=$('Counts'),queue=$('Queue'),error=$('Error'),goals=$('Goals');
 if([on,off,status,updated,sample,run,target,counts,queue,error,goals].some(x=>!x)||typeof session!=='function'||typeof createReader!=='function'||typeof api?.freshness!=='function')throw Error('MONITOR_UI_CONFIG');
 let reader=null,active=null,timer=null,generation=0,busy=false,last=null;
 const same=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.projectId===b.projectId&&a.epoch===b.epoch;
 const number=x=>x===null?'미확인':String(x);
 const species=x=>x===null?'미확인':'도감 #'+x;
 const signed=x=>x===null?'미확인':(x>0?'+':'')+x;
 function clear(){last=null;sample.hidden=true;updated.textContent='마지막 수신: —';for(const el of [run,target,counts,queue,error,goals])el.textContent='';}
 function buttons(){on.disabled=!enabled||!session()||!!active;off.disabled=!active;}
 function health(data,kind){
  if(!data)return;
  const v=data.sample,t=now(),fresh=kind==='recent'&&api.freshness(data,t)==='recent';
  const age=Number.isSafeInteger(t)&&t>=data.observedAt?Math.floor((t-data.observedAt)/1000):null;
  const duration=age===null?'경과 미확인':age<60?age+'초 전':age<3600?Math.floor(age/60)+'분 전':Math.floor(age/3600)+'시간 '+Math.floor(age%3600/60)+'분 전';
  updated.textContent='마지막 수신: '+new Date(data.updatedAt).toLocaleString('ko-KR')+' · 관측 '+duration;
  const label=v.error==='safety'&&v.state==='running'?'안전 정체 경고 · 복구 재평가 중':v.error==='safety'&&v.state==='stopped'?'안전 복구 실패 가능 · PC 확인 필요':v.error==='none'?'없음':errorNames[v.error];
  error.textContent=(fresh?'오류: ':'마지막 기록 오류: ')+label;
  run.textContent=(fresh?'상태: ':'마지막 기록 상태: ')+stateNames[v.state]+' · 층수: '+number(v.wave);
 }
 function render(data,kind){last=data;if(!data){clear();return;}
  const v=data.sample;sample.hidden=false;updated.textContent='마지막 수신: '+new Date(data.updatedAt).toLocaleString('ko-KR');
  run.textContent='상태: '+stateNames[v.state]+' · 층수: '+number(v.wave);
  target.textContent='현재 대상: '+species(v.speciesId);
  counts.textContent='사탕 '+number(v.candyHave)+' / '+number(v.candyNeed)+' · 사탕 순증 '+signed(v.candyDelta)+' · 바우처 순증 '+signed(v.voucherDelta);
  queue.textContent='대기 '+number(v.queueRemaining)+' · 완료 '+number(v.queueCompleted)+' · 최근 완료 '+species(v.lastCompletedSpeciesId);
  health(data,kind);
  goals.textContent=Object.keys(goalNames).map(k=>goalNames[k]+': '+goalStatus[v.goals[k]]).join('\n');
 }
 function reset(message){generation++;try{reader?.close();}catch{}reader=null;active=null;busy=false;if(timer!==null){win.clearInterval(timer);timer=null;}clear();status.textContent=!enabled?'개발 후보 · 연결 비활성':message??(session()?'현재 Google 계정 · 조회 시작 필요':'Google 로그인 필요');buttons();}
 async function poll(){if(!active||busy)return;if(!same(active,session())){reset('계정 변경 · 조회 중지');return;}
  const g=generation;busy=true;
  try{const result=await reader.read();if(g!==generation)return;if(!same(active,session())){reset('계정 변경 · 조회 중지');return;}
   render(result.data,result.status);status.textContent=({missing:'게시된 PC 상태 없음',recent:'최근 수신 · 읽기 전용',stale:'연결 끊김 또는 오래된 상태 · 마지막 기록', 'clock-unknown':'시각 확인 불가 · 상태 신뢰 금지'})[result.status]??'상태 확인 불가';
  }catch{if(g===generation){if(!same(active,session()))reset('계정 변경 · 조회 중지');else{status.textContent='서버 조회 실패 · '+(last?'마지막 기록만 표시':'수신 기록 없음');health(last,'failed');}}}
  finally{if(g===generation)busy=false;}
 }
 on.onclick=e=>{if(e?.isTrusted!==true||on.disabled||active)return;const x=session();if(!enabled||!x)return;try{
  active=x;reader=createReader(()=>same(active,session()));status.textContent='서버 조회 중…';buttons();timer=win.setInterval(()=>{if(!same(active,session())){reset('계정 변경 · 조회 중지');return;}if(last){const kind=api.freshness(last,now());if(kind!=='recent'&&status.textContent==='최근 수신 · 읽기 전용')status.textContent=kind==='clock-unknown'?'시각 확인 불가 · 상태 신뢰 금지':'연결 끊김 또는 오래된 상태 · 마지막 기록';health(last,status.textContent==='최근 수신 · 읽기 전용'?kind:'historical');}void poll();},interval);void poll();
 }catch{reset('상태 조회 준비 실패');}};
 off.onclick=e=>{if(e?.isTrusted===true)reset('사용자 조회 중지');};
 win.addEventListener('pagehide',()=>reset('페이지 종료 · 조회 중지'));win.addEventListener('pageshow',()=>buttons());
 reset();return Object.freeze({reset});
}
return Object.freeze({mount});
});
