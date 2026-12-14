/* Dependency-injected Firestore transport; no auth or network at module load. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfFirestoreDex=api;})(typeof globalThis==='object'?globalThis:this,function adapterFactory(){
 'use strict';
 // Inject Firebase 11.x modular Firestore SDK. No initialization, auth changes, listeners or timers.
 function create({db,sdk,session}){
   if(!db||typeof session!=='function'||['doc','getDocFromServer','runTransaction','serverTimestamp'].some(k=>typeof sdk?.[k]!=='function'))throw Error('cloud transport unavailable');
   function guard(c){
     const a=session();if(!a||a.uid!==c.uid||a.epoch!==c.epoch||a.projectId!==c.projectId||db.app?.options?.projectId!==c.projectId)throw Object.assign(Error('SESSION_CHANGED'),{code:'SESSION_CHANGED'});
   }
   function ref(c){guard(c);return sdk.doc(db,'users',c.uid,'personalDex','draft2')}
   function record(snap){
     if(!snap.exists())return null;const d=snap.data(),t=d?.updatedAt;
     if(!d||!t||!Number.isSafeInteger(t.seconds)||!Number.isSafeInteger(t.nanoseconds))throw Object.assign(Error('INVALID_REMOTE'),{code:'INVALID_REMOTE'});
     return {...d,updatedAt:{seconds:t.seconds,nanoseconds:t.nanoseconds}};
   }
   async function read(c){const d=await sdk.getDocFromServer(ref(c));guard(c);return record(d)}
   async function transact(c,decide){
     const target=ref(c);return sdk.runTransaction(db,async tx=>{
       guard(c);const snapshot=await tx.get(target);guard(c);const action=decide(record(snapshot));guard(c);
       if(action?.kind==='set')tx.set(target,{...action.record,updatedAt:sdk.serverTimestamp()});
       else if(action?.kind==='delete')tx.delete(target);
       else throw Error('invalid transaction action');
     });
   }
   return Object.freeze({read,transact});
 }
 return Object.freeze({create});
});
