/* Same-session queue feedback. The trusted adapter owns the registration and live checks. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HubAfQueueFeedback = api;
})(globalThis, function() {
  'use strict';
  const format = 'pokerogue.af.queue-feedback';
  const fields = ['proposalId','observationId','sessionId','deviceId','receiverId','speciesId'];
  const goals = ['candy','passive','cost','budget','hidden','nature'];
  const failures = ['JOB_REMOVED','GOALS_CHANGED','RUN_FAILED'];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const uuid = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s);
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const exact = (x, keys) => object(x) && Object.keys(x).length === keys.length &&
    keys.every(k => Object.prototype.hasOwnProperty.call(x,k));
  function check(ok, code) {
    if (!ok) throw Object.assign(new Error(code), {code});
  }

  // pending comes from the original send, never from the incoming GM message.
  function fromSaved(reply, pending, live, now = Date.now) {
    const t = now();
    check(exact(reply,['id','receiver','until','state','receipt']) &&
      reply.state === 'saved' && object(pending) && reply.id === pending.proposalId &&
      reply.receiver === pending.receiverId && reply.until === pending.until &&
      natural(t) && natural(pending.until) && pending.until > t && pending.until-t <= 300000, 'ACK');
    const r = reply.receipt;
    check(exact(r,['proposalId','observationId','speciesId','savedAt']) &&
      r.proposalId === reply.id && r.speciesId === pending.speciesId &&
      r.observationId !== r.proposalId && natural(r.savedAt) &&
      r.savedAt >= pending.until-300000 && r.savedAt <= t, 'RECEIPT');
    const registration = {...r,state:'saved',sessionId:pending.sessionId,
      deviceId:pending.deviceId,receiverId:pending.receiverId,goalKeys:pending.goalKeys,feedbackVersion:pending.feedbackVersion};
    const result = channel(registration,live,now);
    result.summary(); // Require fresh, independently verified agreement even at initial bind.
    return result;
  }

  // One channel per confirmed save. Never recover a job by species alone.
  function channel(registration, live, now = Date.now) {
    check(object(registration) && registration.state === 'saved' &&
      typeof live === 'function' && typeof now === 'function', 'REGISTRATION');
    const ids = {};
    for (const k of fields) {
      const v = registration[k];
      check(k === 'speciesId' ? natural(v) && v > 0 : uuid(v), 'BINDING');
      ids[k] = v;
    }
    Object.freeze(ids);
    const since = registration.savedAt;
    check(natural(since), 'CLOCK');
    const version = registration.feedbackVersion ?? 1;
    check(version === 1 || version === 2, 'HEADER');
    const allowedGoals = version === 2 ? ['ability0','ability1','hidden'] : goals;
    const required = registration.goalKeys;
    check(Array.isArray(required) && required.length > 0 &&
      required.length <= (version === 2 ? 3 : goals.length-1) &&
      required.every(k => allowedGoals.includes(k) && k !== 'budget') &&
      new Set(required).size === required.length &&
      (version === 1 || required.some(k=>k==='ability0'||k==='ability1')), 'GOALS');
    const keys = [...required];
    let last = null, restored = false;
    function authorized(local = false) {
      const t = now();
      check(natural(t) && t >= since, 'CLOCK');
      const lease = live();
      check(lease?.consent === true && (lease.sameAccount === true && lease.trustMode===undefined && lease.pairId===undefined || version===2 && lease.sameAccount===false && lease.trustMode==='user-confirmed-browser' && lease.environmentId==='authorized-local' && lease.localConsent===true && uuid(lease.pairId)) &&
        fields.every(k => lease[k] === ids[k]) && natural(lease.until) &&
        lease.until > t && lease.until <= t + 25000, 'DISCONNECTED');
      if (local) check(lease.localConsent === true, 'LOCAL_CONSENT');
      return t;
    }
    function validate(p, t, restoring = false, historical = false) {
      check(exact(p,['format','version',...fields,'sequence','at','state','reason','elapsedMs','candy','need','goals']) &&
        p.format === format && p.version === version, 'HEADER');
      check(fields.every(k => p[k] === ids[k] || (historical && (k === 'sessionId' || k === 'receiverId'))), 'BINDING');
      check(natural(p.sequence) && p.sequence > 0 && natural(p.at) &&
        p.at >= since && p.at <= t && t - p.at < (restoring ? 86400000 : 300000), 'STALE');
      check(natural(p.elapsedMs) && [p.candy,p.need].every(v => v === null || natural(v)), 'VALUE');
      check(['active','paused','completed','failed'].includes(p.state), 'STATE');
      if (p.state === 'failed') {
        check(failures.includes(p.reason) && p.goals === null && p.candy === null && p.need === null, 'FAILURE');
      } else {
        check(p.reason === null && object(p.goals) && Object.keys(p.goals).length > 0 &&
          Object.entries(p.goals).every(([k,v]) => allowedGoals.includes(k) && typeof v === 'boolean'), 'GOALS');
        const expected = [...keys];
        if ('budget' in p.goals && keys.includes('passive') && keys.includes('cost')) expected.push('budget');
        check(exact(p.goals, expected), 'GOALS');
        check((p.state === 'completed') === Object.values(p.goals).every(Boolean), 'STATE');
        if (p.state === 'completed' && p.need > 0)
          check(p.candy !== null && p.candy >= p.need, 'VALUE');
        Object.freeze(p.goals);
      }
      return Object.freeze(p);
    }
    // status is afQueueCheck output for the exact job. Missing observations are silent.
    function encode(sequence, elapsedMs, active, status, reason = null) {
      const at = authorized();
      const p = {format,version,...ids,sequence,at,state:'failed',reason,
        elapsedMs,candy:null,need:null,goals:null};
      if (reason === null) {
        if (!status || status.trackOnly) return null;
        check(typeof active === 'boolean' && typeof status.complete === 'boolean' &&
          Array.isArray(status.rows) && status.rows.length <= allowedGoals.length, 'STATUS');
        p.state = status.complete ? 'completed' : active ? 'active' : 'paused';
        p.candy = status.candy;
        p.need = status.need;
        p.goals = Object.create(null);
        for (const row of status.rows) {
          check(allowedGoals.includes(row?.key) && !(row.key in p.goals), 'GOALS');
          p.goals[row.key] = row.done;
        }
      } else check(status === null, 'FAILURE');
      return JSON.stringify(validate(p,at));
    }
    function decode(raw,t,restoring) {
      check(typeof raw === 'string' && raw.length <= 2048 && new TextEncoder().encode(raw).length <= 2048, 'SIZE');
      let parsed;
      try { parsed = JSON.parse(raw); } catch { check(false,'JSON'); }
      return validate(parsed,t,restoring);
    }
    function receive(raw) {
      const p = decode(raw,authorized(),false);
      if (last) {
        check(!['completed','failed'].includes(last.state), 'CLOSED');
        check(p.sequence > last.sequence && p.at >= last.at && p.elapsedMs >= last.elapsedMs, 'REPLAY');
      }
      last = p; restored = false;
      return p;
    }
    // The adapter decides where to keep this optional, read-only display cache.
    // It contains no consent or authorization, and never triggers another job.
    function checkpoint() {
      authorized(true);
      return last ? JSON.stringify(last) : null;
    }
    function restore(raw) {
      const t = authorized(true);
      check(!last, 'INITIALIZED');
      last = decode(raw,t,true); restored = true;
      return last;
    }
    function summary() {
      const t = authorized(restored);
      return describe(last,t,restored ? '저장된 기록 · ' : '');
    }
    // An old transport session can only contribute labelled display text.
    // It never seeds sequence, elapsed, terminal state, or current authorization.
    function history(raw) {
      const t = authorized(true);
      check(typeof raw === 'string' && raw.length <= 2048 && new TextEncoder().encode(raw).length <= 2048, 'SIZE');
      let p;
      try { p=JSON.parse(raw); } catch { check(false,'JSON'); }
      check(object(p) && uuid(p.sessionId) && uuid(p.receiverId) &&
        p.sessionId !== ids.sessionId && p.receiverId !== ids.receiverId, 'SESSION');
      const checked = validate(p,t,true,true);
      return describe(checked,t,'이전 연결 기록 · ',true);
    }
    function describe(last,t,prefix,historical=false) {
      if (!last) return '예약 관측 대기';
      if (last.state === 'failed') return prefix + '예약 실패 · ' + ({
        JOB_REMOVED:'예약 삭제', GOALS_CHANGED:'목표 변경', RUN_FAILED:'런 실패'
      })[last.reason];
      if (!historical && last.state !== 'completed' && t-last.at >= 300000) return '새 관측 대기';
      const label = {active:'진행 중',paused:'일시정지',completed:'예약 목표 완료'}[last.state];
      const rows = Object.values(last.goals);
      const balance = last.need > 0 ? ' · 사탕 ' + (last.candy ?? '?') + '/' + last.need : '';
      const ability = version === 2 ? ' · '+keys.map(k=>({ability0:'일반 1',ability1:'일반 2',hidden:'숨특'})[k]+(last.goals[k]?' 완료':' 미해금')).join(' / ') : '';
      return prefix + label + ' · 충족 조건 ' + rows.filter(Boolean).length + '/' + rows.length + balance + ability;
    }
    // Only a fresh completion can unlock a suggestion. The trusted caller
    // supplies the current accepted draft.2 and the complete AF queue IDs.
    function recommendNext({raw,plan,goal,queued}) {
      const t=authorized();
      if (version !== 1 || restored || last?.state !== 'completed') return null;
      check(typeof raw==='string' && raw.length<=2097152 && new TextEncoder().encode(raw).length<=2097152,'SIZE');
      let dex;
      try { dex=JSON.parse(raw); } catch { check(false,'JSON'); }
      check(dex?.schema==='pokerogue.af.dex' && dex.schemaVersion===1 && dex.contractRevision==='draft.2' &&
        uuid(dex.snapshotId) && dex.source?.sessionId===ids.sessionId && dex.source.deviceId===ids.deviceId,'BINDING');
      const captured=Date.parse(dex.capturedAt);
      check(Number.isFinite(captured) && captured>last.at && captured<=t && t-captured<300000,'STALE');
      check(['passive','discount','hidden'].includes(goal) && Array.isArray(queued) &&
        queued.length<=50 && queued.every(id=>natural(id)&&id>0),'QUEUE');
      const excluded=new Set([...queued,ids.speciesId]);
      const row=plan.candidates(raw,goal).find(r=>r.goal===goal && natural(r.speciesId) &&
        r.speciesId>0 && !excluded.has(r.speciesId));
      authorized();
      return row ? Object.freeze({snapshotId:dex.snapshotId,speciesId:row.speciesId,
        goal,name:row.name,missing:row.missing,expiresAt:captured+300000}) : null;
    }
    // Read-only v3 successor candidate. The trusted adapter must supply the
    // current validated AF dex and complete live queue/completion lists.
    // This neither issues a proposal nor grants approval or writes storage.
    function recommendNextAbility({raw,validate:validateDex,catalog,queued,completed}={}){
      const t=authorized();
      if(version!==2||restored||last?.state!=='completed'||t-last.at>=300000)return null;
      check(typeof raw==='string'&&raw.length<=2097152&&new TextEncoder().encode(raw).length<=2097152,'SIZE');
      check(typeof validateDex==='function'&&object(catalog),'CATALOG');
      const validIds=(list,max)=>Array.isArray(list)&&list.length<=max&&list.every(id=>natural(id)&&id>0)&&new Set(list).size===list.length;
      check(validIds(queued,50)&&validIds(completed,2000),'QUEUE');
      const {snapshot:dex,report}=validateDex(raw);
      check(dex?.schema==='pokerogue.af.dex'&&dex.schemaVersion===1&&dex.contractRevision==='draft.2'&&
        uuid(dex.snapshotId)&&dex.source?.sessionId===ids.sessionId&&dex.source.deviceId===ids.deviceId&&
        dex.source.environmentId==='authorized-local'&&natural(dex.source.sequence)&&dex.source.sequence>0,'BINDING');
      const captured=Date.parse(dex.capturedAt);
      check(Number.isFinite(captured)&&captured>last.at&&captured<=t&&t-captured<300000,'STALE');
      check((report?.gameRevision===null||report?.gameRevision==='915fae1ee3b3994f29e72bfd42ce7779100252f8')&&
        Array.isArray(report.starters)&&report.starters.length<=2000,'CATALOG');
      const slots=keys.map(k=>({ability0:0,ability1:1,hidden:2})[k]);
      const eligible=s=>{
        if(!s||!natural(s.speciesId)||s.speciesId===0||s.starterRootId!==s.speciesId||s.owned!==true||s.mapped!==true)return false;
        const c=Object.hasOwn(catalog,String(s.speciesId))?catalog[s.speciesId]:null;
        if(c?.starter!==true||typeof c.key!=='string'||!/^[A-Z][A-Z0-9_]{0,99}$/.test(c.key)||s.catalogKey!==c.key||(s.speciesKey!==null&&s.speciesKey!==c.key))return false;
        const {base,actualClassic,reductionStage}=s.cost??{};
        if(!Number.isInteger(base)||base<1||base>10||![0,1,2].includes(reductionStage))return false;
        let expected=base;for(let i=0;i<reductionStage;i++)expected=expected>1?expected-1:expected/2;
        return actualClassic===expected;
      };
      const matches=(s,unlocked)=>Array.isArray(s.abilities)&&slots.every(slot=>{
        const rows=s.abilities.filter(a=>a?.slot===slot);
        return rows.length===1&&rows[0].applicable===true&&rows[0].unlocked===unlocked;
      });
      const rows=report.starters,idsSeen=new Set();
      check(rows.every(s=>natural(s?.speciesId)&&s.speciesId>0&&!idsSeen.has(s.speciesId)&&!!idsSeen.add(s.speciesId)),'CATALOG');
      const previous=rows.find(s=>s.speciesId===ids.speciesId);
      // A completion packet alone is insufficient: the newer dex must agree.
      if(!eligible(previous)||!matches(previous,true))return null;
      const excluded=new Set([...queued,...completed,ids.speciesId]);
      const row=rows.filter(s=>!excluded.has(s.speciesId)&&eligible(s)&&matches(s,false))
        .sort((a,b)=>a.cost.actualClassic-b.cost.actualClassic||a.speciesId-b.speciesId)[0];
      const end=authorized();
      if(end<captured||end-last.at>=300000||end-captured>=300000)return null;
      return row?Object.freeze({snapshotId:dex.snapshotId,speciesId:row.speciesId,speciesKey:row.catalogKey,
        goal:'ability',normalMask:(slots.includes(0)?1:0)|(slots.includes(1)?2:0),hidden:slots.includes(2),
        actualClassic:row.cost.actualClassic,expiresAt:captured+300000}):null;
    }
    return Object.freeze({encode,receive,summary,checkpoint,restore,history,recommendNext,recommendNextAbility});
  }
  return Object.freeze({channel,fromSaved});
});
