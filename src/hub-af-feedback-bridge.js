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
    return panel({rx,key,gm,doc,win,live,storage,registration:{...reply.receipt,deviceId:pending.deviceId}});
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
    return panel({rx,key:keyFor(registration),registration,live,gm,doc,win,storage,restarting:true});
  }

  function panel({rx,key,registration,live,gm,doc,win,storage,restarting=false}) {
    const cacheKey='af.hub.history.v1.'+registration.deviceId+'.'+registration.observationId;
    let history=null;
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
    return Object.freeze({dispose});
  }
  return Object.freeze({sender,mount,reconnect});
});
