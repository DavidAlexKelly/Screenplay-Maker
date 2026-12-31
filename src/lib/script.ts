import { type Person } from '../types';
/** Script text is Fountain-style: headings start INT./EXT., cues are capitals on their own line. */
export type ElementKind = 'heading' | 'action' | 'cue' | 'paren' | 'dialogue' | 'transition';
export interface ScriptElement {
  k: ElementKind;
  t: string;
}

export const parseScript = (text?: string): ScriptElement[] => {
  const out: ScriptElement[] = [],
    L = String(text || '').split('\n');
  let mode = '';
  L.forEach((raw, i) => {
    const t = raw.trim();
    if (!t) {
      mode = '';
      return;
    }
    if (mode && /^\(.*\)$/.test(t)) return out.push({ k: 'paren', t });
    if (mode) return out.push({ k: 'dialogue', t });
    if (/^(INT|EXT|INT\.?\/EXT)[. ]/i.test(t)) return out.push({ k: 'heading', t: t.toUpperCase() });
    if (/^[A-Z ]+ TO:$/.test(t) || /^FADE (IN|OUT)[.:]?$/.test(t)) return out.push({ k: 'transition', t });
    if (t === t.toUpperCase() && /[A-Z]/.test(t) && t.length < 40 && !/[.!?]$/.test(t) && (L[i + 1] || '').trim()) {
      mode = 'd';
      return out.push({ k: 'cue', t });
    }
    out.push({ k: 'action', t });
  });
  return out;
};

export const WIDE: Record<ElementKind, number> = {
  action: 60,
  heading: 60,
  dialogue: 35,
  paren: 25,
  cue: 38,
  transition: 60,
};

export const scriptPages = (text?: string) => {
  const els = parseScript(text);
  if (!els.length) return 0;
  return els.reduce((n, e) => n + Math.ceil(e.t.length / WIDE[e.k]) + (/dialogue|paren/.test(e.k) ? 0 : 1), 0) / 55;
};

export const cueName = (t: string) => t.replace(/\(.*?\)/g, '').trim();

export const cues = (text?: string) => [
  ...new Set(
    parseScript(text)
      .filter((e) => e.k === 'cue')
      .map((e) => cueName(e.t)),
  ),
];

export const matchPerson = (cue: string, people: Person[]) =>
  people.find((p) => p.name.toUpperCase() === cue) ||
  people.find((p) => {
    const n = p.name.toUpperCase();
    return n === cue || n.split(/\s+/)[0] === cue || n.split(/\s+/).pop() === cue;
  });
