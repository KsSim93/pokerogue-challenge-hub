/* Settings-only UI. The cloud capability is deployment-gated; JSON editing
 * works locally even when cloud is off. No game or execution permissions. */
(function(root){'use strict';
function mount({doc,win,api,enabled,session,createController,download}){
 const $=id=>doc.getElementById(id),panel=$('afSettingsPanel');if(!panel||!api)return null;
 const note=t=>$('afSettingsStatus').textContent=t;
 let loaded=null,observed=false,busy=false,epoch=0;
 const labels={interval:'실행 간격(ms)',hours:'실행 시간(h)',maxWave:'최대 층',heal:'회복',revive:'부활',autoSwitch:'자동 교체',collect:'수집',natureMode:'성격 모드',protectRare:'희귀 보호',rotate:'로테이션',mystery:'미스터리',biomeMode:'바이옴'};
 const editor=$('afSettingsEditor'),file=$('afSettingsFile'),consent=$('afSettingsConsent');
 function refresh(){
  let valid=false;try{api.decodeLocal(editor.value);valid=true}catch{}
  editor.disabled=busy;file.disabled=busy;consent.disabled=busy;
  $('afSettingsExport').disabled=!valid||busy;
  $('afSettingsRead').disabled=!enabled||!session()||busy;
  $('afSettingsSave').disabled=!enabled||!session()||!observed||!valid||!consent.checked||busy;
  $('afSettingsRemote').textContent=observed?(loaded?'서버 revision '+loaded.revision:'서버 설정 없음'):'서버 확인 전';
 }
 function reset(message){epoch++;loaded=null;observed=false;busy=false;editor.value='';file.value='';consent.checked=false;$('afSettingsPreview').textContent='';note(message);refresh();}
 function show(raw){const values=api.decodeLocal(raw);editor.value=JSON.stringify({schema:1,values},null,2);preview();return values;}
 function preview(){consent.checked=false;try{const v=api.decodeLocal(editor.value);$('afSettingsPreview').textContent=Object.entries(v).map(([k,x])=>labels[k]+': '+String(x)).join('\n');}catch{$('afSettingsPreview').textContent='유효한 설정 JSON 필요';}refresh();}
 editor.addEventListener('input',preview);consent.onchange=refresh;
 file.onchange=async e=>{if(!e.isTrusted||busy)return;const n=++epoch;busy=true;consent.checked=false;editor.value='';preview();
  try{const f=file.files?.[0];if(!f||file.files.length!==1||f.size<1||f.size>8192)throw Error('SIZE');const raw=await f.text();if(n!==epoch)return;show(raw);note('설정 파일 확인 완료 · 서버에 저장하지 않았습니다.');}
  catch{if(n===epoch){editor.value='';preview();note('파일 확인 실패 · 서버 설정 변경 없음');}}finally{if(n===epoch){file.value='';busy=false;refresh();}}};
 $('afSettingsExport').onclick=e=>{if(!e.isTrusted||busy)return;try{const values=api.decodeLocal(editor.value);download(JSON.stringify({schema:1,values},null,2),'pokerogue-af-settings-v1.json');note('AF 설정 JSON 내보내기');}catch{note('유효한 설정 파일 필요');}};
 async function operation(e,save){
  if(!e.isTrusted||!enabled||!session()||busy||(save&&(!observed||!consent.checked)))return;
  let selected;try{if(save)selected=api.decodeLocal(editor.value);}catch{return;}
  const n=++epoch,identity=session(),same=()=>{const s=session();return n===epoch&&s&&s.uid===identity.uid&&s.epoch===identity.epoch&&s.projectId===identity.projectId;};
  busy=true;refresh();consent.checked=false;
  try{
    const ctl=createController(),result=save?await ctl.save({expectedRevision:loaded?.revision??null,selected,confirmed:true}):await ctl.read();
    if(!same())return;loaded=save?result.profile:result;observed=true;
    if(loaded)show(JSON.stringify({schema:1,values:loaded.values}));
    note(save?'서버 저장 및 재조회 확인':loaded?'서버 설정 조회 완료':'서버 설정 없음 · 파일을 선택한 뒤 명시적으로 저장하세요.');
  }catch{if(same()){observed=false;loaded=null;note('서버 확인 실패 또는 충돌 · 다시 조회하세요. 기존 설정 유지');}}
  finally{if(same()){busy=false;refresh();}}
 }
 $('afSettingsRead').onclick=e=>operation(e,false);$('afSettingsSave').onclick=e=>operation(e,true);
 reset(enabled?'Google 로그인 후 조회 가능':'클라우드 연결 비활성 · 설정 JSON 편집/내보내기만 가능');
 return Object.freeze({reset});
}
root.HubAfSettingsUI=Object.freeze({mount});
})(globalThis);
