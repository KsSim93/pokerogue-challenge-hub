'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2]||'preview/v1.2/draft2.html','utf8');
const F=require('../docs/af-integration/draft.2/fixtures.json');
const blocks=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
assert.equal(blocks.length,13);assert.match(html,/connect-src 'none'/);
assert.equal(blocks[3][2],fs.readFileSync('af-dex-draft-validator.js','utf8'));
assert.equal(blocks[4][2],fs.readFileSync('af-dex-draft-report.js','utf8'));
assert.equal(blocks[5][2],fs.readFileSync('af-dex-coverage.js','utf8'));
assert.equal(blocks[6][2],fs.readFileSync('af-dex-query.js','utf8'));
assert.equal(blocks[7][2],fs.readFileSync('af-dex-party.js','utf8'));
assert.equal(blocks[8][2],fs.readFileSync('af-dex-stats.js','utf8'));
assert.equal(blocks[9][2],fs.readFileSync('af-dex-challenge.js','utf8'));
assert.equal(blocks[10][2],fs.readFileSync('af-dex-records.js','utf8'));
assert.equal(blocks[11][2],fs.readFileSync('af-dex-farm.js','utf8'));
for(const m of blocks.slice(3))new vm.Script(m[2]);
const el=()=>({value:'',textContent:'',hidden:false,disabled:false,checked:false,style:{},options:[],files:[],children:[],listeners:{},setAttribute(k,v){this[k]=v},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(k,f){this.listeners[k]=f}});
function boot(skipValidator=false){
  const nodes=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],el()]));
  nodes['embedded-schema'].textContent=blocks[0][2];nodes['embedded-catalog'].textContent=blocks[1][2];nodes['embedded-type-catalog'].textContent=blocks[2][2];nodes.challengeScope.value='all';nodes.farmGoal.value='passive';
  nodes.file.disabled=nodes.parse.disabled=true;nodes.result.hidden=true;nodes.mode.value='starter';nodes.owned.value='all';
  for(const id of ['mapped','passive','hidden','egg','nature','shiny','cost','forms'])nodes[id].value='all';nodes.sort.value='id';
  const listeners={},reads=[];const raw=JSON.stringify({challenges:{ground:{done:true,party:'DUGTRIO'}},gens:{},owned:[],team:[]});const g={localStorage:{getItem:k=>{reads.push(k);return raw}},TextEncoder,document:{getElementById:id=>nodes[id],createElement:el,createDocumentFragment:el},addEventListener:(k,f)=>{listeners[k]=f}};g.window=g;
  vm.createContext(g);
  for(const m of blocks.slice(skipValidator?4:3))vm.runInContext(m[2],g);
  return {nodes,listeners,reads};
}
async function run(){
  const {nodes:n,listeners,reads}=boot();assert.equal(n.file.disabled,false);
  n.paste.value=JSON.stringify(F.unverified);n.parse.onclick();assert.match(n.status.textContent,/구조 검증 성공/);assert.equal(n.result.hidden,false);assert.match(n.count.textContent,/1종/);
  assert.equal(n.statsOverview.children.length,3);assert.equal(n.statsProgress.children.length,8);assert.match(n.statsProgress.children[0].children[2].textContent,/미완료 1/);
  assert.match(n.farmStatus.textContent,/후보 1종/);assert.equal(n.farmRows.children.length,1);n.farmGoal.value='discount';n.farmGoal.onchange();assert.match(n.farmStatus.textContent,/후보 1종/);n.farmGoal.value='passive';n.farmGoal.onchange();assert.equal(reads.length,0);n.recordsRead.onclick();assert.equal(reads.length,0);n.recordsConsent.checked=true;n.recordsConsent.onchange();n.recordsRead.onclick();assert.equal(reads.length,1);assert.equal(reads[0],'pokerogue-hub-records-v1');assert.match(n.count.textContent,/표시 1종/);n.recordsApply.onclick();assert.match(n.count.textContent,/표시 0종/);listeners.storage({key:'other'});assert.match(n.count.textContent,/표시 0종/);listeners.storage({key:'pokerogue-hub-records-v1'});assert.match(n.count.textContent,/표시 1종/);assert.equal(n.recordsConsent.checked,false);
  n.challengeType.value='gen:2';n.challengeType.onchange();assert.match(n.count.textContent,/표시 0종/);n.challengeType.value='gen:1';n.challengeType.onchange();assert.match(n.count.textContent,/표시 1종/);
  n.challengeType.value='fire';n.challengeType.onchange();assert.match(n.count.textContent,/표시 0종/);n.challengeType.value='ground';n.challengeType.onchange();assert.match(n.count.textContent,/표시 1종/);n.usedSpecies.value='DUGTRIO';n.usedApply.onclick();assert.match(n.count.textContent,/표시 0종/);n.usedClear.onclick();assert.match(n.count.textContent,/표시 1종/);n.challengeType.value='';n.challengeType.onchange();
  // Farm lookup bypasses display filters, never party eligibility.
  n.challengeType.value='fire';n.challengeType.onchange();n.usedSpecies.value='DUGTRIO';n.usedApply.onclick();n.partyFit.checked=true;n.partyFit.onchange();
  assert.match(n.count.textContent,/표시 0종/);const lookup=n.farmRows.children[0].children.find(x=>x.textContent==='개별 도감 검색');assert.ok(lookup);lookup.onclick();
  assert.equal(n.search.value,'#50');assert.match(n.count.textContent,/표시 1종/);assert.match(n.count.textContent,/추가 제한 유지/);assert.equal(n.challengeType.value,'fire');assert.equal(n.partyFit.checked,true);
  const blocked=n.cards.children[0].children[0].children.find(x=>x.disabled===true);assert.ok(blocked);blocked.onclick();assert.equal(n.partyMembers.children.length,0);
  n.filterReset.onclick();assert.match(n.count.textContent,/표시 0종/);n.usedClear.onclick();n.challengeType.value='';n.challengeType.onchange();n.partyFit.checked=false;n.partyFit.onchange();
  n.passive.value='yes';n.passive.listeners.change();assert.match(n.count.textContent,/표시 0종/);
  n.filterReset.onclick();assert.match(n.count.textContent,/표시 1종/);
  const card=n.cards.children[0].children[0],add=card.children.find(x=>x.textContent==='파티에 추가');assert.ok(add);add.onclick();assert.equal(n.partyClear.disabled,false);assert.equal(n.partyMembers.children.length,1);n.partyFit.checked=true;n.partyFit.onchange();assert.match(n.count.textContent,/표시 0종/);n.partyClear.onclick();assert.match(n.count.textContent,/표시 1종/);n.partyFit.checked=false;n.partyFit.onchange();n.cards.children[0].children[0].children.find(x=>x.textContent==='파티에 추가').onclick();
  n.baselineSet.onclick();assert.match(n.baselineStatus.textContent,/기준: AF/);
  n.paste.value=JSON.stringify(F.partialNullAndZero);n.parse.onclick();assert.match(n.status.textContent,/구조 검증 성공/);assert.equal(n.baselineClear.disabled,false);assert.equal(n.partyClear.disabled,true);assert.equal(n.partyMembers.children.length,0);assert.match(n.statsProgress.children[0].children[2].textContent,/미완료 0/);
  n.sort.value='candy-desc';n.mode.value='dex';n.mode.listeners.change();assert.equal(n.sort.value,'id');assert.equal(n.starterFilters.hidden,true);assert.equal(n.dexFilters.hidden,false);assert.match(n.count.textContent,/2종/);
  n.owned.value='null';n.owned.listeners.change();assert.match(n.count.textContent,/1종/);
  n.paste.value='{}';n.parse.onclick();assert.match(n.status.textContent,/이전 정상 결과 유지/);
  let resolve;const delayed=new Promise(r=>{resolve=r});n.file.files=[{size:100,text:()=>delayed}];const reading=n.file.onchange();n.clear.onclick();resolve(JSON.stringify(F.unverified));await reading;assert.equal(n.result.hidden,true);assert.equal(n.baselineClear.disabled,true);assert.equal(n.statsProgress.children.length,0);
  n.paste.value=JSON.stringify(F.unverified);n.parse.onclick();listeners.pagehide();assert.equal(n.result.hidden,true);
  const bad=boot(true).nodes;assert.equal(bad.file.disabled,true);assert.match(bad.status.textContent,/초기화 실패/);
  console.log('PASS deployed HTML syntax/source, import, coverage baseline, advanced filtering, party add/remove/reset/fit, stats update/clear, type/generation challenge filter/exclusion, explicit record import and invalidation, farming recommendation and constrained exact-ID lookup, mode switch, invalid file, delayed clear, pagehide and missing module');
}
run().catch(e=>{console.error(e);process.exitCode=1});
