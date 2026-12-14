'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {firefox}=require('playwright');
const root=path.resolve(__dirname,'../..'),home='https://kssim93.github.io/pokerogue-challenge-hub/',dex=home+'preview/v1.2/draft2.html';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),dexHtml=fs.readFileSync(path.join(root,'preview/v1.2/draft2.html'),'utf8');
const key='pokerogue-hub-records-v1',record={challenges:{water:{done:true,date:'2026-12-01',party:'synthetic party',note:'synthetic record'}},gens:{},owned:[],team:[]};
const seed=home+'__test_seed__';
const files=new Map([[home,{body:html,contentType:'text/html; charset=utf-8'}],[dex,{body:dexHtml,contentType:'text/html; charset=utf-8'}],[seed,{body:'<!doctype html><title>isolated synthetic record seed</title>',contentType:'text/html; charset=utf-8'}]]);
for(const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)){
 const u=new URL(m[1],home);assert.equal(u.origin,new URL(home).origin);assert.ok(u.pathname.startsWith(new URL(home).pathname));
 const rel=u.pathname.slice(new URL(home).pathname.length);assert.match(rel,/^(?:src\/[a-z0-9-]+\.js|sync\.js)$/);
 files.set(u.href,{body:fs.readFileSync(path.join(root,rel),'utf8'),contentType:'application/javascript; charset=utf-8'});
}
assert.ok(files.size>3);
async function run(browser,viewport){
 const ctx=await browser.newContext({viewport,acceptDownloads:true,serviceWorkers:'block'});
 try{
  const blocked=[],errors=[];
  await ctx.route('**/*',route=>{const url=route.request().url(),f=files.get(url);if(f)return route.fulfill({status:200,...f});blocked.push(url);return route.abort();});
  // Seed exactly once in a synthetic same-origin document, never on home reload or new tab.
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(seed);
  await p.evaluate(({key,record})=>{if(localStorage.getItem(key)!==null)throw Error('unexpected pre-existing fixture');localStorage.setItem(key,JSON.stringify(record));},{key,record});
  await p.goto(home);await p.waitForFunction(()=>!!window.hubRecordBridge);
  await p.waitForFunction(()=>document.getElementById('cloudDexAccount').textContent.includes('연결 비활성'));
  assert.equal(await p.locator('#doneCount').textContent(),'1 / 18');
  assert.deepEqual(await p.evaluate(()=>window.hubRecordBridge.get()),record);
  await p.locator('nav button[data-tab="settings"]').click();
  for(const id of ['cloudDexFile','cloudDexObserve','cloudDexPrepare','cloudDexUpload','cloudDexDownload','cloudDexDelete'])assert.equal(await p.locator('#'+id).isDisabled(),true,id);
  assert.equal(await p.locator('#afMonitorOn').isDisabled(),true);
  assert.equal(await p.locator('#afMonitorOff').isDisabled(),true);
  assert.equal(await p.locator('#afMonitorStatus').textContent(),'개발 후보 · 연결 비활성');
  assert.equal(await p.locator('#afMonitorSample').isHidden(),true);
  assert.equal(await p.locator('#afMonitorPublishOn').isDisabled(),true);
  assert.equal(await p.locator('#afMonitorPublishOff').isDisabled(),true);
  assert.equal(await p.locator('#afMonitorPublishStatus').textContent(),'개발 후보 · 송신 비활성');
  // Exercise the actual sync.js download callback on the full home page, not an injected stub.
  for(const id of ['afSettingsRead','afSettingsSave'])assert.equal(await p.locator('#'+id).isDisabled(),true,id);
  const values={heal:false,interval:1200};
  // Firefox's buffer injection can dispatch an untrusted change; exercise the actual chooser with a disk file.
  assert.equal(await p.locator('#afSettingsStatus').textContent(),'클라우드 연결 비활성 · 설정 JSON 편집/내보내기만 가능');
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hub-home-settings-'));
  try{
   const fp=path.join(tmp,'settings.json');fs.writeFileSync(fp,JSON.stringify({schema:1,values}));
   const [chooser]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),p.locator('#afSettingsFile').click({timeout:5000})]);
   await chooser.setFiles(fp);
   await p.waitForFunction(()=>!document.getElementById('afSettingsExport').disabled);
   assert.equal(await p.locator('#afSettingsStatus').textContent(),'설정 파일 확인 완료 · 서버에 저장하지 않았습니다.');
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
  const [settingsDownload]=await Promise.all([p.waitForEvent('download',{timeout:10000}),p.locator('#afSettingsExport').click()]);
  assert.equal(await settingsDownload.failure(),null);
  assert.equal(settingsDownload.suggestedFilename(),'pokerogue-af-settings-v1.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(await settingsDownload.path(),'utf8')),{schema:1,values});
  assert.equal(await p.locator('#afSettingsStatus').textContent(),'AF 설정 JSON 내보내기');
  for(const id of ['afSettingsRead','afSettingsSave'])assert.equal(await p.locator('#'+id).isDisabled(),true,id);
  await p.locator('#afSettingsEditor').fill('{"schema":1,"values":{"running":true}}');
  assert.equal(await p.locator('#afSettingsExport').isDisabled(),true);
  assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),record,'record retained before opening personal dex');
  const link=p.locator('a.personal-dex-link');assert.equal(await link.getAttribute('href'),'preview/v1.2/draft2.html');assert.equal(await link.getAttribute('target'),'_blank');
  const [q]=await Promise.all([ctx.waitForEvent('page',{timeout:10000}),link.click()]);q.on('pageerror',e=>errors.push(e.message));await q.waitForLoadState('load');assert.equal(q.url(),dex);assert.equal(await q.evaluate(()=>window.opener===null),true);
  await q.waitForFunction(()=>!!window.HubAfQueuePlan);
  assert.equal(await q.locator('#dexAutoOn').isDisabled(),true);assert.equal(await q.locator('#result').isHidden(),true);
  assert.deepEqual(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),record);
  await q.close();assert.equal(await p.isClosed(),false);await p.locator('nav button[data-tab="challenge"]').click();
  assert.equal(await p.locator('#doneCount').textContent(),'1 / 18');assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),record);
  assert.deepEqual(errors,[]);
  console.log('PASS Firefox actual HUB home to personal dex, disabled cloud and legacy record preservation '+viewport.width+'x'+viewport.height+'; blocked external requests='+blocked.length);
 }finally{await ctx.close();}
}
(async()=>{const b=await firefox.launch({headless:true});try{for(const v of [{width:390,height:844},{width:1280,height:800}])await run(b,v);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
