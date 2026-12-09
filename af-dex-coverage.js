/* Compare field availability, not account identity or progression. No persistence. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfCoverage=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const known=v=>v!==null&&v!==undefined;
  const fields=[
    ['candy','사탕',r=>known(r.candy)],
    ['passiveCost','패시브 해금 필요량 (미해금만)',r=>r.passive.unlocked===false?known(r.passive.requiredCandy):null],
    ['baseCost','기본 코스트',r=>known(r.cost.base)],
    ['classicCost','실제 할인 코스트',r=>known(r.cost.actualClassic)],
    ['discountStage','할인 단계',r=>known(r.cost.reductionStage)],
    ['nextDiscount','다음 할인 사탕 (미완료만)',r=>known(r.cost.reductionStage)&&r.cost.reductionStage<2?known(r.cost.nextReductionCandy):null],
    ['ability','특성 적용 여부 (전체 슬롯)',r=>r.abilities!==null&&r.abilities.every(a=>known(a.applicable))],
    ['abilityPartial','특성 적용 여부 (1슬롯 이상)',r=>r.abilities!==null&&r.abilities.some(a=>known(a.applicable))],
    ['egg','알기술 ID (4슬롯)',r=>r.eggMoves!==null&&r.eggMoves.every(a=>known(a.moveId))],
    ['eggPartial','알기술 ID (1슬롯 이상)',r=>r.eggMoves!==null&&r.eggMoves.some(a=>known(a.moveId))],
    ['shiny','이로치 보유',r=>known(r.shiny.owned)],
    ['shinyVariant','이로치 등급',r=>known(r.shiny.variants)],
    ['root','스타터 원종',r=>known(r.starterRootId)]
  ];
  const dexFields=[['dexRoot','종 도감 원종',r=>known(r.starterRootId)],['forms','폼 목록 관측',r=>known(r.forms)],['formCaught','폼 포획 여부 (1개 이상)',r=>r.forms!==null&&r.forms.some(f=>known(f.caught))]];
  function capture(report){
    const entries=[];
    for(const [rows,defs] of [[report.starters,fields],[report.dexSpecies,dexFields]]){
      for(const [id,label,test] of defs){
        const states=Object.fromEntries(rows.map(r=>[r.speciesId,r.mapped?test(r):null]));
        const vals=Object.values(states);
        entries.push({id,label,states,known:vals.filter(x=>x===true).length,unknown:vals.filter(x=>x===false).length,excluded:vals.filter(x=>x===null).length,observed:vals.length});
      }
    }
    return {capturedAt:report.capturedAt,afVersion:report.afVersion,entries};
  }
  function compare(base,current){
    const before=new Map(base.entries.map(x=>[x.id,x]));
    return current.entries.map(c=>{
      const b=before.get(c.id);if(!b)throw Error('coverage field mismatch');
      let gained=0,lost=0,comparable=0;
      for(const [id,state] of Object.entries(c.states)){
        const prev=b.states[id];
        if(typeof prev!=='boolean'||typeof state!=='boolean')continue;
        comparable++;
        if(!prev&&state)gained++;
        if(prev&&!state)lost++;
      }
      return {id:c.id,label:c.label,before:b.known,after:c.known,beforeEligible:b.known+b.unknown,afterEligible:c.known+c.unknown,gained,lost,comparable};
    });
  }
  return {capture,compare};
});
