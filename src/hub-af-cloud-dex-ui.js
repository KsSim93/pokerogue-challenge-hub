/* Explicit cloud archive UI, injected session and controller. No SDK initialization. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCloudDexUI=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const IDS=['cloudDexStatus','cloudDexAccount','cloudDexRemote','cloudDexCandidate','cloudDexFile','cloudDexObserve','cloudDexPrepare','cloudDexUpload','cloudDexDownload','cloudDexDelete','cloudDexSendConsent','cloudDexSameAccount','cloudDexReplaceConsent','cloudDexDownloadConsent','cloudDexDeleteConsent'];
 const errors={AUTH_REQUIRED:'Google 로그인 필요',SESSION_CHANGED:'로그인 또는 작업 세션 변경 · 서버 상태 다시 확인',REMOTE_CHANGED:'다른 기기의 클라우드 도감 변경 · 다시 조회',INVALID_REMOTE:'클라우드 도감 형식 오류',CATALOG_REVISION:'카탈로그 버전 불일치',PAYLOAD_SIZE:'원문 UTF-8 700,000바이트 제한',INVALID_SNAPSHOT:'도감 구조 검증 실패',CATALOG_WARNING:'카탈로그 진단 차단',UNSUPPORTED_SNAPSHOT:'지원하지 않는 도감',CONFIRM_REQUIRED:'별도 동의 필요',REPLACE_REQUIRED:'교체 동의 필요',BUSY:'처리 중',PREPARE_REQUIRED:'파일 다시 준비 필요',OBSERVE_REQUIRED:'서버 다시 조회 필요','permission-denied':'클라우드 권한 또는 배포 규칙 확인','unavailable':'서버 연결 실패'};
 function mount({document,enabled=false,session,createController,download,window}){
   const e=Object.fromEntries(IDS.map(k=>[k,document.getElementById(k)]));if(IDS.some(k=>!e[k]))throw Error('cloud panel missing');
   const consent=['cloudDexSendConsent','cloudDexSameAccount','cloudDexReplaceConsent','cloudDexDownloadConsent','cloudDexDeleteConsent'];
   let controller=null,observation=null,prepared=null,generation=0,working=false,suspended=false;
   const say=t=>{e.cloudDexStatus.textContent=t};
   const active=()=>enabled&&!suspended&&!!session();
   const clearConsent=()=>{for(const k of consent)e[k].checked=false};
   const details=d=>!d?'서버 확인 전':!d.exists?'저장 도감 없음':'수집 '+d.capturedAt+' · AF '+d.afVersion+' · '+d.environmentId+' · '+d.bytes+' bytes · 저장 '+new Date(d.updatedAt.seconds*1000+Math.floor(d.updatedAt.nanoseconds/1000000)).toISOString()+' · 게임 계정 미확인';
   function refresh(){
     const s=enabled&&!suspended?session():null,ok=!!s&&!working;
     e.cloudDexAccount.textContent=!enabled?'개발 후보 · 연결 비활성':s?'Google 계정: '+(s.email||s.uid)+' · 프로젝트 '+s.projectId:'Google 로그인 필요';
     e.cloudDexRemote.textContent=details(observation);
     e.cloudDexCandidate.textContent=prepared?'준비 파일: 수집 '+prepared.candidate.capturedAt+' · AF '+prepared.candidate.afVersion+' · '+prepared.candidate.bytes+' bytes · 게임 계정 미확인':'업로드 파일 준비 전';
     e.cloudDexFile.disabled=!ok;e.cloudDexObserve.disabled=!ok;e.cloudDexPrepare.disabled=!ok||!observation||!e.cloudDexFile.files?.length;
     for(const k of consent)e[k].disabled=!ok;
     e.cloudDexSendConsent.disabled=e.cloudDexSameAccount.disabled=!ok||!prepared;
     e.cloudDexReplaceConsent.disabled=!ok||!prepared||!observation?.exists;
     e.cloudDexDownloadConsent.disabled=e.cloudDexDeleteConsent.disabled=!ok||!observation?.exists;
     e.cloudDexUpload.disabled=!ok||!prepared||!e.cloudDexSendConsent.checked||!e.cloudDexSameAccount.checked||(observation?.exists&&!e.cloudDexReplaceConsent.checked);
     e.cloudDexDownload.disabled=!ok||!observation?.exists||!e.cloudDexDownloadConsent.checked;
     e.cloudDexDelete.disabled=!ok||!observation?.exists||!e.cloudDexDeleteConsent.checked;
   }
   function reset(message='로그인 상태 변경 · 파일과 동의 초기화',clearFile=true){
     generation++;controller?.invalidate();controller=null;observation=null;prepared=null;clearConsent();if(clearFile)e.cloudDexFile.value='';say(enabled?message:'개발 후보 · 보안 규칙 및 실기기 검증 전 사용 불가');refresh();
   }
   function get(){if(!controller)controller=createController();return controller}
   function current(n){return n===generation&&active()}
   async function run(action){
     if(!active()||working)return;const n=generation;working=true;refresh();
     try{await action(n)}catch(err){if(current(n)){reset((errors[err?.code]??'처리 실패')+' · 서버 상태 다시 확인',false)}}
     finally{working=false;refresh()}
   }
   function click(id,fn){e[id].onclick=ev=>{if(!ev?.isTrusted||e[id].disabled||!active()||working)return;return fn()}}
   e.cloudDexFile.onchange=()=>{reset('파일 선택 변경 · 서버 상태 다시 확인',false)};
   for(const k of consent)e[k].onchange=refresh;
   click('cloudDexObserve',()=>run(async n=>{observation=null;prepared=null;clearConsent();const value=await get().observe();if(!current(n))return;observation=value;say('서버 도감 확인 완료 · 명시 작업 선택')}));
   click('cloudDexPrepare',()=>run(async n=>{const f=e.cloudDexFile.files?.[0];prepared=null;clearConsent();if(!f||f.size>700000)throw Object.assign(Error('PAYLOAD_SIZE'),{code:'PAYLOAD_SIZE'});const raw=await f.text();if(!current(n))return;prepared=get().prepareUpload({observationToken:observation.token,raw});say('원문 검증 완료 · 계정 및 교체 동의 후 업로드')}));
   click('cloudDexUpload',()=>run(async n=>{await get().upload({token:prepared.token,confirm:e.cloudDexSendConsent.checked,sameGameAccount:e.cloudDexSameAccount.checked,replace:e.cloudDexReplaceConsent.checked});if(current(n))reset('클라우드 도감 업로드 완료 · 다시 조회 필요')}));
   click('cloudDexDownload',()=>run(async n=>{const d=await get().download({observationToken:observation.token,confirm:e.cloudDexDownloadConsent.checked});if(!current(n))return;download(d.payload,'pokerogue-cloud-draft2.json');reset('JSON 다운로드 요청 · 개인 도감 화면에서 직접 가져오기')}));
   click('cloudDexDelete',()=>run(async n=>{await get().remove({observationToken:observation.token,confirm:e.cloudDexDeleteConsent.checked});if(current(n))reset('클라우드 도감 삭제 완료 · 로컬 및 챌린지 기록 유지')}));
   window.addEventListener('pagehide',()=>{suspended=true;reset('페이지 종료 · 클라우드 승인 초기화')});
   window.addEventListener('pageshow',ev=>{if(ev.persisted){suspended=false;reset('페이지 복귀 · 다시 조회 필요')}});
   reset('Google 로그인 후 서버 도감 직접 확인');
   return Object.freeze({reset,refresh});
 }
 return Object.freeze({mount});
});
