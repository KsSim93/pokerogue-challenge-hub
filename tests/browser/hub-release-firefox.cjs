'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {firefox}=require('playwright');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'preview/v1.2/draft2.html'),'utf8');
const address='https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html';
const key='pokerogue.challenge.hub.draft2.local.v1';
const uid=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const fixed=Date.now()-60000;
 function fixture(seq=1,candy=39){
 return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:uid(10000+seq),capturedAt:new Date(fixed).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId:'pokerogue-web',deviceId:uid(1),sessionId:uid(2),sequence:seq},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]};
 }
function missing(seq,candy,environmentId='pokerogue-web'){
 const p=fixture(seq,candy);p.capturedAt=new Date(fixed+seq*1000).toISOString();p.source.environmentId=environmentId;p.starters[0].speciesKey=p.dexSpecies[0].speciesKey=null;
 p.starters[0].abilities=[{slot:0,applicable:true,unlocked:true},{slot:1,applicable:false,unlocked:null},{slot:2,applicable:true,unlocked:false}];return p;
}
async function run(browser,viewport){
 const ctx=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
 try{
  const url=address+'?auto=true',errors=[],unexpected=[];
  await ctx.route('**/*',route=>{if(route.request().url()===url)return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});unexpected.push(route.request().url());return route.abort();});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);
  const el=id=>p.locator('#'+id),click=id=>el(id).click(),check=id=>el(id).check(),txt=id=>el(id).textContent();
  const importFile=async data=>{await el('file').setInputFiles({name:'dex.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});await p.waitForFunction(()=>document.getElementById('file').value===''&&!document.getElementById('queueProposalLoad').disabled);assert.match(await txt('status'),/구조 검증 성공/);};
  const download=async id=>{const [d]=await Promise.all([p.waitForEvent('download',{timeout:10000}),click(id)]);assert.equal(await d.failure(),null);return {filename:d.suggestedFilename(),raw:fs.readFileSync(await d.path(),'utf8')};};
  const storage=()=>p.evaluate(k=>localStorage.getItem(k),key);
  if(viewport.width<=480){
    const nav=p.locator('.hub-mobile-nav');
    const dims=await nav.evaluate(e=>({position:getComputedStyle(e).position,overflow:getComputedStyle(e).overflowX,client:e.clientWidth,scroll:e.scrollWidth,links:Array.from(e.querySelectorAll('a')).filter(a=>a.getClientRects().length).map(a=>a.getBoundingClientRect().height)}));
    assert.equal(dims.position,'sticky');assert.equal(dims.overflow,'auto');assert.ok(dims.scroll>dims.client);assert.ok(dims.links.every(h=>h>=44));
    await nav.getByText('저장·복원',{exact:true}).click();
    await p.waitForFunction(()=>location.hash==='#localDexPanel');
    const rect=await p.evaluate(()=>({nav:document.querySelector('.hub-mobile-nav').getBoundingClientRect().bottom,target:document.getElementById('localDexPanel').getBoundingClientRect().top}));
    assert.ok(rect.target>=rect.nav-1,'anchor hidden by sticky navigation');
    await p.evaluate(()=>window.scrollTo(0,0));
  }
  await p.evaluate(()=>localStorage.setItem('hub-release-fixture-sentinel','unchanged'));
  assert.equal(await el('result').isHidden(),true);assert.equal(await el('dexAutoOn').isDisabled(),true);
  assert.equal(await p.locator('.hub-mobile-nav a[href="#queueProposalPanel"]').isVisible(),false);
  const awaitNav=p.locator('.hub-mobile-nav .hub-await-link');
  assert.equal(await awaitNav.isVisible(),true);
  await awaitNav.click();await p.waitForFunction(()=>location.hash==='#bridgePanel');
  const first=missing(1,10);await importFile(first);assert.equal(await storage(),null);
  assert.equal(await p.locator('.hub-mobile-nav a[href="#queueProposalPanel"]').isVisible(),true);
  assert.equal(await awaitNav.isVisible(),false);
  await p.locator('.hub-mobile-nav a[href="#queueProposalPanel"]').click();
  await p.waitForFunction(()=>location.hash==='#queueProposalPanel');
  assert.equal(await p.locator('.queue-status-box #queueDirectStatus').count(),1);
  if(viewport.width<=480){
    const rect=await p.evaluate(()=>({nav:document.querySelector('.hub-mobile-nav').getBoundingClientRect().bottom,target:document.getElementById('queueProposalPanel').getBoundingClientRect().top}));
    assert.ok(rect.target>=rect.nav-1,'예약 영역이 고정 탐색에 가려지면 안 됨');
    assert.ok(await el('queueProposalConsent').evaluate(e=>e.parentElement.getBoundingClientRect().height>=44));
  }

  await el('queueProposalVersion').selectOption('2');
  for(const goal of ['passive','discount','hidden']){
   await el('queueProposalGoal').selectOption(goal);await click('queueProposalLoad');await el('queueProposalSpecies').selectOption('1');
   assert.equal(await el('queueProposalExport').isDisabled(),true);await check('queueProposalConsent');
   const d=await download('queueProposalExport'),q=JSON.parse(d.raw);
   assert.equal(d.filename,'hub-af-queue-plan-v2.json');assert.equal(q.version,2);assert.equal(q.snapshotId,first.snapshotId);assert.equal(q.items[0].goal,goal);assert.equal(q.items[0].priceSource,goal==='hidden'?'none':'reference');assert.equal(await el('queueProposalConsent').isChecked(),false);
  }
  // v3 selection requires independently observed missing slots and new consent.
  const ability=missing(5,10);ability.starters[0].abilities=[{slot:0,applicable:true,unlocked:false},{slot:1,applicable:true,unlocked:false},{slot:2,applicable:true,unlocked:false}];
  await importFile(ability);await el('queueProposalVersion').selectOption('3');
  if(viewport.width<=600){
    const layout=await p.evaluate(()=>{
      const box=document.getElementById('queueAbilityFields').getBoundingClientRect(),load=document.getElementById('queueProposalLoad').getBoundingClientRect(),filter=document.querySelector('#queueProposalPanel>.filters').getBoundingClientRect();
      return {below:load.top>=box.bottom-1,full:Math.abs(load.width-filter.width)<3,height:load.height,overflow:document.querySelector('#queueProposalPanel>.filters').scrollWidth>filter.width+1};
    });
    assert.equal(layout.below,true);assert.equal(layout.full,true);assert.ok(layout.height>=44&&layout.height<100);assert.equal(layout.overflow,false);
  }
  assert.equal(await el('queueProposalLoad').isDisabled(),true);
  await check('queueAbility0');await check('queueAbility1');await check('queueAbilityHidden');
  await click('queueProposalLoad');await el('queueProposalSpecies').selectOption('1');
  assert.equal(await el('queueProposalSend').isDisabled(),true);await check('queueProposalConsent');
  const v3=await download('queueProposalExport'),p3=JSON.parse(v3.raw);
  assert.equal(v3.filename,'hub-af-queue-plan-v3.json');assert.equal(p3.version,3);assert.equal(p3.items[0].normalMask,3);assert.equal(p3.items[0].hidden,true);assert.equal(await el('queueProposalConsent').isChecked(),false);
  await el('queueAbility1').uncheck();assert.equal(await el('queueProposalExport').isDisabled(),true);
  // Existing v3 select is intentionally replaced by checkboxes; distinguish completed/not applicable/unknown.
  assert.equal(await el('queueProposalGoal').isVisible(),false);
  const diag=missing(6,10);
  diag.starters[0].abilities=[{slot:0,applicable:true,unlocked:true},{slot:1,applicable:false,unlocked:null},{slot:2,applicable:true,unlocked:false}];
  await importFile(diag);await el('queueAbilityHidden').uncheck();await click('queueProposalLoad');assert.match(await txt('queueProposalStatus'),/해금\/할인 완료 1종/);assert.equal(await el('queueProposalSpecies').isDisabled(),true);
  await check('queueAbility1');await el('queueAbility0').uncheck();await click('queueProposalLoad');assert.match(await txt('queueProposalStatus'),/해당 없음 1종/);
  const unknown=missing(7,10);unknown.starters[0].abilities=[{slot:0,applicable:true,unlocked:true},{slot:1,applicable:null,unlocked:false},{slot:2,applicable:true,unlocked:false}];await importFile(unknown);await click('queueProposalLoad');assert.match(await txt('queueProposalStatus'),/선택 특성 미관측 1종/);assert.match(await txt('queueProposalStatus'),/수집 스타터 1종/);assert.equal(await el('queueProposalExport').isDisabled(),true);

  await el('queueProposalVersion').selectOption('2');await importFile(first);
  assert.equal(await storage(),null);await check('localDexConsent');await click('localDexSave');const saved=await storage();assert.ok(saved);assert.equal(JSON.parse(saved).payload,JSON.stringify(first));
  await check('historyConsent');await click('historyAdd');const second=missing(2,16);await importFile(second);await check('historyConsent');await click('historyAdd');assert.match(await txt('historyMeta'),/관측 2/);assert.match(await txt('historyMetrics'),/\+6/);assert.equal(await storage(),saved);
  const hist=await download('historyExport');assert.equal(hist.filename,'hub-dex-history.json');assert.ok(JSON.parse(hist.raw));
  await p.reload();assert.equal(await el('result').isHidden(),true);assert.equal(await el('localDexRestore').isDisabled(),false);await click('localDexRestore');assert.match(await txt('localDexCurrent'),/저장본 복원/);assert.equal(await storage(),saved);assert.equal(await el('dexAutoOn').isDisabled(),true);
  await click('clear');await click('dexBridgeOn');
  const received=await p.evaluate(({first,next,uid1,uid2,consent})=>{
   const api=window.HubAfDexBridge,auto=window.HubAfAutoSync,acks=[];let ready=null,autoReady=null;
   document.addEventListener(api.EVENTS.ready,e=>ready=JSON.parse(e.detail));document.addEventListener(auto.EVENTS.ready,e=>autoReady=JSON.parse(e.detail));document.addEventListener(api.EVENTS.ack,e=>acks.push(JSON.parse(e.detail)));
   const emit=(type,data)=>document.dispatchEvent(new CustomEvent(type,{detail:JSON.stringify(data)}));
   emit(api.EVENTS.hello,{});const env=(s,id)=>({protocol:api.PROTOCOL,version:1,receiverId:ready.receiverId,requestId:id,snapshotId:s.snapshotId,senderSessionId:s.source.sessionId,sequence:s.source.sequence,payload:JSON.stringify(s)});
   emit(api.EVENTS.request,env(first,uid1));document.getElementById('dexAutoOn').click();emit(auto.EVENTS.hello,{});
   const enabled=autoReady.enabled,disabled=document.getElementById('dexAutoOn').disabled;
   emit(auto.EVENTS.request,{consentId:consent,raw:JSON.stringify(env(next,uid2))});const retained=document.getElementById('cards').textContent;
   window.sendNext=()=>{emit(auto.EVENTS.hello,{});emit(auto.EVENTS.request,{consentId:autoReady.consentId,raw:JSON.stringify(env(next,uid2))});return acks.at(-1).status;};return {enabled,disabled,retained,acks:acks.map(x=>x.status)};
  },{first:fixture(3,19),next:fixture(4,27),uid1:uid(21003),uid2:uid(21004),consent:uid(99)});
  assert.deepEqual(received.acks,['PREVIEW_APPLIED','NOT_ARMED']);assert.equal(received.enabled,false);assert.equal(received.disabled,false);assert.match(received.retained,/19/);
  await click('autoCopyEnable');await click('dexAutoOn');
  assert.equal(await p.evaluate(()=>window.sendNext()),'PREVIEW_APPLIED');
  await click('dexAutoOff');assert.equal(await el('dexAutoOff').isDisabled(),true);
  assert.match(await txt('cards'),/27/);assert.equal(await storage(),saved);
  await p.reload();assert.match(await txt('cards'),/27/);assert.match(await txt('autoCopyStatus'),/자동 복원 완료/);
  assert.equal(await el('dexBridgeOff').isDisabled(),true);await click('autoCopyRemove');await p.reload();
  assert.equal(await el('result').isHidden(),true);assert.equal(await storage(),saved);
  assert.equal(await p.evaluate(()=>localStorage.getItem('hub-release-fixture-sentinel')),'unchanged');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected.filter(x=>!x.endsWith('/favicon.ico')),[]);
  console.log('PASS Firefox consent + automatic bridge + v2 files + explicit archive/history '+viewport.width+'x'+viewport.height);
 }finally{await ctx.close();}
}
(async()=>{const b=await firefox.launch({headless:true});try{console.log('Firefox '+b.version());for(const v of [{width:320,height:640},{width:390,height:844},{width:569,height:940},{width:1280,height:800}])await run(b,v);await require('./hub-af-feedback-firefox.cjs')(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
