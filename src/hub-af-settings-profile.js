'use strict';
// Pure candidate codec for AF #39 / HUB #39. No storage, network or account access.
// Device-local sourceRevision is informational; an account backup revision is separate.
(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAFSettingsProfile=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const MAX=8192,SCOPE='advanced-preferences';
  const fields=Object.freeze({
    interval:v=>typeof v==='number'&&Number.isFinite(v)&&v>=300&&v<=5000,
    hours:v=>typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=24,
    maxWave:v=>Number.isInteger(v)&&v>=1&&v<=199,
    heal:v=>typeof v==='boolean',revive:v=>typeof v==='boolean',autoSwitch:v=>typeof v==='boolean',
    collect:v=>typeof v==='boolean',natureMode:v=>['fit','major','all','off'].includes(v),
    protectRare:v=>typeof v==='boolean',rotate:v=>typeof v==='boolean',mystery:v=>typeof v==='boolean',
    biomeMode:v=>['balanced','survival','collection','training','random','first'].includes(v)
  });
  const fail=code=>{throw Object.assign(new Error(code),{code});};
  const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
  const revision=v=>Number.isSafeInteger(v)&&v>=0;
  const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
  function parse(raw){
    if(typeof raw!=='string'||raw.length>MAX)fail('INVALID_PROFILE');
    let p;try{p=JSON.parse(raw);}catch{fail('INVALID_PROFILE');}
    const keys=['schema','scope','sourceRevision','sourceUpdatedAt','exportedAt','values'],names=Object.keys(fields);
    if(!exact(p,keys)||p.schema!==2||p.scope!==SCOPE||!revision(p.sourceRevision)||(p.sourceRevision===0?p.sourceUpdatedAt!==null:!iso(p.sourceUpdatedAt))||!iso(p.exportedAt)||!exact(p.values,names)||names.some(k=>!fields[k](p.values[k])))fail('INVALID_PROFILE');
    return {schema:2,scope:SCOPE,sourceRevision:p.sourceRevision,sourceUpdatedAt:p.sourceUpdatedAt,exportedAt:p.exportedAt,values:Object.fromEntries(names.map(k=>[k,p.values[k]]))};
  }
  function compare(a,b){const x=parse(a),y=parse(b);return Object.keys(fields).filter(k=>x.values[k]!==y.values[k]).map(key=>({key,from:x.values[key],to:y.values[key]}));}
  // A planning helper only. An authenticated transaction must still re-read the
  // current account document, enforce its revision and verify the user's approval.
  function planBackup(current,expectedRevision,incomingRaw){
    if(!revision(expectedRevision))fail('INVALID_REVISION');
    const incoming=parse(incomingRaw);
    if(current!==null&&(!exact(current,['schema','revision','profile'])||current.schema!==1||!revision(current.revision)||current.revision===0))fail('INVALID_BACKUP');
    const old=current===null?null:parse(JSON.stringify(current.profile)),actual=current?.revision??0;
    if(actual!==expectedRevision)fail('CONFLICT');
    const changes=old?compare(JSON.stringify(old),JSON.stringify(incoming)):Object.keys(fields).map(key=>({key,from:null,to:incoming.values[key]}));
    if(!changes.length)return {changed:false,expectedRevision:actual,changes:[],next:null};
    if(!revision(actual+1))fail('INVALID_REVISION');
    return {changed:true,expectedRevision:actual,changes,next:{schema:1,revision:actual+1,profile:incoming}};
  }
  return Object.freeze({parse,compare,planBackup});
});
