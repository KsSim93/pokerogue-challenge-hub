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
const max=4194304;
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const pack=x=>{const s=JSON.stringify(x);check(typeof s==='string'&&s.length<=max&&new TextEncoder().encode(s).length<=max,'SIZE');return s;};
const parse=s=>{check(typeof s==='string'&&s.length<=max&&new TextEncoder().encode(s).length<=max,'SIZE');return JSON.parse(s);};
function create({role,binding,gm,readGrant,execute,now=Date.now}={}){
 check(['hub','af'].includes(role)&&exact(binding,fields)&&fields.every(k=>uuid(binding[k]))&&typeof readGrant==='function'&&typeof gm?.get==='function'&&typeof gm?.set==='function'&&typeof now==='function'&&(role!=='af'||typeof execute==='function'),'CONFIG');
 binding=Object.freeze({...binding});
 const prefix='af.hub.cycle.mailbox.v1.'+binding.cycleId+'.',key=k=>prefix+k;
 let seq=0,pending=null,closed=false,reason=null,busy=false,clock=0;
 const stop=code=>{closed=true;reason=code;pending=null;return null;};
 function auth(){
   const t=now(),g=readGrant();check(nat(t)&&t>=clock,'CLOCK');clock=t;
   check(g?.sameAccount===true&&g.afConsent===true&&g.hubConsent===true&&g.singleOwner===true&&fields.every(k=>g[k]===binding[k])&&nat(g.until)&&g.until>t&&g.until<=t+25000,'GRANT');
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
 return Object.freeze({send,poll,stop:()=>stop('USER_STOP'),status:()=>Object.freeze({closed,reason,sequence:seq,pending:pending?.sequence??null})});
}
return Object.freeze({create});
});
