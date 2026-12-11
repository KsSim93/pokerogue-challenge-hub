'use strict';
const D=require('../af-dex-draft-validator.js'),S=require('../docs/af-integration/draft.2/snapshot.schema.json'),F=require('../docs/af-integration/draft.2/fixtures.json');
const parse=x=>D.parse(JSON.stringify(x),S),copy=x=>JSON.parse(JSON.stringify(x)),ok=x=>{if(!x)throw Error('assertion')};let n=0;
function test(name,fn){fn();n++;console.log('PASS '+name)}
function reject(mut){const x=copy(F.verified);mut(x);let failed=false;try{parse(x)}catch{failed=true}ok(failed)}
const v=parse(F.verified),c={optIn:true,localBindingVerified:true,uid:'synthetic-uid',activeUid:'synthetic-uid',epoch:1,activeEpoch:1,bindingId:v.account.bindingId,bindingGeneration:1,deviceId:v.source.deviceId,environmentId:v.source.environmentId,gameRevision:v.source.gameRevision,catalogVerified:true,revision:0,now:Date.parse('2026-12-09T04:00:00Z')};
test('unverified snapshot',()=>ok(D.evaluate(parse(F.unverified),c)==='UNVERIFIED'));
test('verified structure only',()=>ok(D.evaluate(v,c)==='ELIGIBLE_FOR_REVIEW'));
test('partial null zero false',()=>{const x=parse(F.partialNullAndZero);ok(x.starters[0].candy===0&&x.starters[0].owned===false&&x.starters[0].passive.unlocked===null)});
test('duplicate species',()=>reject(x=>x.starters.push(x.starters[0])));
test('coverage mismatch',()=>reject(x=>x.coverage.starterIds=[]));
test('duplicate slots',()=>reject(x=>x.starters[0].abilities[1].slot=0));
test('duplicate forms',()=>reject(x=>x.dexSpecies[0].forms.push(x.dexSpecies[0].forms[0])));
test('extra token rejected',()=>reject(x=>x.account.token='synthetic'));
test('unverified cannot claim binding',()=>reject(x=>x.account.identityStatus='unverified'));
test('false passive state',()=>reject(x=>x.starters[0].passive.enabled=true));
test('max reduction cost',()=>reject(x=>x.starters[0].cost.reductionStage=2));
test('UID changed',()=>ok(D.evaluate(v,{...c,activeUid:'other'})==='CONTEXT_MISMATCH'));
test('epoch changed',()=>ok(D.evaluate(v,{...c,activeEpoch:2})==='CONTEXT_MISMATCH'));
test('unverified local context',()=>ok(D.evaluate(v,{...c,localBindingVerified:false})==='CONTEXT_MISMATCH'));
test('profile changed',()=>ok(D.evaluate(v,{...c,bindingId:'other'})==='PROFILE_MISMATCH'));
test('binding generation changed',()=>ok(D.evaluate(v,{...c,bindingGeneration:2})==='PROFILE_MISMATCH'));
test('device changed',()=>ok(D.evaluate(v,{...c,deviceId:'other'})==='PROFILE_MISMATCH'));
test('revision conflict',()=>ok(D.evaluate(v,{...c,revision:1})==='CONFLICT'));
test('catalog unverified',()=>ok(D.evaluate(v,{...c,catalogVerified:false})==='CATALOG_REVIEW'));
test('snapshot duplicate is review only',()=>ok(D.evaluate(v,{...c,last:{snapshotId:v.snapshotId}})==='DUPLICATE_REVIEW'));
test('sequence stale',()=>ok(D.evaluate(v,{...c,last:{snapshotId:'different',sessionId:v.source.sessionId,sequence:2,capturedAt:v.capturedAt}})==='STALE'));
test('invalid date',()=>reject(x=>x.capturedAt='2026-02-30T00:00:00.000Z'));
console.log('총 '+n+'개 통과');
