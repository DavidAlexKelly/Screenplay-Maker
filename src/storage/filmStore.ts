import type { Col, FilmData } from '../types';
import { COLS, emptyFilm } from '../types';
import type { Backend, Data, StorageError } from './backend';
import { isFinal, retry } from './backend';
import { local } from './local';

type Row = Data & { id?: string };
type Rows = Record<Col, Record<string, Row>>;
type Patch = Data & { __del?: boolean };
export interface Op {
  col: Col;
  id: string;
  /** null deletes */ patch: object | null;
}
export interface FilmSnapshot {
  data: FilmData;
  mode: 'loading' | 'ready' | 'failed';
  msg: string;
  saving: boolean;
  canUndo: boolean;
}
export interface Boot {
  root?: string;
  pending?: Record<string, Patch>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const split = (key: string) => key.split('/') as [Col, string];

/**
 * One film, live. Edits show at once, wait half a second, then save. Until they land they are also kept in localStorage,
 * so closing the page mid-sentence loses nothing. `root` is '' for the first film and 'films/<id>/' for the rest.
 */
export const createFilmStore = (backend: Backend, root = '', boot?: Boot) => {
  const pendingKey = 'desk-pending' + (root ? ':' + root.split('/')[1] : '');
  let base = emptyFilm() as unknown as Rows;
  let mode: FilmSnapshot['mode'] = 'loading',
    msg = '',
    busy = 0;
  const pending: Record<string, Patch> = (boot?.root === root && boot.pending) || local.get(pendingKey) || {};
  const inflight: Record<string, Patch> = {},
    timers: Record<string, ReturnType<typeof setTimeout>> = {},
    got = new Set<Col>();
  const undo: { tag: string; t: number; ops: { col: Col; id: string; was: Row | null }[] }[] = [];
  const subs = new Set<() => void>(),
    queue: string[] = [];
  let data = base,
    snap: FilmSnapshot = { data: base as unknown as FilmData, mode, msg, saving: false, canUndo: false };

  const emit = () => {
    const d = {} as Rows;
    for (const c of COLS) d[c] = { ...base[c] };
    for (const src of [inflight, pending])
      for (const k in src) {
        const [c, id] = split(k),
          p = src[k];
        if (!d[c]) continue;
        if (p.__del) delete d[c][id];
        else d[c][id] = { ...d[c][id], ...p, id };
      }
    data = d;
    snap = {
      data: d as unknown as FilmData,
      mode,
      msg,
      saving: Object.keys(pending).length + Object.keys(inflight).length > 0,
      canUndo: undo.length > 0,
    };
    subs.forEach((f) => f());
  };
  const remember = () => {
    const all: Record<string, Patch> = { ...inflight };
    for (const k in pending)
      all[k] = pending[k].__del ? pending[k] : { ...(all[k]?.__del ? {} : all[k]), ...pending[k] };
    local.set(pendingKey, Object.keys(all).length ? all : null);
  };

  const flush = (k: string) => {
    clearTimeout(timers[k]);
    delete timers[k];
    if (mode !== 'ready' || !pending[k] || inflight[k] || queue.includes(k)) return;
    queue.push(k);
    void pump();
  };
  const pump = async () => {
    if (busy >= 3 || !queue.length) return;
    busy++;
    const k = queue.shift()!,
      [c, id] = split(k),
      p = pending[k];
    if (p) {
      inflight[k] = p;
      delete pending[k];
      let failed: StorageError | null = null;
      try {
        await retry(() =>
          p.__del
            ? backend.remove(root + k)
            : base[c][id]
              ? backend.update(root + k, p)
              : backend.set(root + k, { ...p, id }),
        );
      } catch (e) {
        failed = (e as StorageError) ?? {};
      }
      delete inflight[k];
      if (!failed) {
        if (p.__del) delete base[c][id];
        else base[c] = { ...base[c], [id]: { ...base[c][id], ...p, id } };
        msg = '';
      } else {
        if (!pending[k]?.__del) pending[k] = p.__del ? p : { ...p, ...pending[k] };
        msg =
          failed.code === 'quota_exceeded'
            ? 'Storage is full, so new work is not saving.'
            : failed.code === 'invalid_argument'
              ? 'This copy is read-only for you, or this item is too large to save.'
              : 'Not saved yet. Your changes are kept in this browser and will be retried.';
        if (!isFinal(failed)) timers[k] = setTimeout(() => flush(k), 15000);
      }
      remember();
      emit();
      if (!failed && pending[k]) flush(k);
    }
    busy--;
    void pump();
  };

  const write = (ops: Op[], track = true, tag = '') => {
    if (track) {
      const prev = undo[undo.length - 1],
        now = Date.now();
      // Typing in one box counts as a single step.
      if (tag && prev?.tag === tag && now - prev.t < 2500) prev.t = now;
      else {
        undo.push({
          tag,
          t: now,
          ops: ops.map((o) => ({ col: o.col, id: o.id, was: data[o.col][o.id] ? { ...data[o.col][o.id] } : null })),
        });
        if (undo.length > 100) undo.shift();
      }
    }
    for (const o of ops) {
      const k = o.col + '/' + o.id;
      pending[k] = o.patch === null ? { __del: true } : { ...(pending[k]?.__del ? {} : pending[k]), ...o.patch };
      clearTimeout(timers[k]);
      timers[k] = setTimeout(() => flush(k), 500);
    }
    remember();
    emit();
  };

  const slow = setTimeout(() => {
    if (mode === 'loading') {
      msg = 'Still connecting to your saved work.';
      emit();
    }
  }, 10000);
  const offs = COLS.map((c) =>
    backend.watch(
      root + c,
      (docs, fresh) => {
        base = { ...base, [c]: Object.fromEntries(docs.map((d) => [d.id, d])) };
        if (fresh) got.add(c);
        if (mode === 'loading' && got.size === COLS.length) {
          clearTimeout(slow);
          mode = 'ready';
          msg = '';
          Object.keys(pending).forEach(flush);
        }
        emit();
      },
      () => {
        clearTimeout(slow);
        if (mode === 'loading') mode = 'failed';
        msg = 'Lost the connection to your saved work. Reload the page to carry on.';
        emit();
      },
    ),
  );
  const leave = () => {
    remember();
    Object.keys(pending).forEach(flush);
  };
  addEventListener('pagehide', leave);
  window.claude?.hot?.snapshot?.(() => ({ root, pending: { ...inflight, ...pending } }));

  return {
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    get: () => snap,
    edit: <C extends Col>(col: C, id: string, patch: Partial<FilmData[C][string]>) =>
      write([{ col, id, patch }], true, col + id + Object.keys(patch).join()),
    batch: (ops: Op[]) => write(ops),
    /** Like edit, for code that handles several kinds of record. */
    editAny: (col: Col, id: string, patch: object) =>
      write([{ col, id, patch }], true, col + id + Object.keys(patch).join()),
    undo: () => {
      const u = undo.pop();
      if (u)
        write(
          u.ops.map((o) => ({ col: o.col, id: o.id, patch: o.was })),
          false,
        );
    },
    /** Saves what is waiting, then stops listening. Called when another film is opened. */
    stop: async () => {
      leave();
      removeEventListener('pagehide', leave);
      clearTimeout(slow);
      for (let i = 0; i < 100 && Object.keys(pending).length + Object.keys(inflight).length; i++) await wait(100);
      offs.forEach((f) => f());
    },
  };
};
export type FilmStore = ReturnType<typeof createFilmStore>;
