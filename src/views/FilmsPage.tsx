import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { type Backup, adoptImages, readBackup } from '../lib/backup';
import { clock } from '../lib/time';
import { buildTimeline } from '../lib/timeline';
import type { Backend, StorageError } from '../storage/backend';
import type { Films, FilmsSnapshot } from '../storage/films';
import type { FilmData, FilmRow } from '../types';
import { ImportForm } from './ImportForm';

type Form = { k: 'new' } | { k: 'copy' | 'delete'; f: FilmRow } | { k: 'file'; backup: Backup };
interface CardProps {
  row: FilmRow;
  films: Films;
  open(id: string): void;
  act(k: 'copy' | 'delete', f: FilmRow): void;
  current: boolean;
}

const FilmCard = ({ row, films, open, act, current }: CardProps) => {
  const [d, setD] = useState<FilmData | null>(null);
  // The film's own title wins: the row can lag behind by a second or so.
  const f: FilmRow = {
    ...row,
    ...(d?.project.main && { title: d.project.main.title, logline: d.project.main.logline }),
  };
  useEffect(() => {
    let on = true;
    films.load(row.id).then(
      (x) => {
        if (on) setD(x);
      },
      () => {
        /* the card still opens the film */
      },
    );
    return () => {
      on = false;
    };
  }, [row.id]);
  const tl = d?.project.main && buildTimeline(Object.values(d.scenes), d.project.main, d.places, d.people),
    done = tl ? tl.live.filter((s) => s.script?.trim()).length : 0;
  return (
    <article className="filmcard">
      <button className="poster" onClick={() => open(f.id)} aria-label={'Open ' + f.title}>
        <span>{f.title || 'Untitled film'}</span>
        <i>
          {tl?.live.map((s) => (
            <b key={s.id} className={tl.by[s.id].tone} style={{ flexGrow: tl.by[s.id].dur }} />
          ))}
        </i>
      </button>
      <p>{f.logline || 'No logline yet.'}</p>
      <p className="sm">
        {tl
          ? `${tl.live.length} ${tl.live.length === 1 ? 'scene' : 'scenes'}, ${clock(tl.total)}, ${done} with script`
          : 'Reading…'}
      </p>
      <div className="chips">
        <button className="main" onClick={() => open(f.id)}>
          {current ? 'Continue' : 'Open'}
        </button>
        <button onClick={() => act('copy', f)}>Duplicate</button>
        <button className="quiet danger" onClick={() => act('delete', f)}>
          Delete
        </button>
      </div>
    </article>
  );
};

const VERB: Record<Form['k'], string> = {
  delete: 'Delete film',
  copy: 'Duplicate film',
  new: 'Create film',
  file: 'Create film',
};
const WHERE: Record<Backend['kind'], string> = {
  claude: '',
  browser:
    'Your films are saved in this browser, on this device. Nobody else can see them. Clearing your browsing data deletes them, so download a backup of anything you care about.',
  memory:
    'This browser isn’t letting the app save anything, which is common in private windows. Your work will be lost when you close the page.',
};

export const FilmsPage = ({
  films,
  backend,
  st,
  open,
  cur,
}: {
  films: Films;
  backend: Backend;
  st: FilmsSnapshot;
  open(id: string): void;
  cur: string | null;
}) => {
  const [form, setForm] = useState<Form | null>(null),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(''),
    [err, setErr] = useState(''),
    [importing, setImporting] = useState(false),
    file = useRef<HTMLInputElement>(null);
  const run = async (t: string, f: () => Promise<void>) => {
    setBusy(t);
    setErr('');
    try {
      await f();
      setForm(null);
    } catch (e) {
      setErr(
        (e as StorageError)?.code === 'quota_exceeded'
          ? 'Storage is full.'
          : 'That didn’t finish. Check your connection and try again.',
      );
    }
    setBusy('');
  };
  const start = (f: Form, title = '') => {
    setErr('');
    setForm(f);
    setName(title);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (form.k === 'delete') return void run('Deleting…', () => films.remove(form.f.id));
    if (!name.trim()) return setErr('Give the film a title.');
    const tell = (what: string) => (n: number, all: number) => setBusy(`${what} ${n} of ${all}…`);
    void run(form.k === 'new' ? 'Creating…' : 'Copying…', async () => {
      const data =
        form.k === 'copy'
          ? await films.load(form.f.id)
          : form.k === 'file'
            ? await adoptImages(form.backup, backend, tell('Adding image'))
            : undefined;
      open(await films.create(name.trim(), data, tell('Saving')));
    });
  };
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const b = readBackup(await f.text());
    if (!b) return setErr('That file isn’t a Screenplay Maker backup.');
    start({ k: 'file', backup: b }, b.film.project.main?.title ?? '');
  };
  return (
    <main>
      <div className="top">
        <h1>Your films</h1>
        <div className="chips starts">
          <button className="main" onClick={() => start({ k: 'new' })}>
            New film
          </button>
          <button onClick={() => setImporting(true)}>Import a script</button>
          <button onClick={() => file.current?.click()}>New film from backup</button>
          <input
            ref={file}
            id="backup-file"
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Backup file"
            onChange={(e) => void pick(e)}
          />
        </div>
      </div>
      {err && !form && (
        <p className="warn" role="alert">
          {err}
        </p>
      )}
      {!st.list.length && (
        <div className="side welcome">
          <h2>Plan and write a film in one place</h2>
          <p>
            Lay out the scenes, write the script for each one, and keep characters, places and timings linked together.
            Start a new film, or import a script you already have.
          </p>
          <p>
            To look around first, choose <b>Import a script</b> and then <b>Use Macbeth as a sample</b>.
          </p>
        </div>
      )}
      <div className="films">
        {st.list.map((f) => (
          <FilmCard
            key={f.id}
            row={f}
            films={films}
            open={open}
            act={(k, x) => start({ k, f: x }, k === 'copy' ? x.title + ' (copy)' : '')}
            current={cur === f.id}
          />
        ))}
      </div>
      {WHERE[backend.kind] && (
        <p className={backend.kind === 'memory' ? 'warn where' : 'sm where'}>{WHERE[backend.kind]}</p>
      )}
      {importing && <ImportForm films={films} open={open} close={() => setImporting(false)} />}
      {form && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Film">
          <form onSubmit={submit}>
            {form.k === 'delete' ? (
              <p>
                Delete <b>{form.f.title}</b> and all its scenes, scripts, characters and places? This can’t be undone.
              </p>
            ) : (
              <div className="f">
                <label htmlFor="ft">{form.k === 'copy' ? 'Title for the copy' : 'Film title'}</label>
                <input
                  id="ft"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErr('');
                  }}
                  aria-describedby="fe"
                />
              </div>
            )}
            <p id="fe" className="warn" aria-live="polite">
              {err}
            </p>
            <div className="chips">
              <button className={form.k === 'delete' ? 'danger' : 'main'} disabled={!!busy}>
                {busy || VERB[form.k]}
              </button>
              <button type="button" disabled={!!busy} onClick={() => setForm(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
