'use strict';
const fs=require('node:fs'),path=require('node:path'),api=require('../src/hub-af-cloud-dex.js'),adapter=require('../src/hub-af-firestore-dex.js'),local=require('../src/hub-af-local-dex.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8'),scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];const schema=JSON.parse(scripts[0][2]),cat=JSON.parse(scripts[1][2]);function load(s){const m={exports:{}};new Function('module','TextEncoder',s)(m,TextEncoder);return m.exports;}const validator=load(scripts[3][2]),report=load(scripts[4][2]);
function fixture(){return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:'00000000-0000-4000-8000-000000000003',capturedAt:'2026-12-11T02:00:00.000Z',source:{afVersion:'0.9.3',gameRevision:null,environmentId:'pokerogue-web',deviceId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',sequence:1},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy:39,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]}}

async function suite(api,adapter,validate,revision,fixture){
 const passed=[],eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)},test=async(n,f)=>{try{await f();passed.push(n)}catch(e){throw Error(n+': '+e.message)}},reject=async(fn,code)=>{try{await fn()}catch(e){eq(e.code,code);return}throw Error('expected '+code)};
 const uuid=n=>'00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
 const raw=(c=39)=>{const p=fixture();p.starters[0].candy=c;return JSON.stringify(p)};
 function mock(){
   let auth={uid:'alice',projectId:'pokerogue-challenge-hub',epoch:1},remote=null,id=100,reads=0,writes=0,refPaths=[],failRead=false,failTx=false,beforeGet=null,afterCommit=null,retryChange=null;
   const session=()=>auth;
   const db={app:{options:{projectId:'pokerogue-challenge-hub'}}};
   const snapshot=()=>({exists:()=>remote!==null,data:()=>JSON.parse(JSON.stringify(remote))});
   const stamp={seconds:1796958000,nanoseconds:123456000};
   const sdk={doc:(db,...p)=>{refPaths.push(p.join('/'));return p.join('/')},getDocFromServer:async()=>{reads++;if(failRead)throw Object.assign(Error('offline'),{code:'unavailable'});if(beforeGet)await beforeGet();return snapshot()},
    serverTimestamp:()=>stamp,
    runTransaction:async(db,fn)=>{
     if(failTx)throw Object.assign(Error('offline'),{code:'unavailable'});
     const run=async()=>{let action=null;const tx={get:async()=>{if(beforeGet)await beforeGet();return snapshot()},set:(ref,data)=>{action={kind:'set',data}},delete:()=>{action={kind:'delete'}}};await fn(tx);return action;};
     let action=await run();if(retryChange){retryChange();retryChange=null;action=await run();}
     if(action){writes++;remote=action.kind==='set'?JSON.parse(JSON.stringify(action.data)):null;if(afterCommit)afterCommit();}
    }};
   const transport=adapter.create({db,sdk,session});
   const c=api.create({session,transport,validate,catalogRevision:revision,idFactory:()=>uuid(id++)});
   const observe=()=>c.observe(),prepare=(o,r=raw())=>c.prepareUpload({observationToken:o.token,raw:r}),send=(p,opts={})=>c.upload({token:p.token,confirm:true,sameGameAccount:true,...opts});
   const seed=async()=>{const o=await observe();await send(prepare(o));return remote;};
   return {c,observe,prepare,send,seed,remote:()=>remote,setRemote:d=>remote=d,auth:v=>auth=v,reads:()=>reads,writes:()=>writes,paths:refPaths,readFail:v=>failRead=v,txFail:v=>failTx=v,beforeGet:f=>beforeGet=f,afterCommit:f=>afterCommit=f,retry:f=>retryChange=f};
 }
 await test('initialization performs no network or writes',()=>{const x=mock();eq(x.reads(),0);eq(x.writes(),0);eq(x.paths.length,0)});
 await test('unauthenticated read rejected before SDK',async()=>{const x=mock();x.auth(null);await reject(x.observe,'AUTH_REQUIRED');eq(x.paths.length,0)});
 await test('authenticated path isolated, first upload exact',async()=>{const x=mock(),o=await x.observe();eq(o.exists,false);const p=x.prepare(o);eq(p.candidate.bytes>0,true);eq(x.writes(),0);const a=await x.send(p);eq(a.status,'UPLOADED');eq(x.remote().payload,raw());eq(x.remote().format,api.FORMAT);eq(x.paths.every(p=>p==='users/alice/personalDex/draft2'),true)});
 await test('no approval no upload',async()=>{const x=mock(),p=x.prepare(await x.observe());await reject(()=>x.send(p,{confirm:false}),'CONFIRM_REQUIRED');await reject(()=>x.send(p,{sameGameAccount:false}),'CONFIRM_REQUIRED');eq(x.writes(),0)});
 await test('observation and preparation tokens required',async()=>{const x=mock();await reject(()=>x.prepare({token:uuid(1)}),'OBSERVE_REQUIRED');await reject(()=>x.send({token:uuid(2)}),'PREPARE_REQUIRED');eq(x.writes(),0)});
 await test('existing remote needs separate replace and exact new raw',async()=>{const x=mock();await x.seed();const old=x.remote().revision,p=x.prepare(await x.observe(),raw(88));await reject(()=>x.send(p),'REPLACE_REQUIRED');await x.send(p,{replace:true});eq(x.remote().payload,raw(88));eq(x.remote().revision===old,false)});
 await test('observed payload is fixed and second prepare invalidates first',async()=>{const x=mock(),o=await x.observe(),p=x.prepare(o,raw(12)),q=x.prepare(o,raw(55));await reject(()=>x.send(p),'PREPARE_REQUIRED');await x.send(q);eq(x.remote().payload,raw(55))});
 await test('upload token consumed, no replay',async()=>{const x=mock(),p=x.prepare(await x.observe());await x.send(p);await reject(()=>x.send(p),'PREPARE_REQUIRED');eq(x.writes(),1)});
 await test('remote changed after review blocks write',async()=>{const x=mock();await x.seed();const p=x.prepare(await x.observe(),raw(55));x.setRemote({...x.remote(),payload:raw(77)});await reject(()=>x.send(p,{replace:true}),'REMOTE_CHANGED');eq(x.remote().payload,raw(77));eq(x.writes(),1)});
 await test('transaction retry detects concurrent edit',async()=>{const x=mock();await x.seed();const p=x.prepare(await x.observe(),raw(55));x.retry(()=>x.setRemote({...x.remote(),revision:uuid(55),payload:raw(77)}));await reject(()=>x.send(p,{replace:true}),'REMOTE_CHANGED');eq(x.remote().payload,raw(77));eq(x.writes(),1)});
 await test('delete/recreate revision change blocked',async()=>{const x=mock();await x.seed();const p=x.prepare(await x.observe());x.setRemote({...x.remote(),revision:uuid(55)});await reject(()=>x.send(p,{replace:true}),'REMOTE_CHANGED')});
 await test('account change blocks old upload',async()=>{const x=mock(),p=x.prepare(await x.observe());x.auth({uid:'bob',projectId:'pokerogue-challenge-hub',epoch:2});await reject(()=>x.send(p),'SESSION_CHANGED');eq(x.writes(),0)});
 await test('same uid new auth epoch invalidates approvals',async()=>{const x=mock(),p=x.prepare(await x.observe());x.auth({uid:'alice',projectId:'pokerogue-challenge-hub',epoch:2});await reject(()=>x.send(p),'SESSION_CHANGED')});
 await test('project mismatch rejects at adapter before SDK',async()=>{const x=mock();x.auth({uid:'alice',projectId:'other-project',epoch:2});await reject(x.observe,'SESSION_CHANGED');eq(x.paths.length,0)});
 await test('auth change during read cannot expose metadata',async()=>{const x=mock();await x.seed();x.beforeGet(()=>x.auth({uid:'bob',projectId:'pokerogue-challenge-hub',epoch:2}));await reject(x.observe,'SESSION_CHANGED');eq(x.c.state().observed,false)});
 await test('auth change during transaction cannot write',async()=>{const x=mock(),p=x.prepare(await x.observe());x.beforeGet(()=>x.auth({uid:'bob',projectId:'pokerogue-challenge-hub',epoch:2}));await reject(()=>x.send(p),'SESSION_CHANGED');eq(x.writes(),0)});
 await test('commit then session changes does not falsely report success',async()=>{const x=mock(),p=x.prepare(await x.observe());x.afterCommit(()=>x.auth(null));await reject(()=>x.send(p),'SESSION_CHANGED');eq(x.writes(),1);eq(x.c.state().observed,false)});
 await test('manual invalidation revokes current approval',async()=>{const x=mock(),p=x.prepare(await x.observe());x.c.invalidate();await reject(()=>x.send(p),'PREPARE_REQUIRED');eq(x.writes(),0)});
 await test('download explicit exact file only, no writes',async()=>{const x=mock();await x.seed();const o=await x.observe();await reject(()=>x.c.download({observationToken:o.token}),'CONFIRM_REQUIRED');const d=await x.c.download({observationToken:o.token,confirm:true});eq(d.payload,raw());eq(d.status,'DOWNLOADED');eq(x.writes(),1)});
 await test('download checks server again, changed remote blocked',async()=>{const x=mock();await x.seed();const o=await x.observe();x.setRemote({...x.remote(),payload:raw(44)});await reject(()=>x.c.download({observationToken:o.token,confirm:true}),'REMOTE_CHANGED')});
 await test('delete requires confirm and checks current remote',async()=>{const x=mock();await x.seed();const o=await x.observe();await reject(()=>x.c.remove({observationToken:o.token}),'CONFIRM_REQUIRED');x.setRemote({...x.remote(),payload:raw(44)});await reject(()=>x.c.remove({observationToken:o.token,confirm:true}),'REMOTE_CHANGED');eq(x.remote().payload,raw(44));const n=await x.observe();eq((await x.c.remove({observationToken:n.token,confirm:true})).status,'DELETED');eq(x.remote(),null)});
 await test('empty remote download and delete denied',async()=>{const x=mock(),o=await x.observe();await reject(()=>x.c.download({observationToken:o.token,confirm:true}),'NO_REMOTE');await reject(()=>x.c.remove({observationToken:o.token,confirm:true}),'NO_REMOTE')});
 await test('malformed remote and wrong catalog fail closed',async()=>{const x=mock();await x.seed();const old=x.remote();x.setRemote({...old,extra:true});await reject(x.observe,'INVALID_REMOTE');x.setRemote({...old,catalogRevision:'a'.repeat(40)});await reject(x.observe,'CATALOG_REVISION');eq(x.writes(),1)});
 await test('strict invalid local payload rejected before upload',async()=>{const x=mock(),o=await x.observe();await reject(()=>x.prepare(o,'{}'),'INVALID_SNAPSHOT');eq(x.writes(),0)});
 await test('UTF8 bound rejects multibyte even if character count fits',async()=>{const x=mock(),o=await x.observe();await reject(()=>x.prepare(o,'가'.repeat(233334)),'PAYLOAD_SIZE');eq(x.writes(),0)});
 await test('offline read and transaction fail without mutation',async()=>{const x=mock();x.readFail(true);await reject(x.observe,'unavailable');eq(x.c.state().busy,false);x.readFail(false);const p=x.prepare(await x.observe());x.txFail(true);await reject(()=>x.send(p),'unavailable');eq(x.remote(),null);eq(x.c.state().prepared,false);eq(x.c.state().busy,false)});
 await test('parallel actions blocked and invalidate in-flight result',async()=>{const x=mock();let resolve;x.beforeGet(()=>new Promise(r=>resolve=r));const pending=x.observe();await reject(x.observe,'BUSY');x.c.invalidate();resolve();await reject(()=>pending,'SESSION_CHANGED');eq(x.c.state().observed,false)});
 return passed;
}
suite(api,adapter,p=>local.validate(p,{parse:t=>validator.parse(t,schema),inspect:x=>report.inspect(x,cat.species)}),cat.revision,fixture).then(p=>console.log(p.length+' tests passed',p)).catch(e=>{console.error(e);process.exitCode=1;});
