/* Fixed-revision planning aid, not runtime challenge validation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfChallenge=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const types=['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel','fairy'];
  function validate(catalog,base){
    if(catalog.revision!==base.revision||Object.keys(catalog.species).length!==Object.keys(base.species).length)throw Error('type catalog revision');
    const validTypes=ts=>Array.isArray(ts)&&ts.length>=1&&ts.length<=2&&ts.every(t=>types.includes(t));
    for(const [id,r] of Object.entries(catalog.species)){
      if(!base.species[id]||!base.species[r.root]||!Number.isInteger(r.generation)||r.generation<1||r.generation>9||!validTypes(r.types)||!Array.isArray(r.forms)||!r.forms.every((f,i)=>f.i===i&&validTypes(f.types)&&typeof f.selectable==='boolean')||!Array.isArray(r.evolutions)||!r.evolutions.every(e=>base.species[e]))throw Error('type catalog row '+id);
    }
    return catalog.species;
  }
  function classification(db,id,type){
    const r=db[id];if(!r)return {kind:'unknown',matches:[]};
    if(!type)return {kind:'all',matches:[]};
    const gen=/^gen:([1-9])$/.exec(type);
    if(gen){
      const generation=Number(gen[1]),visited=new Set([id]),todo=[...r.evolutions],matches=[],other=[];
      while(todo.length){
        const n=todo.pop();if(visited.has(n))continue;visited.add(n);
        const x=db[n];if(!x)continue;
        (x.generation===generation?matches:other).push(n);
        todo.push(...x.evolutions);
      }
      const evolutionReview=other.sort((a,b)=>a-b);
      if(r.generation===generation)return {kind:'direct',matches:[id],evolutionReview};
      if(matches.length)return {kind:'evolution',matches:matches.sort((a,b)=>a-b),evolutionReview};
      return {kind:'none',matches:[]};
    }
    if(!types.includes(type))return {kind:'unknown',matches:[]};
    const base=x=>(x.forms[0]?.types??x.types).includes(type);
    if(base(r))return {kind:'direct',matches:[id],formReview:r.forms.length>0};
    // Form-only candidates need explicit game confirmation; do not treat Mega/Gmax or alternate forms as an initial anchor.
    const formMatches=r.forms.filter(f=>f.types.includes(type));
    const visited=new Set([id]),todo=[...r.evolutions],evo=[],formEvo=[];
    while(todo.length){const n=todo.pop();if(visited.has(n))continue;visited.add(n);const x=db[n];if(!x)continue;if(base(x))evo.push(n);else if(x.forms.some(f=>f.types.includes(type)))formEvo.push(n);todo.push(...x.evolutions)}
    if(evo.length)return {kind:'evolution',matches:evo.sort((a,b)=>a-b),formReview:r.forms.length>0};
    if(formMatches.length||formEvo.length)return {kind:'form',matches:[...(formMatches.length?[id]:[]),...formEvo.sort((a,b)=>a-b)]};
    return {kind:'none',matches:[]};
  }
  function exclusions(db,base,text){
    const tokens=[...new Set(String(text).split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean))],roots=new Set(),matched=[],unresolved=[];
    for(const token of tokens){
      const q=token.normalize('NFKC').toLowerCase(),numeric=/^#?\d+$/.test(q),hits=Object.entries(base).filter(([id,r])=>numeric?Number(id)===Number(q.replace(/^#/,'')):[r.name,r.key].some(v=>String(v).normalize('NFKC').toLowerCase()===q));
      if(hits.length!==1||!db[hits[0][0]]){unresolved.push(token);continue}
      const [id,r]=hits[0];roots.add(db[id].root);matched.push({id:Number(id),name:r.name,root:db[id].root});
    }
    return {roots,matched,unresolved};
  }
  function check(db,ids,type,excludedRoots=new Set()){
    const members=ids.map(id=>({id,...classification(db,id,type),excluded:excludedRoots.has(db[id]?.root)}));
    const direct=members.filter(x=>x.kind==='direct'&&!x.excluded).length;
    const issues=[];
    if(members.some(x=>x.excluded))issues.push('USED_FAMILY');
    if(type&&members.some(x=>!['direct','evolution'].includes(x.kind)))issues.push('TYPE_REVIEW');
    if(type&&ids.length&&!direct)issues.push('NEED_DIRECT');
    return {members,direct,issues};
  }
  function canAdd(db,ids,id,type,excludedRoots=new Set()){
    if(excludedRoots.has(db[id]?.root))return 'USED_FAMILY';
    if(!type)return null;
    const c=classification(db,id,type);
    if(c.kind==='form')return 'FORM_REVIEW';
    if(c.kind==='none'||c.kind==='unknown')return 'TYPE_REVIEW';
    // Allow direct additions to repair an existing plan, but require an initial matching starter before conditional candidates.
    if(c.kind==='evolution'&&!check(db,ids,type,excludedRoots).direct)return 'NEED_DIRECT';
    return null;
  }
  return {types,validate,classification,exclusions,check,canAdd};
});
