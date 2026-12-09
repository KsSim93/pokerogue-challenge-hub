/* Read-only filtering of observed draft.2 data. Null is not false. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfDexQuery=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const finite=v=>typeof v==='number'&&Number.isFinite(v);
  const known=v=>v!==null&&v!==undefined;
  const tri=(v,f)=>f==='all'||(f==='unknown'?v===null:v===(f==='yes'));
  const slots=(a,p)=>a===null?null:a.some(p);
  function abilityStatus(r){
    const a=r.abilities?.find(x=>x.slot===2);
    if(!a||a.applicable===null)return 'unknown';
    if(a.applicable===false)return 'na';
    return a.unlocked===null?'unknown':a.unlocked?'yes':'no';
  }
  function eggStatus(r){
    if(r.eggMoves===null)return 'unknown';
    const n=r.eggMoves.filter(x=>x.unlocked===true).length;
    if(n===4)return 'all-unlocked';
    if(r.eggMoves.some(x=>x.unlocked===null))return 'unknown';
    return n===0?'none': 'partial';
  }
  function missingCandy(r,kind){
    if(!r.mapped||!finite(r.candy))return null;
    if(kind==='passive'){
      if(r.passive.unlocked!==false||!finite(r.passive.requiredCandy))return null;
      return Math.max(0,r.passive.requiredCandy-r.candy);
    }
    if(!finite(r.cost.reductionStage)||r.cost.reductionStage>=2||!finite(r.cost.nextReductionCandy))return null;
    return Math.max(0,r.cost.nextReductionCandy-r.candy);
  }
  const formsStatus=r=>r.forms===null?'unknown':r.forms.length===0?'empty':'observed';
  function query(report,options={}){
    const {mode='starter',search='',owned='all',mapped='all',passive='all',hidden='all',egg='all',nature='all',shiny='all',cost='all',forms='all',sort='id',warningsOnly=false}=options;
    const isStarter=mode!=='dex',raw=String(search).trim().normalize('NFKC').toLowerCase(),exact=/^#\d+$/.test(raw),q=raw.replace(/^#/,'');
    const warns=new Set(report.warnings.filter(w=>w.scope===(isStarter?'starter':'dex')).map(w=>w.speciesId));
    const rows=(isStarter?report.starters:report.dexSpecies).filter(r=>{
      if(owned!=='all'&&String(r[isStarter?'owned':'caught'])!==owned)return false;
      if(mapped!=='all'&&String(r.mapped)!==mapped)return false;
      if(warningsOnly&&!warns.has(r.speciesId))return false;
      if(exact?String(r.speciesId)!==q:q&&![r.displayName,r.catalogKey,r.speciesKey,r.speciesId].some(v=>known(v)&&String(v).normalize('NFKC').toLowerCase().includes(q)))return false;
      if(!isStarter)return forms==='all'||formsStatus(r)===forms;
      if(!tri(r.passive.unlocked,passive)||!tri(r.shiny.owned,shiny))return false;
      if(hidden!=='all'&&abilityStatus(r)!==hidden)return false;
      if(egg!=='all'&&eggStatus(r)!==egg)return false;
      if(nature==='unknown'&&r.natures!==null)return false;
      if(nature!=='all'&&nature!=='unknown'&&(!r.natures||!r.natures.includes(Number(nature))))return false;
      if(cost==='unknown'&&finite(r.cost.actualClassic))return false;
      if(cost!=='all'&&cost!=='unknown'&&(!finite(r.cost.actualClassic)||r.cost.actualClassic>Number(cost)))return false;
      return true;
    });
    const numberSort=(a,b,get,desc=false)=>{const x=get(a),y=get(b);if(!finite(x)||!finite(y))return finite(x)?-1:finite(y)?1:0;return desc?y-x:x-y};
    return rows.sort((a,b)=>{
      let d=0;
      if(sort==='name')d=(a.displayName??a.speciesKey??'').localeCompare(b.displayName??b.speciesKey??'','ko');
      if(isStarter){
        if(sort==='candy-desc')d=numberSort(a,b,r=>r.candy,true);
        if(sort==='cost-asc')d=numberSort(a,b,r=>r.cost.actualClassic);
        if(sort==='passive-gap')d=numberSort(a,b,r=>missingCandy(r,'passive'));
        if(sort==='discount-gap')d=numberSort(a,b,r=>missingCandy(r,'discount'));
      }
      return d||a.speciesId-b.speciesId;
    });
  }
  return {query,abilityStatus,eggStatus,missingCandy,formsStatus};
});
