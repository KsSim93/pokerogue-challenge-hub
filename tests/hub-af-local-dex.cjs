'use strict';
const fs=require('node:fs'),path=require('node:path'),api=require('../src/hub-af-local-dex.js');
const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8'),scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const embedded=id=>JSON.parse(scripts.find(x=>x[1].includes('id="'+id+'"'))[2]),schema=embedded('embedded-schema'),cat=embedded('embedded-catalog');
function load(marker){const m={exports:{}},s=scripts.find(x=>x[2].includes(marker))[2];new Function('module','TextEncoder',s)(m,TextEncoder);return m.exports;}
const validator=load('Pure draft.2 structural validator'),report=load('Draft.2 manual diagnostics');
function fixture(){return {schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',snapshotId:'00000000-0000-4000-8000-000000000003',capturedAt:'2026-12-11T02:00:00.000Z',source:{afVersion:'0.9.3',gameRevision:null,environmentId:'pokerogue-web',deviceId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',sequence:1},account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy:39,passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]}}
function suite(api,parse,inspect,revision,fixture){
 const passed=[],eq=(a,b)=>{if(a!==b)throw Error('expected '+b+' got '+a)},test=(n,f)=>{try{f();passed.push(n)}catch(e){throw Error(n+': '+e.message)}},throws=(f,code)=>{try{f()}catch(e){eq(e.code,code);return}throw Error('expected '+code)};
 const now=Date.parse('2026-12-11T03:00:00.000Z');
 function h(clock=now){const map=new Map();let readFail=false,writeFail=false,deleteFail=false,writeOther=false;const store={getItem:k=>{if(readFail)throw Error('denied');return map.get(k)??null},setItem:(k,v)=>{if(writeFail)throw Error('quota');map.set(k,writeOther?'concurrent':v)},removeItem:k=>{if(deleteFail)throw Error('denied');map.delete(k)}};
 const a=api.create({store,parse,inspect,catalogRevision:revision,now:()=>clock});
 const raw=(p=fixture())=>JSON.stringify(p),save=(p=fixture(),opts={})=>a.save({payload:raw(p),origin:'af',expected:null,...opts});return {a,map,raw,save,readFail:v=>readFail=v,writeFail:v=>writeFail=v,deleteFail:v=>deleteFail=v,writeOther:v=>writeOther=v};}
 const mutate=(p,fn)=>{fn(p);return p};
 test('exact page only',()=>{eq(api.allowed('https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html?v=1#x'),true);for(const s of ['http://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html','https://kssim93.github.io/other/draft2.html','https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/index.html','https://kssim93.github.io.evil/pokerogue-challenge-hub/preview/v1.2/draft2.html'])eq(api.allowed(s),false)});
 test('empty storage has no writes',()=>{const x=h();eq(x.a.observe(),null);eq(x.a.read(null),null);eq(x.map.size,0)});
 test('save and exact restore',()=>{const x=h(),p=fixture(),v=x.save(p);eq(v.record.payload,x.raw(p));eq(v.record.savedAt,new Date(now).toISOString());eq(x.a.read(x.a.observe()).snapshot.starters[0].candy,p.starters[0].candy);eq(x.map.size,1)});
 test('file provenance and untouched nulls',()=>{const x=h(),p=fixture();x.save(p,{origin:'file'});const v=x.a.read(x.a.observe());eq(v.record.origin,'file');eq(v.snapshot.account.bindingId,null);eq(v.snapshot.starters[0].abilities,null)});
 test('explicit overwrite required even same snapshot',()=>{const x=h(),v=x.save();throws(()=>x.save(fixture(),{expected:v.raw}),'REPLACE_REQUIRED');eq(x.a.observe(),v.raw)});
 test('explicit replacement no merge',()=>{const x=h(),v=x.save(),p=mutate(fixture(),p=>{p.starters[0].candy=81;p.source.deviceId='00000000-0000-4000-8000-000000000099'});const next=x.save(p,{expected:v.raw,replace:true});eq(x.a.read(next.raw).snapshot.starters[0].candy,81);eq(x.a.read(next.raw).snapshot.source.deviceId,p.source.deviceId)});
 test('stale view cannot overwrite other tab',()=>{const x=h(),v=x.save();x.map.set(api.KEY,'other');throws(()=>x.save(fixture(),{expected:v.raw,replace:true}),'STORAGE_CHANGED');eq(x.a.observe(),'other')});
 test('stale view cannot delete other tab',()=>{const x=h(),v=x.save();x.map.set(api.KEY,'other');throws(()=>x.a.remove(v.raw),'STORAGE_CHANGED');eq(x.a.observe(),'other')});
 test('delete only slot',()=>{const x=h(),v=x.save();x.map.set('other.key','keep');eq(x.a.remove(v.raw),true);eq(x.a.observe(),null);eq(x.map.get('other.key'),'keep')});
 test('corrupt record is retained until explicit delete',()=>{const x=h();x.map.set(api.KEY,'{bad');throws(()=>x.a.read(x.a.observe()),'INVALID_RECORD');eq(x.a.observe(),'{bad');eq(x.a.remove('{bad'),true)});
 test('unsupported format/version and additional fields',()=>{const x=h(),v=x.save();for(const edit of [r=>r.version=2,r=>r.format='wrong',r=>r.extra=1]){const r=JSON.parse(v.raw);edit(r);throws(()=>x.a.read(JSON.stringify(r)),'INVALID_RECORD')}});
 test('catalog revision mismatch',()=>{const x=h(),v=x.save(),r=JSON.parse(v.raw);r.catalogRevision='a'.repeat(40);throws(()=>x.a.read(JSON.stringify(r)),'CATALOG_REVISION')});
 test('invalid record timestamp',()=>{const x=h(),v=x.save(),r=JSON.parse(v.raw);r.savedAt='2026-02-30T00:00:00.000Z';throws(()=>x.a.read(JSON.stringify(r)),'INVALID_RECORD')});
 test('tampered payload fails restore',()=>{const x=h(),v=x.save(),r=JSON.parse(v.raw);r.payload='{}';throws(()=>x.a.read(JSON.stringify(r)),'INVALID_SNAPSHOT')});
 test('schema error does not change previous slot',()=>{const x=h(),v=x.save(),p=mutate(fixture(),p=>p.starters[0].candy=-1);throws(()=>x.save(p,{expected:v.raw,replace:true}),'INVALID_SNAPSHOT');eq(x.a.observe(),v.raw)});
 test('catalog key warning is blocked',()=>{const x=h();throws(()=>x.save(mutate(fixture(),p=>p.starters[0].speciesKey='PIKACHU')),'CATALOG_WARNING');eq(x.a.observe(),null)});
 test('empty observations rejected',()=>{const x=h();throws(()=>x.save(mutate(fixture(),p=>{p.starters=[];p.coverage.starterIds=[]})),'UNSUPPORTED_SNAPSHOT')});
 test('future capture rejected',()=>{const x=h();throws(()=>x.save(mutate(fixture(),p=>p.capturedAt=new Date(now+300001).toISOString())),'CLOCK_UNCERTAIN')});
 test('unrepresentable saved year cannot write unrestorable record',()=>{const x=h(Date.UTC(10000,0,1));throws(()=>x.save(),'CLOCK_UNCERTAIN');eq(x.a.observe(),null)});
 test('byte limits including multibyte input',()=>{const x=h();throws(()=>x.a.validate('가'.repeat(700000)),'PAYLOAD_SIZE');throws(()=>x.a.read('가'.repeat(1800000)),'RECORD_SIZE')});
 test('read denial non-destructive',()=>{const x=h();x.readFail(true);throws(()=>x.a.observe(),'READ_FAILED');eq(x.map.size,0)});
 test('quota failure retains previous slot in conforming mock',()=>{const x=h(),v=x.save();x.writeFail(true);throws(()=>x.save(fixture(),{expected:v.raw,replace:true}),'WRITE_FAILED');eq(x.a.observe(),v.raw)});
 test('write readback race is not reported successful',()=>{const x=h();x.writeOther(true);throws(()=>x.save(),'WRITE_UNCONFIRMED');eq(x.a.observe(),'concurrent')});
 test('delete denial retains slot',()=>{const x=h(),v=x.save();x.deleteFail(true);throws(()=>x.a.remove(v.raw),'DELETE_FAILED');eq(x.a.observe(),v.raw)});
 test('missing expected and invalid provenance rejected',()=>{const x=h();throws(()=>x.a.save({payload:x.raw(),origin:'af'}),'EXPECTED_REQUIRED');throws(()=>x.save(fixture(),{origin:'restored'}),'INVALID_ORIGIN')});
 return passed;
}
console.log(suite(api,t=>validator.parse(t,schema),p=>report.inspect(p,cat.species),cat.revision,fixture));
