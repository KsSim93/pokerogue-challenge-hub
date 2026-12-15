'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
async function mockSuite(html,TextEncoder,afApi=null){
 const passed=[],test=(name,fn)=>{try{fn();passed.push(name)}catch(e){throw Error(name+': '+e.message)}},eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)};
 const uid=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 const url='https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html?v=test';
 const catalog=JSON.parse(scripts.find(s=>s[1].includes('id="embedded-catalog"'))[2]).species;
 const fixed=Date.parse('2026-12-11T01:00:00Z');let clock=fixed;
 class TestDate extends Date{static now(){return clock;}}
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
 win.setTimeout=fn=>{fn();return 1};let timerFn=null;win.setInterval=f=>{timerFn=f;return 1};win.clearInterval=()=>{timerFn=null};
 doc.body=new El('body');doc.body.appendChild=el=>doc.body.append(el);
 const make=doc.createElement;doc.createElement=t=>{const e=make(t);if(t==='a'){e.click=()=>downloads.push({href:e.href,filename:e.download,payload:exported});e.remove=()=>{doc.body.childNodes=doc.body.childNodes.filter(x=>x!==e)}}return e};
 for(const s of scripts.filter(s=>!s[1].includes('application/json'))){const source=s[2];new Function('window','globalThis','document','TextEncoder','Date',source)(win,win,doc,TextEncoder,TestDate);}
 const api=win.HubAfDexBridge,events=api.EVENTS,ready=[],acks=[];
 doc.addEventListener(events.ready,e=>ready.push(JSON.parse(e.detail)));doc.addEventListener(events.ack,e=>acks.push(JSON.parse(e.detail)));
 const emit=(name,data)=>doc.dispatchEvent(new win.CustomEvent(name,{detail:typeof data==='string'?data:JSON.stringify(data)}));
 const hello=()=>{emit(events.hello,{});return ready.at(-1)};
 const click=(id,trusted=true)=>els[id].onclick?.({isTrusted:trusted});
 const arm=()=>{click('dexBridgeOn');return hello()};
 const env=(p,o={})=>({protocol:api.PROTOCOL,version:1,receiverId:hello()?.receiverId??uid(100),requestId:uid(20000+p.source.sequence),snapshotId:p.snapshotId,senderSessionId:p.source.sessionId,sequence:p.source.sequence,payload:JSON.stringify(p),...o});
 const rawSend=raw=>{const before=acks.length;emit(events.request,raw);return acks.length===before?null:acks.at(-1)};
 const send=(p,o)=>rawSend(JSON.stringify(env(p,o)));
 const autoApi=win.HubAfAutoSync,autoReady=[];
 if(autoApi)doc.addEventListener(autoApi.EVENTS.ready,e=>autoReady.push(JSON.parse(e.detail)));
 const autoHello=()=>{emit(autoApi.EVENTS.hello,{});return autoReady.at(-1)};
 const autoSend=(p,consentId=autoHello()?.consentId)=>{const before=acks.length;emit(autoApi.EVENTS.request,{consentId,raw:JSON.stringify(env(p))});return acks.length===before?null:acks.at(-1)};
 const advance=ms=>{clock+=ms;timerFn?.()};
 return {els,doc,win,api,ready,acks,hello,click,arm,env,send,rawSend,shared,faults,downloads,revoked,autoHello,autoSend,emit,advance,hasTimer:()=>timerFn!==null};
 }
 const status=(a,s)=>{eq(a?.status,s);eq(a.cloudCommitted,false)};
 {
 test('manual receipt and URL parameters alone never authorize automatic receipt',()=>{for(const address of [url,url+'&auto=true']){const b=boot(address);for(const environmentId of ['authorized-local','pokerogue-web']){const p=fixture();p.source.environmentId=environmentId;b.click('dexBridgeOff');b.arm();status(b.send(p),'PREVIEW_APPLIED');eq(b.els.dexAutoOn.disabled,false);eq(b.autoHello().enabled,false);const next=fixture(2,88);next.source.environmentId=environmentId;status(b.autoSend(next,uid(77)),'NOT_ARMED');eq(b.els.cards.textContent.includes('39'),true);status(b.send(next),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('88'),true);eq(b.shared.size,0)}}});
 }
 test('initial off and hello ready',()=>{const b=boot();eq(b.hello().enabled,false);eq(b.els.dexBridgeOn.disabled,false);eq(b.els.dexBridgeOff.disabled,true);eq(b.els.result.hidden,true);eq(b.els.file.disabled,false)});
 test('wrong URL and no crypto keep manual path',()=>{for(const b of [boot(url.replace('draft2.html','index.html')),boot(url,false)]){eq(b.els.dexBridgeOn.disabled,true);eq(b.hello(),undefined);b.els.paste.value=JSON.stringify(fixture());b.click('parse');eq(b.els.result.hidden,false)}});
 test('arm and valid data refresh all panels and metadata',()=>{const b=boot();eq(b.arm().enabled,true);status(b.send(fixture()),'PREVIEW_APPLIED');eq(b.els.result.hidden,false);eq(b.els.cards.textContent.includes('39'),true);eq(b.els.statsOverview.textContent.length>0,true);eq(b.els.farmStatus.textContent.includes('후보'),true);eq(b.els.dexBridgeMeta.textContent.includes('AF 0.9.3'),true);eq(b.els.dexBridgeMeta.textContent.includes('1회'),true)});
 test('repeat and update',()=>{const b=boot();b.arm();b.send(fixture());const cards=b.els.cards.childNodes[0];status(b.send(fixture()),'DUPLICATE_PREVIEW');eq(b.els.cards.childNodes[0],cards);status(b.send(fixture(2,45)),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('45'),true);eq(b.els.dexBridgeMeta.textContent.includes('2회'),true)});
 test('invalid and stale preserve preview',()=>{const b=boot();b.arm();b.send(fixture());const p=fixture(2);p.starters[0].speciesKey='PIKACHU';status(b.send(p),'VALIDATION_WARNING');status(b.send(fixture(1,55)),'CONFLICT');eq(b.els.cards.textContent.includes('39'),true);eq(b.els.dexBridgeMeta.textContent.includes('1회'),true)});
 test('partial DOM failure rolls back model, nodes, controls and allows retry',()=>{const b=boot();b.arm();b.send(fixture());const meta=b.els.meta.textContent;b.els.farmReference.checked=true;b.els.farmReference.onchange();const farm2=b.els.farmRows.childNodes[0];b.els.challengeType.value='grass';b.els.challengeType.onchange();const cardsBefore=b.els.cards.childNodes[0];b.els.cards.failNext=true;status(b.send(fixture(2,88)),'APPLY_FAILED');eq(b.els.cards.textContent.includes('39'),true);eq(b.els.cards.childNodes[0],cardsBefore);eq(b.els.farmRows.childNodes[0],farm2);eq(b.els.farmReference.checked,true);eq(b.els.challengeType.value,'grass');eq(b.els.meta.textContent,meta);eq(b.els.dexBridgeMeta.textContent.includes('1회'),true);status(b.send(fixture(2,88)),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('88'),true);eq(b.els.challengeType.value,'');eq(b.els.farmReference.checked,false)});
 test('manual paste disarms and replaces',()=>{const b=boot();b.arm();b.send(fixture());const req=b.env(fixture(2));b.els.paste.value=JSON.stringify(fixture(3,77));b.click('parse');eq(b.hello().enabled,false);status(b.rawSend(JSON.stringify(req)),'NOT_ARMED');eq(b.els.cards.textContent.includes('77'),true);eq(b.els.dexBridgeMeta.textContent.includes('마지막 정상 수신 없음'),true)});
 test('manual validation failure keeps preview and disarms',()=>{const b=boot();b.arm();b.send(fixture());b.els.paste.value='{}';b.click('parse');eq(b.hello().enabled,false);eq(b.els.cards.textContent.includes('39'),true);eq(b.els.status.textContent.includes('이전 정상 결과 유지'),true)});
 test('file read disarms before async work',()=>{const b=boot();b.arm();b.send(fixture());const req=b.env(fixture(2));b.els.file.files=[{size:100,text:()=>new Promise(()=>{})}];b.els.file.onchange();eq(b.hello().enabled,false);status(b.rawSend(JSON.stringify(req)),'NOT_ARMED');eq(b.els.cards.textContent.includes('39'),true)});
 test('off rearm and clear',()=>{const b=boot();const first=b.arm().receiverId;b.send(fixture());b.click('dexBridgeOff');eq(b.hello().enabled,false);eq(b.els.result.hidden,false);eq(b.els.dexBridgeMeta.textContent.includes('마지막 정상 수신 '+new Date(fixed).toISOString()),true);eq(b.arm().receiverId===first,false);b.click('clear');eq(b.hello().enabled,false);eq(b.els.result.hidden,true);eq(b.els.dexBridgeMeta.textContent.includes('마지막 정상 수신 없음'),true)});
 test('pagehide clears preview and disables receiver',()=>{const b=boot();b.arm();b.send(fixture());const e=b.env(fixture(2));b.win.dispatchEvent({type:'pagehide'});eq(b.hello().enabled,false);eq(b.els.result.hidden,true);status(b.rawSend(JSON.stringify(e)),'NOT_ARMED')});
 test('legacy or malformed request ignored',()=>{const b=boot();b.arm();eq(b.rawSend('{}'),null);eq(b.rawSend(JSON.stringify(b.env(fixture(),{protocol:'pokerogue.af.preview.bridge'}))),null);eq(b.els.result.hidden,true)});
 test('synthetic 572/1084 receipt and dashboard render',()=>{const b=boot();b.arm();const p=fixture();p.starters=Object.entries(catalog).filter(([,v])=>v.starter).map(([k,v])=>({...fixture().starters[0],speciesId:+k,speciesKey:v.key,starterRootId:+k}));p.dexSpecies=Object.entries(catalog).map(([k,v])=>({speciesId:+k,speciesKey:v.key,starterRootId:null,caught:null,forms:null}));p.coverage.starterIds=p.starters.map(x=>x.speciesId);p.coverage.dexSpeciesIds=p.dexSpecies.map(x=>x.speciesId);status(b.send(p),'PREVIEW_APPLIED');eq(b.els.starterMetrics.textContent.includes('572'),true);eq(b.els.dexMetrics.textContent.includes('1084'),true)});
 // Await actual async file handlers; late results must not override a newer generation.
 {
 const b=boot();b.arm();b.send(fixture());let resolve;
 b.els.file.files=[{size:100,text:()=>new Promise(r=>{resolve=r})}];
 const reading=b.els.file.onchange();eq(b.hello().enabled,false);b.arm();status(b.send(fixture(2,66)),'PREVIEW_APPLIED');
 resolve(JSON.stringify(fixture(3,99)));await reading;
 eq(b.els.cards.textContent.includes('66'),true);eq(b.hello().enabled,true);passed.push('late manual file cannot replace new bridge receipt');
 }
 {
 const b=boot();b.arm();b.send(fixture());b.els.file.files=[{size:100,text:async()=>JSON.stringify(fixture(2,77))}];
 await b.els.file.onchange();eq(b.hello().enabled,false);eq(b.els.cards.textContent.includes('77'),true);passed.push('successful manual file preserves existing import path');
 }
 if(scripts.some(s=>s[2].includes('Explicit single-slot draft.2 local archive'))){
 const KEY='pokerogue.challenge.hub.draft2.local.v1';
 const check=(b,id,v=true)=>{b.els[id].checked=v;b.els[id].onchange?.()};
 const paste=(b,p=fixture())=>{b.els.paste.value=JSON.stringify(p);b.click('parse')};
 const save=(b,replace=false)=>{check(b,'localDexConsent');if(replace)check(b,'localDexReplace');b.click('localDexSave')};
 const stored=b=>JSON.parse(b.shared.get(KEY));
 const AUTO='pokerogue.challenge.hub.draft2.autosave.v1';
 function withAutoCopy(){
   const b=boot();b.arm();b.send(fixture());b.click('dexAutoOn');b.click('autoCopyEnable');
   eq(b.shared.has(AUTO),true);return b;
 }
 test('automatic copy requires real approval and AF data',()=>{
   const b=boot();paste(b);b.click('autoCopyEnable');b.arm();b.send(fixture());b.click('autoCopyEnable',false);eq(b.shared.size,0);
 });
 test('automatic receipt persists separately and reload never arms bridge',()=>{
   const b=withAutoCopy();save(b);const manual=b.shared.get(KEY);
   status(b.autoSend(fixture(2,87)),'PREVIEW_APPLIED');eq(b.shared.get(KEY),manual);
   const c=boot(url,true,b.shared);eq(c.els.cards.textContent.includes('87'),true);eq(c.hello().enabled,false);
   c.click('autoCopyRemove');eq(c.shared.has(AUTO),false);eq(c.shared.get(KEY),manual);eq(boot(url,true,c.shared).els.result.hidden,true);
 });
 test('automatic copy cannot cross AF sessions',()=>{
   const b=withAutoCopy(),old=b.shared.get(AUTO);b.click('dexBridgeOff');b.arm();
   const p=fixture(2,49),q=fixture(3,88);p.source.sessionId=q.source.sessionId=uid(315);
   status(b.send(p),'PREVIEW_APPLIED');b.click('dexAutoOn');status(b.autoSend(q),'PREVIEW_APPLIED');
   eq(b.shared.get(AUTO),old);eq(b.els.autoCopyStatus.textContent.includes('중단'),true);
 });
 test('quota failure keeps received preview and last valid copy',()=>{
   const b=withAutoCopy(),old=b.shared.get(AUTO);b.faults.write=true;
   status(b.autoSend(fixture(2,89)),'PREVIEW_APPLIED');eq(b.shared.get(AUTO),old);eq(b.els.cards.textContent.includes('89'),true);
 });
 test('concurrent changes prevent stale delete and overwrite',()=>{
   const b=withAutoCopy();b.shared.set(AUTO,'changed');b.autoSend(fixture(2,88));b.click('autoCopyRemove');eq(b.shared.get(AUTO),'changed');
 });
 test('damaged automatic copy can be cleared without restoring',()=>{
   const b=boot(url,true,new Map([[AUTO,'broken']]));eq(b.els.result.hidden,true);b.click('autoCopyRemove');eq(b.shared.size,0);
 });
 test('initial state and no implicit persistence',()=>{const b=boot();eq(b.els.localDexSave.disabled,true);eq(b.els.localDexRestore.disabled,true);paste(b);eq(b.shared.size,0);eq(b.els.localDexConsent.disabled,false);eq(b.els.localDexSave.disabled,true)});
 test('explicit trusted save only',()=>{const b=boot();paste(b);b.click('localDexSave');eq(b.shared.size,0);check(b,'localDexConsent');b.click('localDexSave',false);eq(b.shared.size,0);b.click('localDexSave');eq(stored(b).origin,'file');eq(stored(b).payload,JSON.stringify(fixture()));eq(b.els.localDexConsent.checked,false)});
 test('new receiver receipt does not overwrite or inherit consent',()=>{const b=boot();b.arm();status(b.send(fixture()),'PREVIEW_APPLIED');save(b);const old=b.shared.get(KEY);check(b,'localDexConsent');check(b,'localDexReplace');status(b.send(fixture(2,66)),'PREVIEW_APPLIED');eq(b.shared.get(KEY),old);eq(b.els.localDexConsent.checked,false);eq(b.els.localDexReplace.checked,false);eq(b.els.localDexSave.disabled,true);save(b,true);eq(JSON.parse(stored(b).payload).starters[0].candy,66);eq(stored(b).origin,'af')});
 test('reload restores only on explicit trusted click and never arms bridge',()=>{const b=boot();b.arm();b.send(fixture());save(b);const next=boot(url,true,b.shared);eq(next.els.result.hidden,true);eq(next.els.localDexRestore.disabled,false);next.click('localDexRestore',false);eq(next.els.result.hidden,true);next.arm();next.click('localDexRestore');eq(next.els.result.hidden,false);eq(next.hello().enabled,false);eq(next.els.cards.textContent.includes('39'),true);eq(next.els.dexBridgeMeta.textContent.includes('마지막 정상 수신 없음'),true);eq(next.els.localDexCurrent.textContent.includes('저장본 복원'),true);eq(next.els.localDexSave.disabled,true)});
 test('clear preview enables restore and does not delete archive',()=>{const b=boot();paste(b);save(b);const old=b.shared.get(KEY);eq(b.els.localDexRestore.disabled,true);b.click('localDexRestore');eq(b.els.result.hidden,false);b.click('clear');eq(b.els.localDexRestore.disabled,false);eq(b.shared.get(KEY),old);b.click('localDexRestore');eq(b.els.cards.textContent.includes('39'),true)});
 test('delete archive requires consent and leaves preview',()=>{const b=boot();paste(b);save(b);b.shared.set('other','keep');b.click('localDexDelete');eq(b.shared.has(KEY),true);check(b,'localDexDeleteConsent');b.click('localDexDelete',false);eq(b.shared.has(KEY),true);b.click('localDexDelete');eq(b.shared.has(KEY),false);eq(b.shared.get('other'),'keep');eq(b.els.result.hidden,false);eq(b.els.cards.textContent.includes('39'),true)});
 test('cross-tab storage event clears approvals without changing preview',()=>{const b=boot();paste(b);save(b);check(b,'localDexConsent');check(b,'localDexReplace');const other=boot(url,true,b.shared);paste(other,fixture(2,77));save(other,true);b.win.dispatchEvent({type:'storage',key:KEY});eq(b.els.localDexConsent.checked,false);eq(b.els.localDexReplace.checked,false);eq(b.els.cards.textContent.includes('39'),true);eq(JSON.parse(stored(b).payload).starters[0].candy,77)});
 test('stale observed slot cannot overwrite newer value without storage event',()=>{const b=boot();paste(b);save(b);check(b,'localDexConsent');check(b,'localDexReplace');b.shared.set(KEY,'other');b.click('localDexSave');eq(b.shared.get(KEY),'other');eq(b.els.localDexConsent.checked,false);eq(b.els.localDexStatus.textContent.includes('다른 탭'),true)});
 test('corrupt archive blocked, explicit delete works',()=>{const m=new Map([[KEY,'{broken']]),b=boot(url,true,m);eq(b.els.localDexRestore.disabled,true);eq(b.els.localDexStored.textContent.includes('검증 실패'),true);check(b,'localDexDeleteConsent');b.click('localDexDelete');eq(m.has(KEY),false)});
 test('storage access/read denied retains manual and bridge paths',()=>{for(const faults of [{access:true},{read:true}]){const b=boot(url,true,new Map(),faults);paste(b);eq(b.els.result.hidden,false);eq(b.els.localDexSave.disabled,true);b.arm();status(b.send(fixture(2,77)),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('77'),true)}});
 test('export independent of storage access, read failure and URL',()=>{for(const b of [boot(url,true,new Map(),{access:true}),boot(url,true,new Map(),{read:true}),boot(url.replace('draft2.html','index.html'))]){paste(b);eq(b.els.localDexExport.disabled,false);b.click('localDexExport');eq(b.downloads.length,1);eq(b.downloads[0].payload,JSON.stringify(fixture()));eq(b.shared.size,0);}});
 test('quota failure retains existing data and UI',()=>{const b=boot();paste(b);save(b);const old=b.shared.get(KEY);paste(b,fixture(2,88));b.faults.write=true;save(b,true);eq(b.shared.get(KEY),old);eq(b.els.cards.textContent.includes('88'),true);eq(b.els.localDexStatus.textContent.includes('저장 실패'),true)});
 test('failed manual and rejected AF do not become save candidates',()=>{const b=boot();paste(b);b.els.paste.value='{}';b.click('parse');b.arm();const bad=fixture(2,90);bad.starters[0].speciesKey='PIKACHU';status(b.send(bad),'VALIDATION_WARNING');save(b);eq(JSON.parse(stored(b).payload).starters[0].candy,39)});
 test('stored restore render failure retains archive and empty preview',()=>{const b=boot();paste(b);save(b);b.click('clear');const old=b.shared.get(KEY);b.els.cards.failNext=true;b.click('localDexRestore');eq(b.shared.get(KEY),old);eq(b.els.result.hidden,true);eq(b.els.localDexRestore.disabled,false);b.click('localDexRestore');eq(b.els.result.hidden,false)});
 test('export exact validated payload, no writes and URL cleanup',()=>{const b=boot();paste(b);b.click('localDexExport',false);eq(b.downloads.length,0);b.click('localDexExport');eq(b.downloads.length,1);eq(b.downloads[0].payload,JSON.stringify(fixture()));eq(b.downloads[0].filename.endsWith('.json'),true);eq(b.revoked.length,1);eq(b.shared.size,0)});
 test('pagehide retains storage and bfcache resumes without restoring',()=>{const b=boot();paste(b);save(b);const old=b.shared.get(KEY);b.win.dispatchEvent({type:'pagehide'});eq(b.shared.get(KEY),old);eq(b.els.result.hidden,true);b.win.dispatchEvent({type:'pageshow',persisted:true});eq(b.els.localDexRestore.disabled,false);eq(b.els.result.hidden,true)});
 test('full catalog local save and restore',()=>{const b=boot(),p=fixture();p.starters=Object.entries(catalog).filter(([,v])=>v.starter).map(([k,v])=>({...fixture().starters[0],speciesId:+k,speciesKey:v.key,starterRootId:+k}));p.dexSpecies=Object.entries(catalog).map(([k,v])=>({speciesId:+k,speciesKey:v.key,starterRootId:null,caught:null,forms:null}));p.coverage.starterIds=p.starters.map(x=>x.speciesId);p.coverage.dexSpeciesIds=p.dexSpecies.map(x=>x.speciesId);b.arm();status(b.send(p),'PREVIEW_APPLIED');save(b);eq(stored(b).payload,JSON.stringify(p));const next=boot(url,true,b.shared);next.click('localDexRestore');eq(next.els.starterMetrics.textContent.includes('572'),true);eq(next.els.dexMetrics.textContent.includes('1084'),true)});
 }
 if(scripts.some(s=>s[2].includes('Explicit bounded observation history'))){
 const cp=(n=1,candy=39)=>{const p=fixture(n,candy);p.capturedAt=new Date(fixed-3600000+n*600000).toISOString();return p};
 const paste=(b,p)=>{b.els.paste.value=JSON.stringify(p);b.click('parse')};
 const check=(b,id,v=true)=>{b.els[id].checked=v;b.els[id].onchange?.()};
 const add=(b,cross=false)=>{check(b,'historyConsent');if(cross)check(b,'historyCrossSession');b.click('historyAdd')};
 const bundle=b=>{b.click('historyExport');return b.downloads.at(-1).payload};
 test('history initially empty, file and AF receipts never auto record',()=>{const b=boot();eq(b.els.historyAdd.disabled,true);paste(b,cp());eq(b.els.historyAdd.disabled,true);eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);b.arm();status(b.send(cp(2,50)),'PREVIEW_APPLIED');eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);eq(b.shared.size,0)});
 test('trusted explicit addition and approvals reset after new observation',()=>{const b=boot();paste(b,cp());check(b,'historyConsent');b.click('historyAdd',false);eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);b.click('historyAdd');eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);check(b,'historyConsent');check(b,'historyCrossSession');paste(b,cp(2,55));eq(b.els.historyConsent.checked,false);eq(b.els.historyCrossSession.checked,false);eq(b.els.historyAdd.disabled,true);add(b);eq(b.els.historyMetrics.textContent.includes('+16'),true);eq(b.els.historyRows.textContent.includes('39 → 55 (+16)'),true);eq(b.els.historyRank.textContent.includes('+16'),true)});
 test('unlock details and date grouping',()=>{const b=boot();const p=cp();paste(b,p);add(b);const q=cp(2,22);q.starters[0].passive.unlocked=true;paste(b,q);add(b);b.els.historyKind.value='unlock';b.els.historyKind.onchange();eq(b.els.historyRows.textContent.includes('패시브'),true);eq(b.els.historyRows.textContent.includes('없음/미해금 → 있음/해금'),true);b.els.historyPeriod.value='weekly';b.els.historyPeriod.onchange();eq(b.els.historyGroups.textContent.includes('2026-12-07'),true);eq(b.els.historyGroups.textContent.includes('순변화 -17'),true)});
 test('duplicate and cross session approval guard',()=>{const b=boot();paste(b,cp());add(b);add(b);eq(b.els.historyStatus.textContent.includes('이미 추가'),true);const p=cp(2,55);p.source.sessionId=uid(90);p.source.sequence=1;paste(b,p);add(b);eq(b.els.historyStatus.textContent.includes('다른 AF 세션'),true);add(b,true);eq(b.els.historyCoverage.textContent.includes('세션 변경'),true)});
 test('different device is rejected even after explicit cross session consent',()=>{const b=boot();paste(b,cp());add(b);const p=cp(2);p.source.deviceId=uid(99);paste(b,p);add(b,true);eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);eq(b.els.historyStatus.textContent.includes('기기·환경'),true)});
 test('clear preview keeps history and clear history keeps archive and current preview',()=>{const b=boot();paste(b,cp());add(b);check(b,'localDexConsent');b.click('localDexSave');const old=b.shared.get('pokerogue.challenge.hub.draft2.local.v1');b.click('clear');eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);paste(b,cp(2,55));b.click('historyClear');eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);check(b,'historyClearConsent');b.click('historyClear');eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);eq(b.shared.get('pokerogue.challenge.hub.draft2.local.v1'),old);eq(b.els.cards.textContent.includes('55'),true)});
 test('history export and no storage access dependency',()=>{const b=boot(url,true,new Map(),{access:true});paste(b,cp());add(b);paste(b,cp(2,55));add(b);b.click('historyExport',false);eq(b.downloads.length,0);const raw=bundle(b);eq(JSON.parse(raw).payloads.length,2);eq(b.revoked.length,1);eq(b.shared.size,0)});
 {
 const b=boot();paste(b,cp());add(b);paste(b,cp(2,55));add(b);const raw=bundle(b),g=boot();g.arm();
 g.els.historyFile.files=[{size:raw.length,text:async()=>raw}];g.els.historyFile.onchange();eq(g.els.historyImport.disabled,true);check(g,'historyImportConsent');await g.els.historyImport.onclick({isTrusted:true});eq(g.els.historyMeta.textContent.includes('관측 2 /'),true);eq(g.els.historyMetrics.textContent.includes('+16'),true);eq(g.hello().enabled,true);eq(g.els.result.hidden,true);eq(g.els.historyImport.disabled,true);passed.push('history file restores series only, no receiver or preview mutation');
 }
 {
 const b=boot();let resolve;b.els.historyFile.files=[{size:100,text:()=>new Promise(r=>resolve=r)}];b.els.historyFile.onchange();check(b,'historyImportConsent');const reading=b.els.historyImport.onclick({isTrusted:true});b.win.dispatchEvent({type:'pagehide'});resolve('{}');await reading;eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);eq(b.els.historyStatus.textContent.includes('이력 처리 실패'),false);passed.push('late history import cannot restore after pagehide');
 }
 test('pagehide clears memory history, leaves saved archive',()=>{const b=boot();paste(b,cp());add(b);check(b,'localDexConsent');b.click('localDexSave');const old=b.shared.get('pokerogue.challenge.hub.draft2.local.v1');b.win.dispatchEvent({type:'pagehide'});eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);eq(b.shared.get('pokerogue.challenge.hub.draft2.local.v1'),old)});
 }
 if(scripts.some(s=>s[2].includes('HUB v1.2.2 auto-consent adapter'))){
 const local=(seq=1,candy=39)=>{const p=fixture(seq,candy);p.source.environmentId='authorized-local';return p};
 const approved=()=>{const b=boot();b.arm();status(b.send(local()),'PREVIEW_APPLIED');b.click('dexAutoOn');eq(b.autoHello().enabled,true);return b};
 test('automatic approval only after local manual receipt and trusted click',()=>{const b=boot();eq(b.els.dexAutoOn.disabled,true);b.arm();b.send(local());eq(b.els.dexAutoOn.disabled,false);b.click('dexAutoOn',false);eq(b.autoHello().enabled,false);b.click('dexAutoOn');eq(b.autoHello().enabled,true);eq(b.els.dexAutoOff.disabled,false)});
 test('web needs explicit trusted approval and accepts auto',()=>{const b=boot();b.arm();status(b.send(fixture()),'PREVIEW_APPLIED');eq(b.autoHello().enabled,false);b.click('dexAutoOn',false);eq(b.autoHello().enabled,false);b.click('dexAutoOn');eq(b.autoHello().environmentId,'pokerogue-web');status(b.autoSend(fixture(2,88)),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('88'),true)});
 test('unsupported environment cannot auto approve but manual works',()=>{const b=boot(),p=fixture();p.source.environmentId='unknown-env';b.arm();status(b.send(p),'PREVIEW_APPLIED');b.click('dexAutoOn');eq(b.autoHello().enabled,false);eq(b.els.dexAutoOn.disabled,true)});
 test('auto preserves recommendations, filters, search and baseline',()=>{const b=approved();b.els.farmGoal.value='discount';b.els.farmGoal.onchange();b.els.farmReference.checked=true;b.els.farmReference.onchange();b.els.search.value='#1';b.els.search.dispatchEvent({type:'input'});b.els.sort.value='candy-desc';b.els.sort.dispatchEvent({type:'change'});b.click('baselineSet');const before=b.els.baselineStatus.textContent;status(b.autoSend(local(2,70)),'PREVIEW_APPLIED');eq(b.els.farmGoal.value,'discount');eq(b.els.farmReference.checked,true);eq(b.els.search.value,'#1');eq(b.els.sort.value,'candy-desc');eq(b.els.baselineStatus.textContent,before);eq(b.els.cards.textContent.includes('70'),true)});
 test('auto protects party selection and retains DOM',()=>{const b=approved();const c=b.els.cards.childNodes[0].childNodes.find(n=>n?.tag==='button');c.onclick();const party=b.els.partyMembers.childNodes[0];status(b.autoSend(local(2,80)),'APPLY_FAILED');eq(b.els.partyMembers.childNodes[0],party);eq(b.els.cards.textContent.includes('39'),true);eq(b.autoHello().enabled,false);eq(b.hello().enabled,true);eq(b.els.dexAutoStatus.textContent.includes('편성·기록 보호'),true)});
 test('auto protects unapplied exclusion text and record consent',()=>{for(const id of ['usedSpecies','recordsConsent','challengeType','partyFit']){const b=approved();if(id==='usedSpecies')b.els[id].value='이상해씨';else if(id==='challengeType')b.els[id].value='grass';else b.els[id].checked=true;status(b.autoSend(local(2,88)),'APPLY_FAILED');eq(b.autoHello().enabled,false);eq(b.els.cards.textContent.includes('39'),true)}});
 test('auto render failure rolls back and revokes',()=>{const b=approved();const old=b.els.cards.childNodes[0];b.els.cards.failNext=true;status(b.autoSend(local(2,99)),'APPLY_FAILED');eq(b.els.cards.childNodes[0],old);eq(b.autoHello().enabled,false);eq(b.hello().enabled,true)});
 test('auto off and stale consent do not disturb new approval',()=>{const b=approved(),first=b.autoHello().consentId;b.click('dexAutoOff');eq(b.hello().enabled,true);b.click('dexAutoOn');const second=b.autoHello().consentId;eq(first===second,false);status(b.autoSend(local(2),first),'NOT_ARMED');eq(b.autoHello().consentId,second);status(b.autoSend(local(2),second),'PREVIEW_APPLIED')});
 test('revocation matching current consent only',()=>{const b=approved(),r=b.autoHello(),event=b.win.HubAfAutoSync.EVENTS.revoke;b.emit(event,{protocol:b.api.PROTOCOL,version:1,receiverId:r.receiverId,consentId:uid(9)});eq(b.autoHello().enabled,true);b.emit(event,{protocol:b.api.PROTOCOL,version:1,receiverId:r.receiverId,consentId:r.consentId});eq(b.autoHello().enabled,false);eq(b.hello().enabled,true)});
 test('manual import or clear or pagehide revokes auto',()=>{for(const action of ['parse','clear','pagehide']){const b=approved();if(action==='parse'){b.els.paste.value=JSON.stringify(local(2));b.click('parse')}else if(action==='pagehide')b.win.dispatchEvent({type:'pagehide'});else b.click('clear');eq(b.autoHello().enabled,false);eq(b.hello().enabled,false)}});
 test('receipt age timer and pagehide cleanup',()=>{const b=approved();eq(b.hasTimer(),true);b.advance(15*60000);eq(b.els.dexReceiptAge.textContent.includes('오래된 관측'),true);b.win.dispatchEvent({type:'pagehide'});eq(b.hasTimer(),false);eq(b.els.dexReceiptAge.textContent,'정상 수신 이력 없음');b.win.dispatchEvent({type:'pageshow'});eq(b.hasTimer(),true)});
 }

 if(scripts.some(s=>s[2].includes('HUB v1.2.2 auto-consent adapter'))&&scripts.some(s=>s[2].includes('Explicit bounded observation history'))){
 const check=(b,id)=>{b.els[id].checked=true;b.els[id].onchange?.()};
 const local=(n,c)=>{const p=fixture(n,c);p.source.environmentId='authorized-local';p.capturedAt=new Date(fixed-600000+n*1000).toISOString();return p};
 const approved=()=>{const b=boot();b.arm();status(b.send(local(1,39)),'PREVIEW_APPLIED');b.click('dexAutoOn');eq(b.autoHello().enabled,true);return b};
 test('auto receipt resets write and history approvals, never auto persists',()=>{const b=approved();check(b,'localDexConsent');b.click('localDexSave');check(b,'historyConsent');b.click('historyAdd');const old=b.shared.get('pokerogue.challenge.hub.draft2.local.v1');check(b,'localDexConsent');check(b,'localDexReplace');check(b,'historyConsent');status(b.autoSend(local(2,55)),'PREVIEW_APPLIED');eq(b.shared.get('pokerogue.challenge.hub.draft2.local.v1'),old);eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);for(const id of ['localDexConsent','localDexReplace','historyConsent'])eq(b.els[id].checked,false);b.click('localDexExport');eq(JSON.parse(b.downloads.at(-1).payload).starters[0].candy,55);check(b,'historyConsent');b.click('historyAdd');eq(b.els.historyMetrics.textContent.includes('+16'),true)});
 test('auto failure retains save candidate and history',()=>{const b=approved();check(b,'historyConsent');b.click('historyAdd');b.els.usedSpecies.value='이상해씨';status(b.autoSend(local(2,77)),'APPLY_FAILED');b.click('localDexExport');eq(JSON.parse(b.downloads.at(-1).payload).starters[0].candy,39);eq(b.els.historyMeta.textContent.includes('관측 1 /'),true)});
 test('restore never re-arms auto and keeps history',()=>{const b=approved();check(b,'localDexConsent');b.click('localDexSave');check(b,'historyConsent');b.click('historyAdd');b.click('clear');b.arm();b.click('localDexRestore');eq(b.hello().enabled,false);eq(b.autoHello().enabled,false);eq(b.els.historyMeta.textContent.includes('관측 1 /'),true);eq(b.els.localDexCurrent.textContent.includes('저장본 복원'),true)});
 test('pagehide clears history and timer while archive persists',()=>{const b=approved();check(b,'localDexConsent');b.click('localDexSave');check(b,'historyConsent');b.click('historyAdd');const raw=b.shared.get('pokerogue.challenge.hub.draft2.local.v1');b.win.dispatchEvent({type:'pagehide'});eq(b.hasTimer(),false);eq(b.autoHello().enabled,false);eq(b.shared.get('pokerogue.challenge.hub.draft2.local.v1'),raw);eq(b.els.historyMeta.textContent.includes('관측 0 /'),true);b.win.dispatchEvent({type:'pageshow',persisted:true});eq(b.hasTimer(),true);eq(b.els.localDexRestore.disabled,false)});
 }
 if(afApi)test('actual AF independent GM transport to HUB DOM mock',()=>{const b=boot(),ready=b.arm(),map=new Map();let now=fixed,n=50000;const store={get:k=>map.get(k),set:(k,v)=>map.set(k,v),del:k=>map.delete(k)},t=afApi.afDexBridgeTransport(store,()=>now,()=>uid(n++)),tab=uid(99);eq(t.renew(tab,ready.receiverId),true);const p=fixture(),q=t.enqueue(ready.receiverId,p.source.sessionId,p.source.sequence,p);const rx=t.receiver(tab,(raw)=>b.rawSend(raw),()=>{});eq(rx.step(ready.receiverId),true);status(t.consumeAck(q),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('39'),true);const p2=fixture(2,66),q2=t.enqueue(ready.receiverId,p2.source.sessionId,p2.source.sequence,p2);eq(rx.step(ready.receiverId),true);status(t.consumeAck(q2),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('66'),true);eq([...map.keys()].length,1);t.release(tab,ready.receiverId);eq([...map.keys()].length,0)});

 if(scripts.some(s=>s[2].includes('Draft queue proposal only:'))){
 const qp=()=>{const p=fixture();p.starters[0].passive.requiredCandy=45;p.starters[0].cost.nextReductionCandy=50;return p};
 const pasteQ=(b,p=fixture())=>{b.els.paste.value=JSON.stringify(p);b.click('parse')};
 const consentQ=b=>{b.els.queueProposalConsent.checked=true;b.els.queueProposalConsent.onchange()};
 const selectQ=(b,goal='passive')=>{b.els.queueProposalGoal.value=goal;b.els.queueProposalGoal.onchange();b.click('queueProposalLoad');b.els.queueProposalSpecies.value='1';b.els.queueProposalSpecies.onchange();};
 test('proposal absent and reference-only blocked',()=>{const b=boot();eq(b.els.queueProposalLoad.disabled,true);pasteQ(b);b.click('queueProposalLoad');eq(b.els.queueProposalSpecies.disabled,true);eq(b.els.queueProposalExport.disabled,true)});
 test('proposal trusted file only and no writes',()=>{const b=boot();pasteQ(b,qp());b.click('queueProposalLoad',false);eq(b.els.queueProposalSpecies.disabled,true);selectQ(b);eq(b.els.queueProposalConsent.disabled,false);b.click('queueProposalExport');eq(b.downloads.length,0);consentQ(b);b.click('queueProposalExport',false);eq(b.downloads.length,0);b.click('queueProposalExport');eq(b.downloads.length,1);const q=JSON.parse(b.downloads[0].payload);eq(q.items[0].speciesId,1);eq(q.items[0].goal,'passive');eq(q.identityStatus,'unverified');eq(b.revoked.length,1);eq(b.shared.size,0);eq(b.els.queueProposalConsent.checked,false);eq(b.els.queueProposalExport.disabled,true)});
 test('proposal goal change and new snapshot invalidate consent',()=>{const b=boot();pasteQ(b,qp());selectQ(b);consentQ(b);b.els.queueProposalGoal.value='discount';b.els.queueProposalGoal.onchange();eq(b.els.queueProposalExport.disabled,true);selectQ(b,'discount');consentQ(b);pasteQ(b,qp());eq(b.els.queueProposalConsent.checked,false);eq(b.els.queueProposalExport.disabled,true);b.click('queueProposalExport');eq(b.downloads.length,0)});
 test('proposal discount and clear lifecycle',()=>{const b=boot();pasteQ(b,qp());selectQ(b,'discount');consentQ(b);b.click('queueProposalExport');eq(JSON.parse(b.downloads[0].payload).items[0].costReduction,1);selectQ(b);consentQ(b);b.click('clear');eq(b.els.queueProposalLoad.disabled,true);eq(b.els.queueProposalExport.disabled,true)});
 test('proposal expires between confirmation and export',()=>{const b=boot();pasteQ(b,qp());selectQ(b);consentQ(b);clock=fixed+86400001;try{b.click('queueProposalExport');eq(b.downloads.length,0);eq(b.els.queueProposalExport.disabled,true);eq(b.els.queueProposalStatus.textContent.includes('24시간'),true)}finally{clock=fixed}});
 test('proposal new bridge receipt invalidates previous selection',()=>{const b=boot();b.arm();status(b.send(qp()),'PREVIEW_APPLIED');selectQ(b);consentQ(b);const p=qp();p.snapshotId=uid(10002);p.source.sequence=2;status(b.send(p),'PREVIEW_APPLIED');eq(b.els.queueProposalConsent.checked,false);eq(b.els.queueProposalExport.disabled,true)});
 test('proposal reference-only diagnosis and reset',()=>{const b=boot();pasteQ(b);b.click('queueProposalLoad');eq(b.els.queueProposalStatus.textContent.includes('참고 가격만 확인 1종'),true);eq(b.els.queueProposalExport.disabled,true);eq(b.shared.size,0);b.els.queueProposalGoal.value='hidden';b.els.queueProposalGoal.onchange();eq(b.els.queueProposalStatus.textContent.includes('참고 가격만 확인'),false);});
 if(scripts.some(s=>s[2].includes('Separate v2 manual plan:'))){
 const v2=()=>{const p=fixture(1,10);p.starters[0].speciesKey=null;p.dexSpecies[0].speciesKey=null;p.starters[0].abilities=[0,1,2].map(slot=>({slot,applicable:true,unlocked:false}));return p};
 const mode=(b,v)=>{b.els.queueProposalVersion.value=v;b.els.queueProposalVersion.onchange()};
 test('direct v2 requires live receipt, consent and a real click; never downloads',()=>{
   const b=boot(),sent=[];b.doc.addEventListener('pokerogue-hub:queue:send:v2',e=>sent.push(JSON.parse(e.detail)));
   pasteQ(b,v2());mode(b,'2');selectQ(b);consentQ(b);b.click('queueProposalSend');eq(sent.length,0);
   b.arm();const p=v2();status(b.send(p),'PREVIEW_APPLIED');mode(b,'2');selectQ(b);b.click('queueProposalSend');eq(sent.length,0);
   consentQ(b);b.click('queueProposalSend',false);eq(sent.length,0);b.click('queueProposalSend');b.click('queueProposalSend');
   eq(sent.length,1);eq(sent[0].version,2);eq(sent[0].snapshotId,p.snapshotId);eq(b.downloads.length,0);
 });
 test('direct link expires on disarm and rearm; fresh receipt required, file remains available',()=>{
   const b=boot(),sent=[];b.doc.addEventListener('pokerogue-hub:queue:send:v2',e=>sent.push(e.detail));
   b.arm();status(b.send(v2()),'PREVIEW_APPLIED');mode(b,'2');selectQ(b);consentQ(b);
   eq(b.els.queueProposalSend.disabled,false);
   b.click('dexBridgeOff');eq(b.els.queueProposalSend.disabled,true);eq(b.els.queueProposalConsent.checked,false);
   eq(b.els.queueDirectAvailability.textContent.includes('수신 꺼짐'),true);
   b.arm();selectQ(b);consentQ(b);eq(b.els.queueProposalSend.disabled,true);eq(b.els.queueProposalExport.disabled,false);
   eq(b.els.queueDirectAvailability.textContent.includes('이전 수신 연결'),true);b.click('queueProposalSend');eq(sent.length,0);
   status(b.send(v2()),'PREVIEW_APPLIED');selectQ(b);consentQ(b);eq(b.els.queueProposalSend.disabled,false);b.click('queueProposalSend');eq(sent.length,1);
 });
 test('file import shows direct block but keeps file plan',()=>{const b=boot();pasteQ(b,v2());mode(b,'2');selectQ(b);consentQ(b);eq(b.els.queueDirectAvailability.textContent.includes('저장·JSON'),true);eq(b.els.queueProposalSend.disabled,true);eq(b.els.queueProposalExport.disabled,false);});
 test('v2 explicit mode reference file and v1 unchanged',()=>{const b=boot();pasteQ(b,v2());eq(b.els.queueProposalVersion.value,'1');b.click('queueProposalLoad');eq(b.els.queueProposalSpecies.disabled,true);mode(b,'2');eq(b.els.queuePlanWarning.hidden,false);selectQ(b);eq(b.els.queueProposalDetail.textContent.includes('참고 필요 사탕 35'),true);consentQ(b);b.click('queueProposalExport',false);eq(b.downloads.length,0);b.click('queueProposalExport');eq(b.downloads.length,1);const d=b.downloads[0],p=JSON.parse(d.payload);eq(p.version,2);eq(p.items[0].priceSource,'reference');eq(d.filename,'hub-af-queue-plan-v2.json');eq(b.shared.size,0)});
 test('v2 mode switch invalidates selection and consent',()=>{const b=boot();pasteQ(b,v2());mode(b,'2');selectQ(b);consentQ(b);mode(b,'1');eq(b.els.queuePlanWarning.hidden,true);eq(b.els.queueProposalConsent.checked,false);eq(b.els.queueProposalExport.disabled,true);b.click('queueProposalExport');eq(b.downloads.length,0)});
 test('v2 hidden and snapshot refresh reset',()=>{const b=boot();pasteQ(b,v2());mode(b,'2');selectQ(b,'hidden');consentQ(b);b.click('queueProposalExport');eq(JSON.parse(b.downloads[0].payload).items[0].priceSource,'none');selectQ(b,'discount');consentQ(b);pasteQ(b,v2());eq(b.els.queueProposalExport.disabled,true);eq(b.els.queueProposalConsent.checked,false)});
 test('v2 expired at export',()=>{const b=boot();pasteQ(b,v2());mode(b,'2');selectQ(b);consentQ(b);clock=fixed+86400001;try{b.click('queueProposalExport');eq(b.downloads.length,0);eq(b.els.queueProposalStatus.textContent.includes('24시간'),true)}finally{clock=fixed}});
 test('v2 latest AF help and wire unchanged',()=>{const b=boot();eq(b.els.queuePlanWarning.hidden,true);pasteQ(b,v2());mode(b,'2');eq(b.els.queuePlanWarning.hidden,false);selectQ(b);consentQ(b);b.click('queueProposalExport');const p=JSON.parse(b.downloads[0].payload);eq(p.version,2);eq(Object.keys(p.items[0]).length,10);eq(b.shared.size,0);});
 }
 }
 return passed;
}
const afApi=process.argv[2]?require(path.resolve(process.argv[2])):null;
mockSuite(html,TextEncoder,afApi).then(passed=>console.log(passed.length+' DOM mock tests passed',passed)).catch(e=>{console.error(e);process.exitCode=1;});
