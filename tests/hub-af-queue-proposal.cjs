'use strict';
const fs=require('node:fs'),path=require('node:path'),api=require('../src/hub-af-queue-proposal.js'),local=require('../src/hub-af-local-dex.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8'),scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];const schema=JSON.parse(scripts[0][2]),cat=JSON.parse(scripts[1][2]);function load(s){const m={exports:{}};new Function('module',s)(m);return m.exports;}const validator=load(scripts[3][2]),report=load(scripts[4][2]),farm=load(scripts.find(x=>x[2].includes('Planning recommendations:'))[2]);
function fixture(){return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:'00000000-0000-4000-8000-000000000003',capturedAt:'2026-12-11T02:00:00.000Z',source:{afVersion:'0.9.3',gameRevision:null,environmentId:'pokerogue-web',deviceId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',sequence:1},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy:39,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]}}

function suite(api,validate,recommend,revision,base){
 const passed=[],eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)},test=(n,f)=>{try{f();passed.push(n)}catch(e){throw Error(n+': '+e.message)}},throws=(f,c)=>{try{f()}catch(e){eq(e.code,c);return}throw Error('expected '+c)};
 const fixed=Date.parse('2026-12-11T03:00:00Z'),id='00000000-0000-4000-8000-000000000099';
 const mk=()=>{const p=JSON.parse(JSON.stringify(base));const r=p.starters[0];r.passive.requiredCandy=45;r.cost.nextReductionCandy=50;r.abilities=[0,1,2].map(slot=>({slot,applicable:true,unlocked:false}));return p};
 const q=api.create({validate,recommend,catalogRevision:revision,now:()=>fixed,idFactory:()=>id}),raw=p=>JSON.stringify(p),build=(p=mk(),goal='passive',opts={})=>q.build({raw:raw(p),goal,speciesId:1,confirm:true,...opts}),parse=(s,t=fixed)=>api.parse(s,{catalogRevision:revision,now:t});
 test('explicit confirmation',()=>throws(()=>build(mk(),'passive',{confirm:false}),'CONFIRM_REQUIRED'));
 test('observed passive proposal exact minimal fields',()=>{const p=parse(build());eq(p.items[0].speciesId,1);eq(p.items[0].speciesKey,'BULBASAUR');eq(p.items[0].costReduction,0);eq(p.items[0].goal,'passive');eq(Object.keys(p.items[0]).length,4);eq(Object.keys(p).length,9);eq(p.proposalId,id);eq(JSON.stringify(p).includes(base.source.deviceId),false);eq(JSON.stringify(p).includes(base.source.sessionId),false)});
 test('observed first discount',()=>eq(parse(build(mk(),'discount')).items[0].costReduction,1));
 test('observed second discount',()=>{const p=mk();Object.assign(p.starters[0].cost,{reductionStage:1,actualClassic:2,nextReductionCandy:50});eq(parse(build(p,'discount')).items[0].costReduction,2)});
 test('applicable missing hidden only',()=>{eq(parse(build(mk(),'hidden')).items[0].goal,'hidden');const p=mk();Object.assign(p.starters[0].abilities[2],{applicable:false,unlocked:null});throws(()=>build(p,'hidden'),'NOT_ELIGIBLE')});
 test('reference pricing is not allowed',()=>{const p=mk();p.starters[0].passive.requiredCandy=null;eq(q.candidates(raw(p),'passive').length,0);throws(()=>build(p),'NOT_ELIGIBLE')});
 test('already unlocked passive',()=>{const p=mk();p.starters[0].passive.unlocked=true;p.starters[0].passive.requiredCandy=0;throws(()=>build(p),'NOT_ELIGIBLE')});
 test('already completed discount',()=>{const p=mk();Object.assign(p.starters[0].cost,{reductionStage:2,actualClassic:1,nextReductionCandy:null});throws(()=>build(p,'discount'),'NOT_ELIGIBLE')});
 test('unowned and unknown observation',()=>{const p=mk();p.starters[0].owned=false;throws(()=>build(p),'NOT_ELIGIBLE');const s=mk();s.starters[0].candy=null;throws(()=>build(s),'NOT_ELIGIBLE')});
 test('missing enum must not infer from catalog',()=>{const p=mk();p.starters[0].speciesKey=null;throws(()=>build(p),'NOT_ELIGIBLE')});
 test('mismatched enum fails strict validation',()=>{const p=mk();p.starters[0].speciesKey='PIKACHU';throws(()=>build(p),'CATALOG_WARNING')});
 test('egg goal is not execution proposal',()=>throws(()=>build(mk(),'egg'),'GOAL'));
 test('id must be selected and exact',()=>throws(()=>build(mk(),'passive',{speciesId:4}),'NOT_ELIGIBLE'));
 test('old and future snapshots rejected',()=>{const p=mk();p.capturedAt=new Date(fixed-86400001).toISOString();throws(()=>build(p),'EXPIRED');p.capturedAt=new Date(fixed+300001).toISOString();throws(()=>build(p),'CLOCK')});
 test('proposal TTL and clock checks',()=>{const p=mk();p.capturedAt=new Date(fixed).toISOString();const s=build(p);parse(s,fixed+86400000);throws(()=>parse(s,fixed+86400001),'EXPIRED');throws(()=>parse(s,fixed-300001),'CLOCK')});
 test('original observation also expires at import',()=>{const s=build();const captured=Date.parse(base.capturedAt);parse(s,captured+86400000);throws(()=>parse(s,captured+86400001),'STALE_SNAPSHOT')});
 test('enum must start with letter',()=>{const p=parse(build());p.items[0].speciesKey='1BULBASAUR';throws(()=>parse(raw(p)),'GOAL')});
 test('already sufficient candy is not a farming proposal',()=>{const p=mk();p.starters[0].candy=45;throws(()=>build(p),'NOT_ELIGIBLE');p.starters[0].candy=50;throws(()=>build(p,'discount'),'NOT_ELIGIBLE')});
 test('root and hidden candy observation required',()=>{const p=mk();p.starters[0].starterRootId=null;throws(()=>build(p),'NOT_ELIGIBLE');p.starters[0].starterRootId=1;p.starters[0].candy=null;throws(()=>build(p,'hidden'),'NOT_ELIGIBLE')});
 test('strict proposal rejects extra keys and unsupported version',()=>{for(const edit of [p=>p.extra=true,p=>p.version=2,p=>p.identityStatus='verified',p=>p.items.push(p.items[0]),p=>p.items[0].candy=100]){const p=parse(build());edit(p);throws(()=>parse(raw(p)),p.items[0].candy!==undefined?'GOAL':'FORMAT')}});
 test('reject mismatched revision and goal arguments',()=>{const p=parse(build());p.catalogRevision='a'.repeat(40);throws(()=>parse(raw(p)),'CATALOG_REVISION');p.catalogRevision=revision;p.items[0].costReduction=1;throws(()=>parse(raw(p)),'GOAL')});
 test('byte limit',()=>throws(()=>parse('가'.repeat(6000)),'SIZE'));
 return passed;
}
const p=suite(api,t=>local.validate(t,{parse:x=>validator.parse(x,schema),inspect:x=>report.inspect(x,cat.species)}),farm.recommendations,cat.revision,fixture());console.log(p.length+' tests passed',p);
