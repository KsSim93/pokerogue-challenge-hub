/* PokéRogue HUB v1.1 — private record sync */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const CFG='pokerogue-hub-firebase-config-v1';
  const BASE='pokerogue-hub-sync-base-v1:';
  const URL='https://www.gstatic.com/firebasejs/11.10.0/';
  const state={sdk:null,auth:null,db:null,user:null,epoch:0,busy:false,again:false,conflict:null,timer:null,config:null};
  // Deployment gate: enable only after rules/emulator, security and browser verification.
  const CLOUD_DEX_ENABLED=false;
  let cloudUI=null,cloudBlocked=false;
  const CLOUD_SETTINGS_ENABLED=false; // separate release gate; never enables AF execution
  let settingsUI=null,monitorUI=null,monitorPublisherUI=null;
  const CLOUD_MONITOR_ENABLED=true; // approved 2026-12-15: monitor only
  const monitorSession=()=>CLOUD_MONITOR_ENABLED&&!cloudBlocked&&state.user&&state.auth?.currentUser?.uid===state.user.uid&&state.config?.projectId==='pokerogue-challenge-hub'?{uid:state.user.uid,epoch:state.epoch,projectId:state.config.projectId}:null;
  function initMonitorPublisherUI(){try{monitorPublisherUI=window.HubAfMonitorPublisher.mount({doc:document,win:window,api:window.HubAfMonitor,enabled:CLOUD_MONITOR_ENABLED,session:monitorSession,createPublisher:consent=>window.HubAfMonitor.create({db:state.db,auth:state.auth,sdk:state.sdk.f,role:"publisher",enabled:CLOUD_MONITOR_ENABLED,consent})});}catch{const e=$("afMonitorPublishStatus");if(e)e.textContent="원격 송신 준비 실패 · 연결 비활성";}}
  function initMonitorUI(){try{monitorUI=window.HubAfMonitorUI.mount({doc:document,win:window,api:window.HubAfMonitor,enabled:CLOUD_MONITOR_ENABLED,session:monitorSession,createReader:consent=>window.HubAfMonitor.create({db:state.db,auth:state.auth,sdk:state.sdk.f,role:"reader",enabled:CLOUD_MONITOR_ENABLED,consent})});}catch{const e=$("afMonitorStatus");if(e)e.textContent="원격 조회 준비 실패 · 연결 비활성";}}
  const settingsSession=()=>CLOUD_SETTINGS_ENABLED&&!cloudBlocked&&state.user&&state.auth?.currentUser?.uid===state.user.uid&&state.config?.projectId==='pokerogue-challenge-hub'?{uid:state.user.uid,epoch:state.epoch,projectId:state.config.projectId}:null;
  function initSettingsUI(){try{settingsUI=window.HubAfSettingsUI.mount({doc:document,win:window,api:window.HubAfSettingsCloud,localApi:window.HubAFSettingsLocal,profileApi:window.HubAFSettingsProfile,enabled:CLOUD_SETTINGS_ENABLED,session:settingsSession,createController:()=>{if(!settingsSession())throw Error('AUTH');return window.HubAfSettingsCloud.create({db:state.db,auth:state.auth,sdk:state.sdk.f,session:settingsSession});},download:(raw,name)=>{const u=window.URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>window.URL.revokeObjectURL(u),1000);}});}catch{}}
  const cloudSession=()=>{
    if(!CLOUD_DEX_ENABLED||cloudBlocked||!state.user||!state.auth||state.auth.currentUser?.uid!==state.user.uid||!state.config)return null;
    return {uid:state.user.uid,email:state.user.email,projectId:state.config.projectId,epoch:state.epoch};
  };
  function cloudReset(message){try{cloudUI?.reset(message)}catch{}try{settingsUI?.reset(message)}catch{}try{monitorUI?.reset(message)}catch{}try{monitorPublisherUI?.reset(message)}catch{}}
  function initCloudUI(){
    try{
      cloudUI=window.HubAfCloudDexUI.mount({document,window,enabled:CLOUD_DEX_ENABLED,session:cloudSession,
        createController:()=>{
          if(!cloudSession())throw Object.assign(Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED'});
          const v=window.HubAfCloudValidation.create(window.HubAfLocalDex);
          const transport=window.HubAfFirestoreDex.create({db:state.db,sdk:state.sdk.f,session:cloudSession});
          return window.HubAfCloudDex.create({session:cloudSession,transport,validate:v.validate,catalogRevision:v.catalogRevision,idFactory:()=>crypto.randomUUID()});
        },
        download:(raw,filename)=>{
          let url=null,a=null;
          try{url=window.URL.createObjectURL(new Blob([raw],{type:'application/json'}));a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();}
          finally{try{a?.remove()}finally{if(url)setTimeout(()=>window.URL.revokeObjectURL(url),1000)}}
        }
      });
    }catch{const e=$('cloudDexStatus');if(e)e.textContent='개인 도감 클라우드 UI 사용 불가 · 기존 기록 유지';}
  }
  const say=s=>{$('syncStatus').textContent=s};
  const load=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
  const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
  function configFrom(text){
    let obj;
    try{obj=JSON.parse(text)}catch{
      obj={};
      for(const key of ['apiKey','authDomain','projectId','appId','storageBucket','messagingSenderId','measurementId']){
        const m=text.match(new RegExp('(?:["\\x27])?'+key+'(?:["\\x27])?\\s*:\\s*(["\\x27])([^"\\x27]+)\\1'));
        if(m)obj[key]=m[2];
      }
    }
    if(!obj||typeof obj!=='object')throw Error('Firebase 웹 설정을 입력하세요.');
    const clean={};
    for(const k of ['apiKey','authDomain','projectId','appId','storageBucket','messagingSenderId','measurementId']){
      if(typeof obj[k]==='string')clean[k]=obj[k].trim();
    }
    for(const k of ['apiKey','authDomain','projectId','appId'])if(!clean[k])throw Error(k+' 항목이 없습니다.');
    if(!/^[a-z0-9-]+\.firebaseapp\.com$/i.test(clean.authDomain))throw Error('기본 firebaseapp.com 인증 도메인을 사용하세요.');
    return clean;
  }
  function cleanRecords(r){
    if(!r||typeof r!=='object'||!r.challenges||!r.gens||!Array.isArray(r.owned)||!Array.isArray(r.team))throw Error('개인 기록 형식이 올바르지 않습니다.');
    const typeNames='normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ');
    const dict=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.prototype.hasOwnProperty.call(o,k)).map(k=>{
      const x=o[k];if(!x||typeof x!=='object')throw Error('챌린지 기록 형식 오류');
      return [k,{done:x.done===true,date:String(x.date??'').slice(0,32),party:String(x.party??'').slice(0,10000),note:String(x.note??'').slice(0,30000)}];
    }));
    const validId=x=>typeof x==='string'&&/^[A-Z0-9_]{1,100}$/.test(x);
    if(r.owned.some(x=>!validId(x))||r.team.some(x=>!x||!validId(x.id)||typeof x.cost!=='number'||!Number.isFinite(x.cost)||x.cost<.25||x.cost>10)||r.team.length>6)throw Error('포켓몬 기록 형식 오류');
    return {challenges:dict(r.challenges,typeNames),gens:dict(r.gens,['1','2','3','4','5','6','7','8','9']),owned:[...new Set(r.owned)].sort(),team:r.team.map(x=>({id:x.id,cost:x.cost}))};
  }
  const encode=r=>JSON.stringify(cleanRecords(r));
  const empty=encode({challenges:{},gens:{},owned:[],team:[]});
  const local=()=>encode(window.hubRecordBridge.get());
  const baseKey=()=>BASE+state.config.projectId+':'+state.user.uid;
  const session=()=>({epoch:state.epoch,user:state.user,db:state.db,sdk:state.sdk,key:baseKey()});
  const current=s=>state.epoch===s.epoch&&state.user?.uid===s.user.uid;
  function buttons(){
    $('syncLogin').disabled=!state.auth||!!state.user;
    $('syncLogout').disabled=!state.user;
    $('syncNow').disabled=!state.user||state.busy||!!state.conflict;
    $('syncConflict').hidden=!state.conflict;
    $('syncCloud').disabled=!state.conflict||state.busy||state.conflict.remote===null;
    $('syncLocal').disabled=!state.conflict||state.busy;
    $('syncAccount').textContent=state.user?.email||'로그인하지 않음';
  }
  function conflict(remote,here){
    state.conflict={remote,here};
    say(remote===null?'클라우드 기록이 없습니다. 현재 기기의 기록을 최초 업로드할지 선택하세요.':'기기 기록과 클라우드 기록이 다릅니다. 유지할 기록을 선택하세요. 선택 전에는 자동 업로드하지 않습니다.');
    buttons();
  }
  async function sync(choice=null){
    if(!state.user||!state.sdk)return;
    if(state.busy){state.again=true;return}
    if(state.conflict&&!choice)return;
    const s=session(), prior=load(s.key);
    let here;
    try{here=local()}catch(e){say(e.message);return}
    const selected=state.conflict;
    state.busy=true;buttons();say('동기화 확인 중…');
    try{
      const ref=s.sdk.f.doc(s.db,'users',s.user.uid,'records','main');
      const result=await s.sdk.f.runTransaction(s.db,async tx=>{
        const snap=await tx.get(ref);
        const raw=snap.exists()?snap.data().payload:null;
        const remote=raw===null?null:encode(JSON.parse(raw));
        if(!current(s))throw Error('로그인 세션이 변경되었습니다.');
        if(choice&&(!selected||selected.remote!==remote||selected.here!==here))return {kind:'conflict',remote};
        if(choice==='cloud')return remote===null?{kind:'conflict',remote}:{kind:'pull',remote};
        if(choice==='local'){
          tx.set(ref,{payload:here,updatedAt:s.sdk.f.serverTimestamp()});return {kind:'push',remote:here};
        }
        if(remote===here)return {kind:'same',remote};
        if(remote===null){
          if(here===empty&&prior===null)return {kind:'empty',remote};
          return {kind:'conflict',remote};
        }
        if(prior===null){
          return here===empty?{kind:'pull',remote}:{kind:'conflict',remote};
        }
        if(here===prior)return {kind:'pull',remote};
        if(remote===prior){
          tx.set(ref,{payload:here,updatedAt:s.sdk.f.serverTimestamp()});return {kind:'push',remote:here};
        }
        return {kind:'conflict',remote};
      });
      if(!current(s))return;
      const now=local();
      if(result.kind==='conflict'){conflict(result.remote,now);return}
      if(result.kind==='empty'){state.conflict=null;say('클라우드에 아직 기록이 없습니다. 기록을 추가하면 업로드 여부를 확인합니다.');return}
      if(result.kind==='pull'&&now!==here){state.again=true;say('기록이 변경되어 다시 확인합니다.');return}
      if(result.kind==='pull'){
        if(!store('pokerogue-hub-before-sync-v1',window.hubRecordBridge.get()))throw Error('기존 기록 백업을 저장하지 못해 다운로드를 중단했습니다.');
        window.hubRecordBridge.replace(JSON.parse(result.remote));
      }
      if(!store(s.key,result.remote))throw Error('동기화 기준을 로컬에 저장하지 못했습니다.');
      state.conflict=null;
      say('동기화 완료 · '+new Date().toLocaleString('ko-KR'));
      if(local()!==result.remote)state.again=true;
    }catch(e){if(current(s))say('동기화 실패 — 로컬 기록은 유지됩니다. '+(e.code||e.message))}
    finally{state.busy=false;buttons();if(state.again){state.again=false;schedule()}}
  }
  function schedule(){
    clearTimeout(state.timer);
    if(state.conflict){
      try{state.conflict.here=local()}catch{}
      buttons();return;
    }
    if(state.user)state.timer=setTimeout(()=>sync(),1000);
  }
  async function connect(config){
    if(state.auth)throw Error('설정을 바꾸려면 페이지를 다시 불러오세요.');
    say('Firebase 연결 중…');
    const [app,a,f]=await Promise.all([import(URL+'firebase-app.js'),import(URL+'firebase-auth.js'),import(URL+'firebase-firestore.js')]);
    state.config=config;state.sdk={a,f};
    const instance=app.initializeApp(config);
    state.auth=a.getAuth(instance);state.db=f.getFirestore(instance);
    await a.setPersistence(state.auth,a.browserLocalPersistence);
    a.onAuthStateChanged(state.auth,user=>{
      state.epoch++;state.user=user;state.conflict=null;
      cloudBlocked=false;cloudReset('로그인 상태 변경 · 파일과 동의 초기화');
      clearTimeout(state.timer);buttons();
      if(user){say('로그인 완료 · 기록 확인 중…');schedule()}
      else say('Firebase 연결 완료 · Google 로그인 필요');
    },e=>{cloudBlocked=true;cloudReset('인증 오류 · 클라우드 작업 중단');say('인증 오류: '+(e.code||e.message))});
    $('syncConfig').disabled=true;$('syncConnect').disabled=true;buttons();
  }
  $('syncConnect').onclick=async()=>{
    $('syncConnect').disabled=true;
    try{
      const cfg=configFrom($('syncConfig').value);
      if(!store(CFG,cfg))throw Error('Firebase 설정을 로컬에 저장하지 못했습니다.');
      await connect(cfg);
    }catch(e){say('연결 실패: '+(e.code||e.message));$('syncConnect').disabled=false}
  };
  $('syncLogin').onclick=async()=>{
    try{await state.sdk.a.signInWithPopup(state.auth,new state.sdk.a.GoogleAuthProvider())}
    catch(e){say('로그인 실패: '+(e.code||e.message)+' · 팝업 차단 및 승인된 도메인을 확인하세요.')}
  };
  $('syncLogout').onclick=async()=>{
    cloudBlocked=true;cloudReset('로그아웃 요청 · 클라우드 승인 초기화');
    try{await state.sdk.a.signOut(state.auth)}catch(e){cloudBlocked=false;cloudReset('로그아웃 실패 · 다시 조회 필요');say('로그아웃 실패: '+e.message)}
  };
  $('syncNow').onclick=()=>sync();
  $('syncLocal').onclick=()=>{if(confirm('현재 기기의 기록으로 클라우드 기록을 교체할까요?'))sync('local')};
  $('syncCloud').onclick=()=>{if(confirm('클라우드 기록을 이 기기로 가져올까요? 기존 로컬 기록은 별도 백업됩니다.'))sync('cloud')};
  $('syncBackup').onclick=()=>{
    const b=load('pokerogue-hub-before-sync-v1');
    if(!b){alert('아직 동기화 전 백업이 없습니다.');return}
    window.hubRecordBridge.download(b,'pokerogue-before-sync.json');
  };
  $('syncReset').onclick=async()=>{
    if(!confirm('이 기기의 Firebase 연결 설정을 지울까요? 개인 기록은 유지됩니다.'))return;
    cloudBlocked=true;cloudReset('연결 설정 초기화 · 클라우드 승인 초기화');
    try{if(state.auth)await state.sdk.a.signOut(state.auth);localStorage.removeItem(CFG);location.reload()}catch(e){cloudBlocked=false;cloudReset('설정 초기화 실패 · 다시 조회 필요');say('설정 초기화 실패: '+e.message)}
  };
  window.hubRecordBridge.onChange=schedule;
  window.addEventListener('online',schedule);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
  setInterval(()=>{if(!document.hidden&&!state.busy&&!state.conflict&&state.user)sync()},45000);
  buttons();initCloudUI();initSettingsUI();initMonitorUI();initMonitorPublisherUI();
  const DEFAULT_CONFIG={"apiKey":"AIzaSyA7QVC9ekfYvRcl9NsmRopIqAzqnjLzUNU","authDomain":"pokerogue-challenge-hub.firebaseapp.com","projectId":"pokerogue-challenge-hub","storageBucket":"pokerogue-challenge-hub.firebasestorage.app","messagingSenderId":"19824321390","appId":"1:19824321390:web:6f0c3bdb2e911a1190d77f"};
  const cfg=load(CFG)||DEFAULT_CONFIG;
  if(cfg){$('syncConfig').value=JSON.stringify(cfg,null,2);connect(configFrom(JSON.stringify(cfg))).catch(e=>say('Firebase 연결 실패: '+(e.code||e.message)))}
  else say('Firebase 프로젝트 설정 후 Google 로그인으로 동기화를 시작하세요.');
})();
