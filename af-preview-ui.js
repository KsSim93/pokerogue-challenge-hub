/* Preview only. Intentionally no Firebase, localStorage, game or network upload. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  let catalog=null,catalogRevision=null,result=null,page=0,request=0;
  let bridge=null,bridgeAllowed=false;
  let profiles=null;
  const size=24;
  const setStatus=s=>{$('status').textContent=s};
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
  const value=v=>v===null?'미확인':String(v);
  const state=v=>v===null?'미확인':v?'해금':'미해금';
  const own=v=>v===null?'미확인':v?'보유':'미보유';
  const masks=(v,n)=>v===null?'미확인':Array.from({length:n},(_,i)=>(i+1)+': '+state(!!(v&(1<<i)))).join(' · ');
  const names=['노력','외로움','용감','고집','개구쟁이','대담','온순','무사태평','장난꾸러기','촐랑','겁쟁이','성급','성실','명랑','천진난만','조심','의젓','냉정','수줍음','덜렁','차분','얌전','건방','신중','변덕'];
  function clear(){stopBridge();profiles?.clearPending();refreshProfiles();request++;result=null;page=0;$('file').value='';$('paste').value='';$('result').hidden=true;$('cards').replaceChildren();$('issues').replaceChildren();$('meta').textContent='';$('metrics').replaceChildren();setStatus(catalog?'준비 완료 · 개인 기록에 저장하지 않음':'카탈로그 확인 필요 · 미매핑으로 검증 가능')}
  function render(){
    if(!result)return;
    const q=$('search').value.trim().toLowerCase(),o=$('ownedFilter').value,m=$('mapFilter').value;
    const rows=result.rows.filter(r=>(o==='all'||String(r.owned)===o)&&(m==='all'||r.catalogStarter!==true)&&(!q||[r.speciesId,r.speciesKey,r.displayName].some(x=>x!==null&&String(x).toLowerCase().includes(q))));
    const pages=Math.max(1,Math.ceil(rows.length/size));page=Math.min(page,pages-1);
    $('resultCount').textContent='표시 대상 '+rows.length+'종 / 관측 '+result.rows.length+'종';
    $('page').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
    const frag=document.createDocumentFragment();
    for(const r of rows.slice(page*size,(page+1)*size)){
      const el=node('article',undefined,'mon'),idLabel='#'+r.speciesId+' · '+(r.speciesKey??'미매핑');
      el.append(node('h3',r.displayName??r.speciesKey??('미매핑 #'+r.speciesId)),node('small',idLabel),node('p',own(r.owned)+' · '+(r.catalogStarter===true?'스타터 ID 일치':r.catalogStarter===false?'기준 카탈로그 비스타터':'ID 미확인'),r.owned===true?'success':'muted'));
      const dl=node('dl');
      const need=r.passiveUnlocked===false&&r.candy!==null&&r.passiveCandyRequired!==null?Math.max(0,r.passiveCandyRequired-r.candy):null;
      const pairs=[['사탕',value(r.candy)],['패시브',state(r.passiveUnlocked)+' / '+(r.passiveEnabled===null?'활성 미확인':r.passiveEnabled?'활성':'비활성')],['패시브 필요량',value(r.passiveCandyRequired)+(need===null?'':' (부족 '+need+')')],['일반 특성 슬롯',masks(r.abilityMask===null?null:r.abilityMask&3,2)],['숨특 슬롯',state(r.hiddenUnlocked)],['성격',r.natureIds===null?'미확인':r.natureIds.map(n=>names[n]+' (#'+n+')').join(', ')||'확인된 해금 없음'],['알기술 슬롯',masks(r.eggMoveMask,4)],['코스트 관측값',value(r.baseCost)+' → '+value(r.currentCost)],['감소 단계',value(r.costReduction)],['다음 감소 사탕',r.costReduction===2?'해당 없음':value(r.nextReductionCandyRequired)],['도감 IV',r.ivs===null?'미확인':['HP','공','방','특공','특방','스피드'].map((k,i)=>k+' '+r.ivs[i]).join(' / ')],['폼·이로치','미확인 (해석 보류)']];
      for(const [k,v] of pairs)dl.append(node('dt',k),node('dd',v));
      el.append(dl);const warnings=result.warnings.filter(w=>w.speciesId===r.speciesId);if(warnings.length)el.append(node('p',warnings.map(w=>w.code).join(' · '),'warning'));frag.append(el);
    }
    if(!rows.length)frag.append(node('p','조건에 맞는 관측 없음','muted'));
    $('cards').replaceChildren(frag);
  }
  function accept(text){const next=window.HubAfPreview.parse(text,catalog);applyPreview(next);}
  function applyPreview(next,stage=true){
    if(stage&&profiles){const status=profiles.stage(next);refreshProfiles();profileStatus(status==='APPROVAL_REQUIRED'?'새 데이터 · 프로필 확인 후 승인 필요':status==='REVIEW_REQUIRED'?'경고 또는 매핑 문제 · 프로필 반영 불가':'프로필 미선택 · 미리보기만 표시');}
    result=next;page=0;
    $('meta').textContent='AF '+next.afVersion+' · '+next.capturedAt+' (AF 기기 시각) · 카탈로그 '+(catalogRevision?.slice(0,7)??'미확인')+' · 계정 미바인딩 / 수집 범위 미검증';
    const metrics=Object.entries({관측:next.summary.observed,매핑:next.summary.mapped,보유:next.summary.owned,미보유:next.summary.notOwned,미확인:next.summary.unknownOwned});
    $('metrics').replaceChildren(...metrics.map(([k,v])=>{const n=node('div',undefined,'metric');n.append(node('small',k),node('b',v));return n}));
    $('issueCount').textContent='검증 경고 '+next.warnings.length+'건';
    $('issues').replaceChildren(...next.warnings.slice(0,300).map(w=>node('p',(w.speciesId===null?'전체':'#'+w.speciesId)+' · '+w.code,'warning')));
    if(next.warnings.length>300)$('issues').append(node('p','나머지 경고는 각 포켓몬 카드에서 확인하세요.','muted'));
    $('result').hidden=false;render();setStatus('검증 완료 · 관측 '+next.rows.length+'종 · 경고 '+next.warnings.length+'건 · 저장/업로드 안 함');
  }
  function failure(e){setStatus('가져오기 실패: '+e.message+(result?' · 이전 미리보기 유지':''))}
  $('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;stopBridge();profiles?.clearPending();refreshProfiles();const id=++request;try{if(f.size>window.HubAfPreview.MAX_BYTES)throw Error('JSON 크기 제한 초과 (2 MiB)');const t=await f.text();if(id===request)accept(t)}catch(e){if(id===request)failure(e)}finally{if(id===request)$('file').value=''}};
  $('parse').onclick=()=>{stopBridge();profiles?.clearPending();refreshProfiles();request++;try{accept($('paste').value);$('paste').value=''}catch(e){failure(e)}};
  $('clear').onclick=clear;
  for(const id of ['search','ownedFilter','mapFilter'])$(id).addEventListener(id==='search'?'input':'change',()=>{page=0;render()});
  $('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};

  const bridgeStatus=s=>{$('bridgeStatus').textContent=s};
  const emit=(name,data)=>document.dispatchEvent(new CustomEvent(name,{detail:JSON.stringify(data)}));
  function refreshBridge(){const r=bridge?.ready();$('bridgeOn').disabled=!bridgeAllowed||!catalog||!!r?.enabled;$('bridgeOff').disabled=!r?.enabled;if(r)emit(window.HubAfBridge.EVENTS.ready,r);}
  function stopBridge(){if(!bridge)return;bridge.disarm();refreshBridge();bridgeStatus('수신 꺼짐 · 미리보기만 유지');}
  function setupBridge(){
    const api=window.HubAfBridge;
    if(!api){bridgeStatus('브리지 스크립트 초기화 실패 · 새로고침 필요');return;}
    if(!api.allowed(location.href)){bridgeStatus('자동 전달은 지정된 HTTPS 테스트 주소에서만 지원');return;}
    if(typeof globalThis.crypto?.randomUUID!=='function'){bridgeStatus('브라우저의 보안 UUID 기능 미지원 · HTTPS 및 최신 브라우저 확인');return;}
    bridgeAllowed=true;
    if(!catalog){bridgeStatus('카탈로그 확인 실패 · 자동 수신 불가');return;}
    bridge=api.create({parse:text=>window.HubAfPreview.parse(text,catalog),apply:next=>{request++;applyPreview(next)},idFactory:()=>crypto.randomUUID()});
    $('bridgeOn').onclick=()=>{try{request++;profiles?.clearPending();refreshProfiles();bridge.arm();refreshBridge();bridgeStatus('수신 대기 · 이 탭에서 AF 데이터를 보내세요');}catch{stopBridge();bridgeStatus('수신 활성화 실패');}};
    $('bridgeOff').onclick=stopBridge;
    const hello=()=>{emit(api.EVENTS.ready,bridge.ready())};
    const receive=e=>{let raw;try{raw=e.detail}catch{return;}const ack=bridge.receive(raw);if(!ack)return;emit(api.EVENTS.ack,ack);if(bridge.ready().enabled&&ack.receiverId===bridge.ready().receiverId){bridgeStatus(ack.status==='PREVIEW_APPLIED'?'자동 수신 완료 · '+new Date().toLocaleTimeString('ko-KR')+' · Firebase 저장 안 함':ack.status==='DUPLICATE_PREVIEW'?'중복 전송 확인 · 기존 미리보기 유지':'자동 수신 보류 · '+ack.status);}};
    document.addEventListener(api.EVENTS.hello,hello);document.addEventListener(api.EVENTS.request,receive);
    window.addEventListener('pagehide',()=>{stopBridge();},{capture:true});
    window.addEventListener('pageshow',e=>{if(e.persisted)stopBridge()});
    refreshBridge();
  }


  const profileStatus=s=>{$('profileStatus').textContent=s};
  function refreshProfiles(){
    if(!profiles)return;
    const x=profiles.list(),p=x.profiles.find(p=>p.id===x.active);
    $('profileSelect').replaceChildren(...(x.profiles.length?x.profiles.map(p=>{const opt=node('option',p.name);opt.value=p.id;return opt}):[node('option','프로필 없음')]));
    if(p)$('profileSelect').value=p.id;
    $('profileSelect').disabled=!x.profiles.length;$('profileAdd').disabled=x.profiles.length>=5;$('profileReset').disabled=!x.profiles.length;
    $('profileMeta').textContent=p?p.name+' · 승인 리비전 '+p.revision+' · '+(p.observed===null?'아직 반영 없음':p.observed+'종 · '+p.capturedAt):'프로필 없음';
    $('profilePending').textContent=x.pending?'승인 대기: '+x.pending.observed+'종 · '+x.pending.capturedAt:'승인 대기 데이터 없음';
    $('profileConfirm').checked=false;$('profileConfirm').disabled=!x.pending;$('profileApprove').disabled=true;$('profileView').disabled=!p?.revision;
    const d=p?.delta;$('profileDelta').textContent=d?'최근 반영 변화: 신규 관측 '+d.added+'종 · 변경 '+d.changed+'종 · 사탕 증가 '+d.candyIncrease+'종 / 감소 '+d.candyDecrease+'종 · 패시브 해금 '+d.passiveUnlocked+'종 · 이번 미관측 '+d.notObserved+'종 · 미확인 전환 '+d.unknownFields+'필드':'';
  }
  function setupProfiles(){
    if(!window.HubAfProfiles||typeof globalThis.crypto?.randomUUID!=='function'){profileStatus('프로필 초기화 실패 · UUID 지원 확인');return}
    profiles=window.HubAfProfiles.create(()=>crypto.randomUUID());
    $('profileAdd').onclick=()=>{try{profiles.add($('profileName').value);$('profileName').value='';clear();profileStatus('새 프로필 생성 · 다시 수신 켜기 후 새 데이터 보내기');}catch(e){profileStatus(e.message)}};
    $('profileSelect').onchange=()=>{try{profiles.select($('profileSelect').value);clear();profileStatus('프로필 변경 · 이전 수신 및 승인 대기 무효화 · 다시 수신 켜기');}catch(e){profileStatus(e.message)}};
    $('profileConfirm').onchange=()=>{$('profileApprove').disabled=!$('profileConfirm').checked||!profiles.list().pending};
    $('profileApprove').onclick=()=>{if(!$('profileConfirm').checked)return;const x=profiles.list();const status=profiles.approve(x.pending?.generation);refreshProfiles();profileStatus(({APPROVED_IN_MEMORY:'승인 완료 · 현재 탭 메모리에만 반영',UNCHANGED:'변경 없음 · 기존 리비전 유지',STALE:'이전 수집 시각 · 반영 거부',CONFLICT:'동일 시각 다른 데이터 또는 리비전 충돌 · 반영 거부'})[status]??'승인 만료 · 새 데이터 필요');};
    $('profileView').onclick=()=>{const x=profiles.saved();if(!x)return;request++;$('file').value='';stopBridge();profiles.clearPending();refreshProfiles();applyPreview(x,false);profileStatus('승인된 도감 표시 · 자동 수신 꺼짐');};
    $('profileReset').onclick=()=>{if(!confirm('탭 안의 모든 테스트 프로필과 승인된 도감을 지울까요?'))return;profiles.reset();clear();profileStatus('모든 테스트 프로필 초기화 완료');};
    window.addEventListener('pagehide',()=>{profiles.reset();clear();profileStatus('페이지 이탈 · 테스트 프로필 초기화');});
    refreshProfiles();
  }

  setupProfiles();
  $('file').disabled=$('parse').disabled=true;
  (async()=>{try{const r=await fetch('af-preview-catalog.json',{credentials:'omit'});if(!r.ok)throw Error('catalog unavailable');const d=await r.json();if(d.revision!=='915fae1ee3b3994f29e72bfd42ce7779100252f8'||Object.keys(d.species??{}).length!==1084)throw Error('catalog revision');catalog=d.species;catalogRevision=d.revision;setStatus('준비 완료 · 1,084종 기준 ID 매핑 · 파일 선택')}
  catch{setStatus('카탈로그 로딩 실패 · 미매핑 상태로 검증 가능')}
  finally{$('file').disabled=$('parse').disabled=false;setupBridge()}})();
})();
