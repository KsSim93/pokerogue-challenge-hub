'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const bridge=require('../src/hub-af-feedback-bridge.js');

function fixture(){
  let time=1800000000000;
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const receipt={proposalId:id(1),observationId:id(2),speciesId:1,savedAt:time};
  const reply={state:'saved',receipt,receiver:id(3),id:id(1),until:time+300000};
  const pending={proposalId:id(1),speciesId:1,deviceId:id(4),sessionId:id(5),receiverId:id(3),goalKeys:['passive','hidden'],until:reply.until};
  const registration={...pending,...receipt,state:'saved'};
  const lease={...registration,consent:true,sameAccount:true,localConsent:false};
  const data=new Map(),cache=new Map(),timers=new Set(),events=new Map();
  const gm={get:k=>data.get(k)??null,set:(k,v)=>data.set(k,v),remove:k=>data.delete(k)};
  const storage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  const win={setInterval:f=>{timers.add(f);return f},clearInterval:f=>timers.delete(f),
    addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k)};
  let node;
  const anchor={after:el=>{node=el;el.isConnected=true}};
  const doc={getElementById:k=>k==='queueDirectStatus'?anchor:node,
    createElement:()=>({style:{},setAttribute(){},remove(){this.isConnected=false;node=null}})};
  const args={reply,pending,registration,live:()=>({...lease,until:time+20000}),gm,storage,doc,win,now:()=>time};
  const tx=bridge.sender(args);
  const job={speciesId:1,hubReceipt:receipt},stats={observationId:id(2),elapsedMs:5000,active:true};
  const status={need:35,candy:35,complete:false,rows:[{key:'passive',done:true},{key:'hidden',done:false}]};
  const mount=()=>bridge.mount(args);
  return {args,tx,job,stats,status,mount,lease,gm,data,storage,cache,timers,events,
    text:()=>node?.textContent,tick:(ms=5000)=>{time+=ms;for(const f of timers)f()}};
}
test('예약 대기 → 진행 → 일시정지 → 완료, 종료 후 발신 금지',()=>{
  const {mount,tx,job,stats,status,text,tick,data}=fixture();
  mount();assert.match(text(),/관측 대기/);
  assert.equal(tx.publish(job,null,null),false);
  tx.publish(job,stats,status);tick();assert.match(text(),/진행 중 · 충족 조건 1\/2/);
  stats.active=false;tx.publish(job,stats,status);tick();assert.match(text(),/일시정지/);
  status.complete=true;status.rows[1].done=true;tx.publish(job,stats,status);tick();
  assert.match(text(),/예약 목표 완료/);assert.equal(tx.publish(job,stats,status),false);
  assert.equal(data.size,1);tx.dispose();assert.equal(data.size,0);
});
test('명시적 실패와 일시적 관측 누락 구분',()=>{
  const {mount,tx,job,text,tick}=fixture();
  mount();tx.publish(job,null,null,'RUN_FAILED');tick();assert.match(text(),/예약 실패 · 런 실패/);
});
test('저장 기본 꺼짐, 승인 후 화면 복원, 철회 시 기록과 화면 정리',()=>{
  const {mount,tx,job,stats,status,cache,lease,tick,events,text,timers}=fixture();
  mount();tx.publish(job,stats,status);tick();assert.equal(cache.size,0);
  lease.localConsent=true;tx.publish(job,stats,status);tick();assert.equal(cache.size,1);
  events.get('pagehide')();assert.equal(timers.size,0);assert.equal(events.size,0);
  mount();assert.match(text(),/저장된 기록/);
  lease.localConsent=false;tick();assert.equal(cache.size,0);assert.equal(text(),undefined);
});
test('수신 중 계정 변경, 연결 해제, 다른 기기에서 화면과 타이머 정리',()=>{
  for(const patch of [{sameAccount:false},{consent:false},{deviceId:'other'}]){
    const {mount,tx,job,stats,status,timers,events,text,lease,tick}=fixture();
    mount();tx.publish(job,stats,status);tick();Object.assign(lease,patch);tick();
    assert.equal(text(),undefined);assert.equal(timers.size+events.size,0);
    assert.throws(()=>tx.publish(job,stats,status),/DISCONNECTED/);
  }
});
test('같은 종의 다른 예약이나 다른 통계 행을 보내지 않음',()=>{
  for(const wrongJob of [true,false]){
    const {tx,job,stats,status,data}=fixture();
    if(wrongJob) job.hubReceipt={...job.hubReceipt,observationId:'other'};
    else stats.observationId='other';
    assert.throws(()=>tx.publish(job,stats,status),/JOB|STATS/);assert.equal(data.size,0);
  }
});
test('저장 용량 오류에도 표시 유지, 오래된 기록은 진행 중으로 표시하지 않음',()=>{
  const {mount,tx,job,stats,status,storage,lease,text,tick}=fixture();
  storage.setItem=()=>{throw Error('quota')};lease.localConsent=true;
  mount();tx.publish(job,stats,status);tick();assert.match(text(),/진행 중/);
  tick(300000);assert.equal(text(),'새 관측 대기');
});
test('중복 패널 방지, 잘못된 본문은 화면에 노출하지 않음',()=>{
  const {mount,tx,job,stats,status,data,tick,text,timers}=fixture();
  mount();assert.throws(mount,/PANEL/);assert.equal(timers.size,1);
  tx.publish(job,stats,status);
  data.set([...data.keys()][0],'<script>');tick();assert.equal(text(),undefined);assert.equal(timers.size,0);
});
test('기존 AF 관측을 재발송해 최신 진행으로 보이게 하지 않음',()=>{
  const {tx,job,status,tick,data}=fixture();
  const t=job.hubReceipt.savedAt;
  const row={key:'key',startedAt:t,lastAt:t,active:true,candy:35,completedAt:null,elapsedMs:0};
  const send=()=>tx.observe(job,[row],()=>row.key,status);
  assert.equal(send(),true);
  assert.equal(send(),false);
  tick(30000);row.lastAt+=5000;
  assert.equal(send(),false);assert.equal(JSON.parse([...data.values()][0]).sequence,1);
});
