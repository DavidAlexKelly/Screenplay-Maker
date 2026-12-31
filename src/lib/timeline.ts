import { type Scene, type Person, type Place, type Light, type Project, type Setting, type Dict } from '../types';
import { toMs, mins } from '../lib/time';
import { scriptPages } from '../lib/script';

/** Rough driving or rail time from map positions. A sense check, not a route planner. */
export const travelMin = (from?: Place, to?: Place): number | null => {
  const at = (p?: Place) =>
    typeof p?.lat === 'number' && typeof p.lng === 'number' ? { lat: p.lat, lng: p.lng } : null;
  const a = at(from),
    b = at(to);
  if (!a || !b) return null;
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h)) * 1.3;
  return km < 0.6 ? 0 : km > 150 ? km / 2.5 : 4 + km / (km > 15 ? 1.05 : 0.5);
};

export const tone = (ie: Setting | undefined, tod: string): Tone =>
  `${ie === 'EXT' ? 'ext' : 'int'}-${/NIGHT|DUSK/.test(tod) ? 'night' : 'day'}`;

export type Tone = 'int-day' | 'int-night' | 'ext-day' | 'ext-night';
/** Where a scene falls. Film times are seconds from the start; story times are milliseconds. */
export interface SceneTime {
  /** null when parked */ n: number | null;
  start: number;
  dur: number;
  end: number;
  pages: number;
  from: number;
  to: number;
  tod: Light;
  tone: Tone;
  warn: string[];
}
export interface Timeline {
  live: Scene[];
  parked: Scene[];
  by: Dict<SceneTime>;
  total: number;
  warn: { id: string; n: number; title: string; t: string }[];
}

/** Works out every start time from the order, lengths and gaps, so nothing that can be calculated is ever stored. */
export const buildTimeline = (
  scenes: Scene[],
  project: Pick<Project, 'storyStart'>,
  places: Dict<Place>,
  people: Dict<Person>,
): Timeline => {
  const live = scenes.filter((s) => s.status !== 'parked').sort((a, b) => a.pos - b.pos);
  const parked = scenes.filter((s) => s.status === 'parked').sort((a, b) => a.pos - b.pos);
  const by: Timeline['by'] = {},
    warn: Timeline['warn'] = [],
    lastSeen: Dict<{ place: string; to: number }> = {};
  let film = 0,
    end = toMs(project.storyStart) ?? Date.UTC(2026, 5, 11, 9, 0);
  live.forEach((s, i) => {
    const pages = scriptPages(s.script);
    const dur = Math.max(1, s.durMode === 'script' && pages ? Math.round(pages * 60) : s.dur || 60);
    const pin = s.pinned ? toMs(s.at) : null;
    const from = pin ?? end + (s.gap || 0) * 60000,
      to = from + (s.storyLen || 10) * 60000;
    const h = new Date(from).getUTCHours();
    const tod: Light =
      s.tod && s.tod !== 'AUTO' ? s.tod : h < 4 || h >= 22 ? 'NIGHT' : h < 6 ? 'DAWN' : h >= 20 ? 'DUSK' : 'DAY';
    const w: string[] = [];
    if (pin !== null && i && pin < end && !s.flashback)
      w.push(`Starts ${mins((end - pin) / 60000)} before the previous scene ends.`);
    if (!s.flashback)
      for (const id of s.people || []) {
        if ((s.remote || []).includes(id)) continue;
        const l = lastSeen[id],
          p = people[id];
        if (l && p && l.place !== s.place) {
          const need = travelMin(places[l.place], places[s.place ?? '']),
            have = (from - l.to) / 60000;
          if (need && need - have > 5)
            w.push(
              `${p.name} has ${mins(Math.max(0, have))} to get here from ${places[l.place].name}. Allow about ${mins(need)}.`,
            );
        }
        if (s.place && places[s.place]) lastSeen[id] = { place: s.place, to };
      }
    by[s.id] = {
      n: i + 1,
      start: film,
      dur,
      end: film + dur,
      pages,
      from,
      to,
      tod,
      tone: tone(s.ie, tod),
      warn: w,
    };
    w.forEach((t) => warn.push({ id: s.id, n: i + 1, title: s.title, t }));
    film += dur;
    if (!s.flashback) end = to;
  });
  parked.forEach((s) => {
    const pages = scriptPages(s.script),
      tod: Light = s.tod && s.tod !== 'AUTO' ? s.tod : 'DAY';
    by[s.id] = {
      n: null,
      start: 0,
      dur: s.dur || 60,
      end: 0,
      from: 0,
      to: 0,
      pages,
      tod,
      tone: tone(s.ie, tod),
      warn: [],
    };
  });
  return { live, parked, by, total: film, warn };
};

export const heading = (s: Scene, t: SceneTime, places: Dict<Place>) =>
  `${s.ie || 'INT'}. ${(places[s.place ?? '']?.name || 'PLACE').toUpperCase()} - ${t.tod}`;
