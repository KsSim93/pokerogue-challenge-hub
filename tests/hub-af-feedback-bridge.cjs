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

function restart() {
  const f=fixture();
  f.lease.localConsent=true;
  f.mount();
  f.tx.publish(f.job,f.stats,f.status);
  f.tick();f.events.get('pagehide')();
  f.tick(360000);
  const registration={...f.args.registration,
    sessionId:'00000000-0000-4000-8000-000000000071',
    receiverId:'00000000-0000-4000-8000-000000000072'};
  Object.assign(f.lease,registration,{confirmedAt:f.args.now(),confirmedObservationId:registration.observationId});
  return {...f,args:{...f.args,registration}};
}
test('제안 만료 후 새 세션에서 재확인하면 이전 기록과 새 회신의 순번을 분리',()=>{
  const f=restart();
  assert.throws(()=>bridge.mount(f.args),/ACK/);
  bridge.reconnect(f.args);
  assert.match(f.text(),/^이전 연결 기록 · .*새 관측 대기/);
  const tx=bridge.sender(f.args);
  tx.publish(f.job,{...f.stats,active:false},f.status);f.tick();
  assert.match(f.text(),/^일시정지/);
  assert.equal(f.cache.size,1);
});
test('재확인 누락·만료·다른 관측·계정 불일치로 재연결 거부',()=>{
  for(const change of [{confirmedAt:null},{confirmedAt:0},{confirmedObservationId:'other'},{sameAccount:false}]){
    const f=restart();Object.assign(f.lease,change);
    assert.throws(()=>bridge.reconnect(f.args),/CONFIRM|DISCONNECTED/);
    assert.equal(f.timers.size,0);assert.equal(f.text(),undefined);
  }
});
test('로컬 동의 철회 후 이전 기록을 비우고 새 회신만 허용',()=>{
  const f=restart();bridge.reconnect(f.args);f.lease.localConsent=false;f.tick();
  assert.equal(f.text(),'예약 관측 대기');assert.equal(f.cache.size,0);
});
test('타 기기·다른 예약·만료된 기록은 과거 화면에도 표시 금지',()=>{
  for(const patch of [{deviceId:'unknown'},{proposalId:'other'},{speciesId:2},{at:0}]){
    const f=restart(),[key,raw]=[...f.cache][0];
    f.cache.set(key,JSON.stringify({...JSON.parse(raw),...patch}));
    bridge.reconnect(f.args);
    assert.equal(f.text(),'예약 관측 대기');assert.equal(f.cache.size,0);
  }
});

function candidates(f) {
  const {sessionId,deviceId}=f.lease;
  const dex={schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',
    snapshotId:'00000000-0000-4000-8000-000000000009',source:{sessionId,deviceId},
    capturedAt:new Date(f.args.now()).toISOString()};
  const plan={candidates:()=>[1,4,7,25].map(speciesId=>({goal:'passive',speciesId,name:'후보'+speciesId,missing:10}))};
  return {raw:JSON.stringify(dex),plan,goal:'passive',queued:[4]};
}
test('완료 후 최신 도감 후보 중 방금 완료·기존 예약 제외, 자동 등록 없음',()=>{
  const f=fixture(),panel=f.mount();
  assert.equal(panel.suggest(candidates(f)),null);
  f.status.complete=true;f.status.rows[1].done=true;
  const old=candidates(f);f.tx.publish(f.job,f.stats,f.status);f.tick();
  assert.throws(()=>panel.suggest(old),/STALE/);
  const next=candidates(f);
  assert.equal(panel.suggest(next).speciesId,7);
  f.tick();assert.match(f.text(),/후보7 #7 · 패시브 · 사탕 10개 부족/);
  assert.equal(f.data.size,1);
  f.tick(300000);assert.doesNotMatch(f.text(),/다음 후보/);
});
test('다른 기기, 불명확한 목록, 저장본 완료는 추천에서 제외',()=>{
  const f=fixture();f.lease.localConsent=true;const panel=f.mount();
  f.status.complete=true;f.status.rows[1].done=true;f.tx.publish(f.job,f.stats,f.status);f.tick();
  const opt=candidates(f);
  assert.throws(()=>panel.suggest({...opt,queued:[null]}),/QUEUE/);
  assert.throws(()=>panel.suggest({...opt,raw:opt.raw.replace(f.lease.deviceId,'other')}),/BINDING/);
  assert.equal(panel.suggest({...opt,queued:[4,7,25]}),null);
  f.events.get('pagehide')();
  assert.equal(f.mount().suggest(opt),null);
});

function completedPanel(){
  const f=fixture(),panel=f.mount();
  f.status.complete=true;f.status.rows[1].done=true;f.tx.publish(f.job,f.stats,f.status);f.tick();
  const current=candidates(f),calls=[];
  current.plan.build=args=>{calls.push(args);return 'proposal'};
  const row=panel.suggest(current);
  const approve={confirm:true,readCurrent:()=>current};
  return {f,panel,current,calls,row,approve};
}
test('표시한 후보 확인 1회만 허용하고 전송과 AF 저장은 하지 않음',()=>{
  const {f,panel,current,calls,row,approve}=completedPanel();
  assert.throws(()=>panel.buildNext(row),/CONFIRM_REQUIRED/);
  assert.throws(()=>panel.buildNext({...row},approve),/NO_SUGGESTION/);
  assert.equal(panel.buildNext(row,approve),'proposal');
  assert.deepEqual(calls,[{raw:current.raw,goal:'passive',speciesId:7,confirm:true}]);
  assert.throws(()=>panel.buildNext(row,approve),/NO_SUGGESTION/);
  assert.doesNotMatch(f.text(),/다음 후보/);
  assert.equal(f.data.size,1);
});
test('확인 직전 예약·도감·목표·최상위 후보 변경 시 기존 확인 폐기',()=>{
  for(const change of [o=>o.queued.push(7),o=>o.queued.push(25),o=>o.raw+=' ',
    o=>o.goal='hidden',o=>o.plan.candidates=()=>[]]){
    const {panel,current,calls,row,approve}=completedPanel();
    change(current);
    assert.throws(()=>panel.buildNext(row,approve),/CHANGED/);
    assert.throws(()=>panel.buildNext(row,approve),/NO_SUGGESTION/);
    assert.equal(calls.length,0);
  }
});
test('계정 변경·동의 철회·시간 경과·페이지 종료·후보 교체 후 이전 확인 거부',()=>{
  for(const change of [x=>x.f.lease.sameAccount=false,x=>x.f.lease.consent=false,
    x=>x.f.tick(300000),x=>x.panel.dispose(),x=>x.panel.suggest(x.current)]){
    const x=completedPanel();
    change(x);
    assert.throws(()=>x.panel.buildNext(x.row,x.approve),/DISCONNECTED|NO_SUGGESTION/);
    assert.equal(x.calls.length,0);
  }
});

function reconnectControl(f,readConfirmed){
  const {doc,win}=f.args,find=doc.getElementById,make=doc.createElement;
  let click,button;
  const anchor=find('queueDirectStatus'),after=anchor.after;
  anchor.after=el=>{if(el.id==='afQueueReconnect'){button=el;el.isConnected=true;}else after(el);};
  doc.getElementById=id=>id==='afQueueReconnect'?button:find(id);
  doc.createElement=name=>name==='button'?{style:{},addEventListener:(_,fn)=>click=fn,
    removeEventListener(){},remove(){this.isConnected=false;button=null;}}:make();
  const offer=bridge.offerReconnect({...f.args,readConfirmed});
  return {offer,press:(isTrusted=true)=>click({isTrusted}),button:()=>button};
}
test('다시 확인 · 이전 승인과 합성 클릭 거부, 재확인 후 새 회신만 표시',async()=>{
  const f=restart();f.tick(20);
  let count=0;
  const c=reconnectControl(f,()=>{count++;return f.args});
  await c.press(false);assert.equal(count,0);
  await c.press();assert.equal(c.button().disabled,false);assert.equal(f.timers.size,0);
  f.lease.confirmedAt=f.args.now();
  await c.press();assert.match(f.text(),/이전 연결 기록/);
  assert.equal(c.button(),null);
  f.lease.confirmedObservationId=null;f.tick();
  assert.equal(f.text(),undefined);assert.equal(f.timers.size,0);
});
test('연결 확인 중 중복 입력 및 화면 종료 후 늦은 응답 무시',async()=>{
  const f=restart();let count=0,resolve;
  const c=reconnectControl(f,()=>new Promise(done=>{count++;resolve=done}));
  const pending=c.press();await c.press();assert.equal(count,1);
  f.events.get('pagehide')();resolve(f.args);await pending;
  assert.equal(c.button(),null);assert.equal(f.timers.size,0);assert.equal(c.offer.panel,null);
});
