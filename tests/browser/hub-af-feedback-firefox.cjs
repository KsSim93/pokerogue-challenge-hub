'use strict';
// Local HUB #31 fixture only. No live game, userscript installation or external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {firefox} = require('playwright');
// Standalone mode uses the pinned #31 page. CI also exercises the adapter
// separately on a minimal DOM because the main branch lacks #31's anchor.
async function runFeedback(browser, fixture) {
const bytes = fixture ? fs.readFileSync(fixture) : Buffer.from('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p id="queueDirectStatus"></p>');
const hash = require('node:crypto').createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if (fixture) assert.equal(hash,'b2f44871ebe7f641ad390ad75766ec34a07cd15a');
const url = 'https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html';

    const ctx = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    await ctx.route('**/*',r=>r.request().url()===url && r.request().isNavigationRequest()
      ? r.fulfill({contentType:'text/html; charset=utf-8',body:bytes}) : r.abort());
    const hub = await ctx.newPage(), af = await ctx.newPage();
    await af.route('https://af.invalid/mock',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await af.goto('https://af.invalid/mock');
    const errors=[];
    for (const page of [hub,af]) page.on('pageerror',e=>errors.push(e.message));
    await hub.goto(url);
    const start=Date.now();
    async function init(page) {
      for (const file of ['hub-af-queue-feedback.js','hub-af-feedback-bridge.js'])
        await page.addScriptTag({path:path.resolve(__dirname,'../../src',file)});
      await page.evaluate(t=>{
        const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
        const receipt={proposalId:id(1),observationId:id(2),speciesId:1,savedAt:t};
        const pending={proposalId:id(1),speciesId:1,receiverId:id(3),deviceId:id(4),sessionId:id(5),
          goalKeys:['passive','hidden'],until:t+300000};
        const reply={state:'saved',receipt,id:id(1),receiver:id(3),until:pending.until};
        const registration={...pending,...receipt,state:'saved'};
        const lease={...registration,sameAccount:true,consent:true,localConsent:true};
        const data=new Map(),gm={get:k=>data.get(k)??null,set:(k,v)=>data.set(k,v),remove:k=>data.delete(k)};
        const args={registration,reply,pending,gm,live:()=>({...lease,until:Date.now()+20000})};
        window.sample={data,args,lease,job:{speciesId:1,hubReceipt:receipt}};
      },start);
    }
    for(const page of [hub,af]) await init(page);
    await hub.evaluate(()=>{sample.panel=HubAfFeedbackBridge.mount({...sample.args,doc:document,win:window,storage:localStorage});});
    await af.evaluate(()=>{sample.tx=HubAfFeedbackBridge.sender(sample.args)});
    const panel=hub.locator('#afQueueProgress');
    assert.match(await panel.textContent(),/관측 대기/);
    for(const done of [false,true]){
      const entries=await af.evaluate(complete=>{
        const stats={observationId:sample.job.hubReceipt.observationId,elapsedMs:complete?10000:5000,active:!complete};
        const status={complete,need:35,candy:35,rows:[{key:'passive',done:true},{key:'hidden',done:complete}]};
        if (!sample.tx.publish(sample.job,stats,status)) throw Error('SEND');
        return [...sample.data];
      },done);
      await hub.evaluate(rows=>{for(const [k,v] of rows) sample.data.set(k,v)},entries);
      await hub.waitForFunction(label=>document.getElementById('afQueueProgress')?.textContent.includes(label),
        done?'예약 목표 완료':'진행 중',{timeout:12000});
    }
    await hub.evaluate(()=>{
      const {sessionId,deviceId}=sample.lease;
      const raw=JSON.stringify({schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',
        source:{sessionId,deviceId},snapshotId:crypto.randomUUID(),capturedAt:new Date().toISOString()});
      const plan={candidates:()=>[1,4,7].map(speciesId=>({speciesId,name:'후보'+speciesId,goal:'passive',missing:10}))};
      sample.panel.suggest({raw,plan,goal:'passive',queued:[4]});
    });
    assert.match(await panel.textContent(),/후보7 #7 .*등록 전 확인 필요/);
    await hub.reload();
    await init(hub);
    assert.equal(await panel.count(),0);
    await af.reload();
    await init(af);
    const fresh=await af.evaluate(()=>{
      const r=sample.args.registration;
      r.receiverId=crypto.randomUUID();
      r.sessionId=crypto.randomUUID();
      Object.assign(sample.lease,r);
      sample.tx=HubAfFeedbackBridge.sender(sample.args);
      return r;
    });
    await hub.evaluate(registration=>{
      sample.requests=0;
      sample.offer=HubAfFeedbackBridge.offerReconnect({doc:document,win:window,readConfirmed:async()=>{
        sample.requests++;
        Object.assign(sample.lease,registration,{confirmedAt:Date.now(),confirmedObservationId:registration.observationId});
        return {...sample.args,registration,storage:localStorage};
      }});
      document.getElementById('afQueueReconnect').click();
    },fresh);
    assert.equal(await hub.evaluate(()=>sample.requests),0);
    assert.equal(await panel.count(),0);
    await hub.locator('#afQueueReconnect').click();
    await panel.waitFor();
    assert.match(await panel.textContent(),/이전 연결 기록 · 예약 목표 완료/);
    assert.equal(await hub.evaluate(()=>sample.requests),1);
    const freshRows=await af.evaluate(()=>{
      sample.tx.publish(sample.job,{observationId:sample.job.hubReceipt.observationId,elapsedMs:1000,active:false},
        {complete:false,need:35,candy:35,rows:[{key:'passive',done:true},{key:'hidden',done:false}]});
      return [...sample.data];
    });
    await hub.evaluate(rows=>{for(const [k,v] of rows) sample.data.set(k,v)},freshRows);
    await hub.waitForFunction(()=>document.getElementById('afQueueProgress')?.textContent.startsWith('일시정지'),null,{timeout:12000});
    assert.doesNotMatch(await panel.textContent(),/이전 연결|후보7/);
    await hub.evaluate(()=>{sample.lease.sameAccount=false});
    await panel.waitFor({state:'detached',timeout:12000});
    assert.deepEqual(errors,[]);
    console.log('PASS Firefox 390x844 / two isolated tabs / mock GM / progress, completion, next candidate, reload, reconfirm, disconnect');
    await ctx.close();
}
module.exports=runFeedback;
if(require.main===module)(async()=>{
  assert.ok(process.argv[2],'HUB #31 draft2.html 필요');
  const browser=await firefox.launch({headless:true});
  try { await runFeedback(browser,process.argv[2]); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
