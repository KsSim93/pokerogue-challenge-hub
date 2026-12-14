'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),mail=require('../src/af-hub-cycle-mailbox.js');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const binding={cycleId:uuid(1),deviceId:uuid(2),sessionId:uuid(3),receiverId:uuid(4)},pairId=uuid(5),key='af.hub.browser-pair.v1',now=()=>10000,m=new Map();
 const gm={get:(k,d)=>m.get(k)??d,set:(k,v)=>m.set(k,v)},grant={...binding,sameAccount:false,trustMode:'user-confirmed-browser',pairId,environmentId:'authorized-local',afConsent:true,hubConsent:true,singleOwner:true,until:20000};
 gm.set(key,{version:1,mode:grant.trustMode,pairId,deviceId:binding.deviceId,approvedAt:1});
 return {binding,gm,grant,key,m,now};
}
test('browser pairing requires live local approval and stored matching installation',()=>{
 const f=fixture();let calls=0;
 const cfg={binding:f.binding,gm:f.gm,readGrant:()=>f.grant,now:f.now};
 const hub=mail.create({...cfg,role:'hub'}),af=mail.create({...cfg,role:'af',execute:()=>{calls++;return {ok:true}}});
 const cmd={cycleId:f.binding.cycleId,sequence:1,kind:'capture',expiresAt:20000};
 assert.equal(hub.send(cmd),true);f.m.delete(f.key);assert.equal(af.poll(),null);assert.equal(calls,0);
 assert.equal(af.status().reason,'GRANT');
});
test('unverified public origin, mismatched pair, missing record and mixed trust rejected',()=>{
 const f=fixture(),t=f.now();
 assert.equal(mail.trust(f.grant,f.gm,f.binding,t),'browser:'+f.grant.pairId);
 for(const g of [{...f.grant,environmentId:'pokerogue-web'},{...f.grant,pairId:uuid(8)},{...f.grant,sameAccount:true}])assert.equal(mail.trust(g,f.gm,f.binding,t),null);
});
