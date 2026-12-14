'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const {channel}=require('../src/hub-af-queue-feedback.js'),local=require('../src/hub-af-local-dex.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const schema=JSON.parse(scripts[0][2]),catalog=JSON.parse(scripts[1][2]);
const load=s=>{const m={exports:{}};new Function('module',s)(m);return m.exports;};
const validator=load(scripts[3][2]),report=load(scripts[4][2]);
const validate=raw=>local.validate(raw,{parse:t=>validator.parse(t,schema),inspect:d=>report.inspect(d,catalog.species)});
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 let now=1800000000000, consent=true, same=true;
 const saved={state:'saved',proposalId:uid(1),observationId:uid(2),sessionId:uid(3),deviceId:uid(4),receiverId:uid(5),speciesId:142,savedAt:now,goalKeys:['ability0','ability1','hidden'],feedbackVersion:2};
 const live=()=>({...saved,consent,sameAccount:same,localConsent:true,until:now+20000});
 const tx=channel(saved,live,()=>now),rx=channel(saved,live,()=>now);
 const status=mask=>({candy:0,need:0,complete:mask===7,rows:saved.goalKeys.map((key,i)=>({key,done:!!(mask&(1<<i))}))});
 const row=(id,mask,base)=>({speciesId:id,speciesKey:catalog.species[id].key,starterRootId:id,owned:true,candy:0,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:[0,1,2].map(slot=>({slot,applicable:true,unlocked:!!(mask&(1<<slot))})),natures:null,eggMoves:null,cost:{base,actualClassic:base,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}});
 const dex=()=>({schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:uid(11),capturedAt:new Date(now).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,environmentId:'authorized-local',deviceId:saved.deviceId,sessionId:saved.sessionId,sequence:2},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1,4,7,142],dexSpeciesIds:[1,4,7,142],reason:'synthetic'},starters:[row(1,0,3),row(4,0,2),row(7,1,3),row(142,7,3)],dexSpecies:[1,4,7,142].map(id=>({speciesId:id,speciesKey:catalog.species[id].key,starterRootId:id,caught:true,forms:null}))});
 const input=(d=dex(),extra={})=>({raw:JSON.stringify(d),validate,catalog:catalog.species,queued:[],completed:[],...extra});
 const select=(d,extra)=>rx.recommendNextAbility(input(d,extra));
 const send=(mask=7,reason=null)=>rx.receive(tx.encode(1,0,false,reason?null:status(mask),reason));
 return {saved,tx,rx,live,send,dex,input,select,advance:n=>now+=n,off:()=>consent=false,changeAccount:()=>same=false,clock:()=>now};
}
test('v3 완료 후 같은 세션의 새 도감으로 저코스트 후보 1개만 읽기 전용 추천',()=>{
 const f=fixture();assert.equal(f.select(),null);f.send();f.advance(1000);
 const row=f.select();assert.equal(row.speciesId,4);assert.equal(row.normalMask,3);assert.equal(row.hidden,true);assert.equal(row.actualClassic,2);assert.ok(Object.isFrozen(row));assert.equal(Object.hasOwn(row,'proposalId'),false);
 assert.equal(f.select(undefined,{queued:[4]}).speciesId,1);
 assert.equal(f.select(undefined,{queued:[4],completed:[1]}),null); // partial unlock and just-completed target excluded
 assert.throws(()=>f.select(undefined,{queued:[4,4]}),/QUEUE/);
});
test('부분 완료, 실패, 저장 복원 및 완료와 불일치하는 새 도감은 추천 금지',()=>{
 for(const mask of [0,1,3]){const f=fixture();f.send(mask);f.advance(1000);assert.equal(f.select(),null);}
 const failed=fixture();failed.send(0,'JOB_REMOVED');failed.advance(1000);assert.equal(failed.select(),null);
 const f=fixture();f.send();f.advance(1000);const restored=channel(f.saved,f.live,f.clock);restored.restore(f.rx.checkpoint());assert.equal(restored.recommendNextAbility(f.input()),null);
 const inconsistent=f.dex();inconsistent.starters.find(s=>s.speciesId===142).abilities[2].unlocked=false;assert.equal(f.select(inconsistent),null);
});
test('미관측 슬롯, 이미 해금된 슬롯, 적용 불가, 다른 종 및 다른 문맥은 거부',()=>{
 const f=fixture();f.send();f.advance(1000);
 for(const patch of [{applicable:true,unlocked:null},{applicable:true,unlocked:true},{applicable:false,unlocked:null}]){
   const d=f.dex();Object.assign(d.starters[1].abilities[1],patch);assert.equal(f.select(d).speciesId,1);
 }
 for(const [key,value] of [['deviceId',uid(20)],['sessionId',uid(21)],['environmentId','pokerogue-web']]){
   const d=f.dex();d.source[key]=value;assert.throws(()=>f.select(d),/BINDING/);
 }
 f.changeAccount();assert.throws(()=>f.select(),/DISCONNECTED/);
});
test('이전 관측, 유효기간 경과 및 승인 철회 차단',()=>{
 const f=fixture(),old=f.dex();f.send();f.advance(1000);assert.throws(()=>f.select(old),/STALE/);
 f.advance(299000);assert.equal(f.select(),null);
 const g=fixture();g.send();g.advance(1000);g.off();assert.throws(()=>g.select(),/DISCONNECTED/);
});
