/* Separate v2 manual plan: no storage, transport or execution. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfQueuePlan=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const FORMAT='pokerogue.hub.af-queue-proposal',VERSION=2,MAX_BYTES=16384,DAY=86400000,SKEW=300000;
 const REVISION='915fae1ee3b3994f29e72bfd42ce7779100252f8';
 const prices=[[40,25,60],[40,25,60],[35,20,50],[30,15,40],[25,12,35],[20,10,30],[15,8,20],[10,5,15],[10,5,15],[10,5,15]];
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const enumOK=k=>typeof k==='string'&&/^[A-Z][A-Z0-9_]{0,99}$/.test(k);
 const catalogKey=(cat,id)=>cat&&Object.prototype.hasOwnProperty.call(cat,String(id))&&cat[id]?.starter===true&&enumOK(cat[id].key)?cat[id].key:null;
 function costOK(base,actual,stage){
   if(!Number.isInteger(base)||base<1||base>10||![0,1,2].includes(stage)||typeof actual!=='number'||!Number.isFinite(actual))return false;
   let expected=base;for(let i=0;i<stage;i++)expected=expected>1?expected-1:expected/2;return expected===actual;
 }
 function referencePrice(goal,base,stage){return goal==='passive'?prices[base-1]?.[0]:goal==='discount'&&[0,1].includes(stage)?prices[base-1]?.[stage+1]:null}
 const fail=code=>{throw Object.assign(Error(code),{code})};
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
 const revision=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
 const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.prototype.hasOwnProperty.call(x,y));
 const date=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x))return null;const n=Date.parse(x);return Number.isFinite(n)&&new Date(n).toISOString()===x?n:null};
 const bytes=x=>{let n=0;for(const c of x){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;if(n>MAX_BYTES)return n}return n};
 const clock=n=>Number.isSafeInteger(n)&&n>=0&&n<=253402300799999;
 function parse(raw,{catalogRevision,catalog,now=Date.now()}={}){
   if(typeof raw!=='string'||!raw.length||raw.length>MAX_BYTES||bytes(raw)>MAX_BYTES)fail('SIZE');
   if(catalogRevision!==REVISION||!catalog||!clock(now))fail('UNAVAILABLE');
   let p;try{p=JSON.parse(raw)}catch{fail('FORMAT')}
   if(!exact(p,['format','version','proposalId','createdAt','catalogRevision','snapshotId','capturedAt','identityStatus','items'])||p.format!==FORMAT||p.version!==VERSION||!uuid(p.proposalId)||!uuid(p.snapshotId)||p.identityStatus!=='unverified'||!Array.isArray(p.items)||p.items.length!==1)fail('FORMAT');
   if(p.catalogRevision!==catalogRevision)fail('CATALOG_REVISION');
   const made=date(p.createdAt),captured=date(p.capturedAt);
   if(made===null||captured===null||made>now+SKEW||captured>made+SKEW||captured>now+SKEW)fail('CLOCK');
   if(now-made>DAY||made-captured>DAY)fail('EXPIRED');
   if(now-captured>DAY)fail('STALE_SNAPSHOT');
   const q=p.items[0];
   if(!exact(q,['speciesId','speciesKey','keySource','goal','costReduction','priceSource','requiredCandy','baseCost','actualClassic','reductionStage'])||!positive(q.speciesId)||!enumOK(q.speciesKey)||q.keySource!=='catalog'||catalogKey(catalog,q.speciesId)!==q.speciesKey||!['passive','discount','hidden'].includes(q.goal))fail('GOAL');
   if(!costOK(q.baseCost,q.actualClassic,q.reductionStage))fail('COST');
   if(q.goal==='discount'?(![0,1].includes(q.reductionStage)||q.costReduction!==q.reductionStage+1):q.costReduction!==0)fail('GOAL');
   if(q.goal==='hidden'){if(q.priceSource!=='none'||q.requiredCandy!==null)fail('PRICE')}
   else if(!positive(q.requiredCandy)||!['observed','reference'].includes(q.priceSource)||(q.priceSource==='reference'&&q.requiredCandy!==referencePrice(q.goal,q.baseCost,q.reductionStage)))fail('PRICE');
   return p;
 }
 function create({validate,recommend,catalogRevision,catalog,now=()=>Date.now(),idFactory}){
   if(typeof validate!=='function'||typeof recommend!=='function'||typeof idFactory!=='function'||catalogRevision!==REVISION||!catalog)fail('UNAVAILABLE');
   function eligible(raw,goal){
     if(!['passive','discount','hidden'].includes(goal))fail('GOAL');
     const {snapshot,report}=validate(raw),t=now(),captured=date(snapshot.capturedAt);
     if(!clock(t)||captured===null||captured>t+SKEW)fail('CLOCK');
     if(t-captured>DAY)fail('EXPIRED');
     if(report.gameRevision!==null&&report.gameRevision!==REVISION)fail('CATALOG_REVISION');
     const mapped=new Map(report.starters.map(s=>[s.speciesId,s]));
     const rows=recommend(report,goal,true).rows.flatMap(r=>{
       const s=mapped.get(r.id),key=catalogKey(catalog,r.id);
       if(!s||s.owned!==true||s.mapped!==true||s.starterRootId!==s.speciesId||!Number.isSafeInteger(s.candy)||s.candy<0||!key||s.catalogKey!==key||(s.speciesKey!==null&&s.speciesKey!==key)||!costOK(s.cost.base,s.cost.actualClassic,s.cost.reductionStage))return [];
       const stage=s.cost.reductionStage,base=s.cost.base,actual=s.cost.actualClassic;
       let priceSource='none',requiredCandy=null,costReduction=0;
       if(goal==='hidden'){
         const a=s.abilities?.find(x=>x.slot===2);if(a?.applicable!==true||a.unlocked!==false)return [];
       }else{
         if(goal==='passive'&&s.passive.unlocked!==false)return [];
         if(goal==='discount'){if(![0,1].includes(stage))return [];costReduction=stage+1;}
         const observed=goal==='passive'?s.passive.requiredCandy:s.cost.nextReductionCandy;
         if(!positive(r.required)||s.candy>=r.required)return [];
         if(r.source==='observed'){if(observed!==r.required)return [];priceSource='observed'}
         else if(r.source==='reference'){if(observed!==null||r.required!==referencePrice(goal,base,stage))return [];priceSource='reference'}
         else return [];
         requiredCandy=r.required;
       }
       return [{speciesId:r.id,speciesKey:key,keySource:'catalog',goal,costReduction,priceSource,requiredCandy,baseCost:base,actualClassic:actual,reductionStage:stage,name:r.name,candy:s.candy,missing:requiredCandy===null?null:requiredCandy-s.candy}];
     });
     return {snapshot,rows};
   }
   function candidates(raw,goal){return eligible(raw,goal).rows}
   function build({raw,goal,speciesId,confirm=false}={}){
     if(confirm!==true)fail('CONFIRM_REQUIRED');
     const {snapshot,rows}=eligible(raw,goal),r=rows.find(x=>x.speciesId===speciesId);
     if(!r)fail('NOT_ELIGIBLE');
     const t=now();if(!clock(t))fail('CLOCK');
     const {name,candy,missing,...item}=r;
     const p={format:FORMAT,version:VERSION,proposalId:idFactory(),createdAt:new Date(t).toISOString(),catalogRevision,snapshotId:snapshot.snapshotId,capturedAt:snapshot.capturedAt,identityStatus:'unverified',items:[item]};
     const out=JSON.stringify(p);parse(out,{catalogRevision,catalog,now:t});return out;
   }
   return Object.freeze({candidates,build});
 }
 return Object.freeze({FORMAT,VERSION,REVISION,MAX_BYTES,parse,create});
});