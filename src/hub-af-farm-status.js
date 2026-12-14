/* Read-only AF farm-status v1 draft parser. No transport, storage or game access. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfFarmStatus=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const FORMAT='pokerogue.af.farm-status',MAX_BYTES=64*1024,MAX_ROWS=50;
 const fail=code=>{throw Object.assign(Error(code),{code})};
 const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 const amount=x=>x===null||integer(x);
 function timestamp(x){if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x))return null;const t=Date.parse(x);return Number.isFinite(t)&&new Date(t).toISOString()===x?t:null}
 function parse(raw,now=Date.now()){
  if(typeof raw!=='string'||raw.length>MAX_BYTES||new TextEncoder().encode(raw).length>MAX_BYTES)fail('SIZE');
  if(!Number.isFinite(now))fail('CLOCK');
  let p;try{p=JSON.parse(raw)}catch{fail('JSON')}
  if(!exact(p,['format','version','snapshotId','capturedAt','source','identityStatus','active','completed'])||p.format!==FORMAT||p.version!==1||p.identityStatus!=='unverified'||!uuid(p.snapshotId))fail('HEADER');
  const at=timestamp(p.capturedAt);if(at===null||at>now+300000||at<now-86400000)fail('CLOCK');
  const s=p.source;if(!exact(s,['afVersion','sessionId','sequence'])||typeof s.afVersion!=='string'||!/^[A-Za-z0-9._+-]{1,64}$/.test(s.afVersion)||!uuid(s.sessionId)||!integer(s.sequence)||s.sequence===0)fail('SOURCE');
  const seen=new Set();
  for(const group of ['active','completed']){
   if(!Array.isArray(p[group])||p[group].length>MAX_ROWS)fail('ROWS');
   for(const r of p[group]){
    if(!exact(r,['observationId','speciesId','state','startedAt','completedAt','elapsedMs','baseCandy','candy'])||!uuid(r.observationId)||!integer(r.speciesId)||r.speciesId===0||!integer(r.elapsedMs)||!amount(r.baseCandy)||!amount(r.candy))fail('ROW');
    if(seen.has(r.observationId))fail('DUPLICATE');seen.add(r.observationId);
    const started=timestamp(r.startedAt);if(started===null||started>at)fail('ROW_CLOCK');
    if(group==='completed'){const end=timestamp(r.completedAt);if(r.state!=='completed'||end===null||end<started||end>at)fail('ROW_CLOCK')}
    else if(!['active','paused'].includes(r.state)||r.completedAt!==null)fail('STATE');
   }
  }
  return p;
 }
 const candyDelta=r=>amount(r.baseCandy)&&amount(r.candy)&&r.baseCandy!==null&&r.candy!==null?r.candy-r.baseCandy:null;
 return Object.freeze({FORMAT,MAX_BYTES,MAX_ROWS,parse,candyDelta});
});
