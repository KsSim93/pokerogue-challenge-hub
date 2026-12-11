/* Explicit read-only import of completed HUB record party text. No account inference. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfRecords=Object.freeze(api)})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const KEY='pokerogue-hub-records-v1';
  const types='normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ');
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
  function parse(raw,db,catalog,exclusions){
    if(typeof raw!=='string'||raw.length>2097152)throw Error('기록 파일 크기/형식 오류');
    const r=JSON.parse(raw);
    if(!plain(r)||!plain(r.challenges)||!plain(r.gens)||!Array.isArray(r.owned)||!Array.isArray(r.team))throw Error('HUB 개인 기록 형식 불일치');
    const entries=[],roots=new Set(),unresolved=[];
    for(const [kind,dict,keys] of [['type',r.challenges,types],['gen',r.gens,['1','2','3','4','5','6','7','8','9']]]){
      for(const key of keys){
        if(!own(dict,key))continue;
        const x=dict[key];if(!plain(x))throw Error('챌린지 기록 형식 오류');
        if(x.done!==true)continue;
        if(x.party!==undefined&&typeof x.party!=='string'||(x.party?.length??0)>10000)throw Error('클리어 파티 형식 오류');
        const tokens=(x.party??'').split(/[,;\n/·、]+/).map(t=>t.trim()).filter(Boolean);
        const result=exclusions(db,catalog,tokens.join('\n'));
        for(const root of result.roots)roots.add(root);
        for(const t of result.unresolved)unresolved.push({kind,key,token:t});
        entries.push({kind,key,matched:result.matched,unresolved:result.unresolved,empty:tokens.length===0});
      }
    }
    return {entries,roots,unresolved,empty:entries.filter(e=>e.empty).length};
  }
  return {KEY,parse};
});
