/* HUB v1.2.2 independent receipt freshness display helper. Not a transport or authorization mechanism. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HubAfReceiptFreshness=api;})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 // Presentation only. A fresh receipt is not proof of live connectivity or account identity.
 const MAX_AGE_MS=15*60*1000;
 function describe({receivedAt=null,capturedAt=null,now=Date.now(),staleAfterMs=MAX_AGE_MS}={}){
   if(!Number.isSafeInteger(now)||!Number.isSafeInteger(staleAfterMs)||staleAfterMs<=0)throw Error('invalid time policy');
   const time=v=>{
     if(typeof v!=='string'||! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v))return null;
     const t=Date.parse(v);return Number.isFinite(t)&&new Date(t).toISOString()===v?t:null;
   };
   const r=time(receivedAt),c=time(capturedAt);
   if(r===null)return Object.freeze({status:'NO_RECEIPT',receivedAgeMs:null,capturedAgeMs:null});
   if(r>now||c!==null&&c>now)return Object.freeze({status:'CLOCK_UNCERTAIN',receivedAgeMs:null,capturedAgeMs:null});
   const receivedAgeMs=now-r,capturedAgeMs=c===null?null:now-c;
   const status=capturedAgeMs===null?'CAPTURE_UNKNOWN':Math.max(receivedAgeMs,capturedAgeMs)>=staleAfterMs?'AGED':'RECENT_RECEIPT';
   return Object.freeze({status,receivedAgeMs,capturedAgeMs});
 }
 function formatAge(ms){
   if(!Number.isSafeInteger(ms)||ms<0)return '미확인';
   const sec=Math.floor(ms/1000);
   if(sec<60)return sec+'초 전';
   const min=Math.floor(sec/60);
   if(min<60)return min+'분 전';
   const hours=Math.floor(min/60);
   if(hours<24)return hours+'시간 '+(min%60)+'분 전';
   return Math.floor(hours/24)+'일 '+(hours%24)+'시간 전';
 }
 return Object.freeze({MAX_AGE_MS,describe,formatAge});
});
