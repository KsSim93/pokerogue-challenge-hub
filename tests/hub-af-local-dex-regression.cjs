'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'preview/v1.2/draft2.html'),'utf8');
const old=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):execFileSync('git',['show','9029e1dfba5e87baa40d213cf1b212a0a804c177:preview/v1.2/draft2.html'],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
function harness(html,TextEncoder){
 const passed=[],test=(name,fn)=>{try{fn();passed.push(name)}catch(e){throw Error(name+': '+e.message)}},eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)};
 const uid=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 const url='https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html?v=test';
 const catalog=JSON.parse(scripts.find(s=>s[1].includes('id="embedded-catalog"'))[2]).species;
 const fixed=Date.parse('2026-12-11T01:00:00Z');
 class TestDate extends Date{static now(){return fixed;}}
 function fixture(seq=1,candy=39){
 return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:uid(10000+seq),capturedAt:new Date(fixed).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId:'pokerogue-web',deviceId:uid(1),sessionId:uid(2),sequence:seq},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]};
 }
 class El{
  constructor(tag,id=''){this.tag=tag;this.id=id;this.childNodes=[];this.value='';this.checked=false;this.hidden=false;this.disabled=false;this.style={};this.options=[];this.files=[];this.listeners={};this.failNext=false;}
  get textContent(){return this.childNodes.map(x=>typeof x==='string'?x:x.textContent).join('')}
  set textContent(s){this.replaceChildren(String(s))}
  append(...xs){for(const x of xs){if(x?.tag==='#fragment'){this.append(...x.childNodes);x.childNodes=[];}else{this.childNodes.push(x);if(this.tag==='select'&&x?.tag==='option'){this.options.push(x);if(this.options.length===1)this.value=x.value}}}}
  replaceChildren(...xs){if(this.failNext){this.failNext=false;throw Error('one-shot DOM fault');}this.childNodes=[];this.append(...xs)}
  setAttribute(k,v){this[k]=v}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f)}
  dispatchEvent(e){for(const f of this.listeners[e.type]??[])f(e);return true}
  scrollIntoView(){}
 }
 function boot(address=url,secure=true,shared=new Map(),faults={}){
 const els={},body=html.slice(0,html.indexOf('<script'));
 for(const m of body.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)){
   const x=els[m[2]]=new El(m[1],m[2]);x.hidden=/\bhidden\b/.test(m[0].replace(/id="[^"]+"/,''));x.disabled=/\bdisabled\b/.test(m[0]);x.checked=/\bchecked\b/.test(m[0]);const v=m[0].match(/\bvalue="([^"]*)"/);if(v)x.value=v[1];
 }
 for(const m of body.matchAll(/<select[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){
   const x=els[m[1]];for(const o of m[2].matchAll(/<option value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/g)){const n=new El('option');n.value=o[1];n.textContent=o[2];x.append(n);}
 }
 for(const s of scripts.filter(s=>s[1].includes('application/json'))){const id=s[1].match(/id="([^"]+)"/)[1];els[id]=new El('script',id);els[id].textContent=s[2];}
 const doc=new El('document');doc.getElementById=id=>els[id]??(()=>{throw Error('missing id '+id)})();doc.createElement=t=>new El(t);doc.createDocumentFragment=()=>new El('#fragment');
 const win=new El('window');let n=100;win.location={href:address};win.crypto=secure?{randomUUID:()=>uid(n++)}:{};win.CustomEvent=class{constructor(type,options){this.type=type;this.detail=options.detail}};
 const downloads=[],revoked=[];let exported=null;
 const storage={getItem:k=>{if(faults.read)throw Error('denied');return shared.get(k)??null},setItem:(k,v)=>{if(faults.write)throw Error('quota');shared.set(k,v)},removeItem:k=>{if(faults.remove)throw Error('denied');shared.delete(k)}};
 if(faults.access)Object.defineProperty(win,'localStorage',{get(){throw Error('denied')}});else win.localStorage=storage;
 win.Blob=class{constructor(parts){this.parts=parts}};
 win.URL={createObjectURL:b=>{exported=b.parts.join('');return 'blob:test'},revokeObjectURL:u=>revoked.push(u)};
 win.setTimeout=fn=>{fn();return 1};
 doc.body=new El('body');doc.body.appendChild=el=>doc.body.append(el);
 const make=doc.createElement;doc.createElement=t=>{const e=make(t);if(t==='a'){e.click=()=>downloads.push({href:e.href,filename:e.download,payload:exported});e.remove=()=>{doc.body.childNodes=doc.body.childNodes.filter(x=>x!==e)}}return e};
 for(const s of scripts.filter(s=>!s[1].includes('application/json')))new Function('window','globalThis','document','TextEncoder','Date',s[2])(win,win,doc,TextEncoder,TestDate);
 const api=win.HubAfDexBridge,events=api.EVENTS,ready=[],acks=[];
 doc.addEventListener(events.ready,e=>ready.push(JSON.parse(e.detail)));doc.addEventListener(events.ack,e=>acks.push(JSON.parse(e.detail)));
 const emit=(name,data)=>doc.dispatchEvent(new win.CustomEvent(name,{detail:typeof data==='string'?data:JSON.stringify(data)}));
 const hello=()=>{emit(events.hello,{});return ready.at(-1)};
 const click=(id,trusted=true)=>els[id].onclick?.({isTrusted:trusted});
 const arm=()=>{click('dexBridgeOn');return hello()};
 const env=(p,o={})=>({protocol:api.PROTOCOL,version:1,receiverId:hello()?.receiverId??uid(100),requestId:uid(20000+p.source.sequence),snapshotId:p.snapshotId,senderSessionId:p.source.sessionId,sequence:p.source.sequence,payload:JSON.stringify(p),...o});
 const rawSend=raw=>{const before=acks.length;emit(events.request,raw);return acks.length===before?null:acks.at(-1)};
 const send=(p,o)=>rawSend(JSON.stringify(env(p,o)));
 return {els,doc,win,api,ready,acks,hello,click,arm,env,send,rawSend,shared,faults,downloads,revoked};
 }

return {boot,fixture,catalog,uid,fixed};
}
function regression(N,O){
 const passed=[],eq=(x,y,msg)=>{if(x!==y)throw Error(msg+': '+String(x).slice(0,160)+' != '+String(y).slice(0,160))},a=N.boot(),b=O.boot();
 const ids=['status','result','meta','starterMetrics','dexMetrics','fieldMetrics','statsOverview','statsProgress','statsDetail','farmStatus','farmPage','farmRows','farmPrev','farmNext','baselineStatus','coverageDetails','baselineSet','baselineClear','challengeStatus','recordsStatus','recordsPreview','recordsRead','recordsApply','usedStatus','partyMetrics','partyMembers','partyStatus','partyClear','count','page','prev','next','cards','starterFilters','dexFilters','warningCount','warnings','farmGoal','farmReference','challengeType','challengeScope','recordsConsent','usedSpecies','partyFit','mode','search','owned','mapped','sort','passive','hidden','egg','nature','shiny','cost','forms','warningsOnly'];
 const snap=e=>JSON.stringify([e.textContent,e.value,e.checked,e.disabled,e.hidden]);
 function test(name,fn){for(const p of [a,b])fn(p);for(const id of ids)eq(snap(a.els[id]),snap(b.els[id]),name+' '+id);passed.push(name)}
 function set(p,id,v){const e=p.els[id];if(typeof v==='boolean')e.checked=v;else e.value=v;if(e.onchange)e.onchange();else e.dispatchEvent({type:id==='search'?'input':'change'});}
 function load(p,x){p.els.paste.value=JSON.stringify(x);p.click('parse');}
 const data=N.fixture(),rows=Object.entries(N.catalog);
 data.starters=rows.filter(([,v])=>v.starter).map(([k,v],i)=>({...N.fixture().starters[0],speciesId:+k,speciesKey:v.key,starterRootId:+k,owned:i%5!==4,candy:i%89,passive:{unlocked:i%3===0,enabled:i%3===0,requiredCandy:null},cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},natures:[i%25]}));
 data.dexSpecies=rows.map(([k,v],i)=>({speciesId:+k,speciesKey:v.key,starterRootId:null,caught:i%3===0,forms:i%2?null:[]}));
 data.coverage.starterIds=data.starters.map(r=>r.speciesId);data.coverage.dexSpeciesIds=data.dexSpecies.map(r=>r.speciesId);
 test('full catalog manual import',p=>{load(p,data);eq(p.els.result.hidden,false,'successful import');eq(p.els.status.textContent.includes('구조 검증 성공'),true,'strict import');eq(p.els.count.textContent.includes('572종'),true,'starter count')});
 for(const goal of ['passive','discount','hidden','egg']){test('farm '+goal+' runtime',p=>{set(p,'farmGoal',goal);set(p,'farmReference',false)});test('farm '+goal+' reference',p=>set(p,'farmReference',true));}
 test('farm next',p=>p.click('farmNext'));test('farm prev',p=>p.click('farmPrev'));
 test('farm exact ID jump',p=>{set(p,'farmGoal','passive');set(p,'farmReference',true);const c=p.els.farmRows.childNodes[0],button=c?.childNodes.find(n=>n?.tag==='button');if(!button)throw Error('missing recommendation button');button.onclick();eq(/^#\d+$/.test(p.els.search.value),true,'ID jump')});
 test('filter reset',p=>p.click('filterReset'));
 for(const [id,values] of Object.entries({owned:['true','false','null','all'],mapped:['true','false','all'],sort:['name','candy-desc','cost-asc','passive-gap','discount-gap','id'],passive:['yes','no','unknown','all'],hidden:['yes','no','unknown','na','all'],egg:['all-unlocked','partial','none','unknown','all'],nature:['0','10','unknown','all'],shiny:['yes','no','unknown','all'],cost:['1','2','3','10','unknown','all']}))for(const value of values)test(id+' '+value,p=>set(p,id,value));
 test('warnings only on',p=>set(p,'warningsOnly',true));test('warnings only off',p=>set(p,'warningsOnly',false));
 test('search korean',p=>set(p,'search','이상해'));test('search id',p=>set(p,'search','#4'));test('search enum',p=>set(p,'search','CHARMANDER'));test('search clear',p=>set(p,'search',''));
 test('next page',p=>p.click('next'));test('prev page',p=>p.click('prev'));
 test('dex mode',p=>set(p,'mode','dex'));for(const v of ['observed','empty','unknown','all'])test('dex forms '+v,p=>set(p,'forms',v));
 test('starter mode',p=>set(p,'mode','starter'));
 for(const t of ['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy',...Array.from({length:9},(_,i)=>'gen:'+(i+1))])test('challenge '+t,p=>set(p,'challengeType',t));
 for(const s of ['direct','evolution','form','all'])test('challenge scope '+s,p=>set(p,'challengeScope',s));
 test('clear challenge',p=>set(p,'challengeType',''));
 test('manual exclusion',p=>{p.els.usedSpecies.value='이상해씨,4';p.click('usedApply')});test('manual exclusion clear',p=>p.click('usedClear'));
 test('record consent',p=>set(p,'recordsConsent',true));test('record missing',p=>p.click('recordsRead'));test('record clear',p=>p.click('recordsClear'));
 test('party add',p=>{set(p,'search','#4');const c=p.els.cards.childNodes[0],button=c.childNodes.find(n=>n?.tag==='button');if(button.disabled)throw Error('party candidate disabled');button.onclick();eq(p.els.partyMembers.childNodes.length>0,true,'party selected')});
 test('party fit',p=>set(p,'partyFit',true));test('party clear',p=>p.click('partyClear'));
 test('set baseline',p=>p.click('baselineSet'));
 const later=JSON.parse(JSON.stringify(data));later.source.sequence=2;later.starters[0].candy=100;later.starters[0].passive.requiredCandy=null;
 test('updated snapshot comparison',p=>{load(p,later);eq(p.els.status.textContent.includes('구조 검증 성공'),true,'updated import')});test('clear baseline',p=>p.click('baselineClear'));
 test('malformed input preserves existing',p=>{p.els.paste.value='{}';p.click('parse');eq(p.els.result.hidden,false,'old preview');eq(p.els.status.textContent.includes('이전 정상 결과 유지'),true,'error')});test('clear preview',p=>p.click('clear'));
 return {passed,data};
}

const N=harness(html,TextEncoder),O=harness(old,TextEncoder),{passed}=regression(N,O);console.log(passed.length+' differential cases passed',passed);
