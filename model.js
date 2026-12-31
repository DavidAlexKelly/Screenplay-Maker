// Pure functions: timing, script parsing, exports. No React, no storage.
{
const pad = n => String(n).padStart(2, '0');
const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
const parseClock = t => {
  const p = String(t).trim().split(':').map(x => x.trim());
  if (!p.length || p.length > 3 || p.some(x => !/^\d+$/.test(x))) return null;
  const n = p.map(Number);
  return p.length === 1 ? n[0] * 60 : p.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2];
};
// Story times are plain wall-clock strings, handled as UTC so the viewer's own time zone never shifts them.
const toMs = s => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
const toLocal = ms => new Date(ms).toISOString().slice(0, 16);
const hhmm = ms => new Date(ms).toISOString().slice(11, 16);
const dayName = ms => new Date(ms).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(ms).getUTCFullYear() < 1950 ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const mins = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? h + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : '') : m + 'm'; };

// Script text is Fountain-style: headings start INT./EXT., cues are capitals on their own line.
const parseScript = text => {
  const out = [], L = String(text || '').split('\n'); let mode = '';
  L.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) { mode = ''; return; }
    if (mode && /^\(.*\)$/.test(t)) return out.push({ k: 'paren', t });
    if (mode) return out.push({ k: 'dialogue', t });
    if (/^(INT|EXT|INT\.?\/EXT)[. ]/i.test(t)) return out.push({ k: 'heading', t: t.toUpperCase() });
    if (/^[A-Z ]+ TO:$/.test(t) || /^FADE (IN|OUT)[.:]?$/.test(t)) return out.push({ k: 'transition', t });
    if (t === t.toUpperCase() && /[A-Z]/.test(t) && t.length < 40 && !/[.!?]$/.test(t) && (L[i + 1] || '').trim()) { mode = 'd'; return out.push({ k: 'cue', t }); }
    out.push({ k: 'action', t });
  });
  return out;
};
const WIDE = { action: 60, heading: 60, dialogue: 35, paren: 25, cue: 38, transition: 60 };
const scriptPages = text => {
  const els = parseScript(text); if (!els.length) return 0;
  return els.reduce((n, e) => n + Math.ceil(e.t.length / WIDE[e.k]) + (/dialogue|paren/.test(e.k) ? 0 : 1), 0) / 55;
};
const cueName = t => t.replace(/\(.*?\)/g, '').trim();
const cues = text => [...new Set(parseScript(text).filter(e => e.k === 'cue').map(e => cueName(e.t)))];
const matchPerson = (cue, people) => people.find(p => p.name.toUpperCase() === cue) || people.find(p => { const n = p.name.toUpperCase(); return n === cue || n.split(/\s+/)[0] === cue || n.split(/\s+/).pop() === cue; });

// Rough driving or rail time from map positions. A sense check, not a route planner.
const travelMin = (a, b) => {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(x => typeof x === 'number')) return null;
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h)) * 1.3;
  return km < 0.6 ? 0 : km > 150 ? km / 2.5 : 4 + km / (km > 15 ? 1.05 : 0.5);
};

const tone = (ie, tod) => (ie === 'EXT' ? 'ext' : 'int') + (/NIGHT|DUSK/.test(tod) ? '-night' : '-day');

const buildTimeline = (scenes, project, places, people) => {
  const live = scenes.filter(s => s.status !== 'parked').sort((a, b) => a.pos - b.pos);
  const parked = scenes.filter(s => s.status === 'parked').sort((a, b) => a.pos - b.pos);
  const by = {}, warn = [], lastSeen = {};
  let film = 0, end = toMs(project.storyStart) ?? Date.UTC(2026, 5, 11, 9, 0);
  live.forEach((s, i) => {
    const pages = scriptPages(s.script);
    const dur = Math.max(1, s.durMode === 'script' && pages ? Math.round(pages * 60) : s.dur || 60);
    const pin = s.pinned ? toMs(s.at) : null;
    const from = pin ?? end + (s.gap || 0) * 60000, to = from + (s.storyLen || 10) * 60000;
    const h = new Date(from).getUTCHours();
    const tod = s.tod && s.tod !== 'AUTO' ? s.tod : h < 4 || h >= 22 ? 'NIGHT' : h < 6 ? 'DAWN' : h >= 20 ? 'DUSK' : 'DAY';
    const w = [];
    if (pin !== null && i && pin < end && !s.flashback) w.push(`Starts ${mins((end - pin) / 60000)} before the previous scene ends.`);
    if (!s.flashback) for (const id of s.people || []) {
      if ((s.remote || []).includes(id)) continue;
      const l = lastSeen[id], p = people[id];
      if (l && p && l.place !== s.place) {
        const need = travelMin(places[l.place], places[s.place]), have = (from - l.to) / 60000;
        if (need && need - have > 5) w.push(`${p.name} has ${mins(Math.max(0, have))} to get here from ${places[l.place].name}. Allow about ${mins(need)}.`);
      }
      if (places[s.place]) lastSeen[id] = { place: s.place, to };
    }
    by[s.id] = { n: i + 1, start: film, dur, end: film + dur, pages, from, to, tod, tone: tone(s.ie, tod), warn: w };
    w.forEach(t => warn.push({ id: s.id, n: i + 1, title: s.title, t }));
    film += dur; if (!s.flashback) end = to;
  });
  parked.forEach(s => { const pages = scriptPages(s.script), tod = s.tod && s.tod !== 'AUTO' ? s.tod : 'DAY'; by[s.id] = { n: null, dur: s.dur || 60, pages, tod, tone: tone(s.ie, tod), warn: [] }; });
  return { live, parked, by, total: film, warn };
};

const heading = (s, t, places) => `${s.ie || 'INT'}. ${(places[s.place]?.name || 'PLACE').toUpperCase()} - ${t.tod}`;

const toFountain = (tl, project, places) => `Title: ${project.title}\n\n` + tl.live.map(s => {
  const body = (s.script || '').trim(), has = /^(INT|EXT)[. ]/i.test(body);
  return (has ? '' : heading(s, tl.by[s.id], places) + '\n\n') + (body || `[[${s.title}: ${s.summary || 'not written yet'}]]`);
}).join('\n\n');
const toMarkdown = (tl, project, D) => {
  const nm = (m, a) => (a || []).map(i => m[i]?.name).filter(Boolean).join(', '), O = [`# ${project.title}`, '', project.logline || '', '', `Running time ${clock(tl.total)}`, ''];
  (project.acts || []).forEach(a => { O.push(`## ${a.name}`, ''); tl.live.filter(s => s.act === a.id).forEach(s => { const t = tl.by[s.id];
    O.push(`### ${t.n}. ${s.title}`, `- **Film:** ${clock(t.start)} to ${clock(t.end)}`, `- **Story:** ${dayName(t.from)}, ${hhmm(t.from)}`, `- **Place:** ${D.places[s.place]?.name || 'not set'}`, `- **Characters:** ${nm(D.people, s.people) || 'none yet'}`, '', s.summary || '', '', s.why ? `Why it is here: ${s.why}` : '', ''); }); });
  O.push('## Characters', ''); Object.values(D.people).forEach(p => O.push(`### ${p.name}`, ...['role', 'want', 'need', 'secret', 'arc', 'fate', 'voice', 'notes'].filter(k => p[k]).map(k => `- **${k}:** ${p[k]}`), ''));
  O.push('## Places', ''); Object.values(D.places).forEach(p => O.push(`### ${p.name}`, ...['area', 'today', 'look', 'notes'].filter(k => p[k]).map(k => `- **${k}:** ${p[k]}`), ''));
  O.push('## Story notes', ''); Object.values(D.notes).forEach(p => O.push(`- **${p.name}** (${p.type}): ${p.text || ''}`));
  return O.join('\n').replace(/\n{3,}/g, '\n\n');
};
const M = { clock, parseClock, toMs, toLocal, hhmm, dayName, mins, parseScript, scriptPages, cues, cueName, matchPerson, travelMin, buildTimeline, heading, toFountain, toMarkdown };
if (typeof module !== 'undefined') module.exports = M; else window.Model = M;
}
