import {
  type Scene,
  type Person,
  type FilmData,
  type Act,
  type Light,
  type Place,
  type Setting,
  type Dict,
} from '../types';
import { type Line } from './pdf';
import { HUES } from './cast';
import { newId } from '../types';
import { toLocal } from '../lib/time';
import { parseScript, scriptPages, cueName } from '../lib/script';
import { nice } from '../lib/text';

const HEAD =
  /^\s*(?:\d+[A-Z]?[.)]?\s+)?\.?((?:INT|EXT|EST)\.?\s*\/\s*(?:INT|EXT)|I\s*\/\s*E|INT|EXT|EST)(?:\.|\s)\s*(.+)$/i;

const LIGHTS: [RegExp, Light][] = [
  [/\b(DAWN|SUNRISE|FIRST LIGHT)\b/, 'DAWN'],
  [/\b(DUSK|SUNSET|TWILIGHT|EVENING|MAGIC HOUR)\b/, 'DUSK'],
  [/\b(NIGHT|MIDNIGHT)\b/, 'NIGHT'],
  [/\b(DAY|MORNING|AFTERNOON|NOON|MIDDAY)\b/, 'DAY'],
];

const SAME = /\b(CONTINUOUS|CONTINUED|LATER|SAME|MOMENTS?)\b/;

const HOUR: Record<Light, number> = { DAWN: 5, DAY: 10, DUSK: 20, NIGHT: 22 };

/** Page furniture that is not part of the script. */
const JUNK = /^(\(?MORE\)?|\(?CONTINUED:?\)?( \(\d+\))?|\d+[A-Z]?\.?|\*+|.*\bREV(ISED|\.)? \d.*)$/i;

/** Tells action, cues and dialogue apart by indent, and joins wrapped lines, giving Fountain-style text. */
export const layout = (lines: Line[]) => {
  lines = lines.filter((l) => l.t && !JUNK.test(l.t) && !(l.edge && l.t.length < 60 && !HEAD.test(l.t)));
  const count: Record<number, number> = {};
  lines
    .filter((l) => HEAD.test(l.t))
    .forEach((l) => {
      const k = Math.round(l.x / 6) * 6;
      count[k] = (count[k] || 0) + 1;
    });
  const left =
    +Object.keys(count)
      .map(Number)
      .sort((a, b) => count[b] - count[a])[0] || Math.min(...lines.map((l) => l.x));
  const out: string[] = [];
  let last: Line | null = null,
    kind = '';
  for (const l of lines) {
    const d = l.x - left,
      caps = l.t === l.t.toUpperCase() && /[A-Z]/.test(l.t),
      gap = last && (l.p === last.p ? last.y - l.y > 19 : /[.!?:"”)]$/.test(last.t));
    const k: string =
      HEAD.test(l.t) && d < 40
        ? 'head'
        : /TO:$|^FADE (IN|OUT)/.test(l.t) && caps
          ? 'trans'
          : d > 95 && caps && l.t.length < 42 && !/^\(/.test(l.t)
            ? 'cue'
            : /cue|paren|dial/.test(kind) && d > 25 && !gap
              ? /^\(/.test(l.t) || (kind === 'paren' && !/\)$/.test(last?.t ?? ''))
                ? 'paren'
                : 'dial'
              : d > 40 && /dial|paren/.test(kind) && l.p !== last?.p
                ? 'dial'
                : 'act';
    if (k === kind && /act|dial|paren/.test(k) && !(k === 'act' && gap) && out.length)
      out[out.length - 1] += (/\w-$/.test(last?.t ?? '') ? '' : ' ') + l.t;
    else {
      if (!/paren|dial/.test(k) && out.length) out.push('');
      out.push(l.t);
    }
    kind = k;
    last = l;
  }
  return out.join('\n');
};

/** Accepts Fountain as it is, and rebuilds text that was laid out with spaces. */
export const fromText = (raw: string) => {
  const L = raw.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'),
    full = L.filter((l) => l.trim()),
    deep = full.filter((l) => /^ {15,}\S/.test(l)).length;
  if (deep < full.length * 0.08) return L.map((l) => l.trimEnd()).join('\n');
  let y = 0;
  return layout(
    L.map((l) => {
      y -= 12;
      return {
        x: (/^ */.exec(l)?.[0].length ?? 0) * 7.2,
        y,
        p: 1,
        t: l
          .replace(/^(\s*)\d+[A-Z]?\s+(?=(INT|EXT|I\/E))/, '$1')
          .replace(/\s{3,}\d+[A-Z]?\.?\s*$/, '')
          .trim(),
      };
    }).filter((l) => l.t),
  );
};

interface Part {
  ie: Setting;
  mix: boolean;
  raw: string;
  full: string;
  act: string | null;
  body: string[];
}
export interface Imported {
  film: FilmData;
  stats: { scenes: number; people: number; places: number; sec: number; top: string[] };
}

/** Turns Fountain-style text into a film. */
export const build = (text: string, title = ''): Imported => {
  const parts: Part[] = [],
    acts: Act[] = [];
  let cur: Part | null = null,
    act: string | null = null;
  const tm = /^title:\s*(.+)$/im.exec(text.slice(0, 2000));
  for (const l of text.split('\n')) {
    const s = /^#\s+(.+)$/.exec(l.trim()),
      h = HEAD.exec(l);
    if (s) {
      act = 'i' + acts.length;
      acts.push({ id: act, name: s[1] });
      cur = null;
      continue;
    }
    if (h && l.trim().length < 140) {
      cur = {
        ie: /^E/i.test(h[1]) && !/INT/i.test(h[1]) ? 'EXT' : 'INT',
        mix: /\//.test(h[1]),
        raw: h[2].replace(/\s+\d+[A-Z]?$/, '').trim(),
        full: l.trim(),
        act,
        body: [],
      };
      parts.push(cur);
      continue;
    }
    if (cur) cur.body.push(l);
  }
  if (!parts.length) throw { message: 'No scene headings found. The importer looks for lines starting INT. or EXT.' };
  const people: Dict<Person> = {},
    places: Dict<Place> = {},
    talk: Dict<number> = {},
    lastLight: { v: Light } = { v: 'DAY' };
  const scenes = parts.map((c) => {
    const up = c.raw.toUpperCase(),
      bits = c.raw.split(/\s+[-–—]+\s+|\s*--\s*/),
      light = LIGHTS.find(([r]) => r.test(bits[bits.length - 1].toUpperCase())),
      same = SAME.test(up);
    while (
      bits.length > 1 &&
      (LIGHTS.some(([r]) => r.test(bits[bits.length - 1].toUpperCase())) ||
        SAME.test(bits[bits.length - 1].toUpperCase()))
    )
      bits.pop();
    const tod = light ? light[1] : lastLight.v;
    lastLight.v = tod;
    const name = nice(bits.join(', ').replace(/[.\s]+$/, '')),
      pk = name.toLowerCase();
    const pid = (places[pk] ||= { id: newId(), name, area: '' }).id;
    const script =
      (c.mix ? c.full + '\n\n' : '') +
      c.body
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    const els = parseScript(script),
      said: Dict<number> = {};
    els
      .filter((e) => e.k === 'cue')
      .forEach((e) => {
        const n = cueName(e.t)
          .replace(/[:.,]+$/, '')
          .trim();
        if (n && n.split(' ').length < 5 && !HEAD.test(n)) said[n] = (said[n] || 0) + 1;
      });
    for (const n in said) {
      people[n] ||= { id: newId(), name: nice(n), asCue: true };
      talk[n] = (talk[n] || 0) + said[n];
    }
    const first = els.find((e) => e.k === 'action')?.t || els.find((e) => e.k === 'dialogue')?.t || '';
    return {
      c,
      tod,
      same: same && !light,
      place: pid,
      script,
      said,
      name,
      els,
      summary: first.length > 170 ? first.slice(0, 167).replace(/\s+\S*$/, '') + '…' : first,
    };
  });
  const names = Object.keys(people).filter((n) => n.length > 3),
    res = Object.fromEntries(
      names.map((n) => [n, new RegExp('(^|[^\\w])' + n.replace(/[^\w\s]/g, '\\$&') + '([^\\w]|$)', 'i')]),
    );
  const len = scenes.map((s) => Math.max(5, Math.round(scriptPages(s.script) * 60))),
    all = len.reduce((a, b) => a + b, 0);
  if (!acts.length)
    acts.push({ id: 'a1', name: 'Act one' }, { id: 'a2', name: 'Act two' }, { id: 'a3', name: 'Act three' });
  const given = scenes.some((s) => s.c.act);
  let run = 0,
    day = Date.UTC(2026, 5, 1),
    now: number | null = null,
    prev = '';
  const S: Dict<Scene> = {};
  scenes.forEach((s, i) => {
    const action = s.els
        .filter((e) => e.k === 'action')
        .map((e) => e.t)
        .join(' '),
      who = Object.keys(s.said);
    names.forEach((n) => {
      if (!who.includes(n) && res[n].test(action)) who.push(n);
    });
    const pin = !s.same && s.tod !== prev;
    let at = 0;
    if (pin) {
      at = day + HOUR[s.tod] * 36e5;
      if (now !== null && at < now) {
        day += 864e5;
        at += 864e5;
      }
      now = at;
    }
    prev = s.tod;
    const mid = (run + len[i] / 2) / all;
    run += len[i];
    const story = Math.max(1, Math.round(len[i] / 60));
    now = (now ?? day) + story * 6e4;
    const id = newId();
    S[id] = {
      id,
      pos: (i + 1) * 1000,
      act: given ? s.c.act || acts[0].id : mid < 0.25 ? 'a1' : mid < 0.75 ? 'a2' : 'a3',
      title: s.name,
      summary: s.summary,
      why: '',
      script: s.script,
      people: who.map((n) => people[n].id),
      notes: [],
      place: s.place,
      ie: s.c.ie,
      tod: s.tod,
      dur: len[i],
      durMode: 'script',
      gap: 0,
      storyLen: story,
      pinned: pin,
      at: pin ? toLocal(at) : '',
      flashback: false,
      status: 'draft',
    };
  });
  const by = <T extends { id: string }>(l: T[]): Dict<T> => Object.fromEntries(l.map((x) => [x.id, x]));
  Object.keys(people)
    .sort((a, b) => talk[b] - talk[a])
    .forEach((n, i) => {
      people[n].hue = HUES[i % HUES.length];
    });
  Object.keys(people).forEach((n) => {
    people[n].notes = `Speaks ${talk[n]} ${talk[n] === 1 ? 'time' : 'times'} in the imported script.`;
  });
  return {
    film: {
      project: {
        main: {
          id: 'main',
          title: title || tm?.[1] || '',
          logline: '',
          storyStart: '2026-06-01T09:00',
          acts,
        },
      },
      scenes: S,
      people: by(Object.values(people)),
      places: by(Object.values(places)),
      notes: {},
    },
    stats: {
      scenes: scenes.length,
      people: Object.keys(people).length,
      places: Object.keys(places).length,
      sec: all,
      top: Object.entries(talk)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([n]) => people[n].name),
    },
  };
};
