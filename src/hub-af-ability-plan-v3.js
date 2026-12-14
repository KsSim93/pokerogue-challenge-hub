/* v3 일반 특성 제안: 순수 검증/생성/미리보기. 저장·송신·실행 권한 없음. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfAbilityPlanV3=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const FORMAT='pokerogue.hub.af-queue-proposal',VERSION=3,REVISION='915fae1ee3b3994f29e72bfd42ce7779100252f8',DAY=86400000,SKEW=300000,MAX=16384;
 const fail=code=>{throw Object.assign(Error(code),{code});};
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
 const clock=v=>Number.isSafeInteger(v)&&v>=0&&v<=253402300799999;
 const date=v=>{if(typeof v!=='string')return null;const n=Date.parse(v);return clock(n)&&new Date(n).toISOString()===v?n:null;};
 const pos=v=>Number.isSafeInteger(v)&&v>0;
 const maskOK=v=>Number.isInteger(v)&&v>=1&&v<=3;
 const keyOK=v=>typeof v==='string'&&/^[A-Z][A-Z0-9_]{0,99}$/.test(v);
 const key=(catalog,id)=>catalog&&Object.hasOwn(catalog,String(id))&&catalog[id]?.starter===true&&keyOK(catalog[id].key)?catalog[id].key:null;
 const costOK=(base,actual,stage)=>{if(!Number.isInteger(base)||base<1||base>10||![0,1,2].includes(stage))return false;let expected=base;for(let i=0;i<stage;i++)expected=expected>1?expected-1:expected/2;return actual===expected;};
 const wanted=q=>[0,1,2].filter(i=>i===2?q.hidden:!!(q.normalMask&(1<<i)));
 function parse(raw,{catalog,now=Date.now()}={}){
   if(typeof raw!=='string'||!raw.length||raw.length>MAX||new TextEncoder().encode(raw).length>MAX)fail('SIZE');
   if(!catalog||!clock(now))fail('UNAVAILABLE');
   let p;try{p=JSON.parse(raw);}catch{fail('FORMAT');}
   if(!exact(p,['format','version','proposalId','createdAt','catalogRevision','snapshotId','capturedAt','identityStatus','items'])||p.format!==FORMAT||p.version!==VERSION||!uuid(p.proposalId)||!uuid(p.snapshotId)||p.proposalId===p.snapshotId||p.identityStatus!=='unverified'||!Array.isArray(p.items)||p.items.length!==1)fail('FORMAT');
   if(p.catalogRevision!==REVISION)fail('CATALOG_REVISION');
   const made=date(p.createdAt),captured=date(p.capturedAt);
   if(made===null||captured===null||made>now+SKEW||captured>made+SKEW||captured>now+SKEW)fail('CLOCK');
   if(now-made>DAY||made-captured>DAY||now-captured>DAY)fail('EXPIRED');
   const q=p.items[0];
   if(!exact(q,['speciesId','speciesKey','keySource','goal','normalMask','hidden','baseCost','actualClassic','reductionStage'])||!pos(q.speciesId)||!keyOK(q.speciesKey)||q.keySource!=='catalog'||key(catalog,q.speciesId)!==q.speciesKey||q.goal!=='ability'||!maskOK(q.normalMask)||typeof q.hidden!=='boolean')fail('GOAL');
   if(!costOK(q.baseCost,q.actualClassic,q.reductionStage))fail('COST');
   return p;
 }
 function missing(abilities,slot){
   if(!Array.isArray(abilities))return false;
   const rows=abilities.filter(a=>a?.slot===slot);
   return rows.length===1&&rows[0].applicable===true&&rows[0].unlocked===false;
 }
 // validate(raw) must be the product's validated draft.2 reader, not caller supplied report JSON.
 function build({raw,validate,catalog,now=Date.now(),idFactory,speciesId,normalMask,hidden=false,confirm=false}={}){
   if(confirm!==true)fail('CONFIRM_REQUIRED');
   if(typeof validate!=='function'||typeof idFactory!=='function'||!maskOK(normalMask)||typeof hidden!=='boolean'||!pos(speciesId))fail('GOAL');
   const {snapshot,report}=validate(raw);
   if(report.gameRevision!==null&&report.gameRevision!==REVISION)fail('CATALOG_REVISION');
   const rows=report.starters.filter(s=>s.speciesId===speciesId);
   const s=rows[0],speciesKey=key(catalog,speciesId);
   if(rows.length!==1||!s||s.owned!==true||s.mapped!==true||s.starterRootId!==speciesId||!speciesKey||s.catalogKey!==speciesKey||(s.speciesKey!==null&&s.speciesKey!==speciesKey))fail('LIVE_IDENTITY');
   const item={speciesId,speciesKey,keySource:'catalog',goal:'ability',normalMask,hidden,baseCost:s.cost?.base,actualClassic:s.cost?.actualClassic,reductionStage:s.cost?.reductionStage};
   if(!wanted(item).every(i=>missing(s.abilities,i)))fail('NOT_ELIGIBLE');
   if(!clock(now))fail('CLOCK');
   const p={format:FORMAT,version:VERSION,proposalId:idFactory(),createdAt:new Date(now).toISOString(),catalogRevision:REVISION,snapshotId:snapshot.snapshotId,capturedAt:snapshot.capturedAt,identityStatus:'unverified',items:[item]};
   const out=JSON.stringify(p);parse(out,{catalog,now});return out;
 }
 // AF adapter supplies independent live observations. Never accept unlock state from proposal.
 function preview(raw,{catalog,now=Date.now(),live,items,seen,ready=false}={}){
   const p=parse(raw,{catalog,now}),q=p.items[0];
   if(ready!==true)fail('UNSAFE');
   if(!(seen instanceof Set)||seen.has(p.proposalId))fail('REPLAY');
   if(!Array.isArray(items)||items.length>=50)fail('QUEUE_LIMIT');
   if(items.some(x=>!pos(x?.speciesId)))fail('UNRESOLVED_QUEUE');
   // v3 initial contract rejects same species instead of silently dropping or merging old goals/receipts.
   if(items.some(x=>x.speciesId===q.speciesId))fail('QUEUE_CONFLICT');
   if(!live||live.owned!==true||live.speciesId!==q.speciesId||live.rootId!==q.speciesId||live.speciesKey!==q.speciesKey||typeof live.target!=='string'||!live.target.trim()||live.target.trim().length>60)fail('LIVE_IDENTITY');
   if(live.baseCost!==q.baseCost||live.actualClassic!==q.actualClassic||live.reductionStage!==q.reductionStage)fail('COST');
   if(!wanted(q).every(i=>missing(live.abilities,i)))fail('LIVE_ABILITY');
   return {proposalId:p.proposalId,snapshotId:p.snapshotId,identityStatus:'unverified',job:{target:live.target.trim(),speciesId:q.speciesId,goals:{candy:null,passive:false,hidden:q.hidden,normalMask:q.normalMask,natures:[],natureMode:'all',eggMask:0,costReduction:0},review:[]}};
 }
 return Object.freeze({FORMAT,VERSION,REVISION,parse,build,preview});
});
