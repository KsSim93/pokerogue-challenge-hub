'use strict';
const fs=require('node:fs'),path=require('node:path');
const api=require('../src/hub-af-dex-bridge.js'),auto=require('../src/hub-af-auto-sync.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const embedded=id=>JSON.parse(scripts.find(x=>x[1].includes('id="'+id+'"'))[2]);
const schema=embedded('embedded-schema'),catalog=embedded('embedded-catalog').species;
function load(marker){const s=scripts.find(x=>x[2].includes(marker))[2],m={exports:{}};new Function('module','TextEncoder',s)(m,TextEncoder);return m.exports;}
const validator=load('Pure draft.2 structural validator'),report=load('Draft.2 manual diagnostics');
function suite(auto,api,parse,inspect){
 const passed=[],eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)},test=(n,f)=>{try{f();passed.push(n)}catch(e){throw Error(n+': '+e.message)}};
 const id=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0'),now=Date.parse('2026-12-11T02:00:00.000Z');
 function fixture(seq=1,candy=39,environmentId='authorized-local'){
 return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:id(10000+seq),capturedAt:new Date(now).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId,deviceId:id(1),sessionId:id(2),sequence:seq},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]};
 }
 function h(allowAutomatic=true){let next=100,editing=false,fail=false,visible=null,applies=0,mode=null;
 const b=auto.create(api,{parse,inspect,allowAutomatic,idFactory:()=>id(next++),now:()=>now,protect:()=>editing,apply:(r,p,a)=>{if(fail)throw Error('mock failure');visible=r;applies++;mode=a}});
 b.arm();
 const env=(p,o={})=>({protocol:api.PROTOCOL,version:1,receiverId:b.ready().receiverId,requestId:id(20000+p.source.sequence),snapshotId:p.snapshotId,senderSessionId:p.source.sessionId,sequence:p.source.sequence,payload:JSON.stringify(p),...o});
 const send=(p,o)=>b.receive(JSON.stringify(env(p,o)));
 const outer=(p,consent=b.autoReady().consentId,o={})=>JSON.stringify({consentId:consent??id(9),raw:JSON.stringify(env(p,o))});
 const sendAuto=(p,c,o)=>b.receiveAuto(outer(p,c,o));
 const approve=()=>{send(fixture());return b.approve().consentId};
 return {b,env,send,outer,sendAuto,approve,edit:v=>editing=v,fail:v=>fail=v,visible:()=>visible,applies:()=>applies,mode:()=>mode};
 }
 const st=(r,s)=>{eq(r?.status,s);eq(r.cloudCommitted,false);eq(Object.keys(r).length,9)};
 const throws=f=>{let ok=false;try{f()}catch{ok=true}eq(ok,true)};
 test('manual ready unchanged and default off',()=>{const a=h();eq(a.b.ready().mode,'preview-only');eq(Object.keys(a.b.ready()).length,5);eq(Object.keys(a.b.autoReady()).length,9);eq(a.b.autoReady().enabled,false);throws(()=>a.b.approve());st(a.sendAuto(fixture()),'NOT_ARMED');eq(a.applies(),0)});
 test('manual succeeds before auto approval',()=>{const a=h();st(a.send(fixture()),'PREVIEW_APPLIED');eq(a.mode(),false);eq(a.b.autoState().canApprove,true);const x=a.b.approve();eq(x.senderSessionId,id(2));eq(x.deviceId,id(1));eq(x.environmentId,'authorized-local');eq(x.mode,'auto-preview-v1');eq(x.enabled,true)});
 test('web manual first, explicit approval and automatic update',()=>{const a=h();st(a.send(fixture(1,39,'pokerogue-web')),'PREVIEW_APPLIED');eq(a.b.autoReady().enabled,false);eq(a.b.autoState().canApprove,true);eq(a.b.approve().environmentId,'pokerogue-web');st(a.sendAuto(fixture(2,88,'pokerogue-web')),'PREVIEW_APPLIED');eq(a.visible().starters[0].candy,88)});
 test('unknown environment manual only',()=>{const a=h();st(a.send(fixture(1,39,'unknown-env')),'PREVIEW_APPLIED');eq(a.b.autoState().canApprove,false);throws(()=>a.b.approve())});
 test('supported environment switch cannot reuse approval',()=>{const a=h();a.approve();const old=a.visible();st(a.sendAuto(fixture(2,88,'pokerogue-web')),'SESSION_MISMATCH');eq(a.visible(),old);eq(a.b.autoReady().enabled,false);eq(a.b.ready().enabled,true)});
 test('web edit protection and revoke keep manual',()=>{const a=h();st(a.send(fixture(1,39,'pokerogue-web')),'PREVIEW_APPLIED');a.b.approve();a.edit(true);st(a.sendAuto(fixture(2,88,'pokerogue-web')),'APPLY_FAILED');eq(a.visible().starters[0].candy,39);eq(a.b.autoReady().enabled,false);eq(a.b.ready().enabled,true)});
 test('valid auto and exact retry',()=>{const a=h();a.approve();st(a.sendAuto(fixture(2,50)),'PREVIEW_APPLIED');eq(a.mode(),true);eq(a.visible().starters[0].candy,50);st(a.sendAuto(fixture(2,50)),'DUPLICATE_PREVIEW');eq(a.applies(),2)});
 test('manual remains available with consent',()=>{const a=h();const c=a.approve();st(a.send(fixture(2)),'PREVIEW_APPLIED');eq(a.mode(),false);eq(a.b.autoReady().consentId,c);st(a.sendAuto(fixture(3)),'PREVIEW_APPLIED')});
 test('editing blocks approval',()=>{const a=h();a.send(fixture());a.edit(true);throws(()=>a.b.approve());eq(a.b.autoReady().enabled,false)});
 test('editing protects previous result and revokes only auto',()=>{const a=h();a.approve();const prev=a.visible();a.edit(true);st(a.sendAuto(fixture(2,77)),'APPLY_FAILED');eq(a.visible(),prev);eq(a.b.autoReady().enabled,false);eq(a.b.ready().enabled,true);eq(a.b.state().count,1);st(a.send(fixture(2,77)),'PREVIEW_APPLIED')});
 test('manual failure does not revoke auto',()=>{const a=h();const c=a.approve();a.fail(true);st(a.send(fixture(2)),'APPLY_FAILED');eq(a.b.autoReady().consentId,c)});
 test('auto apply failure revokes, old result stays',()=>{const a=h();a.approve();const prev=a.visible();a.fail(true);st(a.sendAuto(fixture(2)),'APPLY_FAILED');eq(a.visible(),prev);eq(a.b.autoState().reason,'APPLY_FAILED')});
 test('empty observation rejected',()=>{const a=h();a.approve();const p=fixture(2);p.starters=[];p.coverage.starterIds=[];st(a.sendAuto(p),'VALIDATION_FAILED');eq(a.b.autoReady().enabled,false)});
 test('session mismatch revokes current consent',()=>{const a=h();a.approve();const p=fixture(2);p.source.sessionId=id(3);st(a.sendAuto(p),'SESSION_MISMATCH');eq(a.b.autoReady().enabled,false)});
 test('device mismatch revokes',()=>{const a=h();a.approve();const p=fixture(2);p.source.deviceId=id(3);st(a.sendAuto(p),'SESSION_MISMATCH');eq(a.b.autoReady().enabled,false)});
 test('stale consent and receiver do not revoke current',()=>{const a=h();const c=a.approve();a.b.revoke();const d=a.b.approve().consentId;eq(c===d,false);st(a.sendAuto(fixture(2),c),'NOT_ARMED');st(a.sendAuto(fixture(2),d,{receiverId:id(44)}),'NOT_ARMED');eq(a.b.autoReady().consentId,d)});
 test('matching revoke only',()=>{const a=h();const c=a.approve();const raw=o=>JSON.stringify({protocol:api.PROTOCOL,version:1,receiverId:a.b.ready().receiverId,consentId:c,...o});eq(a.b.receiveRevoke(raw({consentId:id(9)})),false);eq(a.b.receiveRevoke(raw({extra:1})),false);eq(a.b.receiveRevoke(raw({})),true);eq(a.b.autoReady().enabled,false);eq(a.b.ready().enabled,true)});
 test('disarm and rearm clear approval and first receipt',()=>{const a=h();const c=a.approve(),r=a.b.ready().receiverId;a.b.disarm();a.b.arm();eq(a.b.autoReady().enabled,false);eq(a.b.autoState().canApprove,false);st(a.sendAuto(fixture(2),c,{receiverId:r}),'NOT_ARMED');throws(()=>a.b.approve())});
 test('malformed outer and invalid UTF8 size ignored',()=>{const a=h();a.approve();for(const s of ['{}','null',JSON.stringify({consentId:id(1),raw:'{}',x:1}),JSON.stringify({consentId:id(1),raw:'가'.repeat(2500000)})])eq(a.b.receiveAuto(s),null);eq(a.b.autoReady().enabled,true)});
 test('schema warnings revoke auto only',()=>{const a=h();a.approve();const p=fixture(2);p.starters[0].speciesKey='PIKACHU';st(a.sendAuto(p),'VALIDATION_WARNING');eq(a.b.autoReady().enabled,false);eq(a.b.state().count,1)});
 test('256 combined receipt cap revokes auto',()=>{const a=h();a.approve();for(let i=2;i<=255;i++)st(a.send(fixture(i)),'PREVIEW_APPLIED');st(a.sendAuto(fixture(256)),'PREVIEW_APPLIED');eq(a.b.state().count,256);eq(a.b.autoReady().enabled,false);eq(a.b.autoState().canApprove,false);st(a.send(fixture(257)),'REARM_REQUIRED')});
 test('release gate blocks approval and forged auto while manual remains available',()=>{for(const env of ['authorized-local','pokerogue-web']){const a=h(false);st(a.send(fixture(1,39,env)),'PREVIEW_APPLIED');eq(a.b.autoState().canApprove,false);throws(()=>a.b.approve());eq(a.b.autoReady().enabled,false);st(a.sendAuto(fixture(2,88,env),id(9)),'NOT_ARMED');eq(a.visible().starters[0].candy,39);eq(a.b.state().count,1);st(a.send(fixture(2,88,env)),'PREVIEW_APPLIED');eq(a.visible().starters[0].candy,88)}});
 return passed;
}
const passed=suite(auto,api,t=>validator.parse(t,schema),p=>report.inspect(p,catalog));console.log(passed.length+' tests passed',passed);
