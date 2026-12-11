'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const V=require('../af-preview-validator.js'),P=require('../af-preview-profiles.js'),B=require('../af-preview-bridge.js'),C=require('../af-preview-catalog.json'),F=require('../docs/af-integration/af-preview.example.json');
const ui=fs.readFileSync(path.join(__dirname,'../af-preview-ui.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../af-preview.html'),'utf8');
async function run(){
  function element(){return {value:'',textContent:'',hidden:false,disabled:false,checked:false,files:[],children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(){}}}
  const nodes=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],element()]));
  const doc={getElementById:id=>nodes[id],createElement:element,createDocumentFragment:element,addEventListener(){},dispatchEvent(){}};
  const win={HubAfPreview:V,HubAfProfiles:P,HubAfBridge:B,addEventListener(){}};
  let i=0;const crypto={randomUUID:()=> '00000000-0000-4000-8000-'+String(++i).padStart(12,'0')};
  const global={crypto};
  const fetch=async()=>({ok:true,json:async()=>C});
  new Function('document','window','globalThis','crypto','fetch','location','CustomEvent','confirm',ui)(doc,win,global,crypto,fetch,{href:'https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/'},class{},()=>true);
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  nodes.ownedFilter.value='all';nodes.mapFilter.value='all';nodes.profileName.value='A';nodes.profileAdd.onclick();
  nodes.paste.value=JSON.stringify(F);nodes.parse.onclick();nodes.profileConfirm.checked=true;nodes.profileConfirm.onchange();nodes.profileApprove.onclick();
  assert.match(nodes.profileMeta.textContent,/승인 리비전 1/);
  let resolve;const delayed=new Promise(r=>{resolve=r});
  nodes.file.files=[{size:100,text:()=>delayed}];
  const reading=nodes.file.onchange();
  nodes.profileView.onclick();
  const changed=JSON.parse(JSON.stringify(F));changed.rows[0].candy=0;changed.capturedAt='2026-12-08T13:00:00.000Z';
  resolve(JSON.stringify(changed));await reading;
  assert.match(nodes.profilePending.textContent,/승인 대기 데이터 없음/);
  assert.match(nodes.profileStatus.textContent,/승인된 도감 표시/);
  assert.ok(nodes.meta.textContent.includes(F.capturedAt));
  assert.equal(nodes.file.value,'');
  console.log('PASS delayed file read cannot replace approved snapshot');
}
run().catch(e=>{console.error(e);process.exitCode=1});
