/* Draft queue proposal only: no storage, transport or execution. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfQueueProposal=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const FORMAT='pokerogue.hub.af-queue-proposal',VERSION=1,MAX_BYTES=16384,DAY=86400000,SKEW=300000;
 const fail=code=>{throw Object.assign(Error(code),{code})};
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
 const revision=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
 const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.prototype.hasOwnProperty.call(x,y));
 const date=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x))return null;const n=Date.parse(x);return Number.isFinite(n)&&new Date(n).toISOString()===x?n:null};
 const bytes=x=>{let n=0;for(const c of x){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;if(n>MAX_BYTES)return n}return n};
 const clock=n=>Number.isSafeInteger(n)&&n>=0&&n<=253402300799999;
 function parse(raw,{catalogRevision,now=Date.now()}={}){
   if(typeof raw!=='string'||!raw.length||raw.length>MAX_BYTES||bytes(raw)>MAX_BYTES)fail('SIZE');
   if(!revision(catalogRevision)||!clock(now))fail('UNAVAILABLE');
   let p;try{p=JSON.parse(raw)}catch{fail('FORMAT')}
   if(!exact(p,['format','version','proposalId','createdAt','catalogRevision','snapshotId','capturedAt','identityStatus','items'])||p.format!==FORMAT||p.version!==VERSION||!uuid(p.proposalId)||!uuid(p.snapshotId)||p.identityStatus!=='unverified'||!Array.isArray(p.items)||p.items.length!==1)fail('FORMAT');
   if(p.catalogRevision!==catalogRevision)fail('CATALOG_REVISION');
   const made=date(p.createdAt),captured=date(p.capturedAt);
   if(made===null||captured===null||made>now+SKEW||captured>made+SKEW||captured>now+SKEW)fail('CLOCK');
   if(now-made>DAY||made-captured>DAY)fail('EXPIRED');
   if(now-captured>DAY)fail('STALE_SNAPSHOT');
   const q=p.items[0];if(!exact(q,['speciesId','speciesKey','goal','costReduction'])||!Number.isSafeInteger(q.speciesId)||q.speciesId<=0||typeof q.speciesKey!=='string'||!/^[A-Z][A-Z0-9_]{0,99}$/.test(q.speciesKey)||!['passive','discount','hidden'].includes(q.goal)||(q.goal==='discount'?![1,2].includes(q.costReduction):q.costReduction!==0))fail('GOAL');
   return p;
 }
 function create({validate,recommend,catalogRevision,now=()=>Date.now(),idFactory}){
   if(typeof validate!=='function'||typeof recommend!=='function'||typeof idFactory!=='function'||!revision(catalogRevision))fail('UNAVAILABLE');
   function eligible(raw,goal){
     if(!['passive','discount','hidden'].includes(goal))fail('GOAL');
     const {snapshot,report}=validate(raw),t=now(),captured=date(snapshot.capturedAt);
     if(!clock(t)||captured===null||captured>t+SKEW)fail('CLOCK');
     if(t-captured>DAY)fail('EXPIRED');
     const rows=recommend(report,goal,false).rows.filter(r=>r.source==='observed');
     const mapped=new Map(report.starters.map(r=>[r.speciesId,r]));
     return {snapshot,report,rows:rows.flatMap(r=>{
       const s=mapped.get(r.id);
       if(!s||s.owned!==true||s.mapped!==true||s.starterRootId!==s.speciesId||!Number.isSafeInteger(s.candy)||s.candy<0||s.speciesKey!==s.catalogKey||typeof s.speciesKey!=='string'||!/^[A-Z][A-Z0-9_]{0,99}$/.test(s.speciesKey))return [];
       if(goal!=='hidden'&&(!Number.isSafeInteger(r.required)||r.required<=0||s.candy>=r.required))return [];
       const costReduction=goal==='discount'?s.cost.reductionStage+1:0;
       if(goal==='discount'&&![1,2].includes(costReduction))return [];
       return [{speciesId:r.id,speciesKey:s.speciesKey,name:r.name,goal,costReduction,candy:r.candy,missing:r.missing,required:r.required}];
     })};
   }
   function candidates(raw,goal){return eligible(raw,goal).rows}
   function diagnose(raw,goal){
     const {rows,report}=eligible(raw,goal),observed=recommend(report,goal,false),reference=recommend(report,goal,true);
     const referenceOnly=reference.rows.filter(r=>r.source==='reference').length;
     const counts={referenceOnly,unknown:observed.unknown-referenceOnly,complete:observed.complete,notApplicable:observed.notApplicable,excluded:observed.excluded,root:0,candy:0,key:0,sufficient:0,invalid:0};
     const accepted=new Set(rows.map(r=>r.speciesId)),mapped=new Map(report.starters.map(r=>[r.speciesId,r]));
     for(const r of observed.rows){
       if(accepted.has(r.id))continue;
       const s=mapped.get(r.id);
       if(!s||s.owned!==true||s.mapped!==true)counts.invalid++;
       else if(s.starterRootId!==s.speciesId)counts.root++;
       else if(!Number.isSafeInteger(s.candy)||s.candy<0)counts.candy++;
       else if(s.speciesKey!==s.catalogKey||typeof s.speciesKey!=='string'||!/^[A-Z][A-Z0-9_]{0,99}$/.test(s.speciesKey))counts.key++;
       else if(goal!=='hidden'&&Number.isSafeInteger(r.required)&&r.required>0&&s.candy>=r.required)counts.sufficient++;
       else counts.invalid++;
     }
     return {rows,counts};
   }
   function build({raw,goal,speciesId,confirm=false}={}){
     if(confirm!==true)fail('CONFIRM_REQUIRED');
     const {snapshot,rows}=eligible(raw,goal),r=rows.find(x=>x.speciesId===speciesId);
     if(!r)fail('NOT_ELIGIBLE');
     const t=now();if(!clock(t))fail('CLOCK');
     const p={format:FORMAT,version:VERSION,proposalId:idFactory(),createdAt:new Date(t).toISOString(),catalogRevision,snapshotId:snapshot.snapshotId,capturedAt:snapshot.capturedAt,identityStatus:'unverified',items:[{speciesId:r.speciesId,speciesKey:r.speciesKey,goal:r.goal,costReduction:r.costReduction}]};
     const out=JSON.stringify(p);parse(out,{catalogRevision,now:t});return out;
   }
   return Object.freeze({candidates,diagnose,build});
 }
 return Object.freeze({FORMAT,VERSION,MAX_BYTES,parse,create});
});
