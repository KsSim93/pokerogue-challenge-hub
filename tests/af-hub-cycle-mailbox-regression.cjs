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

test('retirement never removes a fresh mailbox; tombstone blocks reopening',()=>{
 const f=fixture();f.gm.del=k=>f.data.delete(k);
 f.hub.send(f.cmd(1,'send'));f.af.poll();
 const retire=()=>mail.retire({...f.options,confirmed:true});
 assert.throws(retire,/NOT_RETIRED/);assert.equal(f.data.size,3);
 f.advance(86401000);assert.equal(retire(),true);assert.equal(f.data.size,1);
 assert.ok([...f.data.keys()][0].endsWith('.retired'));
 assert.throws(()=>mail.create({...f.options,role:'hub'}),/RETIRED/);
 assert.equal(f.af.poll(),null);assert.equal(f.af.status().reason,'RETIRED');
 assert.equal(retire(),true);assert.equal(f.data.size,1);
});
test('retirement rejects corrupt binding and interrupted delete can be explicitly completed',()=>{
 const f=fixture();f.hub.send(f.cmd(1));f.af.poll();f.advance(86401000);
 const r=[...f.data.keys()].find(k=>k.endsWith('.reply')),raw=f.data.get(r),v=JSON.parse(raw);
 v.binding.deviceId=uid(99);f.data.set(r,JSON.stringify(v));f.gm.del=k=>f.data.delete(k);
 const retire=()=>mail.retire({...f.options,confirmed:true});
 assert.throws(retire,/NOT_RETIRED/);assert.equal(f.data.size,3);
 f.data.set(r,raw);f.gm.del=k=>{if(!k.endsWith('.claim'))f.data.delete(k);};
 assert.throws(retire,/DELETE_UNCERTAIN/);assert.ok([...f.data.keys()].some(k=>k.endsWith('.retired')));
 f.gm.del=k=>f.data.delete(k);assert.equal(retire(),true);assert.equal(f.data.size,1);
});

test('trusted explicit stop fences pending command even before AF polls',()=>{
 const f=fixture();assert.equal(f.hub.send(f.cmd(1,'send')),true);
 assert.equal(f.hub.stop(),true);assert.equal(f.af.checkLive(),false);
 assert.equal(f.af.status().reason,'CANCELLED');assert.equal(f.af.poll(),null);assert.equal(f.calls(),0);
 assert.throws(()=>mail.create({...f.options,role:'hub'}),/CANCELLED/);
});
test('AF cancellation is visible to HUB even without pending command',()=>{
 const f=fixture();assert.equal(f.af.stop(),true);assert.equal(f.hub.checkLive(),false);assert.equal(f.hub.status().reason,'CANCELLED');
});
test('cancel marker write failure is reported without claiming remote shutdown',()=>{
 const f=fixture(),set=f.gm.set;f.gm.set=(k,v)=>{if(!k.endsWith('.cancelled'))set(k,v);};assert.equal(f.hub.stop(),false);assert.equal(f.hub.status().reason,'CANCEL_UNCERTAIN');
});
test('retire also removes stale observation payload but never removes cancel fence',()=>{
 const f=fixture();f.gm.del=k=>f.data.delete(k);f.hub.send(f.cmd(1));f.af.poll();f.hub.stop();
 const k=[...f.data.keys()].find(k=>k.endsWith('.command')).replace(/command$/,'observation');
 f.data.set(k,JSON.stringify({version:1,binding:f.options.binding,sequence:1,commandSequence:1,at:10000,live:{},progress:null}));
 f.advance(86401000);assert.equal(mail.retire({...f.options,confirmed:true}),true);
 assert.equal(f.data.size,2);assert.ok([...f.data.keys()].some(k=>k.endsWith('.retired')));assert.ok([...f.data.keys()].some(k=>k.endsWith('.cancelled')));
});
