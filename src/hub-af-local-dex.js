/* Explicit single-slot draft.2 local archive; no network, no automatic persistence. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfLocalDex=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const KEY='pokerogue.challenge.hub.draft2.local.v1',FORMAT='pokerogue.hub.local-dex',VERSION=1,MAX_PAYLOAD=2*1024*1024,MAX_RECORD=5*1024*1024;
 const exact=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.prototype.hasOwnProperty.call(x,v));
 const within=(s,max)=>{if(typeof s!=='string'||s.length>max)return false;let n=0;for(const c of s){const v=c.codePointAt(0);n+=v<128?1:v<2048?2:v<65536?3:4;if(n>max)return false}return true};
 const time=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x))return null;const t=Date.parse(x);return Number.isFinite(t)&&new Date(t).toISOString()===x?t:null};
 const allowed=url=>typeof url==='string'&&/^https:\/\/kssim93\.github\.io\/pokerogue-challenge-hub\/preview\/v1\.2\/draft2\.html(?:[?#][^\r\n]*)?$/.test(url);
 const error=code=>Object.assign(new Error(code),{code});
 function validate(payload,{parse,inspect}){
     if(!within(payload,MAX_PAYLOAD))throw error('PAYLOAD_SIZE');
     let p,r;try{p=parse(payload);r=inspect(p)}catch{throw error('INVALID_SNAPSHOT')}
     if(p.schema!=='pokerogue.af.dex'||p.schemaVersion!==1||p.contractRevision!=='draft.2'||p.account?.identityStatus!=='unverified'||p.account.bindingId!==null||p.account.bindingGeneration!==null||p.baseRevision!==null||p.coverage?.mode!=='partial'||!['authorized-local','pokerogue-web'].includes(p.source?.environmentId)||!p.starters?.length||!p.dexSpecies?.length||time(p.capturedAt)===null)throw error('UNSUPPORTED_SNAPSHOT');
     if(!Array.isArray(r?.warnings)||!r.starterStats||!r.dexStats||r.starterStats.mapped!==r.starterStats.observed||r.dexStats.mapped!==r.dexStats.observed||r.warnings.some(w=>!(w.scope==='snapshot'&&w.speciesId===null&&w.code==='GAME_REVISION_UNKNOWN'&&p.source.gameRevision===null)))throw error('CATALOG_WARNING');
     return {snapshot:p,report:r};
   }
 function create({store,parse,inspect,catalogRevision,now=()=>Date.now()}){
   if(typeof store?.getItem!=='function'||typeof store?.setItem!=='function'||typeof store?.removeItem!=='function'||typeof parse!=='function'||typeof inspect!=='function'||!/^[0-9a-f]{40}$/.test(catalogRevision))throw error('UNAVAILABLE');
   function observe(){try{const x=store.getItem(KEY);if(x!==null&&typeof x!=='string')throw Error('type');return x}catch{throw error('READ_FAILED')}}
   const validatePayload=payload=>validate(payload,{parse,inspect});
   function read(raw){
     if(raw===null)return null;
     if(!within(raw,MAX_RECORD))throw error('RECORD_SIZE');
     let record;try{record=JSON.parse(raw)}catch{throw error('INVALID_RECORD')}
     if(!exact(record,['format','version','catalogRevision','savedAt','origin','payload'])||record.format!==FORMAT||record.version!==VERSION||!['file','af'].includes(record.origin)||time(record.savedAt)===null)throw error('INVALID_RECORD');
     if(record.catalogRevision!==catalogRevision)throw error('CATALOG_REVISION');
     const v=validatePayload(record.payload);
     if(time(v.snapshot.capturedAt)>time(record.savedAt)+300000)throw error('CLOCK_UNCERTAIN');
     return {record,...v};
   }
   function assertUnchanged(expected){if(expected!==null&&typeof expected!=='string')throw error('EXPECTED_REQUIRED');if(observe()!==expected)throw error('STORAGE_CHANGED')}
   function save({payload,origin,expected,replace=false}={}){
     assertUnchanged(expected);
     if(expected!==null&&!replace)throw error('REPLACE_REQUIRED');
     if(!['file','af'].includes(origin))throw error('INVALID_ORIGIN');
     const v=validatePayload(payload),t=now();
     if(!Number.isSafeInteger(t)||t<0||t>8640000000000000||time(v.snapshot.capturedAt)>t+300000)throw error('CLOCK_UNCERTAIN');
     const savedAt=new Date(t).toISOString();if(time(savedAt)===null)throw error('CLOCK_UNCERTAIN');
     const record={format:FORMAT,version:VERSION,catalogRevision,savedAt,origin,payload};
     const raw=JSON.stringify(record);if(!within(raw,MAX_RECORD))throw error('RECORD_SIZE');
     assertUnchanged(expected);
     try{store.setItem(KEY,raw)}catch{throw error('WRITE_FAILED')}
     if(observe()!==raw)throw error('WRITE_UNCONFIRMED');
     return {raw,record,...v};
   }
   function remove(expected){
     assertUnchanged(expected);if(expected===null)return false;
     try{store.removeItem(KEY)}catch{throw error('DELETE_FAILED')}
     if(observe()!==null)throw error('DELETE_UNCONFIRMED');return true;
   }
   return Object.freeze({observe,validate:validatePayload,read,save,remove});
 }
 return Object.freeze({KEY,FORMAT,VERSION,MAX_PAYLOAD,MAX_RECORD,allowed,validate,create});
});
