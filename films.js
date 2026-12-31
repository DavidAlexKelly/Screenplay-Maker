// More than one film. The first film lives at the top level of the database; others live under films/<id>/.
{
const { useState, useEffect, useRef, useSyncExternalStore } = React, html = htm.bind(React.createElement), M = Model;
const COLS = ['project', 'scenes', 'people', 'places', 'notes'], ACTS = [{ id: 'a1', name: 'Act one' }, { id: 'a2', name: 'Act two' }, { id: 'a3', name: 'Act three' }];
const L = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const prefix = id => id === 'first' ? '' : `films/${id}/`;
const retry = async f => { for (let n = 0; ; n++) { try { return await f(); } catch (e) { if (n > 4 || /invalid|quota|revoked|granted/.test(e?.code || '')) throw e; await new Promise(r => setTimeout(r, 600 * 2 ** n + Math.random() * 300)); } } };
const pool = async (list, f) => { const q = [...list]; await Promise.all([1, 2, 3].map(async () => { while (q.length) await f(q.shift()); })); };

const createFilms = () => {
  let db = null, mode = 'loading', rows = {}, first = null, got = 0, snap = { mode, list: [] }; const subs = new Set();
  const emit = () => { snap = { mode, list: [...(first ? [{ id: 'first', title: first.title, logline: first.logline }] : []), ...Object.values(rows).sort((a, b) => (a.made || 0) - (b.made || 0))] }; subs.forEach(f => f()); };
  const local = () => { rows = L.get('desk-films') || {}; first = L.get('desk-local')?.project?.main || null; };
  (async () => {
    const slow = setTimeout(() => { if (mode === 'loading') { mode = 'slow'; emit(); } }, 10000);
    try { db = window.claude?.use ? await window.claude.use('db') : null; } catch { }
    if (!db) { clearTimeout(slow); mode = 'local'; local(); return emit(); }
    const seen = (bit, s) => { if (!s.metadata.fromCache) got |= bit; if (got === 3) { clearTimeout(slow); mode = 'ready'; } emit(); }, bad = () => { clearTimeout(slow); mode = 'failed'; emit(); };
    db.collection('films').limit(500).onSnapshot(s => { rows = Object.fromEntries(s.docs.map(d => [d.id, { ...d.data(), id: d.id }])); seen(1, s); }, bad);
    db.doc('project/main').onSnapshot(s => { first = s.exists ? s.data() : null; seen(2, s); }, bad);
  })();
  const load = async id => { if (!db) return L.get('desk-local' + (prefix(id) && ':' + id)) || {}; const out = {}; for (const c of COLS) { const s = await retry(() => db.collection(prefix(id) + c).limit(1000).get()); out[c] = Object.fromEntries(s.docs.map(d => [d.id, { ...d.data(), id: d.id }])); } return out; };
  const saveLocal = () => { L.set('desk-films', rows); emit(); };
  return {
    subscribe: f => { subs.add(f); return () => subs.delete(f); }, get: () => snap, load,
    refresh: () => { if (mode === 'local') { local(); emit(); } },
    async create(title, data, tell) {
      const id = newId(), row = { id, title, logline: data?.project?.main?.logline || '', made: Date.now() };
      const D = data ? { ...data, project: { main: { ...(data.project?.main || {}), acts: data.project?.main?.acts || ACTS, id: 'main', title } } } : { project: { main: { id: 'main', title, logline: '', storyStart: M.toLocal(Date.now()).slice(0, 11) + '09:00', acts: ACTS } } };
      if (!db) { L.set('desk-local:' + id, D); rows[id] = row; saveLocal(); return id; }
      const all = COLS.flatMap(c => Object.entries(D[c] || {}).filter(([k]) => /^[\w-]+$/.test(k)).map(([k, v]) => [c + '/' + k, { ...v, id: k }]));
      let n = 0; await pool(all, async ([p, v]) => { await retry(() => db.doc(prefix(id) + p).set(v)); tell?.(++n, all.length); });
      await retry(() => db.doc('films/' + id).set(row));   // listed only once everything is in
      return id;
    },
    async rename(id, patch) { if (id === 'first') return; if (!db) { rows[id] = { ...rows[id], ...patch }; return saveLocal(); } try { await db.doc('films/' + id).update(patch); } catch { } },
    async remove(id) {
      if (!db) { L.set('desk-local' + (prefix(id) && ':' + id), null); delete rows[id]; local(); return saveLocal(); }
      const D = await load(id); await pool(COLS.slice(1).concat('project').flatMap(c => Object.keys(D[c]).map(k => c + '/' + k)), p => retry(() => db.doc(prefix(id) + p).delete()));
      if (id !== 'first') await retry(() => db.doc('films/' + id).delete());
    },
    // Every image any film uses. Throws if a film can't be read, so nothing is ever deleted on a guess.
    async imagesInUse() { const used = new Set(); for (const f of snap.list) { const D = await load(f.id); for (const c of COLS.slice(1)) for (const p of Object.values(D[c] || {})) (p.photos || []).forEach(x => used.add(x.id)); } return used; },
  };
};

const FilmCard = ({ f: row, films, open, act, cur }) => {
  const [d, setD] = useState(null), f = { ...row, ...(d?.project?.main ? { title: d.project.main.title, logline: d.project.main.logline } : {}) };
  useEffect(() => { let on = 1; films.load(f.id).then(D => on && setD(D), () => { }); return () => { on = 0; }; }, [f.id]);
  const tl = d && M.buildTimeline(Object.values(d.scenes || {}), d.project?.main || {}, d.places || {}, d.people || {}), done = tl ? tl.live.filter(s => (s.script || '').trim()).length : 0;
  return html`<article className="filmcard"><button className="poster" onClick=${() => open(f.id)} aria-label=${'Open ' + f.title}><span>${f.title || 'Untitled film'}</span><i>${tl?.live.map(s => html`<b key=${s.id} className=${tl.by[s.id].tone} style=${{ flexGrow: tl.by[s.id].dur }} />`)}</i></button>
    <p>${f.logline || 'No logline yet.'}</p><p className="sm">${tl ? `${tl.live.length} ${tl.live.length === 1 ? 'scene' : 'scenes'}, ${M.clock(tl.total)}, ${done} with script` : 'Reading…'}</p>
    <div className="chips"><button className="main" onClick=${() => open(f.id)}>${cur === f.id ? 'Continue' : 'Open'}</button><button onClick=${() => act('copy', f)}>Duplicate</button><button className="quiet danger" onClick=${() => act('delete', f)}>Delete</button></div></article>`;
};
const FilmsPage = ({ films, st, open, cur }) => {
  const [form, setForm] = useState(null), [name, setName] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [imp, setImp] = useState(false), file = useRef();
  const run = async (t, f) => { setBusy(t); setErr(''); try { await f(); setForm(null); } catch (e) { setErr(e?.code === 'quota_exceeded' ? 'Storage is full.' : 'That didn’t finish. Check your connection and try again.'); } setBusy(''); };
  const act = (k, f) => { setErr(''); setForm({ k, f }); setName(k === 'copy' ? f.title + ' (copy)' : ''); };
  const go = e => { e.preventDefault(); const { k, f, data } = form; if (k === 'delete') return run('Deleting…', () => films.remove(f.id)); if (!name.trim()) return setErr('Give the film a title.'); run(k === 'new' ? 'Creating…' : 'Copying every scene, character and place…', async () => open(await films.create(name.trim(), k === 'copy' ? await films.load(f.id) : data))); };
  const pick = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch { } if (!j || j.app !== 'story-desk' || !j.scenes) return setErr('That file isn’t a story desk backup.'); setErr(''); setForm({ k: 'file', data: j }); setName(j.project?.main?.title || ''); };
  return html`<main><div className="top"><h1>Your films</h1><div className="chips"><button className="main" onClick=${() => act('new')}>New film</button><button onClick=${() => setImp(true)}>Import a script</button><button onClick=${() => file.current.click()}>New film from backup</button><input ref=${file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange=${pick} /></div></div>
    ${err && !form && html`<p className="warn" role="alert">${err}</p>`}
    <div className="films">${st.list.map(f => html`<${FilmCard} key=${f.id} f=${f} films=${films} open=${open} act=${act} cur=${cur} />`)}</div>${!st.list.length && html`<p>No films yet. Start one and it will appear here.</p>`}
    ${imp && html`<${Importer.ImportForm} films=${films} open=${open} close=${() => setImp(false)} />`}
    ${form && html`<div className="modal" role="dialog" aria-modal="true" aria-label="Film"><form onSubmit=${go}>${form.k === 'delete' ? html`<p>Delete <b>${form.f.title}</b> and all its scenes, scripts, characters and places? This can’t be undone.</p>` : html`<div className="f"><label htmlFor="ft">${form.k === 'copy' ? 'Title for the copy' : 'Film title'}</label><input id="ft" autoFocus value=${name} onChange=${e => { setName(e.target.value); setErr(''); }} aria-describedby="fe" /></div>`}<p id="fe" className="warn" aria-live="polite">${err}</p><div className="chips"><button className=${form.k === 'delete' ? 'danger' : 'main'} disabled=${!!busy}>${busy || { delete: 'Delete film', copy: 'Duplicate film', new: 'Create film', file: 'Create film' }[form.k]}</button><button type="button" disabled=${!!busy} onClick=${() => setForm(null)}>Cancel</button></div></form></div>`}</main>`;
};
window.Films = { createFilms, FilmsPage, prefix, remember: id => L.set('desk-film', id), last: () => L.get('desk-film') };
}
