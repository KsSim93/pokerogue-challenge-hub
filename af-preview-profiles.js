/* Explicitly approved, tab-memory-only profiles. No auth or persistent storage. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfProfiles=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
  const copy=x=>JSON.parse(JSON.stringify(x));
  const fields=['owned','candy','passiveUnlocked','passiveEnabled','passiveCandyRequired','abilityMask','hiddenUnlocked','natureIds','eggMoveMask','baseCost','currentCost','costReduction','nextReductionCandyRequired','caughtAttr','ivs'];
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const canonical=r=>JSON.stringify(r.rows.slice().sort((a,b)=>a.speciesId-b.speciesId).map(x=>[x.speciesId,...fields.map(k=>x[k])]));
  function create(idFactory){
    const profiles=new Map();let active=null,generation=0,pending=null;
    function select(id){
      if(!profiles.has(id))throw Error('프로필 없음');
      active=id;generation++;pending=null;return list();
    }
    function add(name){
      const label=typeof name==='string'?name.trim():'';
      if(!label||[...label].length>40||profiles.size>=5)throw Error('프로필 이름 1~40자 · 최대 5개');
      if([...profiles.values()].some(p=>p.name===label))throw Error('같은 이름의 프로필 존재');
      const id=idFactory();if(!uuid(id)||profiles.has(id))throw Error('프로필 ID 오류');
      profiles.set(id,{id,name:label,revision:0,snapshot:null,canonical:null,delta:null,lastSeenAt:null});select(id);return id;
    }
    function list(){return {active,generation,profiles:[...profiles.values()].map(({id,name,revision,snapshot,delta})=>({id,name,revision,capturedAt:snapshot?.capturedAt??null,observed:snapshot?.summary.observed??null,delta:delta&&copy(delta)})),pending:pending?{generation:pending.generation,capturedAt:pending.snapshot.capturedAt,observed:pending.snapshot.summary.observed}:null};}
    function clearPending(){pending=null;}
    function stage(snapshot){
      pending=null;
      if(!active)return 'NO_PROFILE';
      if(snapshot.kind!=='af-inventory-preview'||snapshot.coverage!=='unverified'||snapshot.warnings.length!==0||snapshot.summary.observed!==snapshot.summary.mapped||snapshot.rows.some(r=>r.catalogStarter!==true))return 'REVIEW_REQUIRED';
      pending={profileId:active,generation,snapshot:copy(snapshot),baseRevision:profiles.get(active).revision};return 'APPROVAL_REQUIRED';
    }
    function compare(previous,current){
      const old=new Map((previous?.rows??[]).map(r=>[r.speciesId,r])),now=new Map(current.rows.map(r=>[r.speciesId,r]));
      let added=0,changed=0,candyIncrease=0,candyDecrease=0,passiveUnlocked=0,unknownFields=0;
      for(const r of current.rows){const p=old.get(r.speciesId);if(!p){added++;continue}if(fields.some(k=>!equal(p[k],r[k])))changed++;
        for(const k of fields)if(p[k]!==null&&r[k]===null)unknownFields++;
        if(Number.isSafeInteger(p.candy)&&Number.isSafeInteger(r.candy)){const d=r.candy-p.candy;if(d>0)candyIncrease++;if(d<0)candyDecrease++;}
        if(p.passiveUnlocked===false&&r.passiveUnlocked===true)passiveUnlocked++;
      }
      return {added,changed,notObserved:[...old.keys()].filter(id=>!now.has(id)).length,candyIncrease,candyDecrease,passiveUnlocked,unknownFields};
    }
    function approve(expectedGeneration){
      const q=pending;pending=null;
      if(!q||!active||q.generation!==generation||q.generation!==expectedGeneration||q.profileId!==active)return 'STALE_APPROVAL';
      const p=profiles.get(active);if(p.revision!==q.baseRevision)return 'CONFLICT';
      const s=q.snapshot,content=canonical(s);
      if(p.lastSeenAt&&Date.parse(s.capturedAt)<Date.parse(p.lastSeenAt))return 'STALE';
      if(p.lastSeenAt&&s.capturedAt===p.lastSeenAt&&content!==p.canonical)return 'CONFLICT';
      if(content===p.canonical){p.lastSeenAt=s.capturedAt;return 'UNCHANGED';}
      const delta=compare(p.snapshot,s);p.snapshot=s;p.lastSeenAt=s.capturedAt;p.canonical=content;p.revision++;p.delta=delta;return 'APPROVED_IN_MEMORY';
    }
    function saved(){const x=profiles.get(active)?.snapshot;return x?copy(x):null;}
    function reset(){profiles.clear();active=null;generation++;pending=null;}
    return {add,select,list,stage,approve,clearPending,saved,reset};
  }
  return {create};
});
