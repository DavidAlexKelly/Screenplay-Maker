import { toLocal } from '../lib/time';
import type { Act, Col, FilmData, FilmRow, HasPhotos, PhotoCol } from '../types';
import { COLS, emptyFilm, newId } from '../types';
import type { Backend, Data } from './backend';
import { retry } from './backend';
import { local } from './local';

/** The first film lives at the top level of the store, from before there could be more than one. */
export const FIRST = 'first';
export const filmRoot = (id: string) => (id === FIRST ? '' : `films/${id}/`);
export const rememberFilm = (id: string) => local.set('desk-film', id);
export const lastFilm = () => local.get<string>('desk-film');
export const threeActs = (): Act[] => [
  { id: 'a1', name: 'Act one' },
  { id: 'a2', name: 'Act two' },
  { id: 'a3', name: 'Act three' },
];
export interface FilmsSnapshot {
  mode: 'loading' | 'slow' | 'ready' | 'failed';
  list: FilmRow[];
}

export const createFilms = (backend: Backend) => {
  let mode: FilmsSnapshot['mode'] = 'loading',
    rows: Record<string, FilmRow> = {},
    first: FilmRow | null = null,
    got = 0;
  let snap: FilmsSnapshot = { mode, list: [] };
  const subs = new Set<() => void>();
  const emit = () => {
    snap = {
      mode,
      list: [...(first ? [first] : []), ...Object.values(rows).sort((a, b) => (a.made || 0) - (b.made || 0))],
    };
    subs.forEach((f) => f());
  };
  const slow = setTimeout(() => {
    if (mode === 'loading') {
      mode = 'slow';
      emit();
    }
  }, 10000);
  const seen = (bit: number, fresh: boolean) => {
    if (fresh) got |= bit;
    if (got === 3) {
      clearTimeout(slow);
      mode = 'ready';
    }
    emit();
  };
  const failed = () => {
    clearTimeout(slow);
    mode = 'failed';
    emit();
  };
  backend.watch(
    'films',
    (docs, fresh) => {
      rows = Object.fromEntries(docs.map((d) => [d.id, d as unknown as FilmRow]));
      seen(1, fresh);
    },
    failed,
  );
  backend.watchDoc(
    'project/main',
    (d, fresh) => {
      first = d ? { id: FIRST, title: String(d.title ?? ''), logline: String(d.logline ?? '') } : null;
      seen(2, fresh);
    },
    failed,
  );

  const load = async (id: string): Promise<FilmData> => {
    const out = emptyFilm() as unknown as Record<Col, Record<string, Data>>;
    for (const c of COLS) out[c] = Object.fromEntries((await backend.list(filmRoot(id) + c)).map((d) => [d.id, d]));
    return out as unknown as FilmData;
  };
  return {
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    get: () => snap,
    load,
    async create(title: string, data?: FilmData, tell?: (done: number, all: number) => void) {
      const id = newId(),
        was = data?.project.main;
      const project = {
        id: 'main',
        logline: '',
        storyStart: toLocal(Date.now()).slice(0, 11) + '09:00',
        ...was,
        acts: was?.acts?.length ? was.acts : threeActs(),
        title,
      };
      const film: FilmData = { ...(data ?? emptyFilm()), project: { main: project } };
      const entries = COLS.flatMap((c) =>
        Object.entries(film[c] ?? {})
          .filter(([k]) => /^[\w-]+$/.test(k))
          .map(([k, v]): [string, Data] => [`${filmRoot(id)}${c}/${k}`, { ...v, id: k }]),
      );
      await backend.setMany(entries, tell);
      const row: FilmRow = { id, title, logline: project.logline, made: Date.now() };
      await retry(() => backend.set('films/' + id, { ...row })); // listed only once everything is in
      return id;
    },
    async rename(id: string, patch: Partial<FilmRow>) {
      if (id !== FIRST)
        await backend.update('films/' + id, patch).catch(() => {
          /* the film's own title is the one that counts */
        });
    },
    async remove(id: string) {
      const film = await load(id);
      for (const c of [...COLS.slice(1), COLS[0]])
        for (const k of Object.keys(film[c])) await retry(() => backend.remove(`${filmRoot(id)}${c}/${k}`));
      if (id !== FIRST) await retry(() => backend.remove('films/' + id));
    },
    /** Every image any film uses. Throws if a film can't be read, so nothing is ever deleted on a guess. */
    async imagesInUse() {
      const used = new Set<string>();
      for (const f of snap.list) {
        const d = await load(f.id);
        for (const c of ['scenes', 'people', 'places', 'notes'] as PhotoCol[])
          for (const p of Object.values<HasPhotos>(d[c])) p.photos?.forEach((x) => used.add(x.id));
      }
      return used;
    },
  };
};
export type Films = ReturnType<typeof createFilms>;
