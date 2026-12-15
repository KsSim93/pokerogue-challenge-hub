'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{firefox}=require('playwright');
const root=path.join(__dirname,'../..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const markup=html.slice(html.indexOf('<div class="panel" id="afSettingsPanel">'),html.indexOf('<div class="panel"><h2>도감 데이터</h2>'));
(async()=>{const browser=await firefox.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();await p.setContent(markup);
 for(const f of ['hub-af-settings-cloud.js','hub-af-settings-ui.js'])await p.addScriptTag({content:fs.readFileSync(path.join(root,'src',f),'utf8')});
 await p.evaluate(()=>{window.calls=0;window.exports=[];HubAfSettingsUI.mount({doc:document,win:window,api:HubAfSettingsCloud,enabled:false,session:()=>null,createController:()=>{calls++;throw Error('unexpected')},download:(raw,name)=>exports.push({raw,name})});});
 const file=p.locator('#afSettingsFile'),tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hub-af-settings-'));
 try{const fp=path.join(tmp,'settings.json');fs.writeFileSync(fp,'{"schema":1,"values":{"heal":false,"interval":1200}}');
 const [chooser]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),file.click({timeout:5000})]);await chooser.setFiles(fp);
 await p.waitForFunction(()=>!document.getElementById('afSettingsExport').disabled);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 await p.waitForFunction(()=>!document.getElementById('afSettingsExport').disabled);
 assert.equal(await p.locator('#afSettingsRead').isDisabled(),true);assert.equal(await p.locator('#afSettingsSave').isDisabled(),true);assert.equal(await p.locator('#afSettingsReadPrevious').isDisabled(),true);assert.equal(await p.locator('#afSettingsLoadPrevious').isDisabled(),true);
 assert.equal(await p.locator('#afSettingsExportRemote').isDisabled(),true);assert.equal(await p.locator('#afSettingsExportPrevious').isDisabled(),true);
 await p.locator('#afSettingsExport').click();assert.deepEqual(await p.evaluate(()=>JSON.parse(exports[0].raw).values),{heal:false,interval:1200});assert.equal(await p.evaluate(()=>calls),0);
 const imported=await p.locator('#afSettingsEditor').inputValue();
 const tmp2=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hub-settings-preserve-'));
 try{
  async function importFile(name,raw,confirm){
   const fp=path.join(tmp2,name);fs.writeFileSync(fp,raw);
   if(confirm!==undefined)p.once('dialog',d=>confirm?d.accept():d.dismiss());
   const [ch]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),file.click({timeout:5000})]);await ch.setFiles(fp);
   await p.waitForFunction(()=>!document.getElementById('afSettingsFile').disabled&&!document.getElementById('afSettingsFile').value);
  }
  await importFile('bad.json','{"schema":1,"values":{"running":true}}');
  assert.equal(await p.locator('#afSettingsEditor').inputValue(),imported);assert.equal(await p.locator('#afSettingsExport').isDisabled(),false);
  await importFile('cancel.json','{"schema":1,"values":{"heal":true}}',false);
  assert.equal(await p.locator('#afSettingsEditor').inputValue(),imported);
  await importFile('accept.json','{"schema":1,"values":{"heal":true}}',true);
  assert.deepEqual(JSON.parse(await p.locator('#afSettingsEditor').inputValue()).values,{heal:true});
  assert.equal(await p.evaluate(()=>calls),0);
 }finally{fs.rmSync(tmp2,{recursive:true,force:true});}
 const compare=p.locator('#afSettingsCompareFile'),priorDraft=await p.locator('#afSettingsEditor').inputValue();
 const tmp3=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hub-settings-compare-'));
 try{
  async function compareImport(name,raw){const fp=path.join(tmp3,name);fs.writeFileSync(fp,raw);const [ch]=await Promise.all([p.waitForEvent('filechooser',{timeout:5000}),compare.click({timeout:5000})]);await ch.setFiles(fp);await p.waitForFunction(()=>!document.getElementById('afSettingsCompareFile').disabled&&!document.getElementById('afSettingsCompareFile').value);}
  await compareImport('af.json','{"schema":1,"values":{"heal":false,"interval":1200}}');
  assert.equal(await p.locator('#afSettingsEditor').inputValue(),priorDraft);assert.match(await p.locator('#afSettingsCompareRows').textContent(),/AF false \/ 편집 true \/ 서버 미확인/);
  await compareImport('bad.json','{"schema":1,"values":{"heal":false},"token":"x"}');assert.match(await p.locator('#afSettingsCompareStatus').textContent(),/실패/);assert.match(await p.locator('#afSettingsCompareRows').textContent(),/AF false/);assert.equal(await p.locator('#afSettingsEditor').inputValue(),priorDraft);assert.equal(await p.evaluate(()=>calls),0);
  await p.locator('#afSettingsCompareClear').click();assert.equal(await p.locator('#afSettingsCompareRows').textContent(),'');
 }finally{fs.rmSync(tmp3,{recursive:true,force:true});}
 await p.locator('#afSettingsEditor').fill('{"schema":1,"values":{"running":true}}');assert.equal(await p.locator('#afSettingsExport').isDisabled(),true);
 console.log('PASS actual HUB settings panel, file input, JSON edit, export and disabled cloud gate');await ctx.close();
 const q=await browser.newPage({viewport:{width:390,height:844}});await q.setContent(markup);
 for(const f of ['hub-af-settings-cloud.js','hub-af-settings-ui.js'])await q.addScriptTag({content:fs.readFileSync(path.join(root,'src',f),'utf8')});
 await q.evaluate(()=>{window.saved=[];window.snapshotExports=[];window.ident={uid:'alice',epoch:1,projectId:'demo'};window.profile={revision:'00000000-0000-4000-8000-000000000002',parentRevision:'00000000-0000-4000-8000-000000000001',updatedAt:2000,values:{heal:true,interval:1000}};window.historyReads=[];window.previous={headRevision:profile.revision,historical:true,authorized:false,profile:{revision:profile.parentRevision,updatedAt:1000,values:{heal:false}}};window.ui=HubAfSettingsUI.mount({doc:document,win:window,api:HubAfSettingsCloud,enabled:true,session:()=>ident,createController:()=>({read:async()=>profile,readPrevious:async x=>{historyReads.push(x);return previous;},save:async x=>{saved.push(x);return {profile:{...profile,values:{...profile.values,...x.selected}}};}}),download:(raw,name)=>snapshotExports.push({raw,name})});});
 const draft='{"schema":1,"values":{"heal":false,"interval":1200}}';
 await q.locator('#afSettingsEditor').fill(draft);await q.locator('#afSettingsRead').click();
 assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);assert.ok((await q.locator('#afSettingsDiff').textContent()).includes('편집 false / 서버 true'));assert.equal(await q.locator('#afSettingsSave').isDisabled(),true);
 await q.locator('#afSettingsExportRemote').click();assert.deepEqual(await q.evaluate(()=>snapshotExports.map(x=>({name:x.name,data:JSON.parse(x.raw)}))),[{name:'pokerogue-af-settings-server-v1.json',data:{schema:1,values:{heal:true,interval:1000}}}]);assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);assert.deepEqual(await q.evaluate(()=>saved),[]);
 const tmp4=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hub-settings-compare-cloud-'));
 try{const fp=path.join(tmp4,'af.json');fs.writeFileSync(fp,'{"schema":1,"values":{"heal":false,"interval":1300}}');const [ch]=await Promise.all([q.waitForEvent('filechooser',{timeout:5000}),q.locator('#afSettingsCompareFile').click({timeout:5000})]);await ch.setFiles(fp);await q.waitForFunction(()=>!document.getElementById('afSettingsCompareClear').disabled);
 assert.match(await q.locator('#afSettingsCompareRows').textContent(),/AF 1300 \/ 편집 1200 \/ 서버 1000/);assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);assert.deepEqual(await q.evaluate(()=>saved),[]);
 const original=await q.evaluate(()=>{const v=profile;profile=null;return v;});await q.locator('#afSettingsRead').click();await q.waitForFunction(()=>document.getElementById('afSettingsRemote').textContent==='서버 설정 없음');assert.match(await q.locator('#afSettingsCompareRows').textContent(),/AF 1300 \/ 편집 1200 \/ 서버 미설정/);await q.evaluate(v=>{profile=v},original);await q.locator('#afSettingsRead').click();
 }finally{fs.rmSync(tmp4,{recursive:true,force:true});}
 await q.locator('#afSettingsEditor').fill('{invalid');await q.locator('#afSettingsRead').click();assert.equal(await q.locator('#afSettingsEditor').inputValue(),'{invalid');
 q.once('dialog',d=>d.dismiss());await q.locator('#afSettingsLoadRemote').click();assert.equal(await q.locator('#afSettingsEditor').inputValue(),'{invalid');
 q.once('dialog',d=>d.accept());await q.locator('#afSettingsLoadRemote').click();assert.deepEqual(JSON.parse(await q.locator('#afSettingsEditor').inputValue()).values,{heal:true,interval:1000});assert.deepEqual(await q.evaluate(()=>saved),[]);
 await q.locator('#afSettingsEditor').fill(draft);await q.locator('#afSettingsConsent').check();
 await q.locator('#afSettingsReadPrevious').click();await q.waitForFunction(()=>!document.getElementById('afSettingsLoadPrevious').disabled);
 assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);assert.equal(await q.locator('#afSettingsConsent').isChecked(),false);
 assert.match(await q.locator('#afSettingsHistoryDiff').textContent(),/이전 false \/ 현재 true/);assert.match(await q.locator('#afSettingsHistoryDiff').textContent(),/현재 값 유지/);
 assert.deepEqual(await q.evaluate(()=>historyReads),[{expectedRevision:'00000000-0000-4000-8000-000000000002'}]);
 await q.locator('#afSettingsExportPrevious').click();assert.deepEqual(await q.evaluate(()=>({name:snapshotExports[1].name,data:JSON.parse(snapshotExports[1].raw)})),{name:'pokerogue-af-settings-previous-v1.json',data:{schema:1,values:{heal:false}}});assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);assert.deepEqual(await q.evaluate(()=>saved),[]);
 q.once('dialog',d=>d.dismiss());await q.locator('#afSettingsLoadPrevious').click();assert.equal(await q.locator('#afSettingsEditor').inputValue(),draft);
 q.once('dialog',d=>d.accept());await q.locator('#afSettingsLoadPrevious').click();assert.deepEqual(JSON.parse(await q.locator('#afSettingsEditor').inputValue()).values,{heal:false});assert.equal(await q.locator('#afSettingsSave').isDisabled(),true);assert.deepEqual(await q.evaluate(()=>saved),[]);
 await q.evaluate(()=>previous=null);await q.locator('#afSettingsReadPrevious').click();await q.waitForFunction(()=>document.getElementById('afSettingsHistoryStatus').textContent.includes('없음'));assert.equal(await q.locator('#afSettingsLoadPrevious').isDisabled(),true);
 await q.evaluate(()=>previous={headRevision:'wrong',historical:true,authorized:false,profile:{revision:profile.parentRevision,updatedAt:1000,values:{heal:false}}});
 await q.locator('#afSettingsReadPrevious').click();await q.waitForFunction(()=>document.getElementById('afSettingsHistoryStatus').textContent.includes('실패'));assert.equal(await q.locator('#afSettingsLoadPrevious').isDisabled(),true);assert.equal(await q.locator('#afSettingsSave').isDisabled(),true);
 await q.locator('#afSettingsRead').click();await q.locator('#afSettingsEditor').fill(draft);await q.locator('#afSettingsConsent').check();await q.evaluate(()=>{ident={uid:'bob',epoch:2,projectId:'demo'}});await q.locator('#afSettingsSave').click();assert.deepEqual(await q.evaluate(()=>saved),[]);await q.locator('#afSettingsExportRemote').click();assert.equal(await q.evaluate(()=>snapshotExports.length),2);
 await q.evaluate(()=>ui.reset('계정 변경'));assert.equal(await q.locator('#afSettingsEditor').inputValue(),'');assert.equal(await q.locator('#afSettingsCompareRows').textContent(),'');
 // A response from the previous account must never populate the new session.
 await q.locator('#afSettingsRead').click();await q.evaluate(()=>{window.releaseHistory=null;window.previous=new Promise(resolve=>{releaseHistory=resolve});});
 await q.locator('#afSettingsReadPrevious').click();await q.waitForFunction(()=>document.getElementById('afSettingsReadPrevious').disabled);
 await q.evaluate(()=>{ident={uid:'carol',epoch:3,projectId:'demo'};releaseHistory({headRevision:profile.revision,historical:true,authorized:false,profile:{revision:profile.parentRevision,updatedAt:1000,values:{heal:false}}});});
 await q.waitForFunction(()=>document.getElementById('afSettingsStatus').textContent.includes('계정 변경'));
 assert.equal(await q.locator('#afSettingsHistoryDiff').textContent(),'');assert.equal(await q.locator('#afSettingsLoadPrevious').isDisabled(),true);assert.deepEqual(await q.evaluate(()=>saved),[]);
 console.log('PASS enabled synthetic settings reader, previous snapshot preview, sparse preservation, stale and account-switch rejection');await q.close();
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
