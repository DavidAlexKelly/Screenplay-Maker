// The colour-coded script view. Every character has a colour; every kind of line has another.
{
const { useState } = React, html = htm.bind(React.createElement), M = Model;
const HUES = [0, 210, 45, 285, 130, 25, 180, 325, 85, 240, 60, 305, 155, 195, 345, 105, 265, 15];
const KINDS = [['heading', 'Scene heading'], ['setting', 'Scene description'], ['action', 'Action'], ['speech', 'Dialogue'], ['paren', 'Delivery notes'], ['transition', 'Transitions']];
const hash = s => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
// A chosen colour always wins. The rest get a free slot found from their id, so writing more never reshuffles colours.
const castOf = (people, scenes) => {
  const hue = {}, used = {}, seen = {}; scenes.forEach(s => (s.people || []).forEach(p => { seen[p] = (seen[p] || 0) + 1; }));
  const all = Object.values(people); all.forEach(p => { if (typeof p.hue === 'number') { hue[p.id] = p.hue; const i = HUES.indexOf(p.hue); if (i >= 0) used[i] = 1; } });
  all.filter(p => hue[p.id] === undefined).sort((a, b) => (all.length > HUES.length ? (seen[b.id] || 0) - (seen[a.id] || 0) : 0) || (a.id < b.id ? -1 : 1)).forEach(p => { let i = hash(p.id) % HUES.length; if (Object.keys(used).length < HUES.length) while (used[i]) i = (i + 1) % HUES.length; used[i] = 1; hue[p.id] = HUES[i]; });
  const names = {}; all.forEach(p => { [p.name, p.asCue ? '' : p.name.split(' ')[0]].forEach(n => { n = (n || '').trim(); if (n.length > 2 && !/^(the|all|new)$/i.test(n)) names[n.toLowerCase()] ||= p.id; }); });
  const list = Object.keys(names).sort((a, b) => b.length - a.length).map(n => n.replace(/[^\w\s]/g, '\\$&'));
  return { hue, names, find: list.length ? new RegExp(`(?<![\\w’'])(${list.join('|')})(?!\\w)`, 'gi') : null };
};
const ink = h => ({ '--h': h ?? 0 });
// Names inside description are marked in the character's colour. Lower-case matches are skipped: "will" is not Will.
const marked = (t, cast) => { if (!cast.find) return t; const out = []; let at = 0; for (const m of t.matchAll(cast.find)) { if (!/^[A-Z]/.test(m[0])) continue; out.push(t.slice(at, m.index), html`<mark key=${m.index} style=${ink(cast.hue[cast.names[m[0].toLowerCase()]])}>${m[0]}</mark>`); at = m.index + m[0].length; } return [...out, t.slice(at)]; };
const names = (t, cast) => cast.find ? [...t.matchAll(cast.find)].some(m => /^[A-Z]/.test(m[0])) : false;

// Scripts don't label scene description and action differently. The opening lines count as description until a character appears; the first always does.
const blocks = (text, cast) => {
  const out = []; let open = true, n = 0;
  M.parseScript(text).forEach(e => {
    if (e.k === 'action') { const set = open && (n === 0 || !names(e.t, cast)); if (!set) open = false; n++; return out.push({ k: set ? 'setting' : 'action', t: e.t }); }
    if (e.k === 'cue') { open = false; return out.push({ k: 'speech', t: e.t, lines: [] }); }
    if (/dialogue|paren/.test(e.k)) return out[out.length - 1]?.lines?.push(e);
    if (e.k === 'heading') { open = true; n = 0; } out.push(e);
  });
  return out;
};
const Formatted = ({ s, t, D, cast, people, off = {}, head = true }) => {
  const bs = blocks(s.script, cast);
  return html`<div className="fmt">${head && !off.heading && bs[0]?.k !== 'heading' && html`<p className=${'b heading ' + t.tone}>${M.heading(s, t, D.places)}</p>`}${bs.map((b, i) => {
    if (off[b.k]) return null;
    if (b.k === 'speech') { const p = M.matchPerson(M.cueName(b.t), people), h = p ? cast.hue[p.id] : null, L = b.lines.filter(l => !(l.k === 'paren' && off.paren)); return html`<div key=${i} className="speech" style=${ink(h)}>${p ? html`<a className="who" href=${'#person-' + p.id}>${b.t}</a>` : html`<span className="who none">${b.t}</span>`}<div className="says">${L.map((l, j) => html`<p key=${j} className=${l.k}>${l.t}</p>`)}</div></div>`; }
    return html`<p key=${i} className=${'b ' + b.k + (b.k === 'heading' ? ' ' + t.tone : '')}>${/setting|action/.test(b.k) ? marked(b.t, cast) : b.t}</p>`; })}${!bs.length && html`<p className="sm">Not written yet.</p>`}</div>`;
};
// The key doubles as switches: turn a kind of line off to read just the rest.
const Legend = ({ off, setOff }) => html`<div className="legend" role="group" aria-label="Show or hide kinds of line">${KINDS.map(([k, l]) => html`<button key=${k} className=${k} aria-pressed=${!off[k]} onClick=${() => setOff({ ...off, [k]: !off[k] })}>${l}</button>`)}</div>`;
const Cast = ({ ids, D, cast }) => html`<div className="chips castkey">${ids.filter(i => D.people[i]).map(i => html`<a key=${i} href=${'#person-' + i} style=${ink(cast.hue[i])}>${D.people[i].name}</a>`)}</div>`;
const Swatches = ({ p, cast, set }) => html`<div className="f"><span className="lab">Script colour</span><div className="swatches" role="group" aria-label="Script colour">${HUES.slice().sort((a, b) => a - b).map(h => html`<button key=${h} style=${ink(h)} aria-label=${'Colour ' + h} aria-pressed=${cast.hue[p.id] === h} onClick=${() => set(h)}>${cast.hue[p.id] === h ? '✓' : ''}</button>`)}</div></div>`;
// Remembers the last view used, in this browser.
const useView = (key, first) => { const [v, set] = useState(() => { try { return localStorage.getItem(key) || first; } catch { return first; } }); return [v, x => { set(x); try { localStorage.setItem(key, x); } catch { } }]; };
window.Fmt = { castOf, blocks, Formatted, Legend, Cast, Swatches, useView, HUES };
}
