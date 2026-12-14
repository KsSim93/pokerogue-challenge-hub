/* Run in the userscript realm. No page-supplied account or approval flags. */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hub-af-queue-feedback.js'));
  else root.HubAfFeedbackBridge = factory(root.HubAfQueueFeedback);
})(globalThis, function(core) {
  'use strict';
  const terminal = p => p.state === 'completed' || p.state === 'failed';
  const keyFor = r => 'af.hub.feedback.v1.' + r.receiverId + '.' + r.observationId;

  // Call on the existing AF observation tick, never start a second game loop.
  function sender({registration, live, gm, now = Date.now}) {
    const tx = core.channel(registration, live, now);
    const key = keyFor(registration);
    const {proposalId, observationId, speciesId, savedAt} = registration;
    let sequence = 0, elapsed = 0, lastSample = -1, closed = false, busy = false;
    function publish(job, stats, status, reason = null) {
      if (closed || busy) return false;
      busy = true;
      try {
        const r = job?.hubReceipt;
        if (job?.speciesId !== speciesId || r?.speciesId !== speciesId ||
            r.observationId !== observationId || r.proposalId !== proposalId || r.savedAt !== savedAt)
          throw Error('JOB');
        // Read only the matching stats row, never infer a failure from a missing row.
        if (!stats && reason === null) return false;
        if (stats && (stats.observationId !== observationId || stats.elapsedMs < elapsed))
          throw Error('STATS');
        const raw = tx.encode(sequence+1, stats?.elapsedMs ?? elapsed, stats?.active, status, reason);
        if (!raw) return false;
        const packet = JSON.parse(raw);
        gm.set(key,raw);
        if (gm.get(key,null) !== raw) throw Error('WRITE');
        sequence = packet.sequence;
        elapsed = packet.elapsedMs;
        closed = terminal(packet);
        return true;
      } catch (e) {
        closed = true;
        throw e;
      } finally { busy = false; }
    }
    function observe(job, rows, statsKey, status) {
      if (closed || busy || !status || status.trackOnly) return false;
      const key = statsKey(job);
      const row = rows.findLast(r => r.key === key);
      const t = now();
      if (!row || !Number.isSafeInteger(row.startedAt) || row.startedAt < savedAt ||
          !Number.isSafeInteger(row.lastAt) || row.lastAt < row.startedAt ||
          row.lastAt <= lastSample || row.lastAt > t || t-row.lastAt > 15000 ||
          row.candy !== status.candy ||
          (row.completedAt !== null) !== status.complete) return false;
      const sent = publish(job,{observationId:job.hubReceipt?.observationId,
        elapsedMs:row.elapsedMs,active:row.active},status);
      if (sent) lastSample = row.lastAt;
      return sent;
    }
    function dispose() {
      closed = true;
      gm.remove(key);
    }
    return Object.freeze({publish,observe,dispose});
  }

  // Only install after the original saved acknowledgement has been independently checked.
  function mount({reply, pending, live, gm, doc, win, now = Date.now, storage = null}) {
    const rx = core.fromSaved(reply,pending,live,now);
    const key = keyFor({receiverId:pending.receiverId,observationId:reply.receipt.observationId});
    return panel({rx,now,key,gm,doc,win,live,storage,registration:{...reply.receipt,deviceId:pending.deviceId}});
  }

  // A fresh AF registration and a trusted confirmation in this session are mandatory.
  // Do not replay the expired proposal or restore a saved lease.
  function reconnect({registration, live, gm, doc, win, now = Date.now, storage = null}) {
    const rx = core.channel(registration,live,now);
    rx.summary();
    const t = now(), lease = live();
    if (!Number.isSafeInteger(lease?.confirmedAt) || lease.confirmedAt > t ||
        t-lease.confirmedAt >= 300000 || lease.confirmedAt < registration.savedAt ||
        lease.sessionId !== registration.sessionId || lease.receiverId !== registration.receiverId ||
        lease.confirmedObservationId !== registration.observationId) throw Error('CONFIRM');
    return panel({rx,now,key:keyFor(registration),registration,live,gm,doc,win,storage,restarting:true});
  }

  function panel({rx,now,key,registration,live,gm,doc,win,storage,restarting=false}) {
    const cacheKey='af.hub.history.v1.'+registration.deviceId+'.'+registration.observationId;
    let history=null, suggestion=null;
    const anchor = doc.getElementById('queueDirectStatus');
    if (!anchor || doc.getElementById('afQueueProgress')) throw Error('PANEL');
    const el = doc.createElement('p');
    el.id = 'afQueueProgress';
    el.setAttribute('role','status');
    el.setAttribute('aria-live','polite');
    el.style.overflowWrap = 'anywhere';
    anchor.after(el);
    let timer = null, previous = null, stopped = false, cached = false;
    function clearCache() {
      if (!storage) return;
      try { storage.removeItem(cacheKey); } catch { /* storage may be disabled */ }
    }
    function dispose() {
      if (stopped) return;
      stopped = true;
      suggestion = null;
      if (timer !== null) win.clearInterval(timer);
      win.removeEventListener('pagehide',dispose);
      el.textContent = '';
      el.remove();
    }
    function tick() {
      if (stopped) return;
      try {
        if (!el.isConnected || doc.getElementById('queueDirectStatus') !== anchor) return dispose();
        rx.summary();
        const save = storage && live()?.localConsent === true;
        if (storage && !save && cached) { clearCache(); cached = false; history = null; }
        const raw = gm.get(key,null);
        if (raw !== null && raw !== previous) {
          try {
            rx.receive(raw);
            previous = raw; history = null;
            if (save) {
              const snapshot = rx.checkpoint();
              try { storage.setItem(cacheKey,snapshot); cached = true; }
              catch { clearCache(); }
            }
          } catch (e) {
            if (!['REPLAY','CLOSED','STALE'].includes(e.code)) throw e;
          }
        }
        let text = rx.summary();
        if (history) {
          try { text = rx.history(history)+' · 새 관측 대기'; }
          catch { history=null; clearCache(); }
        }
        if (suggestion && now()>=suggestion.until) suggestion=null;
        if (suggestion) text+=suggestion.label;
        if (el.textContent !== text) el.textContent = text;
      } catch {
        clearCache();
        dispose();
      }
    }
    try {
      if (storage && live()?.localConsent === true) {
        try {
          const raw = storage.getItem(cacheKey);
          if (raw !== null) {
            if (restarting) { rx.history(raw); history=raw; }
            else { rx.restore(raw); previous=raw; }
            cached = true;
          }
        } catch { clearCache(); }
      } else clearCache();
      win.addEventListener('pagehide',dispose);
      timer = win.setInterval(tick,5000);
      tick();
    } catch (e) { dispose(); throw e; }
    function suggest(options) {
      if (stopped) return null;
      suggestion=null;
      el.textContent=rx.summary();
      const row=rx.recommendNext(options);
      if (!row) return null;
      const goal={passive:'패시브',discount:'할인',hidden:'숨겨진 특성'}[row.goal];
      const need=row.missing===null?'':' · 사탕 '+row.missing+'개 부족';
      suggestion={row,raw:options.raw,plan:options.plan,queued:[...options.queued],until:row.expiresAt,label:' · 다음 후보 '+row.name+' #'+row.speciesId+' · '+goal+need+' · 등록 전 확인 필요'};
      el.textContent=rx.summary()+suggestion.label;
      return row;
    }
    // Only the trusted confirmation handler may supply current inputs.
    // Consume before revalidation so a stale click cannot select a replacement.
    function buildNext(row, {confirm, readCurrent} = {}) {
      if (stopped || !suggestion || suggestion.row !== row) throw Error('NO_SUGGESTION');
      if (confirm !== true || typeof readCurrent !== 'function') throw Error('CONFIRM_REQUIRED');
      const shown = suggestion;
      suggestion = null;
      tick();
      if (stopped) throw Error('DISCONNECTED');
      const current = readCurrent();
      const {raw,goal,queued} = current ?? {};
      if (raw !== shown.raw || goal !== row.goal || !Array.isArray(queued) ||
          queued.length !== shown.queued.length || !shown.queued.every((id,i)=>queued[i] === id))
        throw Error('CHANGED');
      const plan = shown.plan;
      const next = rx.recommendNext({raw,goal,queued,plan});
      if (!next || next.speciesId !== row.speciesId || next.missing !== row.missing ||
          next.name !== row.name || stopped || suggestion) throw Error('CHANGED');
      const proposal = plan.build({raw,goal,speciesId:row.speciesId,confirm:true});
      rx.summary();
      if (stopped || suggestion || now() >= shown.until) throw Error('STALE');
      return proposal;
    }
    return Object.freeze({dispose,suggest,buildNext});
  }
  // Call from the trusted adapter only. The page never supplies the lease.
  function offerReconnect({doc,win,readConfirmed,now=Date.now}) {
    const anchor=doc.getElementById('queueDirectStatus');
    if (!anchor || typeof readConfirmed!=='function' || doc.getElementById('afQueueReconnect') ||
        doc.getElementById('afQueueProgress')) throw Error('PANEL');
    const button=doc.createElement('button');
    button.type='button';
    button.id='afQueueReconnect';
    button.style.minHeight='44px';
    button.textContent='AF 예약 다시 확인';
    let active=null, stopped=false, busy=false;
    const current=()=>!stopped && button.isConnected && doc.getElementById('queueDirectStatus')===anchor &&
      doc.getElementById(button.id)===button;
    function dispose(){
      if(stopped)return;
      stopped=true;
      win.removeEventListener('pagehide',dispose);
      button.removeEventListener('click',onClick);
      button.remove();
      active?.dispose();
    }
    async function onClick(event){
      if (!event.isTrusted || busy || !current()) return;
      busy=true;button.disabled=true;
      const requested=now();
      try {
        const session=await readConfirmed();
        if(!current())return dispose();
        const {registration,live,gm,storage}=session;
        const checked=live();
        if (!Number.isSafeInteger(requested) || !Number.isSafeInteger(checked?.confirmedAt) ||
            checked.confirmedAt<requested || now()-requested>=300000) throw Error('CONFIRM');
        const {confirmedAt,confirmedObservationId}=checked;
        const bound=()=>{
          const lease=live();
          if(lease?.confirmedAt!==confirmedAt || lease.confirmedObservationId!==confirmedObservationId)
            throw Error('CONFIRM');
          return lease;
        };
        active=reconnect({registration,live:bound,gm,storage,doc,win,now});
        if(!doc.getElementById('afQueueProgress'))throw Error('DISCONNECTED');
        button.removeEventListener('click',onClick);
        button.remove();
      } catch {
        if(current()){
          button.textContent='연결과 계정 확인 후 다시 시도';
          button.disabled=false;
        }
      } finally {busy=false;}
    }
    anchor.after(button);
    button.addEventListener('click',onClick);
    win.addEventListener('pagehide',dispose);
    return Object.freeze({dispose,get panel(){return active;}});
  }
  return Object.freeze({sender,mount,reconnect,offerReconnect});
});
