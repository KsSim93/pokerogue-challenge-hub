/* Draft.2 manual diagnostics. No account proof, writes, or automatic bridge. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfDraftReport=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function inspect(x,catalog){
    const warnings=[],warn=(scope,id,code)=>warnings.push({scope,speciesId:id,code});
    const lookup=id=>catalog&&own(catalog,String(id))?catalog[String(id)]:null;
    const starterIds=new Set(x.coverage.starterIds);
    function map(rows,scope){
      return rows.map(r=>{
        const m=lookup(r.speciesId);let matched=!!m;
        if(!m)warn(scope,r.speciesId,'UNMAPPED_ID');
        else if(r.speciesKey!==null&&r.speciesKey!==m.key){warn(scope,r.speciesId,'KEY_MISMATCH');matched=false}
        if(scope==='starter'&&m&&m.starter!==true){warn(scope,r.speciesId,'NOT_STARTER');matched=false}
        if(r.starterRootId!==null&&lookup(r.starterRootId)?.starter!==true)warn(scope,r.speciesId,'ROOT_UNVERIFIED');
        if(scope==='starter'){
          const c=r.cost;
          if(c.base!==null&&c.reductionStage!==null&&c.actualClassic!==null){
            let expected=c.base;for(let i=0;i<c.reductionStage;i++)expected=expected>1?expected-1:expected/2;
            if(c.actualClassic!==expected)warn(scope,r.speciesId,'CLASSIC_COST_DIFF');
          }
          if(r.passive.unlocked===true&&r.passive.requiredCandy!==null&&r.passive.requiredCandy!==0)warn(scope,r.speciesId,'PASSIVE_COST_DIFF');
        }
        return {...r,mapped:matched,displayName:matched?m.name:null,catalogKey:matched?m.key:null};
      });
    }
    const starters=map(x.starters,'starter'),dexSpecies=map(x.dexSpecies,'dex');
    const stats=(rs,k)=>({observed:rs.length,mapped:rs.filter(r=>r.mapped).length,yes:rs.filter(r=>r[k]===true).length,no:rs.filter(r=>r[k]===false).length,unknown:rs.filter(r=>r[k]===null).length});
    const coverage={
      starters:starters.length,dexSpecies:dexSpecies.length,
      catalogStarters:catalog?Object.values(catalog).filter(r=>r.starter===true).length:null,
      catalogSpecies:catalog?Object.keys(catalog).length:null,
      observedMode:x.coverage.mode,verified:false
    };
    if(x.coverage.mode==='full')warn('snapshot',null,'FULL_COVERAGE_UNVERIFIED');
    if(x.source.gameRevision===null)warn('snapshot',null,'GAME_REVISION_UNKNOWN');
    if(x.source.gameRevision!==null&&x.source.gameRevision!=='915fae1ee3b3994f29e72bfd42ce7779100252f8')warn('snapshot',null,'GAME_REVISION_DIFF');
    const counts={
      candyKnown:starters.filter(r=>r.candy!==null).length,
      passiveCostKnown:starters.filter(r=>r.passive.requiredCandy!==null).length,
      classicCostKnown:starters.filter(r=>r.cost.actualClassic!==null).length,
      abilityApplicabilityKnown:starters.filter(r=>r.abilities?.every(a=>a.applicable!==null)).length,
      eggMoveIdsKnown:starters.filter(r=>r.eggMoves?.every(a=>a.moveId!==null)).length,
      shinyKnown:starters.filter(r=>r.shiny.owned!==null).length,
      formsKnown:dexSpecies.filter(r=>r.forms!==null).length,
      rootKnown:starters.filter(r=>r.starterRootId!==null).length
    };
    return {starters,dexSpecies,starterStats:stats(starters,'owned'),dexStats:stats(dexSpecies,'caught'),coverage,counts,warnings,identity:x.account.identityStatus,gameRevision:x.source.gameRevision,capturedAt:x.capturedAt,afVersion:x.source.afVersion};
  }
  return {inspect};
});
