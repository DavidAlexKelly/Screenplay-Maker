import { newId } from '../types';
import type { Backend, Data, Doc } from './backend';

const parent = (path: string) => path.slice(0, path.lastIndexOf('/'));
const last = (path: string) => path.slice(path.lastIndexOf('/') + 1);
interface Row {
  path: string;
  col: string;
  data: Data;
}

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
const finished = (t: IDBTransaction) =>
  new Promise<void>((ok, no) => {
    t.oncomplete = () => ok();
    t.onabort = t.onerror = () => no(t.error?.name === 'QuotaExceededError' ? { code: 'quota_exceeded' } : t.error);
  });
const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('screenplay-maker', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('docs', { keyPath: 'path' }).createIndex('col', 'col');
      r.result.createObjectStore('images');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

/** Rows and images in IndexedDB. With no IndexedDB, as in some private windows, everything stays in memory. */
export const browserBackend = async (): Promise<Backend> => {
  let db: IDBDatabase | null = null;
  try {
    db = await open();
  } catch {
    /* memory only */
  }
  const mem = { docs: new Map<string, Row>(), images: new Map<string, Blob>() };
  const watchers = new Set<{ hit(path: string): boolean; run(): void }>();
  const urls = new Map<string, Promise<string>>();
  // Keeps two open tabs in step.
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('screenplay-maker');
  const fire = (paths: string[]) =>
    watchers.forEach((w) => {
      if (paths.some(w.hit)) w.run();
    });
  if (channel) channel.onmessage = (e: MessageEvent<string[]>) => fire(e.data);
  const changed = (paths: string[]) => {
    fire(paths);
    channel?.postMessage(paths);
  };

  const rows = async (col: string): Promise<Doc[]> => {
    const found = db
      ? await done<Row[]>(db.transaction('docs').objectStore('docs').index('col').getAll(col))
      : [...mem.docs.values()].filter((r) => r.col === col);
    return found.map((r) => ({ ...r.data, id: last(r.path) }));
  };
  const read = async (path: string) =>
    db ? await done<Row | undefined>(db.transaction('docs').objectStore('docs').get(path)) : mem.docs.get(path);
  const write = async (entries: [string, Data | null][]) => {
    if (db) {
      const t = db.transaction('docs', 'readwrite'),
        s = t.objectStore('docs');
      for (const [path, data] of entries) {
        if (data) s.put({ path, col: parent(path), data });
        else s.delete(path);
      }
      await finished(t);
    } else
      for (const [path, data] of entries) {
        if (data) mem.docs.set(path, { path, col: parent(path), data });
        else mem.docs.delete(path);
      }
    changed(entries.map(([p]) => p));
  };
  /** Runs now and after every change; a slow older read never overwrites a newer one. */
  const watch = <T>(hit: (p: string) => boolean, get: () => Promise<T>, next: (v: T) => void, error: () => void) => {
    let n = 0;
    const run = () => {
      const me = ++n;
      get().then((v) => {
        if (me === n) next(v);
      }, error);
    };
    const w = { hit, run };
    watchers.add(w);
    run();
    return () => {
      n = -1;
      watchers.delete(w);
    };
  };

  return {
    kind: db ? 'browser' : 'memory',
    watch: (col, next, error) =>
      watch(
        (p) => parent(p) === col,
        () => rows(col),
        (d) => next(d, true),
        error,
      ),
    watchDoc: (path, next, error) =>
      watch(
        (p) => p === path,
        () => read(path),
        (r) => next(r ? { ...r.data, id: last(path) } : null, true),
        error,
      ),
    list: rows,
    set: (p, d) => write([[p, d]]),
    async update(p, d) {
      const r = await read(p);
      if (!r) throw { code: 'invalid_argument' };
      await write([[p, { ...r.data, ...d }]]);
    },
    remove: (p) => write([[p, null]]),
    async setMany(entries) {
      await write(entries);
      void navigator.storage?.persist?.().catch(() => false);
    },
    images: {
      async upload(blob) {
        const id = newId() + newId();
        if (db) {
          const t = db.transaction('images', 'readwrite');
          t.objectStore('images').put(blob, id);
          await finished(t);
        } else mem.images.set(id, blob);
        return id;
      },
      list: async () =>
        db
          ? ((await done(db.transaction('images').objectStore('images').getAllKeys())) as string[])
          : [...mem.images.keys()],
      async remove(id) {
        if (db) {
          const t = db.transaction('images', 'readwrite');
          t.objectStore('images').delete(id);
          await finished(t);
        }
        mem.images.delete(id);
        const u = urls.get(id);
        urls.delete(id);
        if (u) URL.revokeObjectURL(await u);
      },
    },
    imageUrl(id) {
      let u = urls.get(id);
      if (!u) {
        u = (async () => {
          const b = db
            ? await done<Blob | undefined>(db.transaction('images').objectStore('images').get(id))
            : mem.images.get(id);
          if (!b) {
            urls.delete(id);
            throw { code: 'missing' };
          }
          return URL.createObjectURL(b);
        })();
        urls.set(id, u);
      }
      return u;
    },
    async save(filename, text) {
      const a = document.createElement('a'),
        url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };
};
