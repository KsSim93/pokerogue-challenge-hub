'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),mail=require('../src/af-hub-cycle-mailbox.js');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(exec){
 let t=10000,calls=0;const data=new Map(),binding={cycleId:uid(1),deviceId:uid(2),sessionId:uid(3),receiverId:uid(4)},flags={sameAccount:true,afConsent:true,hubConsent:true,singleOwner:true};
 const gm={get:(k,d)=>data.get(k)??d,set:(k,v)=>data.set(k,v)};
 const options={binding,gm,readGrant:()=>({...binding,...flags,until:t+20000}),now:()=>t};
 const hub=mail.create({...options,role:'hub'}),af=mail.create({...options,role:'af',execute:c=>{calls++;return exec?exec(c):{kind:c.kind};}});
 const cmd=(sequence,kind='capture')=>({cycleId:binding.cycleId,sequence,kind,expiresAt:t+1000});
 return {hub,af,gm,data,flags,options,cmd,advance:n=>t+=n,calls:()=>calls};
}
test('one command and reply per sequence, capture/send/start, no replay on repeated polls',()=>{
 const f=fixture();let i=0;
 for(const kind of ['capture','send','start','capture']){
  assert.equal(f.hub.send(f.cmd(++i,kind)),true);
  assert.equal(f.hub.poll(),null);assert.equal(f.af.poll(),true);assert.equal(f.af.poll(),null);
  assert.deepEqual(f.hub.poll(),{kind});assert.equal(f.hub.poll(),null);
 }
 assert.equal(f.calls(),4);
 assert.throws(()=>mail.create({...f.options,role:'af',execute:()=>true}),/OLD_MAILBOX/);
});
test('lost reply after execution never retries; timeout closes hub and no reopen',()=>{
 const f=fixture();f.hub.send(f.cmd(1,'send'));f.af.poll();
 const key=[...f.data.keys()].find(k=>k.endsWith('.reply'));f.data.delete(key);
 f.advance(1001);assert.equal(f.hub.poll(),null);assert.equal(f.hub.status().reason,'TIMEOUT');
 assert.equal(f.af.poll(),null);assert.equal(f.calls(),1);assert.equal(f.hub.send(f.cmd(2)),null);
 assert.throws(()=>mail.create({...f.options,role:'hub'}),/OLD_MAILBOX/);
});
test('revocation, account mismatch, or loss of exclusive owner before execution',()=>{
 for(const flag of ['sameAccount','afConsent','hubConsent','singleOwner']){
  const f=fixture();f.hub.send(f.cmd(1));f.flags[flag]=false;
  assert.equal(f.af.poll(),null);assert.equal(f.af.status().reason,'GRANT');assert.equal(f.calls(),0);
 }
});
test('expired or modified binding is rejected before execution',()=>{
 const f=fixture();f.hub.send(f.cmd(1));f.advance(1000);assert.equal(f.af.poll(),null);assert.equal(f.calls(),0);
 const g=fixture();g.hub.send(g.cmd(1));const k=[...g.data.keys()][0],v=JSON.parse(g.data.get(k));v.binding.receiverId=uid(99);g.data.set(k,JSON.stringify(v));assert.equal(g.af.poll(),null);assert.equal(g.calls(),0);
});
test('ambiguous execution and claim write failure are fail closed',()=>{
 const f=fixture(()=>{throw Error('lost');});f.hub.send(f.cmd(1,'send'));assert.equal(f.af.poll(),null);assert.equal(f.af.poll(),null);assert.equal(f.calls(),1);
 const g=fixture();g.hub.send(g.cmd(1,'send'));const set=g.gm.set;g.gm.set=(k,v)=>{if(!k.endsWith('.claim'))set(k,v);};assert.equal(g.af.poll(),null);assert.equal(g.af.status().reason,'WRITE_UNCERTAIN');assert.equal(g.calls(),0);
});
test('mismatched response cannot advance hub state',()=>{
 const f=fixture();f.hub.send(f.cmd(1));f.af.poll();const k=[...f.data.keys()].find(k=>k.endsWith('.reply'));const v=JSON.parse(f.data.get(k));v.kind='start';f.data.set(k,JSON.stringify(v));assert.equal(f.hub.poll(),null);assert.equal(f.hub.status().reason,'REPLY');assert.equal(f.hub.status().sequence,0);
});
