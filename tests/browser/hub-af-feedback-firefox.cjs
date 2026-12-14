'use strict';
// Local HUB #31 fixture only. No live game, userscript installation or external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {firefox} = require('playwright');
const bytes = fs.readFileSync(process.argv[2]);
const hash = require('node:crypto').createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
assert.equal(hash,'b2f44871ebe7f641ad390ad75766ec34a07cd15a');
const url = 'https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html';
(async()=>{
  const browser = await firefox.launch({headless:true});
  try {
    const ctx = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    await ctx.route('**/*',r=>r.request().url()===url && r.request().isNavigationRequest()
      ? r.fulfill({contentType:'text/html; charset=utf-8',body:bytes}) : r.abort());
    const hub = await ctx.newPage(), af = await ctx.newPage();
    const errors=[];
    for (const page of [hub,af]) page.on('pageerror',e=>errors.push(e.message));
    await hub.goto(url);
    const start=Date.now();
    for (const page of [hub,af]) {
      for (const file of ['hub-af-queue-feedback.js','hub-af-feedback-bridge.js'])
        await page.addScriptTag({path:path.resolve(__dirname,'../../src',file)});
      await page.evaluate(t=>{
        const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
        const receipt={proposalId:id(1),observationId:id(2),speciesId:1,savedAt:t};
        const pending={proposalId:id(1),speciesId:1,receiverId:id(3),deviceId:id(4),sessionId:id(5),
          goalKeys:['passive','hidden'],until:t+300000};
        const reply={state:'saved',receipt,id:id(1),receiver:id(3),until:pending.until};
        const registration={...pending,...receipt,state:'saved'};
        const lease={...registration,sameAccount:true,consent:true,localConsent:false};
        const data=new Map(),gm={get:k=>data.get(k)??null,set:(k,v)=>data.set(k,v),remove:k=>data.delete(k)};
        const args={registration,reply,pending,gm,live:()=>({...lease,until:Date.now()+20000})};
        window.sample={data,args,lease,job:{speciesId:1,hubReceipt:receipt}};
      },start);
    }
    await hub.evaluate(()=>HubAfFeedbackBridge.mount({...sample.args,doc:document,win:window}) && true);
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
    await hub.evaluate(()=>{sample.lease.sameAccount=false});
    await panel.waitFor({state:'detached',timeout:12000});
    assert.deepEqual(errors,[]);
    console.log('PASS Firefox 390x844 / two isolated tabs / mock GM / progress, completion, disconnect');
    await ctx.close();
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
