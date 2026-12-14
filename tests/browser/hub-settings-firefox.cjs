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
 assert.equal(await p.locator('#afSettingsRead').isDisabled(),true);assert.equal(await p.locator('#afSettingsSave').isDisabled(),true);
 await p.locator('#afSettingsExport').click();assert.deepEqual(await p.evaluate(()=>JSON.parse(exports[0].raw).values),{heal:false,interval:1200});assert.equal(await p.evaluate(()=>calls),0);
 await p.locator('#afSettingsEditor').fill('{"schema":1,"values":{"running":true}}');assert.equal(await p.locator('#afSettingsExport').isDisabled(),true);
 console.log('PASS actual HUB settings panel, file input, JSON edit, export and disabled cloud gate');await ctx.close();
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
