// Saving. One database document per scene, character, place and note.
// Edits show at once, wait half a second, then save. Unsaved edits are also kept in this browser until they land.
{
const COLS = ['project', 'scenes', 'people', 'places', 'notes'];
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const empty = () => Object.fromEntries(COLS.map(c => [c, {}]));
const wait = ms => new Promise(r => setTimeout(r, ms));

// root is '' for the first film, or 'films/<id>/' for the others.
window.createStore = (root = '', boot) => {
  const tag = root ? ':' + root.split('/')[1] : '', PEND = 'desk-pending' + tag, LOCAL = 'desk-local' + tag, offs = []; let dead = false;
  let base = empty(), data = empty(), db = null, mode = 'loading', msg = '', busy = 0;
  let pending = (boot?.root === root && boot.pending) || ls.get(PEND) || {};   // "col/id" -> patch | {__del:true}
  const inflight = {}, timers = {}, got = {}, undo = [], subs = new Set(), queue = [];
  let snap = { data, mode, msg, saving: false, canUndo: false };
  const emit = () => {
    const d = {};
    for (const c of COLS) d[c] = { ...base[c] };
    for (const src of [inflight, pending]) for (const k in src) {
      const [c, id] = k.split('/'), p = src[k]; if (!d[c]) continue;
      if (p.__del) delete d[c][id]; else d[c][id] = { ...(d[c][id] || {}), ...p, id };
    }
    data = d;
    snap = { data, mode, msg, saving: Object.keys(pending).length + Object.keys(inflight).length > 0, canUndo: undo.length > 0 };
    subs.forEach(f => f());
  };
  const remember = () => { const all = { ...inflight }; for (const k in pending) all[k] = pending[k].__del ? pending[k] : { ...(all[k]?.__del ? {} : all[k]), ...pending[k] }; ls.set(PEND, Object.keys(all).length ? all : null); };

  const flush = k => {
    clearTimeout(timers[k]); delete timers[k];
    if (mode === 'local') {
      for (const x in pending) { const [c, id] = x.split('/'), p = pending[x]; if (p.__del) delete base[c][id]; else base[c][id] = { ...(base[c][id] || {}), ...p, id }; delete pending[x]; }
      ls.set(LOCAL, base); ls.set(PEND, null); return emit();
    }
    if (mode !== 'ready' || !pending[k] || inflight[k] || queue.includes(k)) return;
    queue.push(k); pump();
  };
  const pump = async () => {
    if (busy >= 3 || !queue.length) return;
    busy++;
    const k = queue.shift(), [c, id] = k.split('/'), p = pending[k];
    if (p) {
      inflight[k] = p; delete pending[k];
      let ok = false, code = '';
      for (let n = 0; n < 5 && !ok; n++) {
        try {
          const ref = db.doc(root + k);
          if (p.__del) await ref.delete();
          else if (base[c][id]) await ref.update(p);
          else await ref.set({ ...p, id });
          ok = true;
        } catch (e) { code = e?.code || 'unavailable'; if (/invalid|quota|revoked|granted/.test(code)) break; await wait(700 * 2 ** n + Math.random() * 400); }
      }
      if (ok) { if (p.__del) delete base[c][id]; else base[c][id] = { ...(base[c][id] || {}), ...p, id }; delete inflight[k]; msg = ''; }
      else {
        if (!pending[k]?.__del) pending[k] = p.__del ? p : { ...p, ...(pending[k] || {}) };
        delete inflight[k];
        msg = code === 'quota_exceeded' ? 'Storage is full, so new work is not saving.' : code === 'invalid_argument' ? 'This copy is read-only for you, or this item is too large to save.' : 'Not saved yet. Your changes are kept in this browser and will be retried.';
        if (!/invalid|quota/.test(code)) timers[k] = setTimeout(() => flush(k), 15000);
      }
      remember(); emit();
      if (ok && pending[k]) flush(k);
    }
    busy--; pump();
  };

  const write = (ops, { track = true, tag = '' } = {}) => {
    if (track) {
      const last = undo[undo.length - 1], now = Date.now();
      if (!(tag && last && last.tag === tag && now - last.t < 2500)) { undo.push({ tag, t: now, ops: ops.map(o => ({ col: o.col, id: o.id, was: data[o.col][o.id] ? { ...data[o.col][o.id] } : null })) }); if (undo.length > 100) undo.shift(); }
      else last.t = now;
    }
    for (const o of ops) {
      const k = o.col + '/' + o.id;
      pending[k] = o.patch === null ? { __del: true } : { ...(pending[k]?.__del ? {} : pending[k]), ...o.patch };
      clearTimeout(timers[k]); timers[k] = setTimeout(() => flush(k), 500);
    }
    remember(); emit();
  };

  const start = async () => {
    const slow = setTimeout(() => { if (mode === 'loading') { msg = 'Still connecting to your saved work.'; emit(); } }, 10000);
    try { db = window.claude?.use ? await window.claude.use('db') : null; } catch { db = null; }
    if (!db) { clearTimeout(slow); base = { ...empty(), ...(ls.get(LOCAL) || {}) }; mode = 'local'; msg = 'Saved in this browser only.'; return emit(); }
    if (dead) return;
    COLS.forEach(c => offs.push(db.collection(root + c).limit(1000).onSnapshot(s => {
      base[c] = Object.fromEntries(s.docs.map(d => [d.id, { ...d.data(), id: d.id }]));
      if (!s.metadata.fromCache) got[c] = 1;
      if (mode === 'loading' && COLS.every(x => got[x])) { clearTimeout(slow); mode = 'ready'; msg = ''; Object.keys(pending).forEach(flush); }
      emit();
    }, () => { clearTimeout(slow); mode = mode === 'loading' ? 'failed' : mode; msg = 'Lost the connection to your saved work. Reload the page to carry on.'; emit(); })));
  };
  const leave = () => { remember(); Object.keys(pending).forEach(flush); };
  addEventListener('pagehide', leave);
  window.claude?.hot?.snapshot?.(() => ({ root, pending: { ...inflight, ...pending } }));
  start();
  return {
    // Saves what is waiting, then stops listening. Called when another film is opened.
    stop: async () => { leave(); removeEventListener('pagehide', leave); for (let i = 0; i < 100 && Object.keys(pending).length + Object.keys(inflight).length; i++) await wait(100); dead = true; offs.forEach(f => f()); },
    subscribe: f => { subs.add(f); return () => subs.delete(f); },
    get: () => snap,
    edit: (col, id, patch) => write([{ col, id, patch }], { tag: col + id + Object.keys(patch).join() }),
    batch: ops => write(ops),
    undo: () => { const u = undo.pop(); if (u) write(u.ops.map(o => ({ col: o.col, id: o.id, patch: o.was })), { track: false }); },
  };
};
window.newId = () => Math.random().toString(36).slice(2, 10);
}
