/* Settings-only UI. The cloud capability is deployment-gated; JSON editing
 * works locally even when cloud is off. No game or execution permissions. */
(function(root){'use strict';
function mount({doc,win,api,localApi,profileApi,enabled,session,createController,download}){
 const $=id=>doc.getElementById(id),panel=$('afSettingsPanel');if(!panel||!api)return null;
 const note=t=>$('afSettingsStatus').textContent=t;
 let loaded=null,observed=false,busy=false,epoch=0,bound=null,previous=null,historyStatus='이력 확인 전';
 const labels={interval:'실행 간격(ms)',hours:'실행 시간(h)',maxWave:'최대 층',heal:'회복',revive:'부활',autoSwitch:'자동 교체',collect:'수집',natureMode:'성격 모드',protectRare:'희귀 보호',rotate:'로테이션',mystery:'미스터리',biomeMode:'바이옴'};
 const editor=$('afSettingsEditor'),file=$('afSettingsFile'),consent=$('afSettingsConsent'),compareFile=$('afSettingsCompareFile');
 const localSelect=$('afSettingsLocalRevision'),localLoad=$('afSettingsLocalLoad'),localRefresh=$('afSettingsLocalRefresh'),localReceive=$('afSettingsCloudToLocal'),localStatus=$('afSettingsLocalStatus');
 let local=null,localObserved=null;try{if(localApi&&profileApi&&[localSelect,localLoad,localRefresh,localReceive,localStatus].every(Boolean))local=localApi.create(win.localStorage);}catch{}
 function decodeInput(raw){try{return api.decodeLocal(raw);}catch(e){if(!profileApi)throw e;return api.values(profileApi.parse(raw).values);}}
 function fullProfile(values){return JSON.stringify(profileApi.parse(JSON.stringify({schema:2,scope:'advanced-preferences',sourceRevision:0,sourceUpdatedAt:null,exportedAt:new Date().toISOString(),values})));}
 function readLocal(){if(!local)return;try{localObserved=local.snapshot();const old=localSelect.value;localSelect.replaceChildren();for(const entry of [...localObserved.state.entries].reverse()){const option=doc.createElement('option');option.value=String(entry.revision);option.textContent='백업 #'+entry.revision+' · '+entry.profile.exportedAt;localSelect.append(option);}if(localObserved.state.entries.some(x=>String(x.revision)===old))localSelect.value=old;localStatus.textContent=localObserved.state.entries.length?'브라우저 설정 이력 · Google 계정과 연결되지 않은 로컬 데이터':'저장된 로컬 프로필 없음';}catch{localObserved=null;localStatus.textContent='로컬 백업 확인 실패 · 기존 데이터 유지';}}
 function refreshLocal(){if(!local)return;localRefresh.disabled=busy;localLoad.disabled=busy||!localObserved?.state.entries.length;localReceive.disabled=busy||!enabled||!observed||!loaded||!sameSession(bound,current())||!win.navigator?.locks?.request;try{if(!localReceive.disabled)fullProfile(loaded.values);}catch{localReceive.disabled=true;}}
 let comparison=null,comparisonSession=null,compareStatus='AF 파일 선택 전';
 function current(){const x=session();return x?{uid:x.uid,epoch:x.epoch,projectId:x.projectId}:null;}
 const sameSession=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.epoch===b.epoch&&a.projectId===b.projectId;
 const sameOptional=(a,b)=>a===null&&b===null||sameSession(a,b);
 function clearComparison(){comparison=null;comparisonSession=null;compareFile.value='';compareStatus='AF 파일 선택 전';}
 function clearHistory(){previous=null;historyStatus='이력 확인 전';}
 function refresh(){
  if(bound&&!sameSession(bound,current()))return reset('계정 변경 · 다시 조회 필요');
  if(comparison&&!sameOptional(comparisonSession,current()))clearComparison();
  let valid=false,draft=null;try{draft=api.decodeLocal(editor.value);valid=true}catch{}
  editor.disabled=busy;file.disabled=busy;consent.disabled=busy;
  $('afSettingsExport').disabled=!valid||busy;
  $('afSettingsRead').disabled=!enabled||!session()||busy;
  $('afSettingsSave').disabled=!enabled||!sameSession(bound,current())||!observed||!valid||!consent.checked||busy||!!loaded&&Object.keys(draft??{}).every(k=>Object.hasOwn(loaded.values,k)&&loaded.values[k]===draft[k]);
  refreshLocal();
  $('afSettingsRemote').textContent=observed?(loaded?'서버 revision '+loaded.revision:'서버 설정 없음'):'서버 확인 전';
  $('afSettingsLoadRemote').disabled=!enabled||!observed||!loaded||busy||!sameSession(bound,current());
  $('afSettingsExportRemote').disabled=$('afSettingsLoadRemote').disabled;
  const fmt=x=>x===null?'미설정':String(x);
  compareFile.disabled=busy;$('afSettingsCompareClear').disabled=busy||!comparison;
  $('afSettingsCompareStatus').textContent=compareStatus;
  const remoteObserved=observed&&sameSession(bound,current());
  const cv=comparison?api.compareAfExport(comparison,{editor:valid?draft:null,remote:remoteObserved?loaded?.values??null:null,remoteObserved}):null;
  $('afSettingsCompareRows').textContent=cv?cv.rows.map(r=>labels[r.key]+': AF '+fmt(r.af)+' / 편집 '+(valid?fmt(r.editor):'미확인')+' / 서버 '+(remoteObserved?fmt(r.remote):'미확인')).join('\n'):'';
  const canHistory=enabled&&observed&&!!loaded&&sameSession(bound,current());
  $('afSettingsReadPrevious').disabled=!canHistory||busy;
  $('afSettingsLoadPrevious').disabled=!canHistory||!previous||previous.headRevision!==loaded?.revision||busy;
  $('afSettingsExportPrevious').disabled=$('afSettingsLoadPrevious').disabled;
  $('afSettingsHistoryStatus').textContent=historyStatus;
  $('afSettingsHistoryDiff').textContent=canHistory&&previous?api.differences(previous.profile.values,loaded.values).filter(r=>r.state!=='same').map(r=>labels[r.key]+': 이전 '+fmt(r.local)+' / 현재 '+fmt(r.remote)+(r.state==='remote-only'?' (현재 값 유지)':'')).join('\n')||'설정 차이 없음':'';
  $('afSettingsDiff').textContent=!observed?'':!valid&&editor.value.trim()?'편집 중인 JSON이 유효하지 않습니다. 서버 조회만 수행했습니다.':api.differences(draft,loaded?.values??null).filter(r=>r.state!=='same').map(r=>labels[r.key]+': 편집 '+fmt(r.local)+' / 서버 '+fmt(r.remote)).join('\n')||'설정 차이 없음';
 }
 function reset(message){epoch++;loaded=null;bound=null;observed=false;busy=false;clearHistory();clearComparison();editor.value='';file.value='';consent.checked=false;$('afSettingsPreview').textContent='';note(message);refresh();}
 function show(raw){const values=api.decodeLocal(raw);editor.value=JSON.stringify({schema:1,values},null,2);preview();return values;}
 function preview(){consent.checked=false;try{const v=api.decodeLocal(editor.value);$('afSettingsPreview').textContent=Object.entries(v).map(([k,x])=>labels[k]+': '+String(x)).join('\n');}catch{$('afSettingsPreview').textContent='유효한 설정 JSON 필요';}refresh();}
 editor.addEventListener('input',preview);consent.onchange=refresh;
 compareFile.onchange=async e=>{
  if(!e.isTrusted||busy)return;
  const n=++epoch,identity=current(),same=()=>n===epoch&&sameOptional(identity,current());
  busy=true;consent.checked=false;compareStatus='AF 비교 파일 확인 중';refresh();
  try{
   const f=compareFile.files?.[0];if(!f||compareFile.files.length!==1||f.size<1||f.size>8192)throw Error('SIZE');
   const raw=await f.text();if(!same())return;
   const values=decodeInput(raw);comparison=JSON.stringify({schema:1,values});comparisonSession=identity;
   compareStatus='AF 파일 확인 완료 · 읽기 전용 · 계정/최신 상태 미검증';
  }catch{if(same())compareStatus='비교 파일 확인 실패 · 기존 비교 및 편집 내용 유지';}
  finally{if(n===epoch){if(!sameOptional(identity,current()))reset('계정 변경 · 다시 조회 필요');else{compareFile.value='';busy=false;refresh();}}}
 };
 $('afSettingsCompareClear').onclick=e=>{if(!e.isTrusted||busy)return;clearComparison();refresh();};
 file.onchange=async e=>{
  if(!e.isTrusted||busy)return;
  const n=++epoch,identity=current(),draft=editor.value,stillCurrent=()=>n===epoch&&((identity===null&&current()===null)||sameSession(identity,current()));
  busy=true;consent.checked=false;refresh();
  try{
   const f=file.files?.[0];if(!f||file.files.length!==1||f.size<1||f.size>8192)throw Error('SIZE');
   const raw=await f.text();if(n!==epoch)return;
   if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');
   const values=decodeInput(raw),next=JSON.stringify({schema:1,values},null,2);
   if(editor.value!==draft){note('편집 내용 변경 · 가져오기 취소 · 기존 내용 유지');return;}
   if(draft.trim()&&draft!==next&&!win.confirm('편집창의 현재 설정을 가져온 파일로 교체할까요? AF 실제 설정에는 적용하지 않습니다.')){note('파일 가져오기 취소 · 기존 편집 내용 유지');return;}
   if(n!==epoch)return;if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');
   if(editor.value!==draft){note('편집 내용 변경 · 가져오기 취소 · 기존 내용 유지');return;}
   show(next);note('설정 파일 확인 완료 · 서버에 저장하지 않았습니다.');
  }catch{if(n===epoch){if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');note('파일 확인 실패 · 기존 편집 내용 및 서버 설정 유지');}}
  finally{if(n===epoch){if(!stillCurrent())reset('계정 변경 · 다시 조회 필요');else{file.value='';busy=false;refresh();}}}
 };
 $('afSettingsExport').onclick=e=>{if(!e.isTrusted||busy)return;try{const values=api.decodeLocal(editor.value);download(JSON.stringify({schema:1,values},null,2),'pokerogue-af-settings-v1.json');note('AF 설정 JSON 내보내기');}catch{note('유효한 설정 파일 필요');}};
 function exportSnapshot(e,historical){
  const control=$(historical?'afSettingsExportPrevious':'afSettingsExportRemote');
  if(!e.isTrusted||control.disabled||busy||!enabled||!observed||!loaded||!sameSession(bound,current()))return;
  const identity=current(),head=loaded,view=previous,n=epoch;
  if(historical&&(!view||view.headRevision!==head.revision))return;
  try{
   const values=api.values(historical?view.profile.values:head.values);
   const raw=JSON.stringify({schema:1,values},null,2);
   if(n!==epoch||!sameSession(identity,current())||!sameSession(bound,current())||loaded!==head||!observed||(historical&&previous!==view))return;
   download(raw,historical?'pokerogue-af-settings-previous-v1.json':'pokerogue-af-settings-server-v1.json');
   note('조회한 설정 JSON 백업 · 편집 및 서버 설정 변경 없음');
  }catch{note('설정 백업 실패 · 기존 설정 유지');}
 }
 $('afSettingsExportRemote').onclick=e=>exportSnapshot(e,false);
 $('afSettingsExportPrevious').onclick=e=>exportSnapshot(e,true);
 $('afSettingsLoadRemote').onclick=e=>{
  if(!e.isTrusted||$('afSettingsLoadRemote').disabled||busy||!loaded||!sameSession(bound,current()))return;
  if(editor.value.trim()&&!win.confirm('편집창의 현재 설정을 서버 설정으로 교체할까요? AF 실제 설정에는 적용하지 않습니다.'))return;
  if(!sameSession(bound,current()))return reset('계정 변경 · 다시 조회 필요');
  show(JSON.stringify({schema:1,values:loaded.values}));note('서버 설정을 편집창에 가져왔습니다 · AF 설정 변경 없음');
 };
 $('afSettingsReadPrevious').onclick=async e=>{
  if(!e.isTrusted||$('afSettingsReadPrevious').disabled||busy||!enabled||!loaded||!observed||!sameSession(bound,current()))return;
  const n=++epoch,identity=current(),head=loaded,valid=()=>n===epoch&&sameSession(identity,current())&&sameSession(bound,current())&&loaded===head&&observed;
  clearHistory();historyStatus='직전 설정 확인 중';busy=true;consent.checked=false;refresh();
  try{
   const result=await createController().readPrevious({expectedRevision:head.revision});
   if(!valid())return;
   if(result===null){historyStatus='보존된 직전 설정 없음';return;}
   if(result?.historical!==true||result.authorized!==false||result.headRevision!==head.revision||!head.parentRevision||result.profile?.revision!==head.parentRevision||!Number.isFinite(result.profile.updatedAt)||!Number.isFinite(head.updatedAt)||result.profile.updatedAt<0||result.profile.updatedAt>head.updatedAt)throw Error('HISTORY');
   const values=api.values(result.profile.values);
   previous=Object.freeze({headRevision:head.revision,profile:Object.freeze({revision:result.profile.revision,updatedAt:result.profile.updatedAt,values})});
   historyStatus='직전 revision '+previous.profile.revision+' · '+new Date(previous.profile.updatedAt).toISOString();
  }catch{
   if(valid()){clearHistory();observed=false;loaded=null;bound=null;historyStatus='직전 설정 확인 실패 또는 변경 · 서버 다시 조회 필요';}
  }finally{
   if(n===epoch){if(!sameSession(identity,current()))reset('계정 변경 · 다시 조회 필요');else{busy=false;refresh();}}
  }
 };
 $('afSettingsLoadPrevious').onclick=e=>{
  if(!e.isTrusted||$('afSettingsLoadPrevious').disabled||busy||!enabled||!observed||!loaded||!previous||previous.headRevision!==loaded.revision||!sameSession(bound,current()))return;
  const n=epoch,identity=current(),head=loaded,view=previous,draft=editor.value;
  if(!win.confirm('직전 설정을 편집창에 가져올까요? 기존 편집 내용은 교체되며 서버 및 AF 실제 설정은 변경되지 않습니다.'))return;
  if(n!==epoch)return;
  if(!sameSession(identity,current())||!sameSession(bound,current()))return reset('계정 변경 · 다시 조회 필요');
  if(loaded!==head||previous!==view||editor.value!==draft||!observed)return;
  show(JSON.stringify({schema:1,values:view.profile.values}));note('직전 설정 미리보기 · 서버 저장은 별도 확인 · 이전에 없던 서버 필드는 유지');
 };
 async function operation(e,save){
  if(!e.isTrusted||!enabled||!session()||busy||(save&&(!observed||!consent.checked||!sameSession(bound,current()))))return;
  let selected;try{if(save)selected=api.decodeLocal(editor.value);}catch{return;}
  if(save&&loaded&&Object.keys(selected).every(k=>Object.hasOwn(loaded.values,k)&&loaded.values[k]===selected[k])){note('변경 없음 · 서버 요청 생략');return;}
  const n=++epoch,identity=current(),same=()=>n===epoch&&sameSession(identity,current());
  clearHistory();busy=true;consent.checked=false;refresh();
  try{
    const ctl=createController(),result=save?await ctl.save({expectedRevision:loaded?.revision??null,selected,confirmed:true}):await ctl.read();
    if(!same())return;loaded=save?result.profile:result;bound=current();observed=true;
    // Read keeps even an invalid, unsaved draft intact.
    if(save&&loaded)show(JSON.stringify({schema:1,values:loaded.values}));
    note(save?(result.state==='unchanged'?'변경 없음 · 서버 재조회 확인':'서버 저장 및 재조회 확인'):loaded?'서버 설정 조회 완료 · 편집 내용 유지 · 차이 확인':'서버 설정 없음 · 파일을 선택한 뒤 명시적으로 저장하세요.');
  }catch{if(same()){observed=false;loaded=null;bound=null;note('서버 확인 실패 또는 충돌 · 다시 조회하세요. 기존 설정 유지');}}
  finally{if(n===epoch){if(!sameSession(identity,current()))reset('계정 변경 · 다시 조회 필요');else{busy=false;refresh();}}}
 }
 if(local){
  localRefresh.onclick=e=>{if(e.isTrusted&&!busy){readLocal();refresh();}};
  localLoad.onclick=e=>{
   if(!e.isTrusted||busy||localLoad.disabled||!localObserved)return;
   const identity=current(),n=epoch,selected=localSelect.value,draft=editor.value,seen=localObserved;
   try{
    const snap=local.snapshot();if(snap.token!==seen.token)throw Error('CONFLICT');
    const entry=snap.state.entries.find(x=>String(x.revision)===selected);if(!entry)throw Error('NOT_FOUND');
    const raw=JSON.stringify({schema:1,values:decodeInput(JSON.stringify(entry.profile))});
    if(!win.confirm('이 브라우저의 선택한 백업을 편집창에 가져올까요? 게임 계정 및 Google 계정의 동일성은 확인하지 않습니다. 서버에 저장되지 않습니다.'))return;
    if(n!==epoch||!sameOptional(identity,current())||editor.value!==draft||localSelect.value!==selected||local.snapshot().token!==seen.token)return note('문맥 변경 · 가져오기 취소');
    show(raw);note('로컬 설정 미리보기 · 서버 저장은 별도 동의 필요');
   }catch{readLocal();refresh();note('로컬 백업 변경 또는 오류 · 다시 선택하세요');}
  };
  localReceive.onclick=async e=>{
   if(!e.isTrusted||busy||localReceive.disabled||!observed||!loaded||!sameSession(bound,current()))return;
   const identity=current(),head=loaded,n=++epoch,valid=()=>n===epoch&&sameSession(identity,current())&&sameSession(bound,current())&&observed&&loaded===head;
   try{
    const raw=fullProfile(head.values),p=local.inspect(raw);
    if(!win.confirm('조회한 Google 계정 설정을 이 브라우저에 별도 백업할까요? 로컬 이력은 계정별로 격리되지 않으며 AF는 변경되지 않습니다.'))return;
    if(!valid())return;
    busy=true;consent.checked=false;refresh();
    const result=await win.navigator.locks.request(localApi.KEY,()=>{if(!valid())throw Error('SESSION_CHANGED');return local.save(raw,p.revision,p.token,true);});
    if(valid()){readLocal();note(result.changed?'서버 조회본 로컬 백업 완료 · 개인 도감 화면에서 AF로 전달 가능':'같은 내용의 로컬 백업이 이미 있습니다.');}
   }catch{if(valid())note('로컬 백업 실패 또는 충돌 · 기존 설정 유지');}
   finally{if(n===epoch){busy=false;if(!sameSession(identity,current()))reset('계정 변경 · 다시 조회 필요');else refresh();}}
  };
  win.addEventListener('storage',e=>{if(e.key===localApi.KEY||e.key===null){readLocal();refresh();}});
  readLocal();
 }
 $('afSettingsRead').onclick=e=>operation(e,false);$('afSettingsSave').onclick=e=>operation(e,true);
 reset(enabled?'Google 로그인 후 조회 가능':'클라우드 연결 비활성 · 설정 JSON 편집/내보내기만 가능');
 return Object.freeze({reset});
}
root.HubAfSettingsUI=Object.freeze({mount});
})(globalThis);
