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
 function boot(address=url,secure=true){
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
 win.localStorage={getItem:()=>null};let timerFn=null;win.setInterval=f=>{timerFn=f;return 1};win.clearInterval=()=>{timerFn=null};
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
 const autoApi=win.HubAfAutoSync,autoReady=[];
 if(autoApi)doc.addEventListener(autoApi.EVENTS.ready,e=>autoReady.push(JSON.parse(e.detail)));
 const autoHello=()=>{emit(autoApi.EVENTS.hello,{});return autoReady.at(-1)};
 const autoSend=(p,consentId=autoHello()?.consentId)=>{const before=acks.length;emit(autoApi.EVENTS.request,{consentId,raw:JSON.stringify(env(p))});return acks.length===before?null:acks.at(-1)};
 const advance=ms=>{clock+=ms;timerFn?.()};
 return {els,doc,win,api,ready,acks,hello,click,arm,env,send,rawSend,autoHello,autoSend,emit,advance,hasTimer:()=>timerFn!==null};
 }
 const status=(a,s)=>{eq(a?.status,s);eq(a.cloudCommitted,false)};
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
 if(afApi)test('actual AF independent GM transport to HUB DOM mock',()=>{const b=boot(),ready=b.arm(),map=new Map();let now=fixed,n=50000;const store={get:k=>map.get(k),set:(k,v)=>map.set(k,v),del:k=>map.delete(k)},t=afApi.afDexBridgeTransport(store,()=>now,()=>uid(n++)),tab=uid(99);eq(t.renew(tab,ready.receiverId),true);const p=fixture(),q=t.enqueue(ready.receiverId,p.source.sessionId,p.source.sequence,p);const rx=t.receiver(tab,(raw)=>b.rawSend(raw),()=>{});eq(rx.step(ready.receiverId),true);status(t.consumeAck(q),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('39'),true);const p2=fixture(2,66),q2=t.enqueue(ready.receiverId,p2.source.sessionId,p2.source.sequence,p2);eq(rx.step(ready.receiverId),true);status(t.consumeAck(q2),'PREVIEW_APPLIED');eq(b.els.cards.textContent.includes('66'),true);eq([...map.keys()].length,1);t.release(tab,ready.receiverId);eq([...map.keys()].length,0)});
 return passed;
}
const afApi=process.argv[2]?require(path.resolve(process.argv[2])):null;
mockSuite(html,TextEncoder,afApi).then(passed=>console.log(passed.length+' DOM mock tests passed',passed)).catch(e=>{console.error(e);process.exitCode=1;});
