'use strict';
const fs=require('node:fs'),path=require('node:path');
const api=require('../src/hub-af-dex-bridge.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const embedded=id=>JSON.parse(scripts.find(x=>x[1].includes('id="'+id+'"'))[2]);
const schema=embedded('embedded-schema'),catalog=embedded('embedded-catalog').species;
function load(marker){const src=scripts.find(x=>x[2].includes(marker))[2];const m={exports:{}};new Function('module','TextEncoder',src)(m,TextEncoder);return m.exports;}
const validator=load('Pure draft.2 structural validator'),report=load('Draft.2 manual diagnostics');
function suite(api,parse,inspect,catalog){
const tests=[],eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)},test=(n,f)=>{try{f();tests.push(n)}catch(e){throw Error(n+': '+e.message)}};
const id=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0'),now=Date.parse('2026-12-11T01:00:00.000Z');
const f=(seq=1)=>({schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:id(10000+seq),capturedAt:new Date(now).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId:'test',deviceId:id(1),sessionId:id(2),sequence:seq},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'test'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy:39,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]});
const h=()=>{let serial=100,applied=0,fail=false,visible=null;const b=api.create({parse,inspect,idFactory:()=>id(serial++),now:()=>now,apply:r=>{if(fail)throw Error('atomic failure');visible=r;applied++}});b.arm();const env=(p,o={})=>({protocol:api.PROTOCOL,version:1,receiverId:b.ready().receiverId,requestId:id(20000+p.source.sequence),snapshotId:p.snapshotId,senderSessionId:p.source.sessionId,sequence:p.source.sequence,payload:JSON.stringify(p),...o});return {b,env,send:(p,o)=>b.receive(JSON.stringify(env(p,o))),applied:()=>applied,visible:()=>visible,fail:v=>fail=v}};
const st=(r,s)=>{eq(r.status,s);eq(r.cloudCommitted,false)};
test('exact URL',()=>{eq(api.allowed('https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html?v=1#x'),true);eq(api.allowed('https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/'),false);eq(api.allowed('https://kssim93.github.io.evil.test/pokerogue-challenge-hub/preview/v1.2/draft2.html'),false)});
test('valid unknown revision and metadata',()=>{const a=h();st(a.send(f()),'PREVIEW_APPLIED');eq(a.visible().warnings[0].code,'GAME_REVISION_UNKNOWN');eq(a.b.state().afVersion,'0.9.3')});
test('exact retry',()=>{const a=h();a.send(f());st(a.send(f()),'DUPLICATE_PREVIEW');eq(a.applied(),1)});
test('conflicting same sequence',()=>{const a=h();a.send(f());const p=f();p.starters[0].candy=40;st(a.send(p),'CONFLICT');eq(a.visible().starters[0].candy,39)});
test('sequence gap and stale',()=>{const a=h();a.send(f());st(a.send(f(4)),'PREVIEW_APPLIED');st(a.send(f(3)),'STALE')});
test('snapshot reuse',()=>{const a=h();a.send(f());const p=f(2);p.snapshotId=id(10001);st(a.send(p),'CONFLICT')});
test('request reuse',()=>{const a=h();a.send(f());st(a.send(f(2),{requestId:id(20001)}),'CONFLICT')});
test('request equals snapshot',()=>{const a=h();st(a.send(f(),{requestId:id(10001)}),'CONFLICT')});
test('other sender',()=>{const a=h();a.send(f());const p=f(2);p.source.sessionId=id(3);st(a.send(p),'SESSION_MISMATCH')});
test('other device or environment',()=>{const a=h();a.send(f());const p=f(2);p.source.deviceId=id(3);st(a.send(p),'SESSION_MISMATCH');p.source.deviceId=id(1);p.source.environmentId='other';st(a.send(p),'SESSION_MISMATCH')});
test('envelope payload mismatch',()=>{const a=h();for(const o of [{snapshotId:id(33)},{senderSessionId:id(33)},{sequence:2}])st(a.send(f(),o),'VALIDATION_FAILED');eq(a.applied(),0)});
test('future and reverse capture',()=>{const a=h(),p=f();p.capturedAt=new Date(now+300001).toISOString();st(a.send(p),'STALE');a.send(f());const q=f(2);q.capturedAt=new Date(now-1).toISOString();st(a.send(q),'STALE')});
test('schema rejection',()=>{const a=h();a.send(f());const p=f(2);p.starters[0].abilities=[{slot:0,applicable:false,unlocked:true},{slot:1,applicable:null,unlocked:null},{slot:2,applicable:null,unlocked:null}];st(a.send(p),'VALIDATION_FAILED');eq(a.applied(),1)});
test('verified claim and full blocked',()=>{const a=h(),p=f();p.account={identityStatus:'verified-local',bindingId:id(3),bindingGeneration:1};p.baseRevision=1;st(a.send(p),'VALIDATION_FAILED');const q=f();q.coverage.mode='full';q.coverage.reason=null;st(a.send(q),'VALIDATION_FAILED')});
test('catalog warning and revision mismatch',()=>{const a=h();a.send(f());const p=f(2);p.starters[0].speciesKey='PIKACHU';st(a.send(p),'VALIDATION_WARNING');const q=f(2);q.source.gameRevision='a'.repeat(40);st(a.send(q),'VALIDATION_WARNING');eq(a.applied(),1)});
test('apply failure preserves state and retry',()=>{const a=h();a.send(f());a.fail(true);st(a.send(f(2)),'APPLY_FAILED');eq(a.b.state().count,1);eq(a.applied(),1);a.fail(false);st(a.send(f(2)),'PREVIEW_APPLIED')});
test('disarm and rearm',()=>{const a=h(),e=a.env(f());a.b.disarm();st(a.b.receive(JSON.stringify(e)),'NOT_ARMED');a.b.arm();st(a.b.receive(JSON.stringify(e)),'NOT_ARMED');eq(a.b.state().count,0)});
test('malformed and legacy envelope ignored',()=>{const a=h();for(const raw of ['{}','x',JSON.stringify(a.env(f(),{extra:true})),JSON.stringify(a.env(f(),{protocol:'pokerogue.af.preview.bridge'}))])eq(a.b.receive(raw),null)});
test('UTF8 size boundaries',()=>{const a=h();eq(api.decode(JSON.stringify(a.env(f(),{payload:'가'.repeat(699051)}))),null);eq(api.decode(JSON.stringify(a.env(f(),{payload:'"'.repeat(1700000)}))),null);eq(api.decode(JSON.stringify(a.env(f(),{payload:'a'.repeat(2097152)}))).payload.length,2097152)});
test('256 receipts and exact retry',()=>{const a=h();for(let i=1;i<=256;i++)st(a.send(f(i)),'PREVIEW_APPLIED');st(a.send(f(256)),'DUPLICATE_PREVIEW');st(a.send(f(257)),'REARM_REQUIRED');eq(a.applied(),256)});
test('full catalog synthetic partial',()=>{const a=h(),p=f(),entries=Object.entries(catalog);p.starters=entries.filter(([,v])=>v.starter).map(([k,v])=>({...f().starters[0],speciesId:+k,speciesKey:v.key,starterRootId:+k}));p.dexSpecies=entries.map(([k,v])=>({speciesId:+k,speciesKey:v.key,starterRootId:null,caught:null,forms:null}));p.coverage.starterIds=p.starters.map(x=>x.speciesId);p.coverage.dexSpeciesIds=p.dexSpecies.map(x=>x.speciesId);st(a.send(p),'PREVIEW_APPLIED');eq(a.visible().dexStats.observed,1084);eq(a.visible().starterStats.observed,p.starters.length)});
return tests;
}
const passed=suite(api,t=>validator.parse(t,schema),p=>report.inspect(p,catalog),catalog);console.log(passed.length+' tests passed',passed);
