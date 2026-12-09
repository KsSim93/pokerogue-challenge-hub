/* AF 0.9.3 preview-only validator. No storage, network, or Firebase. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HubAfPreview=Object.freeze(api);
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const MAX_BYTES=2*1024*1024, MAX_ROWS=2000;
  const topKeys=['schemaVersion','kind','afVersion','capturedAt','source','accountBinding','coverage','rows'];
  const rowKeys=['speciesId','owned','candy','passiveUnlocked','passiveEnabled','passiveCandyRequired','abilityMask','hiddenUnlocked','natureIds','eggMoveMask','baseCost','currentCost','costReduction','nextReductionCandyRequired','caughtAttr','ivs'];
  const bool=v=>typeof v==='boolean';
  const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const nullable=(v,test)=>v===null||test(v);
  const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
  function exact(o,keys,where){
    if(!plain(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(o,k)))throw Error(where+' 필드 불일치');
  }
  function parse(text,catalog){
    if(typeof text!=='string'||text.length>MAX_BYTES||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('JSON 크기 제한 초과 (2 MiB)');
    let input;try{input=JSON.parse(text)}catch{throw Error('올바른 JSON이 아닙니다.')}
    exact(input,topKeys,'스냅샷');
    if(input.schemaVersion!==1||input.kind!=='af-inventory-preview'||input.source!=='pokerogue-af'||input.accountBinding!==null||input.coverage!=='unverified')throw Error('지원하지 않는 미리보기 스키마 또는 계정 바인딩');
    if(typeof input.afVersion!=='string'||!/^0\.9\.3(?:[-+][A-Za-z0-9.-]{1,32})?$/.test(input.afVersion))throw Error('지원하지 않는 AF 버전');
    if(typeof input.capturedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(input.capturedAt)||!Number.isFinite(Date.parse(input.capturedAt))||new Date(input.capturedAt).toISOString()!==input.capturedAt)throw Error('수집 시각 형식 오류');
    if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>MAX_ROWS)throw Error('스타터 행 수 제한 초과 또는 빈 목록');
    const seen=new Set(),warnings=[],rows=[];
    const warn=(id,code)=>warnings.push({speciesId:id,code});
    const first=[0,25,25,20,15,12,10,8,5,5,5],second=[0,60,60,50,40,35,30,20,15,15,15],passive=[0,40,40,35,30,25,20,15,10,10,10];
    for(let i=0;i<input.rows.length;i++){
      const r=input.rows[i],where='행 '+(i+1);exact(r,rowKeys,where);
      const id=r.speciesId;
      if(!integer(id,1,999999999)||seen.has(id))throw Error(where+' Species ID 오류 또는 중복');
      seen.add(id);
      for(const k of ['owned','passiveUnlocked','passiveEnabled','hiddenUnlocked'])if(!nullable(r[k],bool))throw Error(where+' '+k+' 타입 오류');
      for(const k of ['candy','passiveCandyRequired','nextReductionCandyRequired'])if(!nullable(r[k],v=>integer(v,0,Number.MAX_SAFE_INTEGER)))throw Error(where+' '+k+' 범위 오류');
      for(const [k,min,max] of [['abilityMask',0,7],['eggMoveMask',0,15],['baseCost',1,10],['costReduction',0,2]])if(!nullable(r[k],v=>integer(v,min,max)))throw Error(where+' '+k+' 범위 오류');
      if(!nullable(r.currentCost,v=>typeof v==='number'&&Number.isFinite(v)&&v>=.25&&v<=10&&Number.isInteger(v*4)))throw Error(where+' currentCost 범위 오류');
      if(!nullable(r.natureIds,v=>Array.isArray(v)&&v.length<=25&&v.every(x=>integer(x,0,24))&&new Set(v).size===v.length))throw Error(where+' natureIds 오류');
      if(!nullable(r.ivs,v=>Array.isArray(v)&&v.length===6&&v.every(x=>integer(x,0,31))))throw Error(where+' ivs 오류');
      if(!nullable(r.caughtAttr,v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,127})$/.test(v)))throw Error(where+' caughtAttr 오류');
      const meta=catalog&&Object.prototype.hasOwnProperty.call(catalog,String(id))?catalog[String(id)]:null;
      if(!meta)warn(id,'UNMAPPED_ID');
      else if(!meta.starter)warn(id,'CATALOG_NOT_STARTER');
      if(r.owned!==null&&r.caughtAttr!==null&&r.owned!==(r.caughtAttr!=='0'))warn(id,'OWNED_MISMATCH');
      if(r.passiveEnabled===true&&r.passiveUnlocked!==true)warn(id,'PASSIVE_STATE_MISMATCH');
      if(r.passiveUnlocked===true&&r.passiveCandyRequired!==null&&r.passiveCandyRequired!==0)warn(id,'PASSIVE_COST_MISMATCH');
      if(r.passiveUnlocked===false&&r.baseCost!==null&&r.passiveCandyRequired!==null&&r.passiveCandyRequired!==passive[r.baseCost])warn(id,'PASSIVE_COST_DIFF');
      if(r.abilityMask!==null&&r.hiddenUnlocked!==null&&r.hiddenUnlocked!==!!(r.abilityMask&4))warn(id,'HIDDEN_MISMATCH');
      if(r.baseCost!==null&&r.currentCost!==null&&r.currentCost>r.baseCost)warn(id,'COST_ABOVE_BASE');
      if(r.baseCost!==null&&r.costReduction!==null){
        let expected=r.baseCost;for(let n=0;n<r.costReduction;n++)expected=expected>1?expected-1:expected/2;
        if(r.currentCost!==null&&r.currentCost!==expected)warn(id,'CLASSIC_COST_DIFF');
        const required=r.costReduction===2?0:r.costReduction===0?first[r.baseCost]:second[r.baseCost];
        if(r.nextReductionCandyRequired!==null&&r.nextReductionCandyRequired!==required)warn(id,'REDUCTION_COST_DIFF');
      }
      rows.push({...r,speciesKey:meta?.key??null,displayName:meta?.name??null,catalogStarter:meta?.starter??null});
    }
    if(!rows.some(r=>r.owned===true)||!rows.some(r=>r.candy!==null))warn(null,'INCOMPLETE_OBSERVATION');
    if(Date.parse(input.capturedAt)>Date.now()+5*60*1000)warn(null,'FUTURE_CAPTURE_TIME');
    return {schemaVersion:1,kind:input.kind,afVersion:input.afVersion,capturedAt:input.capturedAt,coverage:input.coverage,rows,warnings,summary:{observed:rows.length,mapped:rows.filter(r=>r.speciesKey!==null).length,owned:rows.filter(r=>r.owned===true).length,notOwned:rows.filter(r=>r.owned===false).length,unknownOwned:rows.filter(r=>r.owned===null).length}};
  }
  return {parse,MAX_BYTES};
});
