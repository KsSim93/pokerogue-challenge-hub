(() => {
  'use strict';
  const $=id=>document.getElementById(id),size=24;
  let schema=null,catalog=null,typeCatalog=null,excludedRoots=new Set(),manualRoots=new Set(),recordRoots=new Set(),recordStage=null,farmPage=0,result=null,page=0,generation=0,baseline=null,coverage=null,partyIds=[];
  const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=String(t);if(cls)n.className=cls;return n};
  const status=t=>{$('status').textContent=t};
  const val=v=>v===null||v===undefined?'미확인':String(v);
  const flag=(v,yes='해금',no='미해금')=>v===null?'미확인':v?yes:no;
  const names=['노력','외로움','용감','고집','개구쟁이','대담','온순','무사태평','장난꾸러기','촐랑','겁쟁이','성급','성실','명랑','천진난만','조심','의젓','냉정','수줍음','덜렁','차분','얌전','건방','신중','변덕'];
  function metrics(id,entries){$(id).replaceChildren(...entries.map(([k,v])=>{const n=node('div',undefined,'metric');n.append(node('small',k),node('b',val(v)));return n}));}
  function clear(){generation++;farmPage=0;$('farmGoal').value='passive';$('farmReference').checked=false;$('farmRows').replaceChildren();$('farmStatus').textContent='';$('farmPage').textContent='';resetChallenge();partyIds=[];$('partyFit').checked=false;$('partyMembers').replaceChildren();$('partyMetrics').replaceChildren();$('partyStatus').textContent='';$('partyClear').disabled=true;baseline=null;coverage=null;refreshCoverage();result=null;page=0;$('file').value='';$('paste').value='';$('result').hidden=true;for(const id of ['starterMetrics','dexMetrics','fieldMetrics','warnings','cards','statsOverview','statsProgress','statsDetail'])$(id).replaceChildren();for(const id of ['meta','count','page','warningCount'])$(id).textContent='';status(schema&&catalog?'준비 완료 · 파일 선택':'스키마/카탈로그 확인 필요');}
  function render(){
    if(!result)return;const starter=$('mode').value==='starter',key=starter?'owned':'caught';
    const opts=Object.fromEntries(['mode','search','owned','mapped','sort','passive','hidden','egg','nature','shiny','cost','forms'].map(id=>[id,$(id).value]));opts.warningsOnly=$('warningsOnly').checked;
    const farmLookup=starter&&/^#\d+$/.test(opts.search.trim());
    const rows=window.HubAfDexQuery.query(result,opts).filter(r=>farmLookup||!starter||matchesChallenge(r)).filter(r=>farmLookup||!starter||!$('partyFit').checked||partyCanAdd(r.speciesId)===null);
    const pages=Math.max(1,Math.ceil(rows.length/size));page=Math.max(0,Math.min(page,pages-1));$('count').textContent='표시 '+rows.length+'종 / 관측 '+(starter?result.starters.length:result.dexSpecies.length)+'종'+(farmLookup?' · ID 직접 검색 (편성 필터만 우회, 추가 제한 유지)':'');$('page').textContent=(page+1)+' / '+pages;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
    const frag=document.createDocumentFragment();
    for(const r of rows.slice(page*size,(page+1)*size)){
      const el=node('article',undefined,'mon');el.append(node('h3',r.displayName??r.speciesKey??('#'+r.speciesId)),node('small','#'+r.speciesId+' · '+(r.mapped?(r.catalogKey??'ID 일치'):'카탈로그 미확인')));
      const fields=[['관측 상태',flag(r[key],starter?'보유':'포획',starter?'미보유':'미포획')],['스타터 원종 ID',val(r.starterRootId)]];
      if(starter){
        const c=r.cost,p=r.passive;
        fields.push(['사탕',val(r.candy)],['패시브',flag(p.unlocked)+' / '+flag(p.enabled,'활성','비활성')],['패시브 필요 사탕',val(p.requiredCandy)],['패시브 부족 사탕',val(window.HubAfDexQuery.missingCandy(r,'passive'))],['특성 슬롯',r.abilities===null?'미확인':r.abilities.map(a=>(a.slot+1)+': '+(a.applicable===false?'해당 없음':flag(a.unlocked)+(a.applicable===null?' (적용 미확인)':' (적용 관측)'))).join(' · ')],['성격',r.natures===null?'미확인':r.natures.map(n=>names[n]).join(', ')||'확인된 해금 없음'],['알기술 슬롯',r.eggMoves===null?'미확인':r.eggMoves.map(a=>(a.index+1)+': '+flag(a.unlocked)+' / ID '+val(a.moveId)).join(' · ')],['기본 / 실제 코스트',val(c.base)+' / '+val(c.actualClassic)],['할인 단계',val(c.reductionStage)],['다음 할인 사탕',c.reductionStage===2?'해당 없음':val(c.nextReductionCandy)],['할인 부족 사탕',val(window.HubAfDexQuery.missingCandy(r,'discount'))],['이로치',flag(r.shiny.owned,'보유','미보유')+' / 등급 '+(r.shiny.variants===null?'미확인':r.shiny.variants.join(', ')||'없음')],['IV',['hp','atk','def','spatk','spdef','spd'].map((k,i)=>['HP','공','방','특공','특방','스피드'][i]+' '+val(r.ivs[k])).join(' / ')]);
      }else fields.push(['폼 관측',r.forms===null?'미확인':r.forms.map(f=>f.index+' '+val(f.key)+' / '+flag(f.caught,'포획','미포획')+' / 스타터 '+flag(f.starterSelectable,'선택 가능','선택 불가')).join(' · ')||'관측 없음']);
      const dl=node('dl');for(const [k,v] of fields)dl.append(node('dt',k),node('dd',v));el.append(dl);
      const w=result.warnings.filter(x=>x.scope===(starter?'starter':'dex')&&x.speciesId===r.speciesId);if(w.length)el.append(node('p',w.map(x=>x.code).join(' · '),'warning'));if(starter){const id=r.speciesId,bad=partyCanAdd(id),selected=partyIds.includes(id);if($('challengeType').value){const c=window.HubAfChallenge.classification(typeCatalog,id,$('challengeType').value);const names=c.matches.filter(x=>x!==id).map(x=>catalog[x]?.name??('#'+x));el.append(node('p',challengeLabels[c.kind]+(names.length?' · '+names.join(', '):'')+(c.formReview?' · 시작 폼 확인 필요':'')+(c.evolutionReview?.length?' · 목표 세대 외 진화: '+c.evolutionReview.map(x=>catalog[x]?.name??('#'+x)).join(', '):''),'muted'))}const b=node('button',selected?'파티에서 제거':bad?partyMessage(bad):'파티에 추가');b.disabled=!selected&&bad!==null;b.onclick=()=>{if(selected){partyIds=window.HubAfParty.remove(partyIds,id);refreshParty();render();return}const error=partyCanAdd(id);if(!error)partyIds=window.HubAfParty.add(result,partyIds,id).ids;refreshParty(error);render()};el.append(b)}frag.append(el);
    }
    if(!rows.length)frag.append(node('p','조건에 맞는 관측 없음','muted'));$('cards').replaceChildren(frag);
  }

  function refreshCoverage(){
    $('baselineSet').disabled=!coverage;$('baselineClear').disabled=!baseline;
    $('baselineStatus').textContent=baseline?'기준: AF '+baseline.afVersion+' · '+baseline.capturedAt+' · 관측 가능 여부 비교 전용':'비교 기준 없음';
    if(!coverage){$('coverageDetails').replaceChildren();return}
    const table=node('table'),head=node('thead'),hr=node('tr');
    for(const t of baseline?['필드','기준 확인/대상','현재 확인/대상','신규 확인','확인 소실','공통 비교']:['필드','확인/대상','미확인','제외'])hr.append(node('th',t));
    head.append(hr);table.append(head);const body=node('tbody');
    const diffs=baseline?new Map(window.HubAfCoverage.compare(baseline,coverage).map(d=>[d.id,d])):null;
    for(const r of coverage.entries){const tr=node('tr'),d=diffs?.get(r.id);tr.append(node('td',r.label));const vals=d?[d.before+'/'+d.beforeEligible,d.after+'/'+d.afterEligible,d.gained,d.lost,d.comparable]:[r.known+'/'+(r.known+r.unknown),r.unknown,r.excluded];for(const v of vals)tr.append(node('td',v));body.append(tr)}
    table.append(body);$('coverageDetails').replaceChildren(table);
  }
  $('baselineSet').onclick=()=>{if(!coverage)return;baseline=coverage;refreshCoverage()};
  $('baselineClear').onclick=()=>{baseline=null;refreshCoverage()};


  const partyLabels={UNMAPPED:'ID 매핑 미확인',NOT_OWNED:'미보유 스타터',OWNERSHIP_UNKNOWN:'보유 여부 미확인',COST_UNKNOWN:'실제 코스트 미확인',COST_CONFLICT:'코스트 불일치',DUPLICATE_SPECIES:'이미 선택한 종',PARTY_FULL:'최대 6종',OVER_BUDGET:'10코스트 초과',SHARED_ROOT_REVIEW:'원종이 같은 스타터 포함 · 게임에서 확인 필요',INVALID:'선택 조건 확인 필요',USED_FAMILY:'기존 사용 계열 제외',TYPE_REVIEW:'목표 조건 불일치 / 미확인',FORM_REVIEW:'폼 조건 확인 필요',NEED_DIRECT:'기본형 조건 일치 스타터 먼저 추가'};
  const partyMessage=e=>partyLabels[e]??'선택 조건 확인 필요';

  const challengeLabels={all:'일반 클래식',direct:'기본형 조건 일치',evolution:'진화 후 목표 조건 후보',form:'폼 확인 후보',none:'목표 조건 미일치',unknown:'조건 미확인'};

  function updateExcluded(){excludedRoots=new Set([...manualRoots,...recordRoots])}
  function clearRecords(message=''){
    recordStage=null;recordRoots=new Set();updateExcluded();
    $('recordsConsent').checked=false;$('recordsRead').disabled=true;$('recordsApply').disabled=true;
    $('recordsStatus').textContent=message;$('recordsPreview').replaceChildren();
  }
  $('recordsConsent').onchange=()=>{if(!$('recordsConsent').checked){clearRecords();refreshParty();render();return}$('recordsRead').disabled=false};
  $('recordsRead').onclick=()=>{
    if(!result||!$('recordsConsent').checked)return;
    try{
      const raw=window.localStorage.getItem(window.HubAfRecords.KEY);
      if(raw===null)throw Error('이 브라우저에 기존 HUB 기록이 없습니다');
      recordStage=window.HubAfRecords.parse(raw,typeCatalog,catalog,window.HubAfChallenge.exclusions);
      $('recordsApply').disabled=recordStage.roots.size===0;
      $('recordsStatus').textContent='완료 기록 '+recordStage.entries.length+'개 · 제외 후보 '+recordStage.roots.size+'계열 · 미해결 '+recordStage.unresolved.length+'개 · 파티 기록 없음 '+recordStage.empty+'개 · 적용 전 확인';
      $('recordsPreview').replaceChildren(...recordStage.entries.map(e=>{
        const el=node('p',undefined,'muted'),name=e.kind==='gen'?e.key+'세대':(window.HubAfChallenge.types.includes(e.key)?$('challengeType').options?.length?Array.from($('challengeType').options).find(o=>o.value===e.key)?.textContent??e.key:e.key:e.key);
        el.textContent=name+' · '+(e.matched.map(m=>m.name).join(', ')||'일치 없음')+(e.unresolved.length?' · 미해결: '+e.unresolved.join(', '):'');
        return el;
      }));
    }catch(e){recordStage=null;$('recordsApply').disabled=true;$('recordsPreview').replaceChildren();$('recordsStatus').textContent='불러오기 실패: '+e.message+' · 기존 적용은 유지'}
  };
  $('recordsApply').onclick=()=>{if(!result||!recordStage||!$('recordsConsent').checked)return;recordRoots=new Set(recordStage.roots);updateExcluded();$('recordsStatus').textContent='기존 완료 기록 '+recordRoots.size+'계열 제외 적용 · 미해결 '+recordStage.unresolved.length+'개 미적용';page=0;refreshParty();render()};
  $('recordsClear').onclick=()=>{clearRecords();page=0;refreshParty();render()};
  window.addEventListener('storage',e=>{if(e.key===null||e.key===window.HubAfRecords?.KEY){if(recordStage||recordRoots.size){clearRecords('기존 HUB 기록 변경 감지 · 다시 확인 필요');page=0;refreshParty();render()}}});

  function resetChallenge(){
    manualRoots=new Set();clearRecords();$('challengeType').value='';$('challengeScope').value='all';$('usedSpecies').value='';$('usedStatus').textContent='';$('challengeStatus').textContent='';
  }
  function matchesChallenge(r){
    if(excludedRoots.has(typeCatalog[r.speciesId]?.root))return false;
    const t=$('challengeType').value;
    if(!t)return true;
    const c=window.HubAfChallenge.classification(typeCatalog,r.speciesId,t),scope=$('challengeScope').value;
    return scope==='all'?['direct','evolution','form'].includes(c.kind):c.kind===scope;
  }
  function partyCanAdd(id){
    return window.HubAfParty.canAdd(result,partyIds,id)??window.HubAfChallenge.canAdd(typeCatalog,partyIds,id,$('challengeType').value,excludedRoots);
  }
  $('challengeType').onchange=()=>{if($('challengeType').value){$('mode').value='starter';modeControls()}$('challengeScope').value='all';page=0;refreshParty();render()};
  $('challengeScope').onchange=()=>{page=0;render()};
  $('usedApply').onclick=()=>{if(!result)return;const x=window.HubAfChallenge.exclusions(typeCatalog,catalog,$('usedSpecies').value.slice(0,4096));manualRoots=x.roots;updateExcluded();$('usedStatus').textContent='제외 계열 '+x.roots.size+'개 · 일치 '+x.matched.map(m=>m.name).join(', ')+(x.unresolved.length?' · 미해결(미적용): '+x.unresolved.join(', '):'');page=0;refreshParty();render()};
  $('usedClear').onclick=()=>{manualRoots=new Set();updateExcluded();$('usedSpecies').value='';$('usedStatus').textContent='';page=0;refreshParty();render()};

  function refreshParty(error=null){
    if(!result)return;
    const p=window.HubAfParty.inspect(result,partyIds),ch=window.HubAfChallenge.check(typeCatalog,partyIds,$('challengeType').value,excludedRoots);
    $('challengeStatus').textContent=$('challengeType').value?'기본형 일치 '+ch.direct+'종 · 진화 후보 '+ch.members.filter(x=>x.kind==='evolution').length+'종 · '+(ch.issues.length?ch.issues.map(partyMessage).join(' / '):'고정 소스 기준 참고 편성')+(ch.members.some(x=>x.formReview)?' · 시작 폼 확인 필요':'')+(ch.members.some(x=>x.evolutionReview?.length)?' · 목표 세대 외 진화 주의':''):ch.issues.map(partyMessage).join(' / ');
    metrics('partyMetrics',[['사용 코스트',val(p.total)+' / 10'],['남은 코스트',val(p.remaining)],['편성',p.count+' / 6']]);
    $('partyClear').disabled=!partyIds.length;
    $('partyStatus').textContent=error?partyMessage(error):p.issues.length||ch.issues.length?[...p.issues,...ch.issues].map(partyMessage).join(' · '):p.count?'관측 코스트 기준 편성 가능 · 게임 내 최종 확인 필요':'스타터를 선택하세요.';
    $('partyMembers').replaceChildren(...p.members.map(m=>{const el=node('div',undefined,'party-member'),b=node('button','제거');b.setAttribute('aria-label',m.name+' 제거');b.onclick=()=>{partyIds=window.HubAfParty.remove(partyIds,m.id);refreshParty();render()};el.append(node('span',m.name+' · '+val(m.cost)),b);return el}));
  }
  $('partyClear').onclick=()=>{partyIds=[];refreshParty();render()};
  $('partyFit').onchange=()=>{if($('partyFit').checked){$('mode').value='starter';modeControls()}page=0;render()};


  function renderStats(r){
    const s=window.HubAfStats.summarize(r),percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'미확인';
    const ratio=x=>x.yes+'/'+x.known+' ('+percent(x.yes,x.known)+')';
    metrics('statsOverview',[['스타터 보유 (확인 기준)',ratio(s.starterOwnership)],['종 도감 포획 (확인 기준)',ratio(s.dexCaught)],['보유 스타터 통계 대상',s.owned]]);
    const bar=(label,x)=>{const el=node('div',undefined,'stat-row'),head=node('div',undefined,'stat-label');head.append(node('strong',label),node('span',ratio(x)));const track=node('div',undefined,'stat-track');for(const [n,cls] of [[x.yes,'stat-yes'],[x.no,'stat-no']]){const seg=node('span',undefined,cls);seg.style.width=(x.total?100*n/x.total:0)+'%';track.append(seg)}el.append(head,track,node('small','완료 '+x.yes+' · 미완료 '+x.no+' · 미확인 '+x.unknown+' · 해당 없음 '+(x.excluded??0)));return el};
    $('statsProgress').replaceChildren(...s.rows.map(x=>bar(x.label,x)));
    const details=[bar('알기술 슬롯',s.eggSlots),bar('적용 특성 슬롯',s.ability)];
    details.push(node('p','할인 단계: '+s.discount.map((n,i)=>i+'회 '+n+'종').join(' / ')+' / 미확인 '+s.discountUnknown+'종'));
    details.push(node('p','보유 스타터 실제 코스트 분포'));for(const b of s.costBuckets)details.push(node('p',b.label+' : '+b.count+'종'));
    details.push(node('small','코스트 미확인 '+s.costUnknown+' · 불일치 '+s.costConflicts+' · 매핑 제외 스타터 '+s.unmappedStarters+' / 종 '+s.unmappedDex+' · 보유 미확인 '+s.starterOwnership.unknown+' / 포획 미확인 '+s.dexCaught.unknown));
    details.push(node('small','비율은 확인된 값(완료+미완료) 기준이며, 막대 전체는 해당 없음 제외 관측 대상입니다. 청록 완료 / 회색 미완료 / 배경 미확인.'));
    $('statsDetail').replaceChildren(...details);
  }


  function renderFarm(){
    if(!result)return;
    const goal=$('farmGoal').value,f=window.HubAfFarm.recommendations(result,goal,$('farmReference').checked);
    const pages=Math.max(1,Math.ceil(f.rows.length/12));farmPage=Math.max(0,Math.min(farmPage,pages-1));
    $('farmStatus').textContent='후보 '+f.rows.length+'종 (참고 '+f.rows.filter(x=>x.source==='reference').length+'종) · 완료 '+f.complete+' · 미확인 '+f.unknown+' · 해당 없음 '+f.notApplicable+' · 보유/매핑 제외 '+f.excluded+(f.referenceBlocked?' · 게임 리비전 불일치로 참고 가격 차단':'');
    $('farmPage').textContent=(farmPage+1)+' / '+pages;$('farmPrev').disabled=farmPage===0;$('farmNext').disabled=farmPage>=pages-1;
    $('farmRows').replaceChildren(...f.rows.slice(farmPage*12,(farmPage+1)*12).map(r=>{
      const el=node('article',undefined,'mon'),b=node('button','개별 도감 검색');el.append(node('h3',r.name),node('small','#'+r.id+' · '+r.detail),node('p','보유 사탕 '+val(r.candy)));
      if(goal==='passive'||goal==='discount')el.append(node('p',(r.source==='reference'?'참고 예상 부족 사탕 ':'관측 필요량 기준 부족 사탕 ')+r.missing+' / 필요 '+r.required,r.source==='reference'?'warning':'success'));
      if(goal==='egg')el.append(node('small','미해금 슬롯 적은 순'));
      if(goal==='hidden')el.append(node('small','보유 사탕 많은 순 · 해금 소요량 순위 아님'));
      b.onclick=()=>{$('mode').value='starter';$('filterReset').onclick();$('search').value='#'+r.id;page=0;render();$('dexPanel').scrollIntoView?.({block:'start'})};
      el.append(b);return el
    }));
    if(!f.rows.length)$('farmRows').append(node('p','현재 조건에서 추천 가능한 관측값 없음. 미확인 가격은 참고 가격 옵션으로 별도 조회할 수 있습니다.','muted'));
  }
  $('farmGoal').onchange=$('farmReference').onchange=()=>{farmPage=0;renderFarm()};
  $('farmPrev').onclick=()=>{farmPage--;renderFarm()};$('farmNext').onclick=()=>{farmPage++;renderFarm()};

  function accept(text){
    const parsed=window.HubAfDraft.parse(text,schema),r=window.HubAfDraftReport.inspect(parsed,catalog);result=r;farmPage=0;$('farmReference').checked=false;renderFarm();renderStats(r);resetChallenge();partyIds=[];$('partyFit').checked=false;refreshParty();page=0;coverage=window.HubAfCoverage.capture(r);refreshCoverage();
    $('meta').textContent='AF '+r.afVersion+' · '+r.capturedAt+' · '+(r.identity==='unverified'?'계정 미확인':'계정 확인 주장 (검증 안 됨)')+' · '+r.coverage.observedMode+' (전체 범위 검증 안 됨) · 게임 리비전 '+(r.gameRevision?'관측됨':'미확인');
    const stat=(s,yes,no)=>[['관측',s.observed],['ID 매핑',s.mapped],[yes,s.yes],[no,s.no],['미확인',s.unknown]];
    metrics('starterMetrics',stat(r.starterStats,'보유','미보유'));metrics('dexMetrics',stat(r.dexStats,'포획','미포획'));
    const c=r.counts;metrics('fieldMetrics',[['사탕',c.candyKnown],['패시브 필요량',c.passiveCostKnown],['실제 코스트',c.classicCostKnown],['특성 적용 여부',c.abilityApplicabilityKnown],['알기술 ID',c.eggMoveIdsKnown],['이로치',c.shinyKnown],['폼 관측',c.formsKnown],['스타터 원종',c.rootKnown]]);
    $('warningCount').textContent='카탈로그 진단 '+r.warnings.length+'건 (구조 검증과 별개)';$('warnings').replaceChildren(...r.warnings.slice(0,200).map(w=>node('p',w.scope+' '+(w.speciesId??'')+' · '+w.code,'warning')));
    if(r.warnings.length>200)$('warnings').append(node('p','나머지는 개별 카드에서 확인','muted'));$('result').hidden=false;render();status('구조 검증 성공 · 미리보기만 표시 · 저장/업로드 안 함');
  }
  function fail(e){status('가져오기 실패: '+e.message+(result?' · 이전 정상 결과 유지':''));}
  $('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;const token=++generation;try{if(f.size>2097152)throw Error('2 MiB 제한');const t=await f.text();if(token===generation)accept(t)}catch(e){if(token===generation)fail(e)}finally{if(token===generation)$('file').value=''}};
  $('parse').onclick=()=>{generation++;try{accept($('paste').value);$('paste').value=''}catch(e){fail(e)}};$('clear').onclick=clear;
  const starterOnlySorts=new Set(['candy-desc','cost-asc','passive-gap','discount-gap']);
  function modeControls(){
    const starter=$('mode').value==='starter';$('starterFilters').hidden=!starter;$('dexFilters').hidden=starter;
    for(const option of $('sort').options)if(starterOnlySorts.has(option.value))option.disabled=!starter;
    if(!starter&&starterOnlySorts.has($('sort').value))$('sort').value='id';
  }
  for(let i=0;i<names.length;i++){const o=node('option',names[i]);o.value=String(i);$('nature').append(o)}
  const filterIds=['mode','search','owned','mapped','sort','passive','hidden','egg','nature','shiny','cost','forms','warningsOnly'];
  for(const id of filterIds)$(id).addEventListener(id==='search'?'input':'change',()=>{page=0;if(id==='mode'){modeControls();if($('mode').value==='dex')$('partyFit').checked=false}render()});
  $('filterReset').onclick=()=>{for(const id of filterIds){if(id==='mode')continue;if(id==='warningsOnly')$(id).checked=false;else $(id).value=id==='search'?'':id==='sort'?'id':'all'}page=0;modeControls();render()};
  modeControls();$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};
  window.addEventListener('pagehide',clear);
  (async()=>{try{
    const [s,c,t]=await Promise.all(['docs/af-integration/draft.2/snapshot.schema.json','af-preview-catalog.json','af-challenge-type-catalog.json'].map(async path=>{const r=await fetch(path,{credentials:'omit'});if(!r.ok)throw Error('asset');return r.json()}));
    if(typeof window.HubAfDraft?.parse!=='function'||typeof window.HubAfDraftReport?.inspect!=='function'||typeof window.HubAfCoverage?.capture!=='function'||typeof window.HubAfDexQuery?.query!=='function'||typeof window.HubAfParty?.inspect!=='function'||typeof window.HubAfStats?.summarize!=='function'||typeof window.HubAfChallenge?.validate!=='function'||typeof window.HubAfRecords?.parse!=='function'||typeof window.HubAfFarm?.recommendations!=='function')throw Error('validator unavailable');
    if(s.properties?.contractRevision?.const!=='draft.2'||c.revision!=='915fae1ee3b3994f29e72bfd42ce7779100252f8'||Object.keys(c.species??{}).length!==1084)throw Error('asset revision');
    typeCatalog=window.HubAfChallenge.validate(t,c);schema=s;catalog=c.species;$('file').disabled=$('parse').disabled=false;status('준비 완료 · draft.2 구조 검증 · 1,084종 기준 카탈로그');
  }catch{status('스키마/카탈로그 초기화 실패 · 새로고침 필요')}})();
})();