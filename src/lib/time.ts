export const pad = (n: number) => String(n).padStart(2, '0');

export const clock = (s: number) => {
  s = Math.round(s);
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60);
};

export const parseClock = (t: string): number | null => {
  const p = String(t)
    .trim()
    .split(':')
    .map((x) => x.trim());
  if (!p.length || p.length > 3 || p.some((x) => !/^\d+$/.test(x))) return null;
  const n = p.map(Number);
  return p.length === 1 ? n[0] * 60 : p.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2];
};

/** Story times are plain wall-clock strings, handled as UTC so the viewer's own time zone never shifts them. */
export const toMs = (s?: string): number | null => {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
};

export const toLocal = (ms: number) => new Date(ms).toISOString().slice(0, 16);

export const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);

export const dayName = (ms: number) =>
  new Date(ms).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(new Date(ms).getUTCFullYear() < 1950 ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });

export const mins = (m: number) => {
  m = Math.round(m);
  const h = Math.floor(m / 60);
  return h ? h + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm';
};
