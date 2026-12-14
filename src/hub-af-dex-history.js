/* Explicit bounded observation history; no automatic persistence. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfDexHistory=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const FORMAT='pokerogue.hub.dex-history',VERSION=1,MAX_POINTS=24,MAX_BYTES=8*1024*1024,MAX_BUNDLE=18*1024*1024;
 const bytes=s=>{let n=0;for(const c of s){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4}return n};
 const within=(s,max)=>typeof s==='string'&&s.length<=max&&bytes(s)<=max;
 const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.prototype.hasOwnProperty.call(x,v));
 const fail=code=>{throw Object.assign(Error(code),{code})};
 const known=x=>Number.isSafeInteger(x)&&x>=0;
 const sameSource=(a,b)=>['deviceId','environmentId','gameRevision','afVersion'].every(k=>a.source[k]===b.source[k]);
 const time=p=>Date.parse(p.capturedAt);
 function compare(a,b){
   const old=new Map(a.starters.map(r=>[r.speciesId,r])),rows=[],events=[],coverage={shared:0,candyComparable:0,candyUnknown:0,added:0,removed:0},seen=new Set();
   for(const n of b.starters){
     const id=n.speciesId,o=old.get(id);seen.add(id);
     if(!o){coverage.added++;continue}coverage.shared++;
     if(o.owned===true&&n.owned===true&&known(o.candy)&&known(n.candy)){coverage.candyComparable++;if(o.candy!==n.candy)rows.push({speciesId:id,before:o.candy,after:n.candy,delta:n.candy-o.candy})}else coverage.candyUnknown++;
     const change=(kind,key,before,after,extra={})=>events.push({speciesId:id,kind,key,before,after,...extra});
     const flag=(kind,key,x,y)=>{if(typeof x==='boolean'&&typeof y==='boolean'&&x!==y)change(kind,key,x,y)};
     flag('ownership',null,o.owned,n.owned);
     if(o.owned!==true||n.owned!==true)continue;
     flag('passive',null,o.passive.unlocked,n.passive.unlocked);
     if(known(o.cost.reductionStage)&&known(n.cost.reductionStage)&&o.cost.reductionStage!==n.cost.reductionStage)change('discount',null,o.cost.reductionStage,n.cost.reductionStage);
     if(Array.isArray(o.abilities)&&Array.isArray(n.abilities))for(const y of n.abilities){const x=o.abilities.find(v=>v.slot===y.slot);if(x?.applicable===true&&y.applicable===true)flag('ability',y.slot,x.unlocked,y.unlocked)}
     if(Array.isArray(o.eggMoves)&&Array.isArray(n.eggMoves))for(const y of n.eggMoves){const x=o.eggMoves.find(v=>v.index===y.index);if(x&&x.moveId===y.moveId&&typeof x.unlocked==='boolean'&&typeof y.unlocked==='boolean'&&x.unlocked!==y.unlocked)change('egg',y.index,x.unlocked,y.unlocked,{moveId:y.moveId})}
     if(Array.isArray(o.natures)&&Array.isArray(n.natures)){const x=new Set(o.natures),y=new Set(n.natures);for(const v of y)if(!x.has(v))change('nature',v,false,true);for(const v of x)if(!y.has(v))change('nature',v,true,false)}
     flag('shiny',null,o.shiny.owned,n.shiny.owned);
   }
   for(const id of old.keys())if(!seen.has(id))coverage.removed++;
   rows.sort((a,b)=>b.delta-a.delta||a.speciesId-b.speciesId);events.sort((a,b)=>a.speciesId-b.speciesId||a.kind.localeCompare(b.kind)||(a.key??-1)-(b.key??-1));
   return {from:a.capturedAt,to:b.capturedAt,crossSession:a.source.sessionId!==b.source.sessionId,rows,events,coverage};
 }
 function summary(intervals){
   let positive=0n,negative=0n,unlockUp=0,unlockDown=0;const species=new Map();
   for(const i of intervals){for(const r of i.rows){const n=BigInt(r.delta);if(n>0n)positive+=n;else negative+=n;species.set(r.speciesId,(species.get(r.speciesId)??0n)+n)}
     for(const e of i.events){if(!['passive','discount','ability','egg','nature'].includes(e.kind))continue;if(e.after>e.before)unlockUp++;else unlockDown++}}
   const ranking=[...species].sort((a,b)=>a[1]===b[1]?a[0]-b[0]:a[1]>b[1]?-1:1).map(([speciesId,net])=>({speciesId,net:net.toString()}));
   return {intervalCount:intervals.length,positive:positive.toString(),negative:negative.toString(),net:(positive+negative).toString(),unlockUp,unlockDown,ranking};
 }
 function groups(intervals,weekly=false){
   const m=new Map();for(const i of intervals){const d=new Date(Date.parse(i.to)+9*3600000);if(weekly)d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const k=d.toISOString().slice(0,10);if(!m.has(k))m.set(k,[]);m.get(k).push(i)}
   return [...m].map(([key,items])=>({key,...summary(items)}));
 }
 function create({validate,catalogRevision,now=()=>Date.now()}){
   if(typeof validate!=='function'||!/^[0-9a-f]{40}$/.test(catalogRevision))fail('UNAVAILABLE');
   let points=[],intervals=[],total=0;
   function append(payload,{confirm=false,crossSession=false}={}){
     if(!confirm)fail('CONFIRM_REQUIRED');
     if(!within(payload,2*1024*1024))fail('PAYLOAD_SIZE');
     validate(payload);const p=JSON.parse(payload),t=time(p),n=bytes(payload),last=points.at(-1)?.p;
     if(!Number.isFinite(t)||t>now()+300000)fail('CLOCK_UNCERTAIN');
     if(points.length>=MAX_POINTS||total+n>MAX_BYTES)fail('LIMIT');
     if(points.some(x=>x.p.snapshotId===p.snapshotId))fail('DUPLICATE');
     if(last){if(!sameSource(last,p))fail('SOURCE_MISMATCH');if(t<=time(last))fail('STALE');if(last.source.sessionId!==p.source.sessionId&&!crossSession)fail('SESSION_CONFIRM_REQUIRED');if(points.some(x=>x.p.source.sessionId===p.source.sessionId&&x.p.source.sequence>=p.source.sequence))fail('STALE')}
     const delta=last?compare(last,p):null;points.push({payload,p});total+=n;if(delta)intervals.push(delta);return state();
   }
   function state(){return {points:points.map(x=>({snapshotId:x.p.snapshotId,capturedAt:x.p.capturedAt,sessionId:x.p.source.sessionId,sequence:x.p.source.sequence})),bytes:total,intervals:JSON.parse(JSON.stringify(intervals)),summary:summary(intervals),daily:groups(intervals),weekly:groups(intervals,true)}}
   function exportBundle(){return JSON.stringify({format:FORMAT,version:VERSION,catalogRevision,payloads:points.map(x=>x.payload)})}
   function importBundle(raw,{confirm=false}={}){
     if(!confirm)fail('CONFIRM_REQUIRED');if(points.length)fail('CLEAR_REQUIRED');if(!within(raw,MAX_BUNDLE))fail('BUNDLE_SIZE');
     let v;try{v=JSON.parse(raw)}catch{fail('INVALID_BUNDLE')}
     if(!exact(v,['format','version','catalogRevision','payloads'])||v.format!==FORMAT||v.version!==VERSION||v.catalogRevision!==catalogRevision||!Array.isArray(v.payloads)||!v.payloads.length||v.payloads.length>MAX_POINTS)fail('INVALID_BUNDLE');
     const temp=create({validate,catalogRevision,now});for(const p of v.payloads)temp.append(p,{confirm:true,crossSession:true});
     const st=temp.state();points=v.payloads.map(payload=>({payload,p:JSON.parse(payload)}));intervals=st.intervals;total=st.bytes;return state();
   }
   function clear(){points=[];intervals=[];total=0}
   return Object.freeze({append,state,exportBundle,importBundle,clear});
 }
 return Object.freeze({FORMAT,VERSION,MAX_POINTS,MAX_BYTES,MAX_BUNDLE,create});
});
