import type { Backend, Data, Doc } from './backend';
import { retry } from './backend';

// The parts of the Claude artifact runtime this app uses.
interface Snap {
  id: string;
  exists: boolean;
  data(): Data | undefined;
  metadata: { fromCache: boolean };
}
interface QuerySnap {
  docs: Snap[];
  metadata: { fromCache: boolean };
}
interface Query {
  limit(n: number): Query;
  get(): Promise<QuerySnap>;
  onSnapshot(next: (s: QuerySnap) => void, error: () => void): () => void;
}
interface Ref {
  set(d: Data): Promise<void>;
  update(d: Data): Promise<void>;
  delete(): Promise<void>;
  onSnapshot(next: (s: Snap) => void, error: () => void): () => void;
}
interface Db {
  collection(path: string): Query;
  doc(path: string): Ref;
}
interface Assets {
  upload(b: Blob, o: { type: string }): Promise<{ id: string }>;
  list(): Promise<{ assets: { id: string; contentType: string }[] }>;
  delete(id: string): Promise<unknown>;
}
interface Downloads {
  save(f: { filename: string; data: string }): Promise<void>;
}
interface Hot {
  data?: unknown;
  ready?(start: (data: unknown) => void): void;
  snapshot?(read: () => unknown): void;
}
declare global {
  interface Window {
    claude?: { use?(name: string): Promise<unknown>; hot?: Hot };
  }
}

const ask = async <T>(name: string): Promise<T | null> => {
  try {
    return ((await window.claude?.use?.(name)) as T) ?? null;
  } catch {
    return null;
  }
};
const toDoc = (s: Snap): Doc => ({ ...s.data(), id: s.id });

export const claudeBackend = async (): Promise<Backend | null> => {
  const db = await ask<Db>('db');
  if (!db) return null;
  const backend: Backend = {
    kind: 'claude',
    watch: (c, next, error) =>
      db
        .collection(c)
        .limit(1000)
        .onSnapshot((s) => next(s.docs.map(toDoc), !s.metadata.fromCache), error),
    watchDoc: (p, next, error) =>
      db.doc(p).onSnapshot((s) => next(s.exists ? toDoc(s) : null, !s.metadata.fromCache), error),
    list: async (c) => (await retry(() => db.collection(c).limit(1000).get())).docs.map(toDoc),
    set: (p, d) => db.doc(p).set(d),
    update: (p, d) => db.doc(p).update(d),
    remove: (p) => db.doc(p).delete(),
    async setMany(entries, tell) {
      const queue = [...entries];
      let done = 0;
      const worker = async () => {
        for (let e = queue.shift(); e; e = queue.shift()) {
          const [p, d] = e;
          await retry(() => db.doc(p).set(d));
          tell?.(++done, entries.length);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    },
    images: null,
    imageUrl: async (id) => '/_blob/' + encodeURIComponent(id),
    save: null,
  };
  // These can take a while to answer, so films open without waiting for them.
  void ask<Assets>('assets').then((a) => {
    if (a)
      backend.images = {
        upload: async (b) => (await a.upload(b, { type: b.type })).id,
        list: async () => (await a.list()).assets.filter((x) => x.contentType.startsWith('image/')).map((x) => x.id),
        remove: async (id) => {
          await a.delete(id);
        },
      };
  });
  void ask<Downloads>('downloads').then((d) => {
    if (d) backend.save = (filename, data) => d.save({ filename, data });
  });
  return backend;
};
