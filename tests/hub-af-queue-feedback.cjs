'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {channel} = require('../src/hub-af-queue-feedback.js');
const id = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function setup(){
  let time = 1800000000000;
  const saved = {state:'saved',proposalId:id(1),observationId:id(2),sessionId:id(3),
    deviceId:id(4),receiverId:id(5),speciesId:1,savedAt:time,goalKeys:['passive','hidden']};
  const lease = {...saved,consent:true,sameAccount:true};
  const open = () => channel(saved,()=>({until:time+20000,...lease}),()=>time);
  const tx = open(), rx = open();
  const send = (seq=1,active=true,done=false,candy=40) => tx.encode(seq,seq*5000,active,{
    candy,need:40,complete:done,rows:[{key:'passive',done:true},{key:'hidden',done}],
    collectionRows:[{key:'egg',done:false}],name:'private',key:'private'
  });
  return {saved,lease,tx,rx,send,open,advance:n=>time+=n};
}
const edit = (raw,patch) => JSON.stringify({...JSON.parse(raw),...patch});
test('복합 목표는 사탕 충족만으로 완료되지 않으며 알기술과 개인 정보는 제외',()=>{
  const {send,rx}=setup();
  const raw=send();
  assert.doesNotMatch(raw,/private|egg|sameAccount/);
  rx.receive(raw);
  assert.match(rx.summary(),/진행 중 · 충족 조건 1\/2 · 사탕 40\/40/);
  rx.receive(send(2,false)); assert.match(rx.summary(),/일시정지/);
  rx.receive(send(3,false,true)); assert.match(rx.summary(),/예약 목표 완료/);
  assert.throws(()=>rx.receive(send(4)),/CLOSED/);
});
test('관측 누락이나 추적 전용 상태는 실패가 아님',()=>{
  const {tx,rx,send,advance}=setup();
  for(const s of [null,{trackOnly:true}])assert.equal(tx.encode(1,0,false,s),null);
  rx.receive(send());advance(300000);
  assert.equal(rx.summary(),'새 관측 대기');
  assert.throws(()=>rx.receive(send(2).replace('1800000300000','1800000000000')),/STALE/);
});
test('허용된 종료 사유만 회신하고 종료 후 갱신 차단',()=>{
  for(const why of ['JOB_REMOVED','GOALS_CHANGED','RUN_FAILED']){
    const {tx,rx,send}=setup();
    assert.throws(()=>tx.encode(1,0,false,null,'stack trace'),/FAILURE/);
    rx.receive(tx.encode(1,0,false,null,why));
    assert.match(rx.summary(),/예약 실패/);
    assert.throws(()=>rx.receive(send(2)),/CLOSED/);
  }
});
for(const key of ['proposalId','observationId','sessionId','deviceId','receiverId','speciesId']){
  test(key+' 불일치 시 같은 종 재등록 등 다른 예약으로 회신하지 않음',()=>{
    const {send,rx,lease}=setup(), raw=send();
    const other=key==='speciesId'?2:id(9);
    assert.throws(()=>rx.receive(edit(raw,{[key]:other})),/BINDING/);
    lease[key]=other;
    assert.throws(()=>rx.receive(raw),/DISCONNECTED/);
    assert.throws(()=>send(),/DISCONNECTED/);
  });
}
test('미저장·동의 철회·계정 변경·연결 만료 시 읽기와 송수신 차단',()=>{
  for(const patch of [{consent:false},{sameAccount:false},{sameAccount:null},{until:1800000000000}]){
    const {lease,rx,send,saved,open}=setup(),raw=send();
    saved.state='preview';assert.throws(open,/REGISTRATION/);
    rx.receive(raw);Object.assign(lease,patch);
    for(const fn of [rx.summary,()=>rx.receive(raw),()=>send(2)])assert.throws(fn,/DISCONNECTED/);
  }
});
test('재전송·역순·누적 시간 역행 시 기존 표시 보존',()=>{
  const {rx,send}=setup();
  const p=rx.receive(send(2));
  assert.throws(()=>{p.goals.hidden=true},TypeError);
  for(const raw of [send(1),send(2),edit(send(3),{elapsedMs:0})])assert.throws(()=>rx.receive(raw),/REPLAY/);
  assert.match(rx.summary(),/1\/2/);
});
test('필드 주입, 일부 목표만 완료, 모순된 수량, 비정상 본문 거절',()=>{
  const {rx,send}=setup();
  for(const patch of [{email:'private'},{candy:-1},{goals:{passive:true},state:'completed'},
    {goals:{hidden:null,passive:true}},{state:'completed'},{goals:{hidden:true,passive:true},state:'completed',candy:0}]){
    assert.throws(()=>rx.receive(edit(send(),patch)));
  }
  for(const raw of ['{','가'.repeat(700)])assert.throws(()=>rx.receive(raw));
  assert.equal(rx.summary(),'예약 관측 대기');
});

// Optional pinned, local AF checkout only. No userscript boot or live game.
const integratedAFHash='f7c2195a1c296d442562686e5d243704b0e119d9';
const hotfixAFHash='96c62b410855c38ac6429bb8336d23566a92813f';
const abilityFileAFHash='aaac0233cbc964787c8ed22b14f5d36bc905d5f2';
const abilityDirectAFHash='0eb1d84539d5614f2332e18f6138d369f8039beb';
const healAFHash='9ff8e3b03ae75de085f7c402b6cb9fbb79a4b9ff';
const eventAFHash='8fed4a4407cf1538e98dda36b0fbf9a2dcd5357a';
const abilityNextAFHash='038ab7042a668c25006ea6eafd904cc638bcb5b9';
const cycleProductAFHash='de5dc6575fd516c8fd386e7a1541652111adb19c';
const settingsAFHash='a469742e1484ebca97d386cb7901c4f4323e23dc';
const monitor27AFHash='7f40309ab8159d51230ece1de640df1b6ba17631';
const reconnect28AFHash='31dfbb7b148e98748f83d62e2f091d56e9d25f71';
const cycleMount29AFHash='c8c8f87ed2e1e6ec1b4ceb155fe78e07f698e353';
const cycleRearm29AFHash='0b2fbab86a7e21c8c6fbd6c713889cfe1766b8dc';
const cycleHub30AFHash='f20796c2cb081438c7606f8710e64a0a4be1f78a';
const cycleHub30StableAFHash='f5f962203d868264043a794bdede80a7cd309414';
const monitor31AFHash='c8b5023160a0ded751f5410685f68b884b23aceb';
const monitor28R1AFHash='4b0d8c5b9a93057f13c68cebcad451c596a7978e';
const trainer26AFHash='4da8abe48dc530df33ec6b24d1d9546d99ba0954';
const combined25AFHash='d18eb11cc8ee16d138ee0b5fd0aef8520fac9894';
const version25AFHash='9cee7feac754e31bfcd01bfdead65ae065e71fa1';
const memoAFHash='dd023750256a6f108ea827fd4cd602da89b13ddb';
const trainingResumeAFHash='1eee2e5f5cdc1df289dcf495b13ae36eafcc25cd';
const pairedTrustAFHash='6c9e373dd00a48c59088c5bfdfb6a6d2eecb75e1';
const browserPairAFHash='71b0697e313f18055348d09f7cf07e3570b5340f';
const googleDiagnosticAFHash='85b06eb50a56b663500aa44f0326bb21c4aaff6a';
const cycleObserverAFHash='646935a16c812b692a3e14a6d19e2b021eaad058';
const settingsTransferAFHash='453e5ac9634cafbee20546cdd2d0353dd7e62050';
const cycleSettingsAFHash='3ecd4e63f1097d3faf2201133930c611809d705e';
const abilityUiAFHash='8479175555130f651d23510ad2fe1d7d815f6df8';
const abilityFeedbackAFHash='d64bbfdf49efe321f267f4d6d2ec10420c0e87d9';
const abilityHealAFHash='0ca006fbd0f82a05397d8fcd17d009ca028b939a';
const abilityEventAFHash='5a487c98926c4c85db33ceb6445eb3daf8841000';
const nextQueueHash='75063f534b17bfcb86c317fa4be1973e2044873f';
function readAF(){
  if(!process.env.AF_FEEDBACK_SOURCE)return {};
  const bytes = require('node:fs').readFileSync(process.env.AF_FEEDBACK_SOURCE);
  const hash = require('node:crypto').createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  const localHash='381ba776a521f8efa9cb86f76cf3d5ac8ac0f041';
  assert.ok([healAFHash,eventAFHash,settingsAFHash,combined25AFHash,trainer26AFHash,monitor27AFHash,reconnect28AFHash,cycleMount29AFHash,cycleRearm29AFHash,cycleHub30AFHash,cycleHub30StableAFHash,monitor31AFHash,monitor28R1AFHash,version25AFHash,memoAFHash,trainingResumeAFHash,pairedTrustAFHash,browserPairAFHash,googleDiagnosticAFHash,cycleObserverAFHash,settingsTransferAFHash,cycleSettingsAFHash,cycleProductAFHash,abilityNextAFHash,abilityUiAFHash,abilityFeedbackAFHash,abilityHealAFHash,abilityEventAFHash,abilityDirectAFHash,abilityFileAFHash,hotfixAFHash,integratedAFHash,nextQueueHash,localHash,'6755ac644721949efe37ef320265be1c225fd4a2','b7744d2fd8e78bc75d973a113ed169df7d2bfd3b'].includes(hash));
  const source=bytes.toString();
  const block=(start,end)=>{
    const a=source.indexOf(start), b=source.indexOf(end,a);
    assert.ok(a>=0 && b>a);
    return source.slice(a,b);
  };
  if(hash===nextQueueHash||hash===integratedAFHash||hash===hotfixAFHash||hash===abilityFileAFHash||hash===abilityDirectAFHash||hash===eventAFHash||hash===healAFHash||hash===abilityEventAFHash||hash===abilityHealAFHash||hash===abilityFeedbackAFHash||hash===abilityUiAFHash||hash===abilityNextAFHash||hash===cycleProductAFHash||hash===settingsAFHash||hash===cycleSettingsAFHash||hash===settingsTransferAFHash||hash===cycleObserverAFHash||hash===googleDiagnosticAFHash||hash===browserPairAFHash||hash===combined25AFHash||hash===trainer26AFHash||hash===monitor27AFHash||hash===reconnect28AFHash||hash===cycleMount29AFHash||hash===cycleRearm29AFHash||hash===cycleHub30AFHash||hash===cycleHub30StableAFHash||hash===monitor31AFHash||hash===monitor28R1AFHash||hash===version25AFHash||hash===memoAFHash||hash===trainingResumeAFHash||hash===pairedTrustAFHash){
    return {source,block,hash,localHash,checkNextQueue:new Function('afQueue','afQueueProposalFail',
      block('  function afNextQueueCheck(', '  function afDirectCheck(')+';return afNextQueueCheck;')};
  }
  return {source,block,hash,localHash};
}
const afFixture=readAF();
if (process.env.AF_FEEDBACK_SOURCE) test('고정 AF 실제 목표 판정과 통계 관측 교차 검증',()=>{
  const {source,block,hash,localHash}=afFixture;
  const api=new Function('bit',[
    source.match(/const PASSIVE_COST=\[[^;]+;/)[0],
    block('  function afQueueCheck(', '  // Reserve up to three'),
    block('  function afQueueGoalStatus(', '  function afQueueSearch('),
    block('  function afQueueStatsKey(', '  const AF_QUEUE_STATS_KEY='),
    'return {afQueueCheck,afQueueStatsKey,afQueueStatsObserve,afQueueStatsRead};'
  ].join('\n'))(Boolean);
  const d={candyCount:40,passiveAttr:0,abilityAttr:1};
  const sc={gameData:{starterData:{1:d},dexData:{1:{caughtAttr:1}}},speciesDataRegistry:{getStarterCost:()=>1}};
  const job={speciesId:1,goals:{candy:null,passive:true,hidden:true,natures:[],costReduction:0}};
  const {tx,rx,advance,saved}=setup();
  const {sender}=require('../src/hub-af-feedback-bridge.js');
  const {proposalId,observationId,speciesId,savedAt}=saved;
  job.hubReceipt={proposalId,observationId,speciesId,savedAt};
  let t=savedAt;
  const localChannel=[healAFHash,eventAFHash,settingsAFHash,combined25AFHash,trainer26AFHash,monitor27AFHash,reconnect28AFHash,cycleMount29AFHash,cycleRearm29AFHash,cycleHub30AFHash,cycleHub30StableAFHash,monitor31AFHash,monitor28R1AFHash,version25AFHash,memoAFHash,trainingResumeAFHash,pairedTrustAFHash,browserPairAFHash,googleDiagnosticAFHash,cycleObserverAFHash,settingsTransferAFHash,cycleSettingsAFHash,cycleProductAFHash,abilityNextAFHash,abilityUiAFHash,abilityFeedbackAFHash,abilityHealAFHash,abilityEventAFHash,abilityDirectAFHash,abilityFileAFHash,hotfixAFHash,integratedAFHash,nextQueueHash,localHash].includes(hash)?new Function(
    block('  const afLocalProgressKey=', '  function afDexBridgeHubBoot(')+';return afLocalChannel;')():null;
  const localTx=localChannel?.(saved,()=>({...saved,until:t+20000,consent:true,localConfirmed:true}),()=>t);
  const data=new Map();
  const gm={get:k=>data.get(k),set:(k,v)=>data.set(k,v),remove:k=>data.delete(k)};
  const transport=sender({registration:saved,gm,now:()=>t,
    live:()=>({...saved,consent:true,sameAccount:true,until:t+20000})});
  const rows=[];
  for(let i=1;i<=3;i++){
    advance(5000);t+=5000;
    if(i===3)d.abilityAttr=5;
    const status=api.afQueueCheck(sc,job);
    api.afQueueStatsObserve(rows,[{key:api.afQueueStatsKey(job),name:'mock',active:true,
      candy:status.candy,complete:status.complete}],t);
    const r=rows[0];
    assert.equal(transport.observe(job,rows,api.afQueueStatsKey,status),true);
    const raw=[...data.values()][0];
    assert.equal(raw,tx.encode(i,r.elapsedMs,r.active,status));
    if(localTx)assert.equal(localTx.encode(i,r.elapsedMs,r.active,status),raw);
    assert.doesNotMatch(raw,/mock|starterData|trainerId/);
    const reply=rx.receive(raw);
    assert.equal(reply.state,i===3?'completed':'active');
    assert.equal(reply.elapsedMs,(i-1)*5000);
    assert.equal(reply.goals.hidden,i===3);
    assert.equal(reply.goals.passive,true);
    assert.equal(d.passiveAttr,0);
  }
  assert.equal(api.afQueueStatsRead({schema:1,rows})[0].completedAt,savedAt+15000);
});

test('직접 저장 응답을 발신 원본과 대조하고 새 계정 확인 필수',()=>{
  const {saved,lease,send}=setup(), time=saved.savedAt;
  const {fromSaved}=require('../src/hub-af-queue-feedback.js');
  const pending={...saved,until:time+300000};
  const {proposalId,observationId,speciesId,savedAt}=saved;
  const receipt={proposalId,observationId,speciesId,savedAt};
  const reply={state:'saved',id:proposalId,receiver:saved.receiverId,until:pending.until,receipt};
  const bind=x=>fromSaved(x,pending,()=>({...lease,until:time+20000}),()=>time);
  assert.equal(bind(reply).receive(send()).state,'active');
  for(const patch of [{state:'preview'},{receiver:id(10)},{id:id(11)},{until:time},
    {receipt:{...receipt,speciesId:2}},{receipt:{...receipt,savedAt:time-1}},
    {receipt:{...receipt,observationId:id(9)}},{receipt:{...receipt,email:'x'}}]){
    assert.throws(()=>bind({...reply,...patch}));
  }
  lease.sameAccount=false;assert.throws(()=>bind(reply),/DISCONNECTED/);
});
test('재연결 후 동일 관측만 복원하고 순번과 누적 시간 유지',()=>{
  const {send,rx,open,lease,advance}=setup();
  lease.localConsent=true;rx.receive(send(3));
  const raw=rx.checkpoint(), next=open();
  assert.doesNotMatch(raw,/Account|Consent|consent|until/);
  next.restore(raw);assert.match(next.summary(),/저장된 기록/);
  assert.throws(()=>next.restore(raw),/INITIALIZED/);
  assert.throws(()=>next.receive(send(3)),/REPLAY/);
  assert.throws(()=>next.receive(edit(send(4),{elapsedMs:0})),/REPLAY/);
  advance(300000);assert.equal(next.summary(),'새 관측 대기');
  next.receive(send(4));assert.match(next.summary(),/^진행 중/);
  advance(86400000);assert.throws(()=>open().restore(raw),/STALE/);
});
test('로컬 동의 철회, 다른 예약과 세션, 변조 필드 복원 거부',()=>{
  const {rx,open,send,lease}=setup();rx.receive(send());
  assert.throws(()=>rx.checkpoint(),/LOCAL_CONSENT/);
  lease.localConsent=true;const raw=rx.checkpoint(),next=open();
  for(const patch of [{observationId:id(9)},{sessionId:id(10)},{deviceId:id(11)},{consent:true}]){
    assert.throws(()=>next.restore(edit(raw,patch)));
  }
  next.restore(raw);lease.localConsent=false;
  assert.throws(()=>next.summary(),/LOCAL_CONSENT/);
  assert.throws(()=>open().restore(raw),/LOCAL_CONSENT/);
  lease.localConsent=true;lease.sameAccount=false;
  assert.throws(()=>open().restore(raw),/DISCONNECTED/);
});
test('복원한 완료와 실패는 늦은 진행 회신으로 덮어쓰지 않음',()=>{
  for(const failed of [false,true]){
    const {tx,rx,lease,send,open}=setup();lease.localConsent=true;
    rx.receive(failed?tx.encode(1,0,false,null,'RUN_FAILED'):send(1,false,true));
    const next=open();next.restore(rx.checkpoint());
    assert.match(next.summary(),/^저장된 기록 · 예약 (실패|목표 완료)/);
    assert.throws(()=>next.receive(send(2)),/CLOSED/);
  }
});

test('실제 HUB v2 후보와 교차 검사 · 목표 완료 후 별도 승인 전 제안 생성 차단',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const html=fs.readFileSync(path.join(__dirname,'../preview/v1.2/draft2.html'),'utf8');
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(m=>m[2]);
  const load=code=>{const m={exports:{}};new Function('module',code)(m);return m.exports;};
  const schema=JSON.parse(scripts[0]),catalog=JSON.parse(scripts[1]);
  const validator=load(scripts[3]),report=load(scripts[4]),farm=load(scripts.find(x=>x.includes('Planning recommendations:')));
  const local=require('../src/hub-af-local-dex.js');
  const {saved}=setup();
  saved.speciesId=4;
  // The live connection follows this new fixture registration.
  const now=saved.savedAt+1000;
  const rx=channel(saved,()=>({...saved,sameAccount:true,consent:true,until:now+15000}),()=>now-1);
  const packet=rx.encode(1,0,false,{candy:40,need:40,complete:true,rows:[{key:'passive',done:true},{key:'hidden',done:true}]});
  const dest=channel(saved,()=>({...saved,sameAccount:true,consent:true,until:now+15000}),()=>now);
  dest.receive(packet);
  const plan=require('../src/hub-af-queue-plan.js').create({
    validate:raw=>local.validate(raw,{parse:t=>validator.parse(t,schema),inspect:d=>report.inspect(d,catalog.species)}),
    recommend:farm.recommendations,catalogRevision:catalog.revision,catalog:catalog.species,now:()=>now,idFactory:()=>id(91)});
  const raw=JSON.stringify({schema:'pokerogue.af.dex',schemaVersion:1,contractRevision:'draft.2',
    snapshotId:id(90),capturedAt:new Date(now).toISOString(),source:{afVersion:'0.9.3',gameRevision:null,
      environmentId:'authorized-local',deviceId:saved.deviceId,sessionId:saved.sessionId,sequence:2},
    account:{bindingId:null,bindingGeneration:null,identityStatus:'unverified'},baseRevision:null,
    coverage:{mode:'partial',starterIds:[1],dexSpeciesIds:[1],reason:'synthetic'},
    starters:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,owned:true,candy:10,
      passive:{unlocked:false,enabled:false,requiredCandy:null},abilities:null,natures:null,eggMoves:null,
      cost:{base:3,actualClassic:3,reductionStage:0,nextReductionCandy:null,reductionCandyByStage:{first:null,second:null}},
      shiny:{owned:null,variants:null},ivs:{hp:null,atk:null,def:null,spatk:null,spdef:null,spd:null}}],
    dexSpecies:[{speciesId:1,speciesKey:'BULBASAUR',starterRootId:1,caught:true,forms:null}]});
  const candidate=dest.recommendNext({raw,plan,goal:'passive',queued:[]});
  assert.equal(candidate.speciesId,1);assert.equal(candidate.missing,25);
  const args={raw,goal:candidate.goal,speciesId:candidate.speciesId};
  assert.throws(()=>plan.build(args),/CONFIRM_REQUIRED/);
  const bridge=require('../src/hub-af-feedback-bridge.js');
  const pending={...saved,until:now+20000};
  const {proposalId,observationId,speciesId,savedAt}=saved;
  const reply={state:'saved',id:proposalId,receiver:saved.receiverId,until:pending.until,
    receipt:{proposalId,observationId,speciesId,savedAt}};
  const anchor={after:el=>{el.isConnected=true}};
  const panel=bridge.mount({pending,reply,now:()=>now,
    live:()=>({...pending,sameAccount:true,consent:true}),gm:{get:()=>packet},
    doc:{getElementById:k=>k==='queueDirectStatus'?anchor:null,
      createElement:()=>({style:{},setAttribute(){},remove(){}})},
    win:{setInterval(){},clearInterval(){},addEventListener(){},removeEventListener(){}}});
  const current={raw,plan,goal:'passive',queued:[4]};
  const row=panel.suggest(current);
  const proposal=JSON.parse(panel.buildNext(row,{confirm:true,readCurrent:()=>current}));
  assert.equal(proposal.version,2);
  assert.equal(proposal.snapshotId,candidate.snapshotId);
  assert.equal(proposal.items.length,1);
  assert.equal(proposal.items[0].speciesId,1);
  assert.equal(proposal.items[0].requiredCandy,35);
  assert.equal(proposal.identityStatus,'unverified');
  const {checkNextQueue}=afFixture;
  if(checkNextQueue){
    const queue=[{speciesId:4}];
    const verify=checkNextQueue(queue,code=>{throw Error(code)});
    const request={nextQueue:current.queued.join(',')};
    verify(request,proposal);
    queue.push({speciesId:7});
    assert.throws(()=>verify(request,proposal),/CHANGED/);
    queue.push({speciesId:1});
    assert.throws(()=>verify({nextQueue:'4,7,1'},proposal),/CHANGED/);
  }
  panel.dispose();
});

test('일반 특성 목표는 기존 HUB 회신 규격에서 숨특으로 치환하지 않고 명시 거부',()=>{
  const {tx,rx}=setup();
  const rows=[{key:'passive',done:true},{key:'hidden',done:true},{key:'ability0',done:false}];
  assert.throws(()=>tx.encode(1,0,true,{candy:40,need:40,complete:false,rows}),/GOALS/);
  assert.equal(rx.summary(),'예약 관측 대기');
});
if([integratedAFHash,hotfixAFHash,abilityFileAFHash,abilityDirectAFHash,healAFHash,eventAFHash,settingsAFHash,combined25AFHash,trainer26AFHash,monitor27AFHash,reconnect28AFHash,cycleMount29AFHash,cycleRearm29AFHash,cycleHub30AFHash,cycleHub30StableAFHash,monitor31AFHash,monitor28R1AFHash,version25AFHash,memoAFHash,trainingResumeAFHash,pairedTrustAFHash,browserPairAFHash,googleDiagnosticAFHash,cycleObserverAFHash,settingsTransferAFHash,cycleSettingsAFHash,cycleProductAFHash,abilityNextAFHash,abilityUiAFHash,abilityFeedbackAFHash,abilityHealAFHash,abilityEventAFHash].includes(afFixture.hash))test('통합 AF 일반 특성·숨특·HUB 식별자 복원 및 통계 분리',()=>{
  const {block}=afFixture;
  const api=new Function(block('  function afQueueV2Normalize(', '  function afQueueMigrate(')+block('  function afQueueStatsKey(', '  const AF_QUEUE_STATS_KEY=')+';return {normalize:afQueueV2Normalize,read:afQueueV2Read,merge:afQueueMerge,key:afQueueStatsKey};')();
  const receipt={proposalId:id(1),observationId:id(2),speciesId:142,savedAt:1800000000000};
  const job=api.normalize({target:'프테라',speciesId:142,goals:{normalMask:1,hidden:true},hubReceipt:receipt});
  assert.deepEqual(api.read({schema:2,items:[job]}),[job]);
  assert.notEqual(api.key(job),api.key({...job,goals:{...job.goals,normalMask:2}}));
  const merged=api.merge(job,api.normalize({target:'프테라',speciesId:142,goals:{normalMask:2}}));
  assert.equal(merged.goals.normalMask,3);assert.equal(merged.goals.hidden,true);assert.equal(merged.hubReceipt,undefined);
});

test('v3 예약 전용 feedback v2: 일반 1·2와 숨특은 모두 실제 관측되어야 완료',()=>{
  const {saved,lease}=setup();saved.feedbackVersion=2;saved.goalKeys=['ability0','ability1','hidden'];
  const now=saved.savedAt, live=()=>({...lease,...saved,until:now+20000});
  const tx=channel(saved,live,()=>now),rx=channel(saved,live,()=>now);
  const observe=(sequence,mask,active)=>tx.encode(sequence,sequence*1000,active,{candy:0,need:0,complete:mask===7,rows:saved.goalKeys.map((key,i)=>({key,done:!!(mask&(1<<i))}))});
  assert.equal(rx.receive(observe(1,1,true)).state,'active');assert.match(rx.summary(),/일반 1 완료.*일반 2 미해금.*숨특 미해금/);
  assert.throws(()=>rx.receive(edit(observe(2,3,false),{state:'completed'})),/STATE/);
  assert.throws(()=>rx.receive(edit(observe(2,3,false),{version:1})),/HEADER/);
  assert.throws(()=>rx.receive(edit(observe(2,3,false),{goals:{ability0:true,hidden:true}})),/GOALS/);
  assert.equal(rx.receive(observe(2,3,false)).state,'paused');assert.equal(rx.receive(observe(3,7,false)).state,'completed');
  assert.equal(rx.recommendNext({}),null);assert.throws(()=>rx.receive(observe(4,7,false)),/CLOSED/);
  assert.equal(tx.encode(4,0,false,null),null);
  assert.throws(()=>channel({...saved,feedbackVersion:1},live,()=>now),/GOALS/);
  assert.throws(()=>channel({...saved,goalKeys:['hidden']},live,()=>now),/GOALS/);
  assert.throws(()=>channel({...saved,goalKeys:['ability0','ability0']},live,()=>now),/GOALS/);
  const bad=channel(saved,live,()=>now);assert.equal(bad.receive(tx.encode(1,0,false,null,'JOB_REMOVED')).state,'failed');
});

if([abilityFeedbackAFHash,abilityUiAFHash,abilityNextAFHash,cycleProductAFHash,settingsAFHash,combined25AFHash,trainer26AFHash,monitor27AFHash,reconnect28AFHash,cycleMount29AFHash,cycleRearm29AFHash,cycleHub30AFHash,cycleHub30StableAFHash,monitor31AFHash,monitor28R1AFHash,version25AFHash,memoAFHash,trainingResumeAFHash,pairedTrustAFHash,browserPairAFHash,googleDiagnosticAFHash,cycleObserverAFHash,settingsTransferAFHash,cycleSettingsAFHash].includes(afFixture.hash))test('실제 AF v3 회신 코덱과 HUB v2 회신 양방향 호환',()=>{
  const {saved,lease}=setup();saved.feedbackVersion=2;saved.goalKeys=['ability0','ability1','hidden'];
  const now=saved.savedAt,live=()=>({...lease,...saved,until:now+20000,localConfirmed:true});
  const local=new Function(afFixture.block('  const afLocalProgressKey=', '  function afDexBridgeHubBoot(')+';return afLocalChannel;')();
  const af=local(saved,live,()=>now),hub=channel(saved,live,()=>now);
  for(const [i,mask] of [0,1,3,7].entries()){
    const status={candy:0,need:0,complete:mask===7,rows:saved.goalKeys.map((key,j)=>({key,done:!!(mask&(1<<j))}))};
    const raw=af.encode(i+1,i*1000,false,status);
    assert.equal(raw,hub.encode(i+1,i*1000,false,status));
    assert.equal(hub.receive(raw).state,mask===7?'completed':'paused');
    assert.equal(af.receive(raw).state,mask===7?'completed':'paused');
  }
  assert.match(af.summary(),/일반 1 완료.*일반 2 완료.*숨특 완료/);
});
