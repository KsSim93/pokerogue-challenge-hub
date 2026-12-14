'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cloud=require('../src/hub-af-settings-cloud.js');
test('sparse local settings, explicit false and strict allowlist',()=>{
 assert.deepEqual(cloud.decodeLocal('{"schema":1,"values":{"heal":false,"interval":1200}}'),{heal:false,interval:1200});
 for(const raw of [null,'{"schema":1,"values":{}}','{"schema":1,"values":{"running":true}}','{"schema":1,"values":{"heal":0}}','{"schema":2,"values":{"heal":true}}'])assert.throws(()=>cloud.decodeLocal(raw));
});
test('no silent upload and no offline fallback',async()=>{
 let calls=0;const sdk={doc:()=>({}),getDocFromServer:async()=>{throw Error('offline')},runTransaction:async()=>{calls++;},serverTimestamp:()=>({})};
 const c=cloud.create({db:{},auth:{currentUser:{uid:'alice'}},sdk,idFactory:()=> '00000000-0000-4000-8000-000000000001'});
 await assert.rejects(c.save({expectedRevision:null,selected:{heal:false}}),/CONFIRM/);
 await assert.rejects(c.save({expectedRevision:null,selected:{},confirmed:true}),/VALUES/);
 await assert.rejects(c.read(),/offline/);assert.equal(calls,0);
});
