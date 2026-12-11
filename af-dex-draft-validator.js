/* Pure draft.2 structural validator and proposed account/revision gate.
 * No auth, storage or network. Passing is eligibility for further review, NOT permission to write. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfDraft=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function check(value,s,path='$'){
    const fail=()=>{throw Error('invalid '+path)};
    if(own(s,'const')&&!same(value,s.const))fail();
    if(s.enum&&!s.enum.some(v=>same(v,value)))fail();
    if(s.anyOf){for(const v of s.anyOf){try{check(value,v,path);return}catch{}}fail()}
    if(s.type==='null'&&value!==null)fail();
    if(s.type==='boolean'&&typeof value!=='boolean')fail();
    if(s.type==='integer'&&!Number.isSafeInteger(value))fail();
    if(s.type==='number'&&(typeof value!=='number'||!Number.isFinite(value)))fail();
    if(s.type==='string'&&(typeof value!=='string'||(s.maxLength!==undefined&&[...value].length>s.maxLength)||(s.pattern&&!new RegExp(s.pattern).test(value))))fail();
    if(s.minimum!==undefined&&value<s.minimum||s.maximum!==undefined&&value>s.maximum||s.multipleOf!==undefined&&!Number.isInteger(value/s.multipleOf))fail();
    if(s.type==='object'){
      if(!value||Object.getPrototypeOf(value)!==Object.prototype)fail();
      if(s.required.some(k=>!own(value,k))||Object.keys(value).some(k=>!own(s.properties,k)))fail();
      for(const k of Object.keys(s.properties))check(value[k],s.properties[k],path+'.'+k);
    }
    if(s.type==='array'){
      if(!Array.isArray(value)||value.length>s.maxItems||s.minItems!==undefined&&value.length<s.minItems)fail();
      if(s.uniqueItems&&new Set(value.map(v=>JSON.stringify(v))).size!==value.length)fail();
      value.forEach((v,i)=>check(v,s.items,path+'['+i+']'));
    }
  }
  const distinct=(a,k)=>new Set(a.map(x=>x[k])).size===a.length;
  function parse(text,schema){
    if(typeof text!=='string'||text.length>2097152||new TextEncoder().encode(text).length>2097152)throw Error('payload size');
    const x=JSON.parse(text);check(x,schema);
    if(!Number.isFinite(Date.parse(x.capturedAt))||new Date(x.capturedAt).toISOString()!==x.capturedAt)throw Error('capture date');
    if(!distinct(x.starters,'speciesId')||!distinct(x.dexSpecies,'speciesId'))throw Error('duplicate species');
    for(const [rows,ids] of [[x.starters,x.coverage.starterIds],[x.dexSpecies,x.coverage.dexSpeciesIds]])if(rows.length!==ids.length||!rows.every(r=>ids.includes(r.speciesId)))throw Error('coverage mismatch');
    if(x.coverage.mode==='partial'&&!x.coverage.reason?.trim()||x.coverage.mode==='full'&&x.coverage.reason!==null)throw Error('coverage reason');
    const verified=x.account.identityStatus==='verified-local';
    if(verified?x.account.bindingId===null||x.account.bindingGeneration===null:x.account.bindingId!==null||x.account.bindingGeneration!==null||x.baseRevision!==null)throw Error('binding state');
    for(const r of x.starters){
      if(r.abilities&&!distinct(r.abilities,'slot')||r.eggMoves&&!distinct(r.eggMoves,'index'))throw Error('duplicate slot');
      if(r.passive.enabled===true&&r.passive.unlocked!==true)throw Error('passive state');
      if(r.abilities?.some(a=>a.applicable===false&&a.unlocked!==null))throw Error('inapplicable ability');
      if(r.cost.reductionStage===2&&r.cost.nextReductionCandy!==null)throw Error('max reduction cost');
    }
    for(const r of x.dexSpecies)if(r.forms&&(!distinct(r.forms,'index')||!distinct(r.forms.filter(f=>f.key!==null),'key')))throw Error('duplicate form');
    return x;
  }
  function evaluate(x,c){
    if(x.account.identityStatus!=='verified-local')return 'UNVERIFIED';
    if(!c||c.optIn!==true||c.localBindingVerified!==true||!c.uid||c.uid!==c.activeUid||!Number.isSafeInteger(c.epoch)||c.epoch!==c.activeEpoch)return 'CONTEXT_MISMATCH';
    if(x.account.bindingId!==c.bindingId||x.account.bindingGeneration!==c.bindingGeneration||x.source.deviceId!==c.deviceId||x.source.environmentId!==c.environmentId)return 'PROFILE_MISMATCH';
    if(!x.source.gameRevision||x.source.gameRevision!==c.gameRevision||c.catalogVerified!==true)return 'CATALOG_REVIEW';
    if(x.baseRevision===null||x.baseRevision!==c.revision)return 'CONFLICT';
    if(!Number.isFinite(c.now)||Date.parse(x.capturedAt)>c.now+300000)return 'STALE';
    if(c.last){
      if(c.last.snapshotId===x.snapshotId)return 'DUPLICATE_REVIEW';
      if(c.last.sessionId===x.source.sessionId&&x.source.sequence<=c.last.sequence||Date.parse(x.capturedAt)<Date.parse(c.last.capturedAt))return 'STALE';
    }
    return 'ELIGIBLE_FOR_REVIEW';
  }
  return {parse,evaluate};
});
