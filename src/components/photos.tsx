import { type DragEvent, type ImgHTMLAttributes, type ReactNode, useEffect, useRef, useState } from 'react';
import { useDesk } from '../desk';
import { imageProblem, prepareImage } from '../lib/image';
import type { HasPhotos, Photo, PhotoCol } from '../types';

export const mainOf = (p?: HasPhotos | null): Photo | null =>
  p?.photos?.find((x) => x.id === p.main) ?? p?.photos?.[0] ?? null;
const initials = (n?: string) =>
  (n || '?')
    .replace(/^The /, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

/** An image from storage. Shows nothing, or `fallback`, until it is found. */
export const StoredImage = ({
  id,
  fallback = null,
  ...rest
}: { id: string; fallback?: ReactNode } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'id' | 'src'>) => {
  const { backend } = useDesk(),
    [url, setUrl] = useState(''),
    [bad, setBad] = useState(false);
  useEffect(() => {
    let on = true;
    setBad(false);
    setUrl('');
    backend.imageUrl(id).then(
      (u) => {
        if (on) setUrl(u);
      },
      () => {
        if (on) setBad(true);
      },
    );
    return () => {
      on = false;
    };
  }, [backend, id]);
  return url && !bad ? <img {...rest} src={url} onError={() => setBad(true)} /> : <>{fallback}</>;
};
export const Thumb = ({ p, kind = '' }: { p: HasPhotos; kind?: string }) => {
  const m = mainOf(p),
    none = (
      <span className={'thumb none ' + kind} aria-hidden="true">
        {initials(p.name)}
      </span>
    );
  return m ? (
    <StoredImage id={m.id} className={'thumb ' + kind} alt="" loading="lazy" draggable={false} fallback={none} />
  ) : (
    none
  );
};

export interface PhotoTools {
  can: boolean;
  busy: number;
  add(files: Iterable<File>): Promise<void>;
  main(id: string): void;
  caption(id: string, cap: string): void;
  remove(id: string): void;
}
/** Adding, captioning and removing the images of one record. Pasting an image anywhere on its page adds it too. */
export const usePhotos = (col: PhotoCol, id: string): PhotoTools => {
  const { S, backend, say } = useDesk(),
    [busy, setBusy] = useState(0);
  const now = (): HasPhotos | undefined => S.get().data[col][id];
  const add = async (list: Iterable<File>) => {
    const files = [...list].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|gif|webp)$/i.test(f.name || ''));
    if (!files.length) return say('Choose an image file, or copy an image and paste it here');
    if (!backend.images) return say('Images can’t be uploaded in this view');
    setBusy((n) => n + files.length);
    for (const f of files) {
      try {
        const stored = await backend.images.upload(await prepareImage(f)),
          p = now();
        if (p)
          S.batch([
            {
              col,
              id,
              patch: { photos: [...(p.photos ?? []), { id: stored, cap: '' }], main: mainOf(p)?.id ?? stored },
            },
          ]);
      } catch (e) {
        say(imageProblem(e));
      }
      setBusy((n) => n - 1);
    }
  };
  useEffect(() => {
    const f = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void add(files.slice(0, 1));
      }
    };
    addEventListener('paste', f);
    return () => removeEventListener('paste', f);
  }, [col, id]);
  return {
    can: !!backend.images,
    busy,
    add,
    main: (x) => S.batch([{ col, id, patch: { main: x } }]),
    caption: (x, cap) =>
      S.edit(col, id, { photos: (now()?.photos ?? []).map((y) => (y.id === x ? { ...y, cap } : y)) }),
    remove: (x) => {
      const p = now(),
        rest = (p?.photos ?? []).filter((y) => y.id !== x);
      S.batch([
        { col, id, patch: { photos: rest, main: mainOf(p)?.id === x ? (rest[0]?.id ?? '') : (p?.main ?? '') } },
      ]);
      say('Image removed', true);
    },
  };
};
const Choose = ({ ph, id, children }: { ph: PhotoTools; id: string; children: ReactNode }) => {
  const r = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" disabled={ph.busy > 0} onClick={() => r.current?.click()}>
        {ph.busy ? 'Uploading…' : children}
      </button>
      <input
        ref={r}
        id={id}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Choose images"
        onChange={(e) => {
          const f = [...(e.target.files ?? [])];
          e.target.value = '';
          void ph.add(f);
        }}
      />
    </>
  );
};
interface Shown {
  p: HasPhotos;
  ph: PhotoTools;
  open(id: string | null): void;
}
export const Hero = ({ p, ph, col, open }: Shown & { col: PhotoCol }) => {
  const m = mainOf(p),
    none = (
      <div className="pic none" aria-hidden="true">
        {initials(p.name)}
      </div>
    );
  return (
    <div className={'hero ' + col}>
      {m ? (
        <button className="pic" aria-label="Open main photo" onClick={() => open(m.id)}>
          <StoredImage id={m.id} alt={m.cap || p.name || ''} fallback={none} />
        </button>
      ) : (
        none
      )}
      <Choose ph={ph} id="hero-file">
        {m ? 'Add photos' : 'Add main photo'}
      </Choose>
    </div>
  );
};
export const Gallery = ({ p, ph, open }: Shown) => {
  const [over, setOver] = useState(false),
    list = p.photos ?? [],
    m = mainOf(p);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void ph.add(e.dataTransfer.files);
  };
  return (
    <section
      className={'gallery' + (over ? ' over' : '')}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <div className="acthead">
        <h2>Gallery</h2>
        <span>{list.length ? list.length + (list.length === 1 ? ' image' : ' images') : ''}</span>
        <Choose ph={ph} id="gal-file">
          Add images
        </Choose>
      </div>
      <p className="sm mouse">Drop images here, or copy one from anywhere and paste it on this page.</p>
      {!list.length && <p className="sm">No images yet.</p>}
      <div className="shots">
        {list.map((x) => (
          <figure key={x.id}>
            <button className="pic" aria-label={'Open ' + (x.cap || 'image')} onClick={() => open(x.id)}>
              <StoredImage id={x.id} alt={x.cap} loading="lazy" />
            </button>
            <figcaption>
              {m?.id === x.id ? (
                <b>Main photo</b>
              ) : (
                <button className="quiet" onClick={() => ph.main(x.id)}>
                  Make main
                </button>
              )}
              {x.cap && <span className="sm">{x.cap}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
};
export const Viewer = ({ p, ph, at, open }: Shown & { at: string }) => {
  const list = p.photos ?? [],
    i = list.findIndex((x) => x.id === at),
    x = list[i],
    box = useRef<HTMLDivElement>(null),
    /** Where a swipe began */ from = useRef<number | null>(null);
  const step = (d: number) => open(list[(i + d + list.length) % list.length].id);
  useEffect(() => {
    box.current?.focus();
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') open(null);
      if ((e.target as Element | null)?.tagName !== 'INPUT' && list.length > 1) {
        if (e.key === 'ArrowRight') step(1);
        if (e.key === 'ArrowLeft') step(-1);
      }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [at, list.length]);
  if (!x) return null;
  const main = mainOf(p)?.id === x.id;
  return (
    <div
      className="modal viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Image"
      onClick={(e) => e.target === e.currentTarget && open(null)}
    >
      <div
        ref={box}
        tabIndex={-1}
        onTouchStart={(e) => (from.current = e.touches.length === 1 ? e.touches[0].clientX : null)}
        onTouchEnd={(e) => {
          const by = from.current === null ? 0 : e.changedTouches[0].clientX - from.current;
          if (Math.abs(by) > 60 && list.length > 1) step(by < 0 ? 1 : -1);
        }}
      >
        <StoredImage id={x.id} alt={x.cap || p.name || ''} fallback={<p>This image couldn’t be found.</p>} />
        <input
          id="cap"
          aria-label="Caption"
          placeholder="Caption, source or credit"
          value={x.cap}
          onChange={(e) => ph.caption(x.id, e.target.value)}
        />
        <div className="chips">
          {list.length > 1 && (
            <>
              <button onClick={() => step(-1)}>Previous</button>
              <button onClick={() => step(1)}>Next</button>
            </>
          )}
          <button disabled={main} onClick={() => ph.main(x.id)}>
            {main ? 'Main photo' : 'Make main'}
          </button>
          <button
            className="danger"
            onClick={() => {
              ph.remove(x.id);
              open(null);
            }}
          >
            Remove
          </button>
          <button className="main" onClick={() => open(null)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
/** Removing an image only unlinks it, so Undo keeps working. This deletes the files nothing uses any more. */
export const Unused = () => {
  const { D, films, backend, ask, say } = useDesk();
  const run = async () => {
    const store = backend.images;
    if (!store) return say('Images can’t be managed in this view');
    try {
      const used = await films.imagesInUse();
      (['people', 'places', 'notes', 'scenes'] as const).forEach((c) =>
        Object.values<HasPhotos>(D[c]).forEach((p) => p.photos?.forEach((x) => used.add(x.id))),
      );
      const gone = (await store.list()).filter((x) => !used.has(x));
      if (!gone.length) return say('No unused images');
      ask(`Permanently delete ${gone.length} unused ${gone.length === 1 ? 'image' : 'images'}?`, 'Delete', () => {
        void (async () => {
          let n = 0;
          for (const x of gone) {
            try {
              await store.remove(x);
              n++;
            } catch {
              break;
            }
          }
          say(`${n} deleted`);
        })();
      });
    } catch (e) {
      say(imageProblem(e));
    }
  };
  return <button onClick={() => void run()}>Clear unused images</button>;
};
