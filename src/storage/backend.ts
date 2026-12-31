import { claudeBackend } from './claude';
import { browserBackend } from './browser';

export type Doc = Record<string, unknown> & { id: string };
export type Data = Record<string, unknown>;
export interface StorageError {
  code?: string;
  message?: string;
}

/**
 * Where films are kept. Paths look like `scenes/s1` for the first film and `films/<id>/scenes/s1` for the others.
 * There are two: Claude's artifact storage, and this browser's IndexedDB. A server-backed one would slot in here.
 */
export interface Backend {
  kind: 'claude' | 'browser' | 'memory';
  /** `fresh` is false while a result may be out of date. */
  watch(collection: string, next: (docs: Doc[], fresh: boolean) => void, error: () => void): () => void;
  watchDoc(path: string, next: (doc: Doc | null, fresh: boolean) => void, error: () => void): () => void;
  list(collection: string): Promise<Doc[]>;
  set(path: string, data: Data): Promise<void>;
  update(path: string, data: Data): Promise<void>;
  remove(path: string): Promise<void>;
  setMany(entries: [string, Data][], tell?: (done: number, all: number) => void): Promise<void>;
  images: ImageStore | null;
  imageUrl(id: string): Promise<string>;
  /** Offers a file to the person. Null when downloads aren't possible here. */
  save: ((filename: string, text: string) => Promise<void>) | null;
}
export interface ImageStore {
  upload(blob: Blob): Promise<string>;
  list(): Promise<string[]>;
  remove(id: string): Promise<void>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FINAL = /invalid|quota|revoked|granted/;
export const isFinal = (e: unknown) => FINAL.test((e as StorageError)?.code ?? '');
export const retry = async <T>(run: () => Promise<T>, tries = 5): Promise<T> => {
  for (let n = 0; ; n++) {
    try {
      return await run();
    } catch (e) {
      if (n >= tries - 1 || isFinal(e)) throw e;
      await wait(600 * 2 ** n + Math.random() * 300);
    }
  }
};

let chosen: Promise<Backend> | undefined;
/** Claude's storage inside a Claude artifact, otherwise this browser. */
export const getBackend = () => (chosen ??= (async () => (await claudeBackend()) ?? browserBackend())());
