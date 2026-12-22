'use strict';
// Browser-local backup only. No account, network, AF execution or Firebase access.
(function(root,factory){
  const api=factory(typeof module==='object'&&module.exports?require('./hub-af-settings-profile.js'):root.HubAFSettingsProfile);
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAFSettingsLocal=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(codec){
  const KEY='hub.af.settings.local.v1',LIMIT=5,MAX=65536;
  const fail=code=>{throw Object.assign(new Error(code),{code});};
  const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
  function decode(raw){
    if(raw===null)return {schema:1,revision:0,entries:[]};
    if(typeof raw!=='string'||raw.length>MAX)fail('INVALID_BACKUP');
    let b;try{b=JSON.parse(raw);}catch{fail('INVALID_BACKUP');}
    if(!exact(b,['schema','revision','entries'])||b.schema!==1||!Number.isSafeInteger(b.revision)||b.revision<1||!Array.isArray(b.entries)||!b.entries.length||b.entries.length>LIMIT||b.revision<b.entries.length)fail('INVALID_BACKUP');
    const entries=b.entries.map((e,i)=>{
      if(!exact(e,['revision','profile'])||e.revision!==b.revision-b.entries.length+1+i)fail('INVALID_BACKUP');
      return {revision:e.revision,profile:codec.parse(JSON.stringify(e.profile))};
    });
    return {schema:1,revision:b.revision,entries};
  }
  function create(store){
    if(typeof store?.getItem!=='function'||typeof store?.setItem!=='function')fail('STORAGE_UNAVAILABLE');
    function snapshot(){const token=store.getItem(KEY);return {state:decode(token),token};}
    function read(){return snapshot().state;}
    function plan(b,raw){const last=b.entries.at(-1)??null;return codec.planBackup(last?{schema:1,revision:last.revision,profile:last.profile}:null,b.revision,raw);}
    function inspect(raw){const {state:b,token}=snapshot(),p=plan(b,raw);return {revision:b.revision,token,changes:p.changes,changed:p.changed};}
    // Caller must serialize all mutations (Web Locks) across tabs. Never grant
    // write permission based on a device-local sourceRevision or exportedAt.
    function save(raw,expectedRevision,expectedToken,confirm){
      if(confirm!==true)fail('CONSENT_REQUIRED');
      const before=store.getItem(KEY),b=decode(before);
      if(b.revision!==expectedRevision||before!==expectedToken)fail('CONFLICT');
      const p=plan(b,raw);
      if(!p.changed)return {changed:false,revision:b.revision};
      const next={schema:1,revision:p.next.revision,entries:[...b.entries,{revision:p.next.revision,profile:p.next.profile}].slice(-LIMIT)};
      const encoded=JSON.stringify(next);decode(encoded);
      if(store.getItem(KEY)!==before)fail('CONFLICT');
      store.setItem(KEY,encoded);
      if(store.getItem(KEY)!==encoded)fail('WRITE_UNCERTAIN');
      return {changed:true,revision:next.revision};
    }
    function exportRevision(revision){const e=read().entries.find(e=>e.revision===revision);if(!e)fail('NOT_FOUND');return JSON.stringify(e.profile,null,2);}
    function clear(expectedRevision,expectedToken,confirm){
      if(confirm!==true)fail('CONSENT_REQUIRED');
      const before=store.getItem(KEY),b=decode(before);
      if(b.revision!==expectedRevision||before!==expectedToken||store.getItem(KEY)!==before)fail('CONFLICT');
      if(typeof store.removeItem!=='function')fail('STORAGE_UNAVAILABLE');
      store.removeItem(KEY);if(store.getItem(KEY)!==null)fail('WRITE_UNCERTAIN');
    }
    return Object.freeze({read,snapshot,inspect,save,exportRevision,clear});
  }
  return Object.freeze({KEY,LIMIT,MAX,decode,create});
});
