import { describe, expect, it } from 'vitest';
import { clock, hhmm, parseClock, toMs } from '../src/lib/time';
import { buildTimeline } from '../src/lib/timeline';
import type { Scene } from '../src/types';

const scene = (id: string, pos: number, more: Partial<Scene> = {}): Scene => ({
  id,
  pos,
  title: id,
  act: 'a1',
  dur: 120,
  storyLen: 30,
  people: ['ana'],
  place: 'city',
  ...more,
});
const places = {
  city: { id: 'city', name: 'City', lat: 54.968, lng: -1.617 },
  coast: { id: 'coast', name: 'Coast', lat: 54.739, lng: -1.263 },
};
const people = { ana: { id: 'ana', name: 'Ana' } };
const build = (scenes: Scene[]) => buildTimeline(scenes, { storyStart: '2026-06-11T09:00' }, places, people);

describe('clock times', () => {
  it('reads and writes lengths', () => {
    expect(parseClock('2:05')).toBe(125);
    expect(parseClock('3')).toBe(180);
    expect(parseClock('1:02:03')).toBe(3723);
    expect(parseClock('soon')).toBeNull();
    expect(clock(3723)).toBe('1:02:03');
  });
  it('ignores time zones', () => expect(hhmm(toMs('2026-06-11T09:00')!)).toBe('09:00'));
});

describe('timeline', () => {
  it('moves everything after a scene that changes length', () => {
    expect(build([scene('a', 1), scene('b', 2)]).by.b.start).toBe(120);
    expect(build([scene('a', 1, { dur: 300 }), scene('b', 2)]).by.b.start).toBe(300);
  });
  it('orders by position and leaves parked scenes out', () => {
    const t = build([scene('b', 2), scene('a', 1), scene('c', 3, { status: 'parked' })]);
    expect(t.live.map((s) => s.id)).toEqual(['a', 'b']);
    expect(t.total).toBe(240);
    expect(t.by.c.n).toBeNull();
  });
  it('chains story time through gaps, and restarts from a pinned scene', () => {
    const t = build([
      scene('a', 1),
      scene('b', 2, { gap: 15 }),
      scene('c', 3, { pinned: true, at: '2026-06-12T07:00' }),
      scene('d', 4),
    ]);
    expect([t.by.b, t.by.c, t.by.d].map((x) => hhmm(x.from))).toEqual(['09:45', '07:00', '07:30']);
  });
  it('warns when a character cannot get there, unless they are elsewhere', () => {
    const rushed = scene('b', 2, { place: 'coast', gap: 5 });
    expect(build([scene('a', 1), rushed]).warn).toHaveLength(1);
    expect(build([scene('a', 1), { ...rushed, gap: 90 }]).warn).toHaveLength(0);
    expect(build([scene('a', 1), { ...rushed, remote: ['ana'] }]).warn).toHaveLength(0);
  });
  it('measures length from the script when asked', () => {
    const script = Array(55).fill('He waits.').join('\n\n');
    expect(build([scene('a', 1, { durMode: 'script', script })]).by.a.dur).toBe(120);
    expect(build([scene('a', 1, { durMode: 'script', script: '' })]).by.a.dur).toBe(120);
  });
});
