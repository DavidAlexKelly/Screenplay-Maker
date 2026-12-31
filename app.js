// The interface. React with htm templates, so there is no build step: edit and reload.
{
const { useState, useEffect, useMemo, useRef, useSyncExternalStore, createContext, useContext } = React;
const html = htm.bind(React.createElement), M = Model, P = Photos, Ctx = createContext(null), use = () => useContext(Ctx);
const STATUS = { idea: 'Idea', draft: 'Draft', rework: 'Needs rework', locked: 'Locked', parked: 'Parked' };
const NOTE = ['Prop', 'Clue', 'Theme', 'Rule', '2026 problem', 'Question', 'Idea'];
const PERSON = [['role', 'Role in the story'], ['age', 'Age'], ['want', 'What they want', 2], ['need', 'What they need', 2], ['secret', 'What they hide', 2], ['arc', 'How they change', 3], ['fate', 'Where they end up', 2], ['voice', 'How they talk', 3], ['notes', 'Notes', 5]];
const PLACE = [['area', 'Area'], ['today', 'What it is like in 2026', 3], ['look', 'Look, sound and weather', 3], ['notes', 'Notes', 4]];
const go = h => { location.hash = h; };
const near = (a, b) => a == null ? (b == null ? 1000 : b - 1000) : b == null ? a + 1000 : (a + b) / 2;
// The short name used on cards and as a cue. Imported characters keep the name their script uses.
const nick = p => p.asCue || /^(the|count|professor|captain|doctor|dr|mr|mrs|miss|lady|lord|sir|old|young)\b/i.test(p.name) ? p.name : p.name.split(' ')[0];
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

const Field = ({ id, label, value, onChange, rows, type = 'text', children }) => html`<div className="f"><label htmlFor=${id}>${label}</label>${children || (rows
  ? html`<textarea id=${id} rows=${rows} value=${value ?? ''} onChange=${e => onChange(e.target.value)} />`
  : html`<input id=${id} type=${type} value=${value ?? ''} onChange=${e => onChange(e.target.value)} />`)}</div>`;
// Holds what is typed until Enter or leaving the box, so half-typed times never move the film.
const Late = ({ value, parse, show, onSave, ...p }) => {
  const [t, set] = useState(null);
  const done = () => { if (t !== null) { const v = parse(t); if (v !== null && v !== value) onSave(v); set(null); } };
  return html`<input ...${p} value=${t ?? show(value)} onFocus=${e => e.target.select()} onChange=${e => set(e.target.value)} onBlur=${done} onKeyDown=${e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') set(null); }} />`;
};
const Length = p => html`<${Late} ...${p} inputMode="numeric" parse=${t => { const v = M.parseClock(t); return v ? v : null; }} show=${M.clock} />`;
const Minutes = p => html`<${Late} ...${p} inputMode="numeric" parse=${t => /^\d+$/.test(t.trim()) ? +t : null} show=${v => String(v ?? 0)} />`;
const Pick = ({ id, label, all, chosen, onAdd }) => html`<select id=${id} aria-label=${label} value="" onChange=${e => e.target.value && onAdd(e.target.value)}><option value="">${label}</option>${all.filter(x => !chosen.includes(x.id)).map(x => html`<option key=${x.id} value=${x.id}>${x.name}</option>`)}<option value="+new">New…</option></select>`;
const Key = () => html`<div className="key"><span><i className="int-day" />Interior, day</span><span><i className="ext-day" />Exterior, day</span><span><i className="int-night" />Interior, night</span><span><i className="ext-night" />Exterior, night</span></div>`;
const Seen = ({ scenes }) => { const { tl } = use(); return html`<div className="seen" role="img" aria-label=${'Appears in scenes ' + (scenes.map(s => tl.by[s.id].n).join(', ') || 'none')}>${scenes.map(s => { const t = tl.by[s.id]; return html`<i key=${s.id} className=${t.tone} style=${{ left: t.start / tl.total * 100 + '%', width: t.dur / tl.total * 100 + '%', outline: '1px solid #1213' }} />`; })}</div>`; };
const SceneLinks = ({ scenes }) => { const { tl } = use(); return html`<div className="links">${scenes.map(s => { const t = tl.by[s.id]; return html`<a key=${s.id} href=${'#scene-' + s.id}><b className=${t.tone}>${t.n ?? '–'}</b><span>${s.title}</span><span className="sm" style=${{ marginLeft: 'auto' }}>${t.n ? M.clock(t.start) : 'parked'}</span></a>`; })}</div>`; };

const Film = ({ on }) => {
  const { tl, project } = use();
  return html`<div><div className="film">${tl.live.map(s => { const t = tl.by[s.id]; return html`<button key=${s.id} className=${t.tone + (on === s.id ? ' on' : '')} style=${{ flexGrow: t.dur }} title=${`${t.n}. ${s.title}, ${M.clock(t.start)}`} aria-label=${`Scene ${t.n}, ${s.title}`} onClick=${() => go('scene-' + s.id)}>${t.dur / tl.total > .02 ? t.n : ''}</button>`; })}</div>
  <div className="acts">${project.acts.map(a => { const d = tl.live.filter(s => s.act === a.id).reduce((n, s) => n + tl.by[s.id].dur, 0); return d ? html`<span key=${a.id} style=${{ flexGrow: d }}>${a.name}, ${Math.round(d / 60)} min</span>` : null; })}</div></div>`;
};

const Card = ({ s, drag, setDrag, drop }) => {
  const { tl, D, move } = use(), t = tl.by[s.id], [over, setOver] = useState(false);
  return html`<article className=${'card' + (over ? ' over' : '') + (drag === s.id ? ' drag' : '')} draggable=${true}
    onDragStart=${e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); setDrag(s.id); }} onDragEnd=${() => setDrag(null)}
    onDragOver=${e => { if (drag) { e.preventDefault(); setOver(drag !== s.id); } }} onDragLeave=${() => setOver(false)} onDrop=${e => { e.preventDefault(); e.stopPropagation(); setOver(false); drop(s.act, s.id, s.status === 'parked'); }}>
    <header className=${t.tone}><span>${t.n ? t.n + '  ' + M.clock(t.start) : 'Parked'}</span><span>${M.clock(t.dur)}</span></header>
    ${P.mainOf(s) && html`<a href=${'#scene-' + s.id} draggable=${false} tabIndex="-1" aria-hidden="true"><img className="still" src=${P.src(P.mainOf(s).id)} alt="" loading="lazy" draggable=${false} /></a>`}
    <div className="body"><h3><a href=${'#scene-' + s.id} draggable=${false}>${s.title || 'Untitled scene'}</a></h3>
      <p>${s.summary || 'No summary yet.'}</p>
      <div className="chips">${D.places[s.place] && html`<a className="chip place" draggable=${false} href=${'#place-' + s.place}>${D.places[s.place].name}</a>`}${(s.people || []).filter(i => D.people[i]).map(i => html`<a key=${i} className="chip" draggable=${false} href=${'#person-' + i}>${P.mainOf(D.people[i]) && html`<${P.Thumb} p=${D.people[i]} kind="tiny" />`}${nick(D.people[i])}</a>`)}</div>
      ${t.warn.length > 0 && html`<span className="warn">Timing problem</span>`}</div>
    <footer><span><b className="tag">${STATUS[s.status] || 'Draft'}</b>, ${t.pages ? t.pages.toFixed(1) + ' pages' : 'no script'}</span>
      ${t.n && html`<button aria-label=${'Move ' + s.title + ' earlier'} disabled=${t.n === 1} onClick=${() => move(s.id, -1)}>←</button><button aria-label=${'Move ' + s.title + ' later'} disabled=${t.n === tl.live.length} onClick=${() => move(s.id, 1)}>→</button>`}</footer></article>`;
};

const Board = () => {
  const { tl, project, D, S, lists, addScene, place } = use();
  const [q, setQ] = useState(''), [who, setWho] = useState(''), [st, setSt] = useState(''), [drag, setDrag] = useState(null), [ov, setOv] = useState('');
  const hit = s => (!q || (s.title + ' ' + s.summary + ' ' + s.script).toLowerCase().includes(q.toLowerCase())) && (!who || (s.people || []).includes(who) || s.place === who) && (!st || (st === 'empty' ? !(s.script || '').trim() : s.status === st));
  const drop = (act, before, park) => { if (drag && drag !== before) place(drag, act, before, park); setDrag(null); setOv(''); };
  const zone = (k, act, park) => ({ onDragOver: e => { if (drag) { e.preventDefault(); setOv(k); } }, onDragLeave: () => setOv(''), onDrop: e => { e.preventDefault(); drop(act, null, park); } });
  const setActs = acts => S.edit('project', 'main', { acts });
  const written = tl.live.filter(s => (s.script || '').trim()).length;
  return html`<div><div className="top"><div><input className="plain" aria-label="Film title" value=${project.title} onChange=${e => S.edit('project', 'main', { title: e.target.value })} /><input aria-label="Logline" placeholder="One-sentence version of the story" value=${project.logline || ''} onChange=${e => S.edit('project', 'main', { logline: e.target.value })} style=${{ marginTop: 6 }} /></div>
    <div className="stats"><span><b>${M.clock(tl.total)}</b>running time</span><span><b>${tl.live.length}</b>scenes</span><span><b>${written}</b>with script</span></div></div>
    <${Film} />
    <div className="tools"><input id="q" type="search" placeholder="Search scenes and script" aria-label="Search scenes and script" value=${q} onChange=${e => setQ(e.target.value)} />
      <select id="who" aria-label="Filter by character or place" value=${who} onChange=${e => setWho(e.target.value)}><option value="">Everyone, everywhere</option><optgroup label="Characters">${lists.people.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</optgroup><optgroup label="Places">${lists.places.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</optgroup></select>
      <select id="st" aria-label="Filter by status" value=${st} onChange=${e => setSt(e.target.value)}><option value="">Any status</option><option value="empty">No script yet</option>${Object.entries(STATUS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select><${Key} /></div>
    ${project.acts.map((a, i) => { const all = tl.live.filter(s => s.act === a.id), list = all.filter(hit), d = all.reduce((n, s) => n + tl.by[s.id].dur, 0);
      return html`<section key=${a.id} ...${zone(a.id, a.id, false)}><div className="acthead"><input className="plain act" aria-label="Act name" value=${a.name} onChange=${e => setActs(project.acts.map(x => x.id === a.id ? { ...x, name: e.target.value } : x))} /><span>${plural(all.length, 'scene')}, ${M.clock(d)}</span><button onClick=${() => addScene(a.id)}>Add scene</button>${!all.length && project.acts.length > 1 && html`<button className="quiet danger" onClick=${() => setActs(project.acts.filter(x => x.id !== a.id))}>Remove act</button>`}</div>
        <div className="cards">${list.map(s => html`<${Card} key=${s.id} s=${s} drag=${drag} setDrag=${setDrag} drop=${drop} />`)}${!list.length && html`<p className="sm">${all.length ? 'No scenes match the filters.' : 'Drag a scene here, or add one.'}</p>`}</div></section>`; })}
    <p style=${{ marginTop: 18 }}><button onClick=${() => setActs([...project.acts, { id: newId(), name: 'New act' }])}>Add act</button></p>
    <section className=${'drop' + (ov === 'park' ? ' over' : '')} ...${zone('park', null, true)}><h2>Parked scenes</h2><p className="sm" style=${{ margin: '4px 0 12px' }}>Drag scenes here to take them out of the film without losing them. They don’t count towards the running time.</p><div className="cards">${tl.parked.filter(hit).map(s => html`<${Card} key=${s.id} s=${s} drag=${drag} setDrag=${setDrag} drop=${drop} />`)}</div></section></div>`;
};

const Page = ({ s }) => {
  const { tl, D } = use(), els = M.parseScript(s.script), t = tl.by[s.id];
  return html`<div>${els[0]?.k !== 'heading' && html`<p className="heading">${M.heading(s, t, D.places)}</p>`}${els.length ? els.map((e, i) => html`<p key=${i} className=${e.k}>${e.t}</p>`) : html`<p className="miss">${s.title}. Not written yet.</p>`}</div>`;
};

const Scene = ({ id }) => {
  const { tl, D, S, lists, project, park, remove, create } = use(), s = D.scenes[id], ta = useRef(), [view, setView] = Fmt.useView('desk-scene-view', 'write'), [off, setOff] = useState({}), { cast } = use(), [pic, setPic] = useState(null), ph = P.usePhotos(S, 'scenes', id, use().say);
  if (!s) return html`<p>That scene no longer exists. <a href="#board">Back to the board</a></p>`;
  const t = tl.by[id], ed = p => S.edit('scenes', id, p), i = tl.live.findIndex(x => x.id === id), prev = tl.live[i - 1], next = i >= 0 && tl.live[i + 1];
  const insert = (txt, back = 0) => { const el = ta.current; if (!el) return; const v = s.script || '', a = el.selectionStart, b = el.selectionEnd, before = v.slice(0, a), gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n', add = gap + txt; ReactDOM.flushSync(() => ed({ script: before + add + v.slice(b) })); el.focus(); el.selectionStart = el.selectionEnd = a + add.length - back; };
  const missing = M.cues(s.script).map(c => ({ c, p: M.matchPerson(c, lists.people) })).filter(x => !x.p || !(s.people || []).includes(x.p.id));
  const addTo = (f, col) => v => { const nid = v === '+new' ? create(col) : v; ed({ [f]: [...(s[f] || []), nid] }); };
  const chips = (f, col, kind) => html`<div className="chips">${(s[f] || []).filter(x => D[col][x]).map(x => html`<span key=${x} className="chip">${P.mainOf(D[col][x]) && html`<${P.Thumb} p=${D[col][x]} kind="tiny" />`}<a href=${`#${kind}-${x}`}>${D[col][x].name}</a>${f === 'people' && html`<button className="sm" aria-pressed=${(s.remote || []).includes(x)} title="On the phone, on a recording or cut to from elsewhere. Skips the travel check." onClick=${() => ed({ remote: (s.remote || []).includes(x) ? s.remote.filter(y => y !== x) : [...(s.remote || []), x] })}>elsewhere</button>`}<button aria-label=${'Remove ' + D[col][x].name} onClick=${() => ed({ [f]: s[f].filter(y => y !== x) })}>×</button></span>`)}</div>`;
  return html`<div><div className="top"><div><input className="plain" id="title" aria-label="Scene title" value=${s.title} onChange=${e => ed({ title: e.target.value })} /></div><div className="chips"><button disabled=${!prev} onClick=${() => go('scene-' + prev.id)}>Previous scene</button><button disabled=${!next} onClick=${() => go('scene-' + next.id)}>Next scene</button></div></div>
    <${Film} on=${id} />
    <div className="two"><section><div className=${'slug ' + t.tone}>${s.ie || 'INT'}. ${D.places[s.place] ? html`<a href=${'#place-' + s.place} title="Open this place">${D.places[s.place].name.toUpperCase()}</a>` : 'PLACE'} - ${t.tod}</div>
      <div className="cuebar"><button aria-pressed=${view === 'write'} onClick=${() => setView('write')}>Write</button><button aria-pressed=${view === 'page'} onClick=${() => setView('page')}>Page view</button><button aria-pressed=${view === 'colour'} onClick=${() => setView('colour')}>Formatted view</button>${view === 'write' && html`${(s.people || []).filter(x => D.people[x]).map(x => html`<button key=${x} title="Insert this character’s name" onClick=${() => insert(nick(D.people[x]).toUpperCase() + '\n')}>${nick(D.people[x])}</button>`)}<button onClick=${() => insert('CUT TO:\n\n')}>Cut to</button>`}</div>
      ${view === 'write' ? html`<textarea ref=${ta} id="script" className="script" aria-label="Script" spellCheck=${true} placeholder=${'Describe the action in plain lines.\n\nJACK\n(quietly)\nPut a name in capitals, then the dialogue underneath.'} value=${s.script || ''} onChange=${e => ed({ script: e.target.value })} />` : view === 'colour' ? html`<${Fmt.Legend} off=${off} setOff=${setOff} /><${Fmt.Formatted} head=${false} s=${s} t=${t} D=${D} cast=${cast} people=${lists.people} off=${off} />` : html`<div className="page"><${Page} s=${s} /></div>`}
      <p className="sm" style=${{ marginTop: 6 }}>${t.pages.toFixed(1)} pages, about ${M.clock(t.pages * 60)} of screen time</p>
      ${missing.map(({ c, p }) => html`<p key=${c} className="chips" style=${{ marginTop: 6 }}><span>${c} speaks but isn’t listed in this scene.</span><button onClick=${() => { const pid = p ? p.id : create('people', { name: c.charAt(0) + c.slice(1).toLowerCase() }); ed({ people: [...(s.people || []), pid] }); }}>${p ? 'Add ' + p.name : 'Create ' + c}</button></p>`)}</section>
    <aside className="side">
      <${Field} id="summary" label="What happens" rows=${5} value=${s.summary} onChange=${v => ed({ summary: v })} />
      <${Field} id="why" label="Why the film needs it" rows=${3} value=${s.why} onChange=${v => ed({ why: v })} />
      <div className="f"><span className="lab">Characters</span>${chips('people', 'people', 'person')}<${Pick} id="addp" label="Add a character" all=${lists.people} chosen=${s.people || []} onAdd=${addTo('people', 'people')} /></div>
      <div className="f"><label htmlFor="place">Place</label><select id="place" value=${s.place || ''} onChange=${e => ed({ place: e.target.value === '+new' ? create('places') : e.target.value })}><option value="">Not set</option>${lists.places.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}<option value="+new">New…</option></select>${D.places[s.place] && html`<a href=${'#place-' + s.place}>Open ${D.places[s.place].name}</a>`}</div>
      <div className="row"><${Field} id="ie" label="Setting"><select id="ie" value=${s.ie || 'INT'} onChange=${e => ed({ ie: e.target.value })}><option value="INT">Interior</option><option value="EXT">Exterior</option></select></${Field}>
        <${Field} id="tod" label="Light"><select id="tod" value=${s.tod || 'AUTO'} onChange=${e => ed({ tod: e.target.value })}><option value="AUTO">From story time</option>${['DAWN', 'DAY', 'DUSK', 'NIGHT'].map(x => html`<option key=${x} value=${x}>${x[0] + x.slice(1).toLowerCase()}</option>`)}</select></${Field}></div>
      <div className="box"><h3>Screen time</h3>${t.n && html`<p>${M.clock(t.start)} to ${M.clock(t.end)}</p>`}
        <${Field} id="dm" label="Length comes from"><select id="dm" value=${s.durMode || 'set'} onChange=${e => ed({ durMode: e.target.value })}><option value="set">A length I set</option><option value="script">The script, at a minute a page</option></select></${Field}>
        ${s.durMode !== 'script' ? html`<${Field} id="dur" label="Length (min:sec)"><${Length} id="dur" value=${s.dur} onSave=${v => ed({ dur: v })} /></${Field}>` : !t.pages && html`<p className="sm">Using ${M.clock(s.dur)} until there is some script.</p>`}</div>
      ${t.n && html`<div className="box"><h3>Story time</h3><p>${M.dayName(t.from)}, ${M.hhmm(t.from)} to ${M.hhmm(t.to)}</p>${t.warn.map(w => html`<p key=${w} className="warn">${w}</p>`)}<${StoryTime} s=${s} /></div>`}
      <div className="f"><span className="lab">Story notes</span>${chips('notes', 'notes', 'note')}<${Pick} id="addn" label="Link a note" all=${lists.notes} chosen=${s.notes || []} onAdd=${addTo('notes', 'notes')} /></div>
      <div className="row"><${Field} id="status" label="Status"><select id="status" value=${s.status || 'draft'} onChange=${e => e.target.value === 'parked' ? park(id) : ed({ status: e.target.value })}>${Object.entries(STATUS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select></${Field}>
        <${Field} id="act" label="Act"><select id="act" value=${s.act} onChange=${e => use2.place(id, e.target.value)}>${project.acts.map(a => html`<option key=${a.id} value=${a.id}>${a.name}</option>`)}</select></${Field}></div>
      <div className="chips"><button className="danger" onClick=${() => remove('scenes', id)}>Delete scene</button></div></aside></div><${P.Gallery} p=${s} ph=${ph} open=${setPic} />${pic && html`<${P.Viewer} p=${s} ph=${ph} at=${pic} open=${setPic} />`}</div>`;
};
const use2 = {};

const StoryTime = ({ s }) => {
  const { tl, S } = use(), t = tl.by[s.id], ed = p => S.edit('scenes', s.id, p);
  return html`<${Field} id="stm" label="Starts"><select id="stm" value=${s.pinned ? 'pin' : 'auto'} onChange=${e => ed(e.target.value === 'pin' ? { pinned: true, at: M.toLocal(t.from) } : { pinned: false })}><option value="auto">After the previous scene</option><option value="pin">At a fixed date and time</option></select></${Field}>
  <div className="row">${s.pinned ? html`<${Field} id="at" type="datetime-local" label="Date and time" value=${s.at} onChange=${v => v && ed({ at: v })} />` : html`<${Field} id="gap" label="Gap before (min)"><${Minutes} id="gap" value=${s.gap || 0} onSave=${v => ed({ gap: v })} /></${Field}>`}<${Field} id="sl" label="Lasts (min)"><${Minutes} id="sl" value=${s.storyLen || 10} onSave=${v => ed({ storyLen: Math.max(1, v) })} /></${Field}></div>
  <label><input type="checkbox" style=${{ width: 20, minHeight: 20, verticalAlign: '-4px', marginRight: 8 }} checked=${!!s.flashback} onChange=${e => ed({ flashback: e.target.checked })} />Flashback, outside the main clock</label>`;
};

const Timeline = () => {
  const [mode, setMode] = useState('film');
  return html`<div><div className="top"><div><h1>Timeline</h1><p className="sm">${mode === 'film' ? 'Drag the right edge of a scene, or type a length. Everything after it moves.' : 'Scenes follow each other unless you fix a time. Change one and the rest shift with it.'}</p></div><div className="chips"><button aria-pressed=${mode === 'film'} onClick=${() => setMode('film')}>Screen time</button><button aria-pressed=${mode === 'story'} onClick=${() => setMode('story')}>Story time</button></div></div>${mode === 'film' ? html`<${FilmTime} />` : html`<${Story} />`}</div>`;
};
const FilmTime = () => {
  const { tl, S, lists } = use(), [z, setZ] = useState(26), [live, setLive] = useState(null), px = s => s / 60 * z, at = s => 124 + px(s);
  const rows = lists.people.map(p => ({ p, sc: tl.live.filter(s => (s.people || []).includes(p.id)) })).filter(r => r.sc.length).sort((a, b) => b.sc.length - a.sc.length);
  const step = z > 45 ? 1 : z > 18 ? 5 : 10, marks = Array.from({ length: Math.floor(tl.total / 60 / step) + 1 }, (_, i) => i * step);
  const grip = (e, s) => { e.preventDefault(); e.stopPropagation(); const x = e.clientX, d0 = tl.by[s.id].dur; let v = d0; const el = e.currentTarget; el.setPointerCapture(e.pointerId);
    el.onpointermove = m => { v = Math.max(5, Math.round((d0 + (m.clientX - x) / z * 60) / 5) * 5); setLive({ id: s.id, v }); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; setLive(null); if (v !== d0) S.edit('scenes', s.id, { dur: v, durMode: 'set' }); }; };
  let shift = 0;
  return html`<div><div className="tools"><label htmlFor="zoom">Zoom</label><input id="zoom" type="range" min="6" max="90" value=${z} onChange=${e => setZ(+e.target.value)} /><${Key} /></div>
  <div className="scroll" tabIndex="0" aria-label="Screen-time tracks"><div className="tl" style=${{ width: at(tl.total) + 40 }}><div className="ruler">${marks.map(m => html`<span key=${m} style=${{ left: at(m * 60) }}>${M.clock(m * 60)}</span>`)}</div>
    <div className="lane big">${tl.live.map(s => { const t = tl.by[s.id], d = live?.id === s.id ? live.v : t.dur, left = t.start + shift; if (live?.id === s.id) shift = d - t.dur; return html`<div key=${s.id} className=${'blk ' + t.tone} style=${{ left: at(left), width: px(d) }} onClick=${() => go('scene-' + s.id)} title=${s.title}>${t.n}. ${px(d) > 60 ? s.title : ''}${px(d) > 34 && html`<small>${M.clock(d)}</small>`}<span className="grip" onClick=${e => e.stopPropagation()} onPointerDown=${e => grip(e, s)} /></div>`; })}</div>
    ${rows.map(({ p, sc }) => html`<div key=${p.id} className="lane"><b>${p.name}</b>${sc.map(s => html`<i key=${s.id} className=${tl.by[s.id].tone} style=${{ left: at(tl.by[s.id].start), width: px(tl.by[s.id].dur) - 2 }} />`)}</div>`)}</div></div>
  <h2 style=${{ margin: '26px 0 8px' }}>Running order</h2><div className="scroll"><table><thead><tr><th></th><th>Scene</th><th>Starts</th><th>Length</th><th>Ends</th></tr></thead><tbody>${tl.live.map(s => { const t = tl.by[s.id]; return html`<tr key=${s.id}><td className=${'n ' + t.tone}>${t.n}</td><td><a href=${'#scene-' + s.id}>${s.title}</a></td><td>${M.clock(t.start)}</td><td>${s.durMode === 'script' && t.pages ? html`${M.clock(t.dur)} <span className="sm">from script</span>` : html`<${Length} aria-label=${'Length of ' + s.title} value=${s.dur} onSave=${v => S.edit('scenes', s.id, { dur: v })} />`}</td><td>${M.clock(t.end)}</td></tr>`; })}</tbody></table></div></div>`;
};
const Story = () => {
  const { tl, S, project, lists, D } = use(), DAY = 864e5, [who, setWho] = useState(''), days = {};
  const shown = tl.live.filter(s => !who || (s.people || []).includes(who));
  shown.forEach(s => { const k = Math.floor(tl.by[s.id].from / DAY) * DAY; (days[k] = days[k] || []).push(s); });
  return html`<div><div className="tools"><label htmlFor="ss">Story begins</label><input id="ss" type="datetime-local" value=${project.storyStart} onChange=${e => e.target.value && S.edit('project', 'main', { storyStart: e.target.value })} /><select id="whos" aria-label="Follow one character" value=${who} onChange=${e => setWho(e.target.value)}><option value="">Follow everyone</option>${lists.people.map(p => html`<option key=${p.id} value=${p.id}>Follow ${p.name}</option>`)}</select><${Key} /></div>
  ${tl.warn.length > 0 ? html`<div className="box"><h3>${plural(tl.warn.length, 'timing problem')}</h3>${tl.warn.map((w, i) => html`<p key=${i}><a href=${'#scene-' + w.id}>${w.n}. ${w.title}</a>: ${w.t}</p>`)}<p className="sm">Travel times are rough estimates from map positions.</p></div>` : html`<p className="sm">No timing problems. Everyone has time to get where they need to be.</p>`}
  ${Object.keys(days).sort((a, b) => a - b).map(k => html`<section className="day" key=${k}><h2>${M.dayName(+k)}</h2><div className="hours">${days[k].map(s => { const t = tl.by[s.id]; return html`<a key=${s.id} href=${'#scene-' + s.id} className=${t.tone} title=${s.title} style=${{ left: (t.from - k) / DAY * 100 + '%', width: `max(16px, ${Math.min(DAY - (t.from - k), t.to - t.from) / DAY * 100}%)` }}>${t.n}</a>`; })}</div><div className="hl"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
    <div className="scroll"><table><thead><tr><th></th><th>Starts</th><th>Scene</th><th>Place</th><th>Gap before</th><th>Lasts</th><th>Fixed time</th></tr></thead><tbody>${days[k].map(s => { const t = tl.by[s.id]; return html`<tr key=${s.id}><td className=${'n ' + t.tone}>${t.n}</td><td>${M.hhmm(t.from)}</td><td><a href=${'#scene-' + s.id}>${s.title}</a>${t.warn.length > 0 && html`<span className="warn"> Check timing</span>`}</td><td>${D.places[s.place]?.name || ''}</td><td>${s.pinned ? html`<span className="sm">fixed</span>` : html`<${Minutes} aria-label=${'Gap before ' + s.title} value=${s.gap || 0} onSave=${v => S.edit('scenes', s.id, { gap: v })} />`}</td><td><${Minutes} aria-label=${'Story length of ' + s.title} value=${s.storyLen || 10} onSave=${v => S.edit('scenes', s.id, { storyLen: Math.max(1, v) })} /></td><td>${s.pinned ? html`<div style=${{ display: 'flex', gap: 6 }}><input type="datetime-local" aria-label=${'Fixed time of ' + s.title} value=${s.at} onChange=${e => e.target.value && S.edit('scenes', s.id, { at: e.target.value })} /><button onClick=${() => S.edit('scenes', s.id, { pinned: false })}>Unfix</button></div>` : html`<button onClick=${() => S.edit('scenes', s.id, { pinned: true, at: M.toLocal(t.from) })}>Fix</button>`}</td></tr>`; })}</tbody></table></div></section>`)}</div>`;
};

const KIND = { people: { k: 'person', one: 'character', many: 'Characters', f: 'people' }, places: { k: 'place', one: 'place', many: 'Places' }, notes: { k: 'note', one: 'note', many: 'Story notes', f: 'notes' } };
const inScenes = (all, col, id) => all.filter(s => col === 'places' ? s.place === id : (s[KIND[col].f] || []).includes(id));
const List = ({ col }) => {
  const { lists, tl, create } = use(), K = KIND[col], [q, setQ] = useState(''), [ty, setTy] = useState('');
  const rows = lists[col].filter(p => (!q || JSON.stringify(p).toLowerCase().includes(q.toLowerCase())) && (!ty || p.type === ty)).map(p => ({ p, sc: inScenes(tl.live, col, p.id) }));
  if (col !== 'notes') rows.sort((a, b) => b.sc.length - a.sc.length);
  return html`<div><div className="top"><h1>${K.many}</h1><button className="main" onClick=${() => go(K.k + '-' + create(col))}>Add ${K.one}</button></div><div className="tools"><input id="ql" type="search" aria-label="Search" placeholder=${'Search ' + K.many.toLowerCase()} value=${q} onChange=${e => setQ(e.target.value)} />${col === 'notes' && html`<select id="ty" aria-label="Type of note" value=${ty} onChange=${e => setTy(e.target.value)}><option value="">All types</option>${NOTE.map(n => html`<option key=${n}>${n}</option>`)}</select>`}</div>
  <div className="list">${rows.map(({ p, sc }) => html`<div className=${'item ' + col} key=${p.id}><a href=${`#${K.k}-${p.id}`} tabIndex="-1" aria-hidden="true"><${P.Thumb} p=${p} /></a><div><h3><a href=${`#${K.k}-${p.id}`}>${p.name || 'Unnamed'}</a></h3><span className="sm">${col === 'notes' ? p.type : col === 'places' ? p.area : p.fate}</span></div><p>${(col === 'people' ? p.role : col === 'places' ? p.today || p.look : p.text) || 'Nothing written yet.'}</p><div><${Seen} scenes=${sc} /><span className="sm">${sc.length ? `${plural(sc.length, 'scene')}, ${M.clock(sc.reduce((n, s) => n + tl.by[s.id].dur, 0))}` : 'Not in any scene'}</span></div></div>`)}${!rows.length && html`<p className="sm">Nothing here yet.</p>`}</div></div>`;
};
const Detail = ({ col, id }) => {
  const { D, S, tl, lists, remove, create } = use(), K = KIND[col], p = D[col][id], [pic, setPic] = useState(null), ph = P.usePhotos(S, col, id, use().say);
  if (!p) return html`<p>That ${K.one} no longer exists. <a href=${'#' + col}>Back to ${K.many.toLowerCase()}</a></p>`;
  const ed = x => S.edit(col, id, x), sc = inScenes([...tl.live, ...tl.parked], col, id), live = sc.filter(s => s.status !== 'parked'), rel = p.links || [];
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  return html`<div><p style=${{ marginBottom: 10 }}><a href=${'#' + col}>${K.many}</a></p><div className=${'head ' + col}><${P.Hero} p=${p} ph=${ph} col=${col} open=${setPic} /><div><div className="top"><div><input className="plain" id="name" aria-label="Name" value=${p.name} onChange=${e => ed({ name: e.target.value })} /></div><button className="danger" onClick=${() => remove(col, id)}>Delete ${K.one}</button></div><p style=${{ marginBottom: 14 }}>${col === 'people' ? p.role : col === 'places' ? p.area : p.type}</p><${Seen} scenes=${live} /><p className="sm" style=${{ marginTop: 6 }}>${live.length ? `${plural(live.length, 'scene')}, ${M.clock(live.reduce((n, s) => n + tl.by[s.id].dur, 0))} on screen` : 'Not in any scene yet'}</p></div></div>
  <div className="two" style=${{ marginTop: 20 }}><div className="side">${col === 'notes' && html`<${Field} id="type" label="Type"><select id="type" value=${p.type} onChange=${e => ed({ type: e.target.value })}>${NOTE.map(n => html`<option key=${n}>${n}</option>`)}</select></${Field}><${Field} id="text" label="Note" rows=${9} value=${p.text} onChange=${v => ed({ text: v })} />`}
    ${(col === 'people' ? PERSON : col === 'places' ? PLACE : []).map(([k, l, r]) => html`<${Field} key=${k} id=${'f-' + k} label=${l} rows=${r} value=${p[k]} onChange=${v => ed({ [k]: v })} />`)}
    ${col === 'places' && html`<div className="row"><${Field} id="lat" label="Latitude"><${Late} id="lat" value=${p.lat ?? null} show=${v => v ?? ''} parse=${num} onSave=${v => ed({ lat: v })} /></${Field}><${Field} id="lng" label="Longitude"><${Late} id="lng" value=${p.lng ?? null} show=${v => v ?? ''} parse=${num} onSave=${v => ed({ lng: v })} /></${Field}></div><p className="sm">Positions are only used to check that characters have time to travel.</p>`}</div>
  <aside className="side"><div><h3>${sc.length ? plural(sc.length, 'scene') : 'Not in any scene yet'}</h3><${SceneLinks} scenes=${sc} /></div>
    ${col === 'people' && html`<${Fmt.Swatches} p=${p} cast=${use().cast} set=${h => ed({ hue: h })} />`}
    ${col === 'people' && html`<div className="f"><h3>Relationships</h3>${rel.map((r, i) => html`<div key=${r.to} className="f"><label htmlFor=${'r' + i}><a href=${'#person-' + r.to}>${D.people[r.to]?.name || 'Deleted character'}</a></label><div style=${{ display: 'flex', gap: 6 }}><input id=${'r' + i} value=${r.text} onChange=${e => ed({ links: rel.map((x, j) => j === i ? { ...x, text: e.target.value } : x) })} /><button aria-label="Remove relationship" onClick=${() => ed({ links: rel.filter((_, j) => j !== i) })}>×</button></div></div>`)}<${Pick} id="addr" label="Add a relationship" all=${lists.people} chosen=${[id, ...rel.map(r => r.to)]} onAdd=${v => ed({ links: [...rel, { to: v === '+new' ? create('people') : v, text: '' }] })} /></div>`}
    ${col !== 'people' && html`<div><h3>Characters seen here</h3><div className="chips" style=${{ marginTop: 6 }}>${[...new Set(sc.flatMap(s => s.people || []))].filter(x => D.people[x]).map(x => html`<a key=${x} className="chip" href=${'#person-' + x}>${D.people[x].name}</a>`)}</div></div>`}</aside></div><${P.Gallery} p=${p} ph=${ph} open=${setPic} />${pic && html`<${P.Viewer} p=${p} ph=${ph} at=${pic} open=${setPic} />`}</div>`;
};

const Script = () => {
  const { cast, lists } = use(), [view, setView] = Fmt.useView('desk-script-view', 'page'), [off, setOff] = useState({});
  const { tl, project, D, S, ask, say, films } = use(), [dl, setDl] = useState(null), file = useRef();
  useEffect(() => { let on = 1; window.claude?.use?.('downloads').then(d => on && setDl(() => d), () => { }); return () => { on = 0; }; }, []);
  const base = (project.title || 'script').replace(/[^\w -]/g, '').trim() || 'script';
  const out = async (ext, text) => { try { if (dl) { await dl.save({ filename: base + ext, data: text }); return; } } catch (e) { if (/declin|cancel|denied/i.test((e?.code || '') + (e?.message || ''))) return; } try { await navigator.clipboard.writeText(text); say('Copied to the clipboard'); } catch { say('This browser blocked the export'); } };
  const backup = () => JSON.stringify({ app: 'story-desk', saved: new Date().toISOString(), ...D }, null, 1);
  const load = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch { } if (!j || j.app !== 'story-desk' || !j.scenes) return say('That file isn’t a story desk backup');
    ask(`Replace everything here with the backup? It has ${plural(Object.keys(j.scenes).length, 'scene')}. You can undo this until you close the page.`, 'Replace everything', () => { const ops = []; for (const c of ['project', 'scenes', 'people', 'places', 'notes']) { for (const id in D[c]) if (!j[c]?.[id]) ops.push({ col: c, id, patch: null }); for (const id in j[c] || {}) if (/^[\w-]+$/.test(id)) ops.push({ col: c, id, patch: { ...j[c][id], id } }); } S.batch(ops); say('Backup restored', true); }); };
  const v = dl ? 'Download' : 'Copy';
  return html`<div><div className="top"><div><h1>Full script</h1><p className="sm">${tl.live.reduce((n, s) => n + tl.by[s.id].pages, 0).toFixed(1)} pages written, in the current running order</p></div><div className="chips"><button className="main" onClick=${() => out('.txt', M.toFountain(tl, project, D.places))}>${v} script</button><button onClick=${() => out('.md', M.toMarkdown(tl, project, D))}>${v} beat sheet</button><button onClick=${() => out('.json', backup())}>${v} backup</button><button onClick=${() => file.current.click()}>Restore backup</button><${P.Unused} D=${D} films=${films} ask=${ask} say=${say} /><input ref=${file} type="file" accept=".json,application/json" hidden onChange=${load} aria-label="Backup file" /></div></div>
  <p className="sm" style=${{ marginBottom: 14 }}>The script exports in Fountain format, which most screenwriting apps can import. Take a backup before a big restructure. Backups hold your text and which images go where, not the image files.</p>
  <div className="cuebar"><button aria-pressed=${view === 'page'} onClick=${() => setView('page')}>Page view</button><button aria-pressed=${view === 'colour'} onClick=${() => setView('colour')}>Formatted view</button></div>
  ${view === 'colour' ? html`<${Fmt.Legend} off=${off} setOff=${setOff} /><${Fmt.Cast} D=${D} cast=${cast} ids=${lists.people.map(p => p.id)} />${tl.live.map(s => html`<section key=${s.id} style=${{ marginTop: 26 }}><h3 style=${{ marginBottom: 8 }}><a href=${'#scene-' + s.id}>${tl.by[s.id].n}. ${s.title}</a></h3><${Fmt.Formatted} s=${s} t=${tl.by[s.id]} D=${D} cast=${cast} people=${lists.people} off=${off} /></section>`)}` : html`<div className="page">${tl.live.map(s => html`<div key=${s.id}><p style=${{ font: '600 16px var(--cond)' }}><a href=${'#scene-' + s.id}>${tl.by[s.id].n}. ${s.title}</a></p><${Page} s=${s} /></div>`)}</div>`}</div>`;
};

const NAV = [['board', 'Beat sheet'], ['timeline', 'Timeline'], ['people', 'Characters'], ['places', 'Places'], ['notes', 'Story notes'], ['script', 'Full script']];
const App = ({ S, films, fid }) => {
  const st = useSyncExternalStore(S.subscribe, S.get), D = st.data, [hash, setHash] = useState(location.hash.slice(1)), [toast, setToast] = useState(null), [modal, setModal] = useState(null);
  useEffect(() => { const f = () => { setHash(location.hash.slice(1)); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => { const f = e => { if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); S.undo(); } if (e.key === 'Escape') setModal(null); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 7000); return () => clearTimeout(t); }, [toast]);
  const project = { title: '', acts: [], storyStart: '2026-06-11T09:00', ...(D.project.main || {}) };
  useEffect(() => { const f = films.get().list.find(x => x.id === fid), m = D.project.main; if (!m || !f || fid === 'first' || !/ready|local/.test(st.mode) || (f.title === m.title && (f.logline || '') === (m.logline || ''))) return; const t = setTimeout(() => films.rename(fid, { title: m.title, logline: m.logline || '' }), 1200); return () => clearTimeout(t); }, [D.project.main?.title, D.project.main?.logline, st.mode]);
  const tl = useMemo(() => M.buildTimeline(Object.values(D.scenes), project, D.places, D.people), [D]);
  const cast = useMemo(() => Fmt.castOf(D.people, tl.live), [D]);
  const lists = useMemo(() => Object.fromEntries(['people', 'places', 'notes'].map(c => [c, Object.values(D[c]).sort((a, b) => (a.name || '').localeCompare(b.name || ''))])), [D]);
  if (st.mode === 'loading' || st.mode === 'failed') return html`<p className="wait" role="status">${st.msg || 'Opening your saved work…'}</p>`;
  const say = (t, undo) => setToast({ t, undo }), ask = (t, yes, f) => setModal({ t, yes, f });
  const create = (col, x = {}) => { const id = newId(); S.batch([{ col, id, patch: { name: 'New ' + KIND[col].one, ...(col === 'notes' ? { type: 'Idea', text: '' } : {}), ...x, id } }]); return id; };
  const addScene = act => { const mine = tl.live.filter(s => s.act === act), ai = project.acts.findIndex(a => a.id === act), last = mine[mine.length - 1] || [...tl.live].reverse().find(s => project.acts.findIndex(a => a.id === s.act) < ai), nx = last ? tl.live[tl.live.indexOf(last) + 1] : tl.live[0], id = newId();
    S.batch([{ col: 'scenes', id, patch: { id, title: 'New scene', act, pos: near(last?.pos, nx?.pos), dur: 120, durMode: 'set', script: '', summary: '', why: '', status: 'idea', people: [], notes: [], place: '', ie: 'INT', tod: 'AUTO', gap: 0, storyLen: 10, pinned: false, flashback: false } }]); go('scene-' + id); };
  const placeScene = (id, act, before, park) => { const cur = D.scenes[id]; if (park) { S.batch([{ col: 'scenes', id, patch: { status: 'parked', ...(cur.status !== 'parked' ? { was: cur.status } : {}) } }]); return say('Scene parked', true); }
    const rest = tl.live.filter(s => s.id !== id), ai = a => project.acts.findIndex(x => x.id === a); let i = before ? rest.findIndex(s => s.id === before) : rest.length;
    if (!before) { i = rest.findIndex(s => ai(s.act) > ai(act)); if (i < 0) i = rest.length; }
    S.batch([{ col: 'scenes', id, patch: { act, pos: near(rest[i - 1]?.pos, rest[i]?.pos), status: cur.status === 'parked' ? cur.was || 'draft' : cur.status } }]); };
  const move = (id, d) => { const L = tl.live, i = L.findIndex(s => s.id === id), o = L[i + d]; if (!o) return; if (o.act !== L[i].act) return S.batch([{ col: 'scenes', id, patch: { act: o.act } }]); const p = d < 0 ? near(L[i - 2]?.pos, o.pos) : near(o.pos, L[i + 2]?.pos); S.batch([{ col: 'scenes', id, patch: { pos: p } }]); };
  const park = id => placeScene(id, null, null, true);
  const remove = (col, id) => { const ops = [{ col, id, patch: null }]; if (col !== 'scenes') Object.values(D.scenes).forEach(s => { if (col === 'places' ? s.place === id : (s[KIND[col].f] || []).includes(id)) ops.push({ col: 'scenes', id: s.id, patch: col === 'places' ? { place: '' } : { [KIND[col].f]: s[KIND[col].f].filter(x => x !== id) } }); });
    S.batch(ops); go(col === 'scenes' ? 'board' : col); say('Deleted', true); };
  use2.place = placeScene;
  const [kind, rid] = hash.split(/-(.*)/s), view = { timeline: () => html`<${Timeline} />`, people: () => html`<${List} key="p" col="people" />`, places: () => html`<${List} key="l" col="places" />`, notes: () => html`<${List} key="n" col="notes" />`, script: () => html`<${Script} />`, scene: () => html`<${Scene} key=${rid} id=${rid} />`, person: () => html`<${Detail} key=${rid} col="people" id=${rid} />`, place: () => html`<${Detail} key=${rid} col="places" id=${rid} />`, note: () => html`<${Detail} key=${rid} col="notes" id=${rid} />` }[kind];
  const cur = { scene: 'board', person: 'people', place: 'places', note: 'notes' }[kind] || (view ? kind : 'board');
  const none = !D.project.main;
  const begin = () => S.batch([{ col: 'project', id: 'main', patch: { id: 'main', title: 'Untitled film', logline: '', storyStart: '2026-06-11T09:00', acts: [{ id: 'a1', name: 'Act one' }, { id: 'a2', name: 'Act two' }, { id: 'a3', name: 'Act three' }] } }]);
  return html`<${Ctx.Provider} value=${{ S, D, tl, cast, lists, project, create, films, addScene, place: placeScene, move, park, remove, say, ask }}>
    <div className="bar"><nav aria-label="Sections"><a href="#films">All films</a>${NAV.map(([k, l]) => html`<a key=${k} href=${'#' + k} aria-current=${cur === k ? 'page' : undefined}>${l}</a>`)}</nav><span className="save" role="status">${st.saving ? 'Saving…' : st.mode === 'local' ? 'Saved in this browser only' : 'Saved'}</span><button disabled=${!st.canUndo} onClick=${S.undo}>Undo</button></div>
    ${st.msg && st.mode !== 'local' && html`<p className="note" role="alert">${st.msg}</p>`}
    <main>${none ? html`<div className="side" style=${{ maxWidth: 520, padding: '8vh 0' }}><h1>Start a film</h1><p>Set up three acts, then add scenes, characters and places as you go.</p><p><button className="main" onClick=${begin}>Start with three acts</button></p></div>` : view ? view() : html`<${Board} />`}</main>
    ${modal && html`<div className="modal" role="dialog" aria-modal="true" aria-label="Confirm"><div><p>${modal.t}</p><div className="chips"><button className="main" autoFocus onClick=${() => { modal.f(); setModal(null); }}>${modal.yes}</button><button onClick=${() => setModal(null)}>Cancel</button></div></div></div>`}
    ${toast && html`<div className="toast" role="status">${toast.t}${toast.undo && html`<button onClick=${() => { S.undo(); setToast(null); }}>Undo</button>`}</div>`}</${Ctx.Provider}>`;
};
const Root = ({ boot, films }) => {
  const st = useSyncExternalStore(films.subscribe, films.get), [cur, setCur] = useState(null), [hash, setHash] = useState(location.hash.slice(1)), box = useRef({});
  useEffect(() => { const f = () => setHash(location.hash.slice(1)); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const ok = /ready|local/.test(st.mode), has = id => st.list.some(f => f.id === id);
  if (!ok) return html`<p className="wait" role="status">${st.mode === 'slow' ? 'Still connecting to your saved work.' : st.mode === 'failed' ? 'Couldn’t reach your saved work. Reload the page to try again.' : 'Opening your saved work…'}</p>`;
  const want = cur && (has(cur) || cur === box.current.fresh) ? cur : has(Films.last()) ? Films.last() : st.list[0]?.id || null;
  const open = id => { box.current.fresh = id; Films.remember(id); setCur(id); go('board'); };
  if (hash === 'films' || !want) return html`<div className="bar"><nav aria-label="Sections"><a href="#films" aria-current="page">All films</a>${want && html`<a href="#board">Back to ${st.list.find(f => f.id === want)?.title || 'film'}</a>`}</nav></div><${Films.FilmsPage} films=${films} st=${st} open=${open} cur=${want} />`;
  if (box.current.id !== want) { box.current.S?.stop(); box.current.S = createStore(Films.prefix(want), boot); box.current.id = want; }
  return html`<${App} key=${want} fid=${want} films=${films} S=${box.current.S} />`;
};
const boot = d => ReactDOM.createRoot(document.getElementById('app')).render(html`<${Root} boot=${d} films=${Films.createFilms()} />`);
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
