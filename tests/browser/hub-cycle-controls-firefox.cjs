'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{firefox}=require('playwright');
const root=path.join(__dirname,'../..'),html=fs.readFileSync(path.join(root,'preview/v1.2/draft2.html'),'utf8');
const start=html.indexOf('<section id="cyclePanel"'),end=html.indexOf('</section>',start)+10;assert.ok(start>0&&end>start);
(async()=>{const b=await firefox.launch({headless:true});try{
 const p=await b.newPage({viewport:{width:390,height:844}});await p.setContent(html.slice(start,end));
 for(const file of ['af-hub-cycle-mailbox.js','af-hub-cycle-observation.js','hub-af-queue-feedback.js','hub-af-ability-plan-v3.js','hub-af-cycle.js','hub-af-cycle-driver.js'])await p.addScriptTag({content:fs.readFileSync(path.join(root,'src',file),'utf8')});
 await p.evaluate(()=>{window.ui=HubAfCycleDriver.mount({panel:document.getElementById('cyclePanel'),win:window});});
 assert.equal(await p.locator('#cycleStart').isDisabled(),true);assert.equal(await p.locator('#cycleConsent').isDisabled(),true);
 await p.evaluate(()=>{ui.dispose();window.starts=0;window.stops=0;window.verified=true;window.contextKey='verified-fixture';window.ui=HubAfCycleDriver.mount({panel:document.getElementById('cyclePanel'),win:window,readReadiness:()=>verified?{verified:true,contextKey}:null,createDriver:opts=>{starts++;window.opts=opts;let stopped=false;return {status:()=>({phase:stopped?'stopped':'monitoring',reason:stopped?'USER_STOP':null,cycle:{current:142},next:7,progress:{goals:{ability0:true,hidden:false}}}),tick:()=>{},stop:()=>{stopped=true;stops++;}};},readHistory:()=>({historical:true,current:142,completed:[1],uncertain:'waitingSave'})});});
 await p.locator('#cycleConsent').check();assert.equal(await p.locator('#cycleStart').isEnabled(),true);
 await p.locator('#cycleStart').evaluate(el=>el.click());assert.equal(await p.evaluate(()=>starts),0);
 await p.locator('#cycleStart').click();assert.equal(await p.evaluate(()=>starts),1);assert.equal(await p.locator('#cycleCurrent').textContent(),'#142');assert.equal(await p.locator('#cycleNext').textContent(),'#7');assert.match(await p.locator('#cycleProgress').textContent(),/일반 1: 완료/);assert.match(await p.locator('#cycleHistory').textContent(),/재승인 필요/);assert.match(await p.locator('#cycleHistory').textContent(),/저장\/실행 응답 미확인/);
 await p.locator('#cycleStop').click();assert.equal(await p.evaluate(()=>stops),1);assert.equal(await p.locator('#cycleStart').isDisabled(),true);
 await p.locator('#cycleConsent').check();await p.evaluate(()=>{contextKey='other';ui.refresh();});assert.equal(await p.locator('#cycleStart').isDisabled(),true);
 await p.locator('#cycleConsent').check();await p.locator('#cycleStart').click();await p.evaluate(()=>{contextKey='new-account'});await p.waitForFunction(()=>document.getElementById('cycleStop').disabled);assert.equal(await p.evaluate(()=>stops),2);
 console.log('PASS cycle candidate markup and trusted approval/start/stop, context invalidation, read-only history');
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
