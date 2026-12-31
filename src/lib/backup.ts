import type { Backend } from '../storage/backend';
import type { FilmData, HasPhotos, PhotoCol } from '../types';
import { COLS, emptyFilm } from '../types';

const APP = 'story-desk'; // kept from the first version, so old backups still open
const HOLDERS: PhotoCol[] = ['scenes', 'people', 'places', 'notes'];
export interface Backup {
  film: FilmData;
  images: Record<string, string>;
}

const photoIds = (d: FilmData) => [
  ...new Set(HOLDERS.flatMap((c) => Object.values<HasPhotos>(d[c]).flatMap((p) => (p.photos ?? []).map((x) => x.id)))),
];
const toDataUrl = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });
const toBlob = (url: string) => {
  const [head, body] = url.split(','),
    bytes = atob(body);
  return new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], {
    type: /^data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg',
  });
};

/** A film as one JSON file, pictures included. `missed` counts pictures that couldn't be read. */
export const makeBackup = async (film: FilmData, backend: Backend) => {
  const images: Record<string, string> = {};
  let missed = 0;
  for (const id of photoIds(film)) {
    try {
      const r = await fetch(await backend.imageUrl(id));
      if (!r.ok) throw r;
      images[id] = await toDataUrl(await r.blob());
    } catch {
      missed++;
    }
  }
  return { text: JSON.stringify({ app: APP, saved: new Date().toISOString(), ...film, images }), missed };
};
export const readBackup = (text: string): Backup | null => {
  let j: (Partial<FilmData> & { app?: string; images?: Record<string, string> }) | null = null;
  try {
    j = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  if (j?.app !== APP || !j.scenes) return null;
  const film = emptyFilm();
  for (const c of COLS)
    Object.assign(
      film[c],
      Object.fromEntries(
        Object.entries(j[c] ?? {})
          .filter(([id]) => /^[\w-]+$/.test(id))
          .map(([id, v]) => [id, { ...v, id }]),
      ),
    );
  return { film, images: j.images ?? {} };
};
/** Stores a backup's pictures here and points the film at the new copies. Without image storage the old links stay. */
export const adoptImages = async (
  { film, images }: Backup,
  backend: Backend,
  tell?: (done: number, all: number) => void,
): Promise<FilmData> => {
  const ids = Object.keys(images),
    now: Record<string, string> = {};
  if (!ids.length || !backend.images) return film;
  for (const [n, id] of ids.entries()) {
    if (/^data:image\/(png|jpeg|gif|webp);base64,/.test(images[id]))
      now[id] = await backend.images.upload(toBlob(images[id]));
    tell?.(n + 1, ids.length);
  }
  const swap = <T extends HasPhotos>(p: T): T =>
    p.photos
      ? {
          ...p,
          photos: p.photos.map((x) => ({ ...x, id: now[x.id] ?? x.id })),
          main: (p.main && now[p.main]) ?? p.main ?? '',
        }
      : p;
  const each = <T extends HasPhotos>(d: Record<string, T>) =>
    Object.fromEntries(Object.entries(d).map(([k, v]) => [k, swap(v)]));
  return {
    ...film,
    scenes: each(film.scenes),
    people: each(film.people),
    places: each(film.places),
    notes: each(film.notes),
  };
};
