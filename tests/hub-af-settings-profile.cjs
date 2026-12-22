'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const hub=require('../src/hub-af-settings-profile.js');
const timestamp='2026-12-17T07:00:00.000Z';
const raw=(patch={},rev=0)=>JSON.stringify({schema:2,scope:'advanced-preferences',sourceRevision:rev,sourceUpdatedAt:rev?timestamp:null,exportedAt:timestamp,values:{interval:600,hours:8,maxWave:190,heal:true,revive:true,autoSwitch:true,collect:true,natureMode:'fit',protectRare:true,rotate:true,mystery:true,biomeMode:'balanced',...patch}});
test('실제 AF 기본/수정 전체 프로필 HUB 수신 및 AF 복원 왕복',{skip:!process.env.AF_SETTINGS_SOURCE},()=>{
 const source=fs.readFileSync(process.env.AF_SETTINGS_SOURCE,'utf8'),a=source.indexOf('  function afSettingsProfile(){'),b=source.indexOf('  function afSettingsBind(){',a);assert.ok(a>=0&&b>a);
 const af=new Function(source.slice(a,b)+'return afSettingsProfile();')(),store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
 const first=store(),second=store();af.save(first,'heal',false);af.save(first,'interval',850);
 const p=hub.parse(af.exportSnapshot(first,new Date(timestamp)));assert.equal(p.sourceRevision,2);assert.deepEqual(p.values,af.read(first).values);assert.equal(af.importRaw(second,JSON.stringify(p),null),'ready');assert.deepEqual(af.read(second).values,p.values);
});
test('계정 백업 리비전은 기기 리비전과 독립',()=>{const p=hub.planBackup(null,0,raw({heal:false,hours:9},2));assert.equal(p.next.revision,1);assert.equal(p.next.profile.sourceRevision,2);assert.equal(p.changes.length,12);});
test('복수 기기 백업 충돌 차단 및 동일 내용 중복 저장 없음',()=>{const p=hub.planBackup(null,0,raw());assert.throws(()=>hub.planBackup(p.next,0,raw({hours:10},1)),/CONFLICT/);const next=hub.planBackup(p.next,1,raw({hours:10},1));assert.equal(next.next.revision,2);assert.deepEqual(next.changes,[{key:'hours',from:8,to:10}]);assert.equal(hub.planBackup(next.next,2,raw({hours:10},2)).next,null);});
test('부분 v1 및 민감 필드·범위·잘못된 메타데이터 거부',()=>{assert.throws(()=>hub.parse(JSON.stringify({schema:1,values:{heal:true}})),/INVALID_PROFILE/);for(const edit of [x=>x.values.target='P',x=>x.values.restart=true,x=>x.values.queue=[],x=>x.values.interval=100,x=>x.values.maxWave=2.5,x=>delete x.values.protectRare,x=>delete x.values.heal,x=>x.sourceRevision=5,x=>x.exportedAt='2026-02-31T00:00:00.000Z',x=>x.uid='123']){const x=JSON.parse(raw());edit(x);assert.throws(()=>hub.parse(JSON.stringify(x)),/INVALID_PROFILE/);}});
test('잘못된 기존 문서 및 리비전 오버플로 fail closed',()=>{assert.throws(()=>hub.planBackup({schema:1,revision:0,profile:hub.parse(raw())},0,raw()),/INVALID_BACKUP/);const current={schema:1,revision:Number.MAX_SAFE_INTEGER,profile:hub.parse(raw())};assert.throws(()=>hub.planBackup(current,Number.MAX_SAFE_INTEGER,raw({heal:false})),/INVALID_REVISION/);});
