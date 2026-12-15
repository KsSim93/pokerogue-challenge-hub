/* Settings-only UI. The cloud capability is deployment-gated; JSON editing
 * works locally even when cloud is off. No game or execution permissions. */
(function(root){'use strict';
function mount({doc,win,api,enabled,session,createController,download}){
 const $=id=>doc.getElementById(id),panel=$('afSettingsPanel');if(!panel||!api)return null;
 const note=t=>$('afSettingsStatus').textContent=t;
 let loaded=null,observed=false,busy=false,epoch=0,bound=null;
 const labels={interval:'실행 간격(ms)',hours:'실행 시간(h)',maxWave:'최대 층',heal:'회복',revive:'부활',autoSwitch:'자동 교체',collect:'수집',natureMode:'성격 모드',protectRare:'희귀 보호',rotate:'로테이션',mystery:'미스터리',biomeMode:'바이옴'};
 const editor=$('afSettingsEditor'),file=$('afSettingsFile'),consent=$('afSettingsConsent');
 function current(){const x=session();return x?{uid:x.uid,epoch:x.epoch,projectId:x.projectId}:null;}
 const sameSession=(a,b)=>!!a&&!!b&&a.uid===b.uid&&a.epoch===b.epoch&&a.projectId===b.projectId;
 function refresh(){
  let valid=false,draft=null;try{draft=api.decodeLocal(editor.value);valid=true}catch{}
  editor.disabled=busy;file.disabled=busy;consent.disabled=busy;
  $('afSettingsExport').disabled=!valid||busy;
  $('afSettingsRead').disabled=!enabled||!session()||busy;
  $('afSettingsSave').disabled=!enabled||!sameSession(bound,current())||!observed||!valid||!consent.checked||busy;
  $('afSettingsRemote').textContent=observed?(loaded?'서버 revision '+loaded.revision:'서버 설정 없음'):'서버 확인 전';
  $('afSettingsLoadRemote').disabled=!enabled||!observed||!loaded||busy||!sameSession(bound,current());
  const fmt=x=>x===null?'미설정':String(x);
  $('afSettingsDiff').textContent=!observed?'':!valid&&editor.value.trim()?'편집 중인 JSON이 유효하지 않습니다. 서버 조회만 수행했습니다.':api.differences(draft,loaded?.values??null).filter(r=>r.state!=='same').map(r=>labels[r.key]+': 편집 '+fmt(r.local)+' / 서버 '+fmt(r.remote)).join('\n')||'설정 차이 없음';
 }
 function reset(message){epoch++;loaded=null;bound=null;observed=false;busy=false;editor.value='';file.value='';consent.checked=false;$('afSettingsPreview').textContent='';note(message);refresh();}
 function show(raw){const values=api.decodeLocal(raw);editor.value=JSON.stringify({schema:1,values},null,2);preview();return values;}
 function preview(){consent.checked=false;try{const v=api.decodeLocal(editor.value);$('afSettingsPreview').textContent=Object.entries(v).map(([k,x])=>labels[k]+': '+String(x)).join('\n');}catch{$('afSettingsPreview').textContent='유효한 설정 JSON 필요';}refresh();}
 editor.addEventListener('input',preview);consent.onchange=refresh;
 file.onchange=async e=>{
  if(!e.isTrusted||busy)return;
  const n=++epoch,identity=current(),draft=editor.value,stillCurrent=()=>n===epoch&&((identity===null&&current()===null)||sameSession(identity,current()));
  busy=true;consent.checked=false;refresh();
  try{
   const f=file.files?.[0];if(!f||file.files.length!==1||f.size<1||f.size>8192)throw Error('SIZE');
   const raw=await f.text();if(n!==epoch)return;
   if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');
   const values=api.decodeLocal(raw),next=JSON.stringify({schema:1,values},null,2);
   if(editor.value!==draft){note('편집 내용 변경 · 가져오기 취소 · 기존 내용 유지');return;}
   if(draft.trim()&&draft!==next&&!win.confirm('편집창의 현재 설정을 가져온 파일로 교체할까요? AF 실제 설정에는 적용하지 않습니다.')){note('파일 가져오기 취소 · 기존 편집 내용 유지');return;}
   if(n!==epoch)return;if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');
   if(editor.value!==draft){note('편집 내용 변경 · 가져오기 취소 · 기존 내용 유지');return;}
   show(next);note('설정 파일 확인 완료 · 서버에 저장하지 않았습니다.');
  }catch{if(n===epoch){if(!stillCurrent())return reset('계정 변경 · 다시 조회 필요');note('파일 확인 실패 · 기존 편집 내용 및 서버 설정 유지');}}
  finally{if(n===epoch){if(!stillCurrent())reset('계정 변경 · 다시 조회 필요');else{file.value='';busy=false;refresh();}}}
 };
 $('afSettingsExport').onclick=e=>{if(!e.isTrusted||busy)return;try{const values=api.decodeLocal(editor.value);download(JSON.stringify({schema:1,values},null,2),'pokerogue-af-settings-v1.json');note('AF 설정 JSON 내보내기');}catch{note('유효한 설정 파일 필요');}};
 $('afSettingsLoadRemote').onclick=e=>{
  if(!e.isTrusted||$('afSettingsLoadRemote').disabled||busy||!loaded||!sameSession(bound,current()))return;
  if(editor.value.trim()&&!win.confirm('편집창의 현재 설정을 서버 설정으로 교체할까요? AF 실제 설정에는 적용하지 않습니다.'))return;
  if(!sameSession(bound,current()))return reset('계정 변경 · 다시 조회 필요');
  show(JSON.stringify({schema:1,values:loaded.values}));note('서버 설정을 편집창에 가져왔습니다 · AF 설정 변경 없음');
 };
 async function operation(e,save){
  if(!e.isTrusted||!enabled||!session()||busy||(save&&(!observed||!consent.checked||!sameSession(bound,current()))))return;
  let selected;try{if(save)selected=api.decodeLocal(editor.value);}catch{return;}
  const n=++epoch,identity=session(),same=()=>{const s=session();return n===epoch&&s&&s.uid===identity.uid&&s.epoch===identity.epoch&&s.projectId===identity.projectId;};
  busy=true;refresh();consent.checked=false;
  try{
    const ctl=createController(),result=save?await ctl.save({expectedRevision:loaded?.revision??null,selected,confirmed:true}):await ctl.read();
    if(!same())return;loaded=save?result.profile:result;bound=current();observed=true;
    // Read keeps even an invalid, unsaved draft intact.
    if(save&&loaded)show(JSON.stringify({schema:1,values:loaded.values}));
    note(save?'서버 저장 및 재조회 확인':loaded?'서버 설정 조회 완료 · 편집 내용 유지 · 차이 확인':'서버 설정 없음 · 파일을 선택한 뒤 명시적으로 저장하세요.');
  }catch{if(same()){observed=false;loaded=null;bound=null;note('서버 확인 실패 또는 충돌 · 다시 조회하세요. 기존 설정 유지');}}
  finally{if(same()){busy=false;refresh();}}
 }
 $('afSettingsRead').onclick=e=>operation(e,false);$('afSettingsSave').onclick=e=>operation(e,true);
 reset(enabled?'Google 로그인 후 조회 가능':'클라우드 연결 비활성 · 설정 JSON 편집/내보내기만 가능');
 return Object.freeze({reset});
}
root.HubAfSettingsUI=Object.freeze({mount});
})(globalThis);
