import { type ChangeEvent, useRef, useState } from 'react';
import { type Imported, build, fromText, layout } from '../lib/importer';
import { readPdf } from '../lib/pdf';
import { nice } from '../lib/text';
import { clock } from '../lib/time';
import type { StorageError } from '../storage/backend';
import type { Films } from '../storage/films';

const titleFrom = (file: string) =>
  nice(
    file
      .replace(/\.[^.]+$/, '')
      .replace(/^[0-9a-f]{8}-/, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' '),
  );

/** Reads a script in this browser, shows what it found, then saves it as a new film. */
export const ImportForm = ({ films, open, close }: { films: Films; open(id: string): void; close(): void }) => {
  const [text, setText] = useState(''),
    [title, setTitle] = useState(''),
    [out, setOut] = useState<Imported | null>(null),
    [busy, setBusy] = useState(''),
    [err, setErr] = useState(''),
    [warn, setWarn] = useState(''),
    file = useRef<HTMLInputElement>(null);
  const guard = async (f: () => Promise<void>) => {
    setErr('');
    try {
      await f();
    } catch (e) {
      setErr((e as StorageError)?.message || 'That didn’t work. Try again.');
    }
    setBusy('');
  };
  const show = (t: string, name: string) => {
    const r = build(t);
    setOut(r);
    setTitle(r.film.project.main.title || name || 'Imported script');
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    void guard(async () => {
      setBusy('Reading…');
      setWarn('');
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        const r = await readPdf(await f.arrayBuffer(), setBusy);
        if (r.empty.length > 1) setWarn(`No text found on pages ${r.empty.slice(0, 8).join(', ')}. They may be scans.`);
        show(layout(r.lines), r.name || titleFrom(f.name));
      } else if (/\.(docx?|fdx|rtf|pages)$/i.test(f.name))
        throw { message: 'Export that file as a PDF, Fountain or plain text first.' };
      else show(fromText(await f.text()), titleFrom(f.name));
    });
  };
  const sample = () =>
    guard(async () => {
      setBusy('Opening Macbeth…');
      const r = await fetch(`${import.meta.env.BASE_URL}macbeth.fountain`);
      if (!r.ok) throw { message: 'The sample couldn’t be opened.' };
      show(await r.text(), 'Macbeth');
    });
  const save = (film: Imported['film']) =>
    guard(async () => {
      if (!title.trim()) throw { message: 'Give the film a title.' };
      open(await films.create(title.trim(), film, (n, all) => setBusy(`Saving ${n} of ${all}…`)));
    });
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Import a script">
      <div className="import">
        <h2>Import a script</h2>
        {!out ? (
          <>
            <p>
              Choose a PDF, Fountain or text file. It’s read here in your browser, then saved as a new film that only
              you can see.
            </p>
            <div className="chips">
              <button className="main" disabled={!!busy} onClick={() => file.current?.click()}>
                {busy || 'Choose a file'}
              </button>
              <button disabled={!!busy} onClick={() => void sample()}>
                Use Macbeth as a sample
              </button>
            </div>
            <input
              ref={file}
              id="script-file"
              type="file"
              accept=".pdf,.fountain,.txt,.md,.spmd,application/pdf,text/plain"
              hidden
              aria-label="Script file"
              onChange={pick}
            />
            <div className="f">
              <label htmlFor="paste">Or paste the script</label>
              <textarea
                id="paste"
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="INT. KITCHEN - NIGHT"
              />
            </div>
          </>
        ) : (
          <>
            <div className="f">
              <label htmlFor="it">Film title</label>
              <input id="it" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="stats">
              <span>
                <b>{out.stats.scenes}</b>scenes
              </span>
              <span>
                <b>{out.stats.people}</b>characters
              </span>
              <span>
                <b>{out.stats.places}</b>places
              </span>
              <span>
                <b>{clock(out.stats.sec)}</b>estimated
              </span>
            </div>
            <p className="sm">Speaks most: {out.stats.top.join(', ')}</p>
            <p className="sm">
              Acts are split by length unless the script marks them. Story dates are placeholders worked out from day
              and night. You can change everything afterwards.
            </p>
            {warn && <p className="warn">{warn}</p>}
          </>
        )}
        <p className="warn" aria-live="polite">
          {err}
        </p>
        <div className="chips">
          {out ? (
            <>
              <button className="main" disabled={!!busy} onClick={() => void save(out.film)}>
                {busy || 'Create film'}
              </button>
              <button disabled={!!busy} onClick={() => setOut(null)}>
                Choose another
              </button>
            </>
          ) : (
            <button disabled={!!busy || !text.trim()} onClick={() => void guard(async () => show(fromText(text), ''))}>
              Read pasted script
            </button>
          )}
          <button disabled={!!busy} onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
