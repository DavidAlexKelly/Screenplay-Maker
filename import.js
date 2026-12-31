// Script importer. Reads PDF, Fountain or plain text in this browser and turns it into scenes, characters and places.
{
const { useState, useRef } = React, html = htm.bind(React.createElement), M = Model;
const HEAD = /^\s*(?:\d+[A-Z]?[.)]?\s+)?\.?((?:INT|EXT|EST)\.?\s*\/\s*(?:INT|EXT)|I\s*\/\s*E|INT|EXT|EST)(?:\.|\s)\s*(.+)$/i;
const LIGHT = [[/\b(DAWN|SUNRISE|FIRST LIGHT)\b/, 'DAWN'], [/\b(DUSK|SUNSET|TWILIGHT|EVENING|MAGIC HOUR)\b/, 'DUSK'], [/\b(NIGHT|MIDNIGHT)\b/, 'NIGHT'], [/\b(DAY|MORNING|AFTERNOON|NOON|MIDDAY)\b/, 'DAY']];
const SAME = /\b(CONTINUOUS|CONTINUED|LATER|SAME|MOMENTS?)\b/, HOUR = { DAWN: 5, DAY: 10, DUSK: 20, NIGHT: 22 };
const SMALL = /^(a|an|the|of|in|on|at|and|to|by|for|with|near|from)$/;
const nice = s => s.toLowerCase().replace(/[^\s\-\/.("]+/g, (w, i) => i && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1)).replace(/\b(Ii|Iii|Iv|Vi)\b/g, x => x.toUpperCase());
const JUNK = /^(\(?MORE\)?|\(?CONTINUED:?\)?( \(\d+\))?|\d+[A-Z]?\.?|\*+|.*\bREV(ISED|\.)? \d.*)$/i;

// ---- PDF: rebuild lines and their left edge from the positions of the text ----
const need = src => new Promise((ok, no) => { if ([...document.scripts].some(s => s.src === src && s.dataset.ok)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = () => { s.dataset.ok = 1; ok(); }; s.onerror = () => no({ message: 'The PDF reader didn’t load. Check your connection, or paste the text instead.' }); document.head.append(s); });
const readPdf = async (buf, tell) => {
  const at = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  await need(at + 'pdf.min.js'); await need(at + 'pdf.worker.min.js');   // the worker file loaded here runs on the page, so no cross-site worker is needed
  let doc; try { doc = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; } catch (e) { throw { message: e?.name === 'PasswordException' ? 'That PDF is password-protected.' : 'That PDF couldn’t be read.' }; }
  const lines = [], empty = [];
  for (let p = 1; p <= doc.numPages; p++) {
    tell(`Reading page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p), h = page.getViewport({ scale: 1 }).height, rows = {}; let n = 0;
    for (const i of (await page.getTextContent()).items) { if (!i.str?.trim()) continue; n += i.str.trim().length; const y = Math.round(i.transform[5] / 3); (rows[y] || rows[y - 1] || rows[y + 1] || (rows[y] = [])).push({ x: i.transform[4], w: i.width, s: i.str, y: i.transform[5] }); }
    if (n < 40) empty.push(p);
    Object.values(rows).map(r => r.sort((a, b) => a.x - b.x)).sort((a, b) => b[0].y - a[0].y).forEach(r => {
      while (r.length > 1 && /^\d+[A-Z]?\.?$/.test(r[0].s.trim()) && r[1].x - r[0].x > 15) r.shift();
      while (r.length > 1 && /^(\d+[A-Z]?\.?|\*+)$/.test(r[r.length - 1].s.trim()) && r[r.length - 1].x > 400) r.pop();
      let s = '', end = null; r.forEach(i => { s += (end !== null && i.x - end > 1.5 && !s.endsWith(' ') ? ' ' : '') + i.s; end = i.x + i.w; });
      lines.push({ x: r[0].x + (/^\s*/.exec(r[0].s)[0].length) * 7.2, y: r[0].y, p, t: s.replace(/\s+/g, ' ').trim(), edge: r[0].y > h - 58 || r[0].y < 40 });
    });
  }
  if (!lines.length || empty.length > doc.numPages / 2) throw { message: 'This PDF looks scanned, so there is no text to read. A version with selectable text will work.' };
  let name = ''; try { name = ((await doc.getMetadata()).info.Title || '').replace(/\.(pdf|docx?|fdr|fdx)$/i, '').trim(); } catch { }
  return { lines, pages: doc.numPages, empty, name: /[a-z]{3}/i.test(name) && !/untitled|microsoft|^doc/i.test(name) ? name : '' };
};

// ---- laid-out lines to Fountain-style text ----
const layout = lines => {
  lines = lines.filter(l => l.t && !JUNK.test(l.t) && !(l.edge && l.t.length < 60 && !HEAD.test(l.t)));
  const count = {}; lines.filter(l => HEAD.test(l.t)).forEach(l => { const k = Math.round(l.x / 6) * 6; count[k] = (count[k] || 0) + 1; });
  const left = +Object.keys(count).sort((a, b) => count[b] - count[a])[0] || Math.min(...lines.map(l => l.x));
  const out = []; let last = null, kind = '';
  for (const l of lines) {
    const d = l.x - left, caps = l.t === l.t.toUpperCase() && /[A-Z]/.test(l.t), gap = last && (l.p === last.p ? last.y - l.y > 19 : /[.!?:"”)]$/.test(last.t));
    let k = HEAD.test(l.t) && d < 40 ? 'head' : /TO:$|^FADE (IN|OUT)/.test(l.t) && caps ? 'trans' : d > 95 && caps && l.t.length < 42 && !/^\(/.test(l.t) ? 'cue' : /cue|paren|dial/.test(kind) && d > 25 && !gap ? (/^\(/.test(l.t) || (kind === 'paren' && !/\)$/.test(last.t)) ? 'paren' : 'dial') : d > 40 && /dial|paren/.test(kind) && l.p !== last?.p ? 'dial' : 'act';
    if (k === kind && /act|dial|paren/.test(k) && !(k === 'act' && gap) && out.length) out[out.length - 1] += (/\w-$/.test(last.t) ? '' : ' ') + l.t;
    else { if (!/paren|dial/.test(k) && out.length) out.push(''); out.push(l.t); }
    kind = k; last = l;
  }
  return out.join('\n');
};
const fromText = raw => {
  const L = raw.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'), full = L.filter(l => l.trim()), deep = full.filter(l => /^ {15,}\S/.test(l)).length;
  if (deep < full.length * .08) return L.map(l => l.trimEnd()).join('\n');
  let y = 0; return layout(L.map(l => { y -= 12; return { x: /^ */.exec(l)[0].length * 7.2, y, p: 1, t: l.replace(/^(\s*)\d+[A-Z]?\s+(?=(INT|EXT|I\/E))/, '$1').replace(/\s{3,}\d+[A-Z]?\.?\s*$/, '').trim() }; }).filter(l => l.t));
};

// ---- Fountain-style text to a film ----
const build = (text, title) => {
  const parts = [], acts = []; let cur = null, act = null;
  const tm = /^title:\s*(.+)$/im.exec(text.slice(0, 2000));
  for (const l of text.split('\n')) {
    const s = /^#\s+(.+)$/.exec(l.trim()), h = HEAD.exec(l);
    if (s) { act = 'i' + acts.length; acts.push({ id: act, name: s[1] }); cur = null; continue; }
    if (h && l.trim().length < 140) { cur = { ie: /^E/i.test(h[1]) && !/INT/i.test(h[1]) ? 'EXT' : 'INT', mix: /\//.test(h[1]), raw: h[2].replace(/\s+\d+[A-Z]?$/, '').trim(), full: l.trim(), act, body: [] }; parts.push(cur); continue; }
    if (cur) cur.body.push(l);
  }
  if (!parts.length) throw { message: 'No scene headings found. The importer looks for lines starting INT. or EXT.' };
  const people = {}, places = {}, talk = {}, lastLight = { v: 'DAY' };
  const scenes = parts.map((c, i) => {
    const up = c.raw.toUpperCase(), bits = c.raw.split(/\s+[-–—]+\s+|\s*--\s*/), light = LIGHT.find(([r]) => r.test(bits[bits.length - 1].toUpperCase())), same = SAME.test(up);
    while (bits.length > 1 && (LIGHT.some(([r]) => r.test(bits[bits.length - 1].toUpperCase())) || SAME.test(bits[bits.length - 1].toUpperCase()))) bits.pop();
    const tod = light ? light[1] : lastLight.v; lastLight.v = tod;
    const name = nice(bits.join(', ').replace(/[.\s]+$/, '')), pk = name.toLowerCase(); const pid = (places[pk] ||= { id: newId(), name, area: '' }).id;
    const script = (c.mix ? c.full + '\n\n' : '') + c.body.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const els = M.parseScript(script), said = {};
    els.filter(e => e.k === 'cue').forEach(e => { const n = M.cueName(e.t).replace(/[:.,]+$/, '').trim(); if (n && n.split(' ').length < 5 && !HEAD.test(n)) said[n] = (said[n] || 0) + 1; });
    for (const n in said) { people[n] ||= { id: newId(), name: nice(n), asCue: true }; talk[n] = (talk[n] || 0) + said[n]; }
    const first = els.find(e => e.k === 'action')?.t || els.find(e => e.k === 'dialogue')?.t || '';
    return { c, tod, same: same && !light, place: pid, script, said, name, els, summary: first.length > 170 ? first.slice(0, 167).replace(/\s+\S*$/, '') + '…' : first };
  });
  const names = Object.keys(people).filter(n => n.length > 3), res = Object.fromEntries(names.map(n => [n, new RegExp('(^|[^\\w])' + n.replace(/[^\w\s]/g, '\\$&') + '([^\\w]|$)', 'i')]));
  const len = scenes.map(s => Math.max(5, Math.round(M.scriptPages(s.script) * 60))), all = len.reduce((a, b) => a + b, 0);
  if (!acts.length) acts.push({ id: 'a1', name: 'Act one' }, { id: 'a2', name: 'Act two' }, { id: 'a3', name: 'Act three' });
  const given = scenes.some(s => s.c.act); let run = 0, day = Date.UTC(2026, 5, 1), clock = null, prev = '';
  const S = {}; scenes.forEach((s, i) => {
    const action = s.els.filter(e => e.k === 'action').map(e => e.t).join(' '), who = Object.keys(s.said); names.forEach(n => { if (!who.includes(n) && res[n].test(action)) who.push(n); });
    const pin = !s.same && s.tod !== prev; let at;
    if (pin) { at = day + HOUR[s.tod] * 36e5; if (clock !== null && at < clock) { day += 864e5; at += 864e5; } clock = at; } prev = s.tod;
    const mid = (run + len[i] / 2) / all; run += len[i]; const story = Math.max(1, Math.round(len[i] / 60)); clock += story * 6e4;
    const id = newId(); S[id] = { id, pos: (i + 1) * 1000, act: given ? s.c.act || acts[0].id : mid < .25 ? 'a1' : mid < .75 ? 'a2' : 'a3', title: s.name, summary: s.summary, why: '', script: s.script, people: who.map(n => people[n].id), notes: [], place: s.place, ie: s.c.ie, tod: s.tod, dur: len[i], durMode: 'script', gap: 0, storyLen: story, pinned: pin, at: pin ? M.toLocal(at) : '', flashback: false, status: 'draft' };
  });
  const by = l => Object.fromEntries(l.map(x => [x.id, x]));
  Object.keys(people).sort((a, b) => talk[b] - talk[a]).forEach((n, i) => { people[n].hue = Fmt.HUES[i % Fmt.HUES.length]; });
  Object.keys(people).forEach(n => { people[n].notes = `Speaks ${talk[n]} ${talk[n] === 1 ? 'time' : 'times'} in the imported script.`; });
  return { talk, film: { project: { main: { id: 'main', title: title || tm?.[1] || '', logline: '', storyStart: '2026-06-01T09:00', acts } }, scenes: S, people: by(Object.values(people)), places: by(Object.values(places)), notes: {} }, stats: { scenes: scenes.length, people: Object.keys(people).length, places: Object.keys(places).length, sec: all, top: Object.entries(talk).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n]) => people[n].name) } };
};

const ImportForm = ({ films, open, close }) => {
  const [text, setText] = useState(''), [title, setTitle] = useState(''), [out, setOut] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [warn, setWarn] = useState(''), file = useRef();
  const guard = async f => { setErr(''); try { await f(); } catch (e) { setErr(e?.message || 'That didn’t work. Try again.'); } setBusy(''); };
  const show = (t, name) => { const r = build(t, ''); setOut(r); setTitle(r.film.project.main.title || name || 'Imported script'); };
  const pick = e => { const f = e.target.files[0]; e.target.value = ''; if (f) guard(async () => { setBusy('Reading…'); setWarn(''); const name = nice(f.name.replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' '));
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { const r = await readPdf(await f.arrayBuffer(), setBusy); if (r.empty.length > 1) setWarn(`No text found on pages ${r.empty.slice(0, 8).join(', ')}. They may be scans.`); show(layout(r.lines), r.name || name); }
    else if (/\.(docx?|fdx|rtf|pages)$/i.test(f.name)) throw { message: 'Export that file as a PDF, Fountain or plain text first.' }; else show(fromText(await f.text()), name); }); };
  const sample = () => guard(async () => { setBusy('Opening Macbeth…'); const r = await fetch('macbeth.fountain'); if (!r.ok) throw { message: 'The sample couldn’t be opened.' }; show(await r.text(), 'Macbeth'); });
  const save = () => guard(async () => { if (!title.trim()) throw { message: 'Give the film a title.' }; const id = await films.create(title.trim(), out.film, (n, all) => setBusy(`Saving ${n} of ${all}…`)); open(id); });
  const s = out?.stats;
  return html`<div className="modal" role="dialog" aria-modal="true" aria-label="Import a script"><div className="import"><h2>Import a script</h2>${!out ? html`<p>Choose a PDF, Fountain or text file. It’s read here in your browser, then saved to your private app as a new film.</p>
    <div className="chips"><button className="main" disabled=${!!busy} onClick=${() => file.current.click()}>${busy || 'Choose a file'}</button><button disabled=${!!busy} onClick=${sample}>Use Macbeth as a sample</button></div><input ref=${file} id="script-file" type="file" accept=".pdf,.fountain,.txt,.md,.spmd,application/pdf,text/plain" hidden aria-label="Script file" onChange=${pick} />
    <div className="f"><label htmlFor="paste">Or paste the script</label><textarea id="paste" rows="6" value=${text} onChange=${e => setText(e.target.value)} placeholder="INT. KITCHEN - NIGHT" /></div>` : html`<div className="f"><label htmlFor="it">Film title</label><input id="it" value=${title} onChange=${e => setTitle(e.target.value)} /></div>
    <div className="stats"><span><b>${s.scenes}</b>scenes</span><span><b>${s.people}</b>characters</span><span><b>${s.places}</b>places</span><span><b>${M.clock(s.sec)}</b>estimated</span></div><p className="sm">Speaks most: ${s.top.join(', ')}</p><p className="sm">Acts are split by length unless the script marks them. Story dates are placeholders worked out from day and night. You can change everything afterwards.</p>${warn && html`<p className="warn">${warn}</p>`}`}
    <p className="warn" aria-live="polite">${err}</p><div className="chips">${out ? html`<button className="main" disabled=${!!busy} onClick=${save}>${busy || 'Create film'}</button><button disabled=${!!busy} onClick=${() => setOut(null)}>Choose another</button>` : html`<button disabled=${!!busy || !text.trim()} onClick=${() => guard(async () => show(fromText(text), ''))}>Read pasted script</button>`}<button disabled=${!!busy} onClick=${close}>Cancel</button></div></div></div>`;
};
window.Importer = { ImportForm, build, layout, fromText, readPdf };
}
