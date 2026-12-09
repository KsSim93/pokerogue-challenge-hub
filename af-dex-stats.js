/* Observed-only completion statistics. Never interpret null or absent rows as failures. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfStats=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  function count(values){const yes=values.filter(x=>x===true).length,no=values.filter(x=>x===false).length,unknown=values.length-yes-no;return {yes,no,unknown,known:yes+no,total:values.length}}
  const ivKeys=['hp','atk','def','spatk','spdef','spd'];
  function summarize(report){
    const starters=report.starters.filter(r=>r.mapped),dex=report.dexSpecies.filter(r=>r.mapped);
    const owned=starters.filter(r=>r.owned===true);
    const rows=[];
    const add=(id,label,values,excluded=0)=>rows.push({id,label,...count(values),excluded});
    add('passive','패시브 해금',owned.map(r=>r.passive.unlocked));
    add('discount1','코스트 할인 1회 이상',owned.map(r=>r.cost.reductionStage===null?null:r.cost.reductionStage>=1));
    add('discount2','코스트 할인 2회 완료',owned.map(r=>r.cost.reductionStage===null?null:r.cost.reductionStage===2));
    const hidden=owned.map(r=>r.abilities?.find(a=>a.slot===2)??null);
    add('hidden','숨겨진 특성 해금',hidden.filter(a=>a?.applicable!==false).map(a=>a?.applicable===true?a.unlocked:null),hidden.filter(a=>a?.applicable===false).length);
    add('eggAll','알기술 4슬롯 모두 해금',owned.map(r=>r.eggMoves===null?null:r.eggMoves.some(a=>a.unlocked===false)?false:r.eggMoves.every(a=>a.unlocked===true)?true:null));
    add('natureAll','성격 25종 모두 해금',owned.map(r=>r.natures===null?null:r.natures.length===25));
    add('shiny','이로치 보유',owned.map(r=>r.shiny.owned));
    add('ivAll','6개 IV 모두 31',owned.map(r=>ivKeys.some(k=>r.ivs[k]!==null&&r.ivs[k]<31)?false:ivKeys.every(k=>r.ivs[k]===31)?true:null));
    const slots=owned.flatMap(r=>r.eggMoves===null?[null,null,null,null]:r.eggMoves.map(a=>a.unlocked));
    const eggSlots=count(slots);
    const abilitySlots=owned.flatMap(r=>r.abilities===null?[null,null,null]:r.abilities);
    const ability=count(abilitySlots.filter(a=>a?.applicable!==false).map(a=>a?.applicable===true?a.unlocked:null));
    ability.excluded=abilitySlots.filter(a=>a?.applicable===false).length;
    const discount=[0,1,2].map(stage=>owned.filter(r=>r.cost.reductionStage===stage).length);
    const costConflicts=new Set(report.warnings.filter(w=>w.scope==='starter'&&w.code==='CLASSIC_COST_DIFF').map(w=>w.speciesId));
    const costRows=owned.filter(r=>r.cost.actualClassic!==null&&!costConflicts.has(r.speciesId));
    const buckets=[{label:'1 이하',max:1},{label:'1 초과 ~ 2',max:2},{label:'2 초과 ~ 3',max:3},{label:'3 초과 ~ 5',max:5},{label:'5 초과 ~ 10',max:10}].map((b,i,a)=>({label:b.label,count:costRows.filter(r=>r.cost.actualClassic<=b.max&&(i===0||r.cost.actualClassic>a[i-1].max)).length}));
    return {rows,owned:owned.length,starterOwnership:count(starters.map(r=>r.owned)),dexCaught:count(dex.map(r=>r.caught)),unmappedStarters:report.starters.length-starters.length,unmappedDex:report.dexSpecies.length-dex.length,eggSlots,ability,discount,discountUnknown:owned.length-discount.reduce((a,b)=>a+b,0),costBuckets:buckets,costUnknown:owned.filter(r=>r.cost.actualClassic===null).length,costConflicts:owned.filter(r=>r.cost.actualClassic!==null&&costConflicts.has(r.speciesId)).length};
  }
  return {summarize};
});
