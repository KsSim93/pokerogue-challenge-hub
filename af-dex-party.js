/* Manual classic starter plan from a single unverified observation. No persistence or game actions. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfParty=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const LIMIT=40,MAX=6; // quarter-cost units
  function units(v){return typeof v==='number'&&Number.isInteger(v*4)&&v>=.25&&v<=10?v*4:null}
  function reason(report,row){
    if(!row||row.mapped!==true)return 'UNMAPPED';
    if(row.owned!==true)return row.owned===false?'NOT_OWNED':'OWNERSHIP_UNKNOWN';
    if(units(row.cost?.actualClassic)===null)return 'COST_UNKNOWN';
    if(report.warnings.some(w=>w.scope==='starter'&&w.speciesId===row.speciesId&&w.code==='CLASSIC_COST_DIFF'))return 'COST_CONFLICT';
    return null;
  }
  function inspect(report,ids){
    if(!Array.isArray(ids))throw Error('party ids');
    const byId=new Map(report.starters.map(r=>[r.speciesId,r]));
    const seen=new Set(),roots=new Set(),members=[],issues=[];
    let total=0,unknownCost=false;
    for(const id of ids){
      const row=byId.get(id),bad=reason(report,row),u=units(row?.cost?.actualClassic);
      if(seen.has(id))issues.push('DUPLICATE_SPECIES');seen.add(id);
      if(bad)issues.push(bad);
      if(u===null)unknownCost=true;else total+=u;
      const root=row?.starterRootId;
      if(root!==null&&root!==undefined){if(roots.has(root))issues.push('SHARED_ROOT_REVIEW');roots.add(root)}
      members.push({id,name:row?.displayName??row?.speciesKey??('#'+id),cost:u===null?null:u/4,reason:bad});
    }
    if(ids.length>MAX)issues.push('PARTY_FULL');
    if(total>LIMIT)issues.push('OVER_BUDGET');
    const blocking=issues.filter(x=>x!=='SHARED_ROOT_REVIEW');
    return {members,total:unknownCost?null:total/4,remaining:unknownCost?null:(LIMIT-total)/4,issues:[...new Set(issues)],valid:!blocking.length,count:ids.length};
  }
  function canAdd(report,ids,id){
    if(ids.includes(id))return 'DUPLICATE_SPECIES';
    if(ids.length>=MAX)return 'PARTY_FULL';
    const row=report.starters.find(r=>r.speciesId===id),bad=reason(report,row);
    if(bad)return bad;
    const p=inspect(report,[...ids,id]);
    return p.valid?null:p.issues.find(x=>x!=='SHARED_ROOT_REVIEW')??'INVALID';
  }
  function add(report,ids,id){const error=canAdd(report,ids,id);return {ids:error?ids.slice():[...ids,id],error}}
  function remove(ids,id){return ids.filter(x=>x!==id)}
  return {inspect,canAdd,add,remove};
});
