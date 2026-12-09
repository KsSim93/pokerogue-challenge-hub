/* Planning recommendations: runtime observations and pinned reference prices never merged. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfFarm=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const revision='915fae1ee3b3994f29e72bfd42ce7779100252f8';
  // src/data/balance/starters.ts: allStarterCandyCosts, indexed by base cost - 1.
  const prices=[[40,25,60,20],[40,25,60,20],[35,20,50,15],[30,15,40,12],[25,12,35,10],[20,10,30,8],[15,8,20,7],[10,5,15,6],[10,5,15,6],[10,5,15,5]];
  const known=n=>Number.isSafeInteger(n)&&n>=0;
  function recommendations(report,goal,reference=false){
    const warnings=new Map();for(const w of report.warnings){if(w.scope!=='starter')continue;if(!warnings.has(w.speciesId))warnings.set(w.speciesId,new Set());warnings.get(w.speciesId).add(w.code)}
    const result={rows:[],unknown:0,complete:0,notApplicable:0,excluded:0,referenceBlocked:reference&&report.gameRevision!==null&&report.gameRevision!==revision};
    for(const r of report.starters){
      if(!r.mapped||r.owned!==true){result.excluded++;continue}
      const codes=warnings.get(r.speciesId),base=r.cost.base,price=Number.isInteger(base)&&base>=1&&base<=10?prices[base-1]:null;
      let required=null,source='observed',missing=null,detail='',status='candidate';
      if(goal==='passive'||goal==='discount'){
        if(goal==='passive'){
          if(r.passive.unlocked===true){result.complete++;continue}
          if(r.passive.unlocked!==false||codes?.has('PASSIVE_COST_DIFF')){result.unknown++;continue}
          required=r.passive.requiredCandy;detail='패시브 해금';
        }else{
          if(r.cost.reductionStage===2){result.complete++;continue}
          if(![0,1].includes(r.cost.reductionStage)||codes?.has('CLASSIC_COST_DIFF')){result.unknown++;continue}
          required=r.cost.nextReductionCandy;detail=(r.cost.reductionStage+1)+'차 코스트 할인';
        }
        if(required===null&&reference&&!result.referenceBlocked&&price&&!codes?.has('CLASSIC_COST_DIFF')){
          required=goal==='passive'?price[0]:price[1+r.cost.reductionStage];source='reference';
        }
        if(!known(required)||!known(r.candy)){result.unknown++;continue}
        missing=Math.max(0,required-r.candy);
      }else if(goal==='hidden'){
        const a=r.abilities?.find(x=>x.slot===2);
        if(a?.applicable===false){result.notApplicable++;continue}
        if(a?.applicable!==true||a.unlocked===null){result.unknown++;continue}
        if(a.unlocked===true){result.complete++;continue}
        detail='숨겨진 특성 미해금 · 필요 획득량 미확인';
      }else if(goal==='egg'){
        if(!r.eggMoves||r.eggMoves.some(a=>a.unlocked===null)){result.unknown++;continue}
        const locked=r.eggMoves.filter(a=>a.unlocked===false).length;
        if(!locked){result.complete++;continue}
        detail='미해금 알기술 '+locked+' / 4슬롯 · 알 획득 결과 미보장';missing=locked;
      }else throw Error('unknown farming goal');
      result.rows.push({id:r.speciesId,name:r.displayName??r.speciesKey??('#'+r.speciesId),candy:r.candy,required,missing,source,detail});
    }
    result.rows.sort((a,b)=>(a.source==='observed'?0:1)-(b.source==='observed'?0:1)||(a.missing??Infinity)-(b.missing??Infinity)||(b.candy??-1)-(a.candy??-1)||a.id-b.id);
    return result;
  }
  return {revision,recommendations};
});
