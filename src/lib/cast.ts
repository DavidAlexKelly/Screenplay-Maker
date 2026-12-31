import { type Scene, type Person, type Dict } from '../types';
import { type ScriptElement } from './script';
import { parseScript } from '../lib/script';

export const HUES = [0, 210, 45, 285, 130, 25, 180, 325, 85, 240, 60, 305, 155, 195, 345, 105, 265, 15];

export const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export interface CastColours {
  hue: Dict<number>;
  /** lower-case name to id */ names: Dict<string>;
  find: RegExp | null;
}
/** A chosen colour always wins. The rest get a free slot found from their id, so writing more never reshuffles colours. */
export const castOf = (people: Dict<Person>, scenes: Scene[]): CastColours => {
  const hue: Dict<number> = {},
    used: Record<number, 1> = {},
    seen: Dict<number> = {};
  scenes.forEach((s) =>
    (s.people || []).forEach((p) => {
      seen[p] = (seen[p] || 0) + 1;
    }),
  );
  const all = Object.values(people);
  all.forEach((p) => {
    if (typeof p.hue === 'number') {
      hue[p.id] = p.hue;
      const i = HUES.indexOf(p.hue);
      if (i >= 0) used[i] = 1;
    }
  });
  all
    .filter((p) => hue[p.id] === undefined)
    .sort((a, b) => (all.length > HUES.length ? (seen[b.id] || 0) - (seen[a.id] || 0) : 0) || (a.id < b.id ? -1 : 1))
    .forEach((p) => {
      let i = hash(p.id) % HUES.length;
      if (Object.keys(used).length < HUES.length) while (used[i]) i = (i + 1) % HUES.length;
      used[i] = 1;
      hue[p.id] = HUES[i];
    });
  const names: Dict<string> = {};
  all.forEach((p) => {
    [p.name, p.asCue ? '' : p.name.split(' ')[0]].forEach((n) => {
      n = (n || '').trim();
      if (n.length > 2 && !/^(the|all|new)$/i.test(n)) names[n.toLowerCase()] ||= p.id;
    });
  });
  const list = Object.keys(names)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[^\w\s]/g, '\\$&'));
  return {
    hue,
    names,
    find: list.length ? new RegExp(`(?<![\\w’'])(${list.join('|')})(?!\\w)`, 'gi') : null,
  };
};

export const mentions = (t: string, cast: CastColours) =>
  cast.find ? [...t.matchAll(cast.find)].some((m) => /^[A-Z]/.test(m[0])) : false;

export interface Block {
  k: 'heading' | 'setting' | 'action' | 'speech' | 'transition';
  t: string;
  lines?: ScriptElement[];
}
/** Scripts don't label scene description and action differently. The opening lines count as description until a character appears; the first always does. */
export const blocks = (text: string | undefined, cast: CastColours): Block[] => {
  const out: Block[] = [];
  let open = true,
    n = 0;
  parseScript(text).forEach((e) => {
    if (e.k === 'action') {
      const set = open && (n === 0 || !mentions(e.t, cast));
      if (!set) open = false;
      n++;
      return out.push({ k: set ? 'setting' : 'action', t: e.t });
    }
    if (e.k === 'cue') {
      open = false;
      return out.push({ k: 'speech', t: e.t, lines: [] });
    }
    if (e.k === 'dialogue' || e.k === 'paren') return out[out.length - 1]?.lines?.push(e);
    if (e.k !== 'heading' && e.k !== 'transition') return;
    if (e.k === 'heading') {
      open = true;
      n = 0;
    }
    out.push({ k: e.k, t: e.t });
  });
  return out;
};
