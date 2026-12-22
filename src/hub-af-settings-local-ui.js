'use strict';
(function(){
  const $=id=>document.getElementById(id),api=window.HubAFSettingsLocal,codec=window.HubAFSettingsProfile,lock='hub.af.settings.local.v1';
  const status=message=>{$('afPrefStatus').textContent=message;};
  const labels={interval:'간격(ms)',hours:'시간(h)',maxWave:'중지 층수',heal:'HP·PP 회복',revive:'부활',autoSwitch:'전략 교체',collect:'자동 포획',natureMode:'성격 수집',protectRare:'희귀 보호',rotate:'완료 파티원 교체',mystery:'미스터리',biomeMode:'바이옴'};
  const fmt=x=>x===null?'없음':typeof x==='boolean'?(x?'켜짐':'꺼짐'):String(x);
  let local,pending=null,generation=0,busy=false,observed=0,observedToken=null,available=false,directUntil=0;
  const trusted=e=>e?.isTrusted===true;
  function reset(){pending=null;$('afPrefConsent').checked=false;$('afPrefSave').disabled=true;$('afPrefDiff').textContent='';}
  function restoreEligibility(){const button=$('afPrefRestoreSend');button.disabled=!available||busy||!observed||button.dataset?.afBound!=='1';}
  function render(){
    const {state:b,token}=local.snapshot();observed=b.revision;observedToken=token;available=true;
    const select=$('afPrefRevision');select.replaceChildren();for(const e of [...b.entries].reverse()){const o=document.createElement('option');o.value=String(e.revision);o.textContent='백업 '+e.revision+' · '+e.profile.exportedAt;select.append(o);}
    $('afPrefHistory').textContent=b.entries.length?'최근 '+b.entries.length+'개 보관 · 최신 #'+b.revision:'저장된 프로필 없음';
    $('afPrefExport').disabled=!b.entries.length||busy;$('afPrefClear').disabled=!b.entries.length||busy||!navigator.locks?.request;restoreEligibility();
  }
  function showError(e){status('처리 실패 · '+(e?.code??'STORAGE_ERROR')+' · 정상 저장본을 임의로 덮어쓰지 않음');}
  function inspect(raw){
    reset();try{if(!available)throw Error('unavailable');const p=local.inspect(raw),profile=codec.parse(raw);
      $('afPrefDiff').textContent=p.changes.length?p.changes.map(x=>labels[x.key]+': '+fmt(x.from)+' → '+fmt(x.to)).join('\n'):'기존 백업과 동일한 설정';
      pending={raw:JSON.stringify(profile),revision:p.revision,token:p.token,changed:p.changed};
      status(p.changed?'변경 사항 확인 후 저장에 동의하세요.':'변경 없음 · 새 리비전 생성 안 함');
    }catch(e){showError(e);}
  }
  function eligibility(){$('afPrefSave').disabled=busy||!available||!pending?.changed||!$('afPrefConsent').checked||!navigator.locks?.request;restoreEligibility();}
  async function exclusive(work){if(!navigator.locks?.request)throw Object.assign(Error('LOCK_UNAVAILABLE'),{code:'LOCK_UNAVAILABLE'});return navigator.locks.request(lock,work);}
  try{local=api.create(window.localStorage);render();status(navigator.locks?.request?'로컬 백업 준비 완료':'동시 저장 보호 기능 미지원 · 읽기/내보내기만 가능');}catch(e){available=false;showError(e);}
  $('afPrefFile').onchange=async e=>{
    if(!trusted(e)||busy)return;const token=++generation,f=$('afPrefFile').files[0];reset();if(!f)return;
    try{if(f.size>8192)throw Object.assign(Error('SIZE'),{code:'SIZE'});const raw=await f.text();if(token===generation)inspect(raw);}catch(e){if(token===generation)showError(e);}finally{if(token===generation)$('afPrefFile').value='';}
  };
  $('afPrefParse').onclick=e=>{if(!trusted(e)||busy)return;generation++;inspect($('afPrefPaste').value);$('afPrefPaste').value='';};
  $('afPrefReceiveOn').addEventListener('click',e=>{if(trusted(e))directUntil=Date.now()+120000;});
  $('afPrefReceiveOff').addEventListener('click',e=>{if(trusted(e))directUntil=0;});
  $('afPrefDiscard').onclick=e=>{if(!trusted(e)||busy)return;generation++;reset();status('미리보기 취소 · 백업 유지');};
  document.addEventListener('pokerogue-hub:af-settings:preview:v1',e=>{if(!directUntil||Date.now()>=directUntil)return;directUntil=0;if(busy||pending?.changed){status('미확인 설정이 있어 수신하지 않음 · 미리보기 저장 또는 취소 후 다시 전송하세요');return;}generation++;inspect(e.detail);});
  document.addEventListener('pokerogue-hub:af-settings:restore-ready:v1',restoreEligibility);
  document.addEventListener('pokerogue-hub:af-settings:restore-request:v1',e=>{
    const nonce=e.detail,button=$('afPrefRestoreSend');if(!available||busy||button.disabled||typeof nonce!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(nonce))return;
    try{const {state:b,token}=local.snapshot();if(token!==observedToken)throw Object.assign(Error('CONFLICT'),{code:'CONFLICT'});const selected=b.entries.find(x=>x.revision===Number($('afPrefRevision').value));if(!selected)throw Error('NOT_FOUND');const raw=JSON.stringify(codec.parse(JSON.stringify(selected.profile)));
      document.dispatchEvent(new CustomEvent('pokerogue-hub:af-settings:restore-response:v1',{detail:JSON.stringify({nonce,raw})}));
    }catch(e){showError(e);}
  });
  $('afPrefConsent').onchange=eligibility;
  $('afPrefSave').onclick=async e=>{
    if(!trusted(e)||$('afPrefSave').disabled||busy||!pending)return;
    const p=pending,token=++generation;busy=true;eligibility();
    try{const result=await exclusive(()=>{if(token!==generation||!$('afPrefConsent').checked||pending!==p)throw Object.assign(Error('CONSENT_REQUIRED'),{code:'CONSENT_REQUIRED'});return local.save(p.raw,p.revision,p.token,true);});reset();status(result.changed?'로컬 백업 #'+result.revision+' 저장 완료':'변경 없음');}
    catch(e){reset();showError(e);}finally{busy=false;try{render();}catch(e){available=false;showError(e);}eligibility();}
  };
  $('afPrefExport').onclick=e=>{
    if(!trusted(e)||$('afPrefExport').disabled)return;let url,a;
    try{const revision=Number($('afPrefRevision').value),raw=local.exportRevision(revision);url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a=document.createElement('a');a.href=url;a.download='af-advanced-settings-backup-'+revision+'.json';document.body.append(a);a.click();status('AF 설정 가져오기용 JSON 다운로드 요청 완료');}
    catch(e){showError(e);}finally{a?.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),1000);}
  };
  $('afPrefClear').onclick=async e=>{
    if(!trusted(e)||busy||$('afPrefClear').disabled||!window.confirm('이 브라우저의 AF 설정 백업 이력만 삭제할까요?'))return;
    const revision=observed,baseToken=observedToken,token=++generation;busy=true;reset();restoreEligibility();
    try{await exclusive(()=>{if(token!==generation)throw Object.assign(Error('CONFLICT'),{code:'CONFLICT'});local.clear(revision,baseToken,true);});status('설정 백업 삭제 완료 · 도감/예약 데이터 유지');}
    catch(e){showError(e);}finally{busy=false;try{render();}catch(e){available=false;showError(e);}}
  };
  window.addEventListener('storage',e=>{if(e.key!==api.KEY&&e.key!==null)return;generation++;reset();try{render();status('다른 탭에서 백업 변경 · 가져오기 대기 취소');}catch(e){available=false;restoreEligibility();showError(e);}});
  window.addEventListener('pagehide',()=>{generation++;directUntil=0;reset();});
})();
