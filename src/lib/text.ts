import { type Person } from '../types';
export const near = (a?: number | null, b?: number | null) =>
  a == null ? (b == null ? 1000 : b - 1000) : b == null ? a + 1000 : (a + b) / 2;

export const nick = (p: Person) =>
  p.asCue || /^(the|count|professor|captain|doctor|dr|mr|mrs|miss|lady|lord|sir|old|young)\b/i.test(p.name)
    ? p.name
    : p.name.split(' ')[0];

export const plural = (n: number, w: string) => n + ' ' + w + (n === 1 ? '' : 's');

export const SMALL = /^(a|an|the|of|in|on|at|and|to|by|for|with|near|from)$/;

export const nice = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\s\-\/.("]+/g, (w, i) => (i && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .replace(/\b(Ii|Iii|Iv|Vi)\b/g, (x) => x.toUpperCase());
