/* Shared P2 GM mailbox transport. Only trusted userscript realms may mount it.
 * This does not establish account identity, consent, or single-tab ownership.
 * A new cycle ID and independently validated live grant are mandatory. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AfHubCycleMailbox=api;})(globalThis,function(){
'use strict';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(x,ks)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const fields=['cycleId','deviceId','sessionId','receiverId'];
const kinds=['capture','send','start'];
const max=4194304, RETENTION=86400000;
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const pack=x=>{const s=JSON.stringify(x);check(typeof s==='string'&&s.length<=max&&new TextEncoder().encode(s).length<=max,'SIZE');return s;};
const parse=s=>{check(typeof s==='string'&&s.length<=max&&new TextEncoder().encode(s).length<=max,'SIZE');return JSON.parse(s);};
// A browser pairing authorizes a LOCAL connection, not a server account.
// Re-read the opaque GM record every time; a deleted/replaced pair fails closed.
function trust(g,gm,binding,t){
 if(g?.sameAccount===true&&g.trustMode===undefined&&g.pairId===undefined)return 'legacy-local';
 if(!(g?.sameAccount===false&&g.trustMode==='user-confirmed-browser'&&g.environmentId==='authorized-local'&&uuid(g.pairId)))return null;
 const r=gm.get('af.hub.browser-pair.v1',null);
 return exact(r,['version','mode','pairId','deviceId','approvedAt'])&&r.version===1&&r.mode===g.trustMode&&r.pairId===g.pairId&&r.deviceId===binding.deviceId&&nat(r.approvedAt)&&r.approvedAt<=t?'browser:'+r.pairId:null;
}
function create({role,binding,gm,readGrant,execute,now=Date.now}={}){
 check(['hub','af'].includes(role)&&exact(binding,fields)&&fields.every(k=>uuid(binding[k]))&&typeof readGrant==='function'&&typeof gm?.get==='function'&&typeof gm?.set==='function'&&typeof now==='function'&&(role!=='af'||typeof execute==='function'),'CONFIG');
 binding=Object.freeze({...binding});
 const prefix='af.hub.cycle.mailbox.v1.'+binding.cycleId+'.',key=k=>prefix+k;
 let seq=0,pending=null,closed=false,reason=null,busy=false,clock=0,trustKey=null;
 const stop=code=>{closed=true;reason=code;pending=null;return null;};
 function auth(){
   const t=now(),g=readGrant();check(nat(t)&&t>=clock,'CLOCK');clock=t;
   check(read('retired')===null,'RETIRED');
   check(read('cancelled')===null,'CANCELLED');
   const k=trust(g,gm,binding,t);check(k&&(!trustKey||k===trustKey),'GRANT');trustKey=k;
   check(g?.afConsent===true&&g.hubConsent===true&&g.singleOwner===true&&fields.every(k=>g[k]===binding[k])&&nat(g.until)&&g.until>t&&g.until<=t+25000,'GRANT');
   return t;
 }
 function read(k){const s=gm.get(key(k),null);return s==null?null:s;}
 function write(k,s){gm.set(key(k),s);check(read(k)===s,'WRITE_UNCERTAIN');}
 function envelope(type,cmd,result){return {version:1,type,binding:{...binding},sequence:cmd.sequence,kind:cmd.kind,expiresAt:cmd.expiresAt,...(type==='command'?{command:cmd}:{result})};}
 function decode(raw,type){
   const x=parse(raw);
   check(exact(x,['version','type','binding','sequence','kind','expiresAt',type==='command'?'command':'result'])&&x.version===1&&x.type===type&&exact(x.binding,fields)&&fields.every(k=>x.binding[k]===binding[k])&&nat(x.sequence)&&x.sequence>0&&kinds.includes(x.kind)&&nat(x.expiresAt),'ENVELOPE');
   if(type==='command')check(x.command?.cycleId===binding.cycleId&&x.command.sequence===x.sequence&&x.command.kind===x.kind&&x.command.expiresAt===x.expiresAt,'COMMAND');
   return x;
 }
 function run(fn){if(closed||busy)return null;busy=true;try{return fn(auth());}catch(e){return stop(e?.code??'TRANSPORT_ERROR');}finally{busy=false;}}
 // Both fresh endpoints must be mounted before the first command; never reopen
 // an old mailbox, even when its last command appears to have completed.
 auth();check(['command','claim','reply'].every(k=>read(k)===null),'OLD_MAILBOX');
 function send(cmd){return run(t=>{
   check(role==='hub'&&!pending&&cmd?.cycleId===binding.cycleId&&cmd.sequence===seq+1&&kinds.includes(cmd.kind)&&nat(cmd.expiresAt)&&cmd.expiresAt>t&&cmd.expiresAt<=t+120000,'COMMAND');
   const raw=pack(envelope('command',cmd));pending=decode(raw,'command');
   write('command',raw);return true;
 });}
 function poll(){return run(t=>{
   if(role==='hub'){
     if(!pending)return null;
     check(t<pending.expiresAt,'TIMEOUT');
     const raw=read('reply');if(raw===null)return null;
     const x=decode(raw,'reply');if(x.sequence===seq)return null;
     check(x.sequence===pending.sequence&&x.kind===pending.kind&&x.expiresAt===pending.expiresAt&&read('claim')===read('command')&&read('command')===pack(pending),'REPLY');
     check(x.result!==null&&x.result!==undefined,'EXECUTION_UNCERTAIN');
     seq=x.sequence;pending=null;return x.result;
   }
   const raw=read('command');if(raw===null)return null;
   const x=decode(raw,'command');if(x.sequence===seq)return null;
   check(x.sequence===seq+1&&x.expiresAt>t&&x.expiresAt<=t+120000,'COMMAND');
   const claim=read('claim');
   check(claim===null&&seq===0||claim!==null&&decode(claim,'command').sequence===seq,'CLAIM_UNCERTAIN');
   // Claim before invoking any write-capable product callback. Never replay
   // after a crash or ambiguous result; a fresh, different cycle needs review.
   write('claim',raw);check(auth()<x.expiresAt&&read('command')===raw,'COMMAND_CHANGED');
   seq=x.sequence;
   const result=execute(x.command);
   check(result!==null&&result!==undefined&&auth()<x.expiresAt&&read('command')===raw&&read('claim')===raw,'EXECUTION_UNCERTAIN');
   write('reply',pack(envelope('reply',x,result)));return true;
 });}
 // Explicit shutdown also fences the other endpoint, even if the grant
 // was just revoked. This is denial-only: no execution authority is added.
 function cancel(){
   let acknowledged=false;
   try{if(read('retired')!==null)acknowledged=true;
     else{if(read('cancelled')===null)write('cancelled','1');acknowledged=read('cancelled')!==null;}
   }catch{}
   if(!closed)stop(acknowledged?'USER_STOP':'CANCEL_UNCERTAIN');
   return acknowledged;
 }
 return Object.freeze({send,poll,checkLive:()=>run(()=>true)===true,stop:cancel,status:()=>Object.freeze({closed,reason,sequence:seq,pending:pending?.sequence??null})});
}
// Explicit maintenance only; caller is a trusted realm with independently
// established maintenance authority. Never delete a fresh or malformed box.
// Tombstone is written and verified BEFORE payload deletion. It is permanent
// and the normal authorization path refuses this UUID after retirement.
function retire({binding,gm,confirmed=false,now=Date.now}={}){
 check(confirmed===true&&exact(binding,fields)&&fields.every(k=>uuid(binding[k]))&&['get','set','del'].every(k=>typeof gm?.[k]==='function'),'MAINTENANCE');
 const t=now();check(nat(t),'CLOCK');
 const p='af.hub.cycle.mailbox.v1.'+binding.cycleId+'.',keys=['command','claim','reply','observation'],get=k=>gm.get(p+k,null);
 const old=get('retired');
 if(old!==null){
   const v=parse(old);check(exact(v,['version','cycleId','retiredAt'])&&v.version===1&&v.cycleId===binding.cycleId&&nat(v.retiredAt)&&v.retiredAt<=t,'RETIRED');
 }
 const seen=keys.map(k=>get(k));
 if(old===null)check(seen.some(v=>v!==null),'EMPTY');
 for(let i=0;i<seen.length;i++){
   if(seen[i]===null)continue;
   const v=parse(seen[i]);
   if(keys[i]==='observation'){
     check(exact(v,['version','binding','sequence','commandSequence','at','live','progress'])&&v.version===1&&exact(v.binding,fields)&&fields.every(k=>v.binding[k]===binding[k])&&nat(v.at)&&t>=v.at&&t-v.at>=RETENTION,'NOT_RETIRED');continue;
   }
   const type=keys[i]==='reply'?'reply':'command';
   check(exact(v,['version','type','binding','sequence','kind','expiresAt',type==='command'?'command':'result'])&&v.version===1&&v.type===type&&exact(v.binding,fields)&&fields.every(k=>v.binding[k]===binding[k])&&nat(v.sequence)&&v.sequence>0&&kinds.includes(v.kind)&&nat(v.expiresAt)&&t>=v.expiresAt&&t-v.expiresAt>=RETENTION,'NOT_RETIRED');
 }
 const mark=old??pack({version:1,cycleId:binding.cycleId,retiredAt:t});
 if(old===null)gm.set(p+'retired',mark);
 check(get('retired')===mark,'WRITE_UNCERTAIN');
 for(let i=0;i<keys.length;i++){check(get(keys[i])===seen[i],'CHANGED');if(seen[i]!==null){gm.del(p+keys[i]);check(get(keys[i])===null,'DELETE_UNCERTAIN');}}
 return true;
}
return Object.freeze({create,retire,trust});
});
