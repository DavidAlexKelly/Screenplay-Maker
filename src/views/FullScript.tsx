import { type ChangeEvent, useRef, useState } from 'react';
import { Cast, Formatted, Legend, type Off, useView } from '../components/Formatted';
import { Menu } from '../components/mobile';
import { Unused } from '../components/photos';
import { ScriptPage } from '../components/ScriptPage';
import { useDesk } from '../desk';
import { adoptImages, makeBackup, readBackup } from '../lib/backup';
import { toFountain, toMarkdown } from '../lib/export';
import { imageProblem } from '../lib/image';
import { plural } from '../lib/text';
import type { Op } from '../storage/filmStore';
import { COLS } from '../types';

export const FullScript = () => {
  const { tl, project, D, S, ask, say, lists, backend } = useDesk();
  const [view, setView] = useView('desk-script-view', 'page'),
    [off, setOff] = useState<Off>({}),
    [busy, setBusy] = useState(false),
    file = useRef<HTMLInputElement>(null);
  const base = (project.title || 'script').replace(/[^\w -]/g, '').trim() || 'script',
    verb = backend.save ? 'Download' : 'Copy';
  const out = async (ext: string, text: string, done = '') => {
    if (backend.save) {
      try {
        await backend.save(base + ext, text);
        if (done) say(done);
        return;
      } catch (e) {
        if (/declin|cancel|denied/i.test(JSON.stringify(e))) return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      say('Copied to the clipboard');
    } catch {
      say('This browser blocked the export');
    }
  };
  const backup = async () => {
    setBusy(true);
    const { text, missed } = await makeBackup(D, backend);
    setBusy(false);
    await out('.json', text, missed ? `${plural(missed, 'image')} couldn’t be added to the backup` : '');
  };
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const b = readBackup(await f.text());
    if (!b) return say('That file isn’t a Screenplay Maker backup');
    ask(
      `Replace everything in this film with the backup? It has ${plural(Object.keys(b.film.scenes).length, 'scene')}. You can undo this until you close the page.`,
      'Replace everything',
      () => {
        void (async () => {
          try {
            const film = await adoptImages(b, backend),
              ops: Op[] = [];
            for (const c of COLS) {
              for (const id in D[c]) if (!film[c][id]) ops.push({ col: c, id, patch: null });
              for (const [id, v] of Object.entries(film[c])) ops.push({ col: c, id, patch: v });
            }
            S.batch(ops);
            say('Backup restored', true);
          } catch (x) {
            say(imageProblem(x));
          }
        })();
      },
    );
  };
  return (
    <div>
      <div className="top">
        <div>
          <h1>Full script</h1>
          <p className="sm">
            {tl.live.reduce((n, s) => n + tl.by[s.id].pages, 0).toFixed(1)} pages written, in the current running order
          </p>
        </div>
        <div className="chips">
          <button className="main" onClick={() => void out('.txt', toFountain(tl, project, D.places))}>
            {verb} script
          </button>
          <Menu label="Backups and more">
            <button onClick={() => void out('.md', toMarkdown(tl, project, D))}>{verb} beat sheet</button>
            <button disabled={busy} onClick={() => void backup()}>
              {busy ? 'Preparing…' : `${verb} backup`}
            </button>
            <button onClick={() => file.current?.click()}>Restore backup</button>
            <Unused />
          </Menu>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => void restore(e)}
            aria-label="Backup file"
          />
        </div>
      </div>
      <p className="sm" style={{ marginBottom: 14 }}>
        The script exports in Fountain format, which most screenwriting apps can import. A backup holds the whole film,
        images included, and can be opened anywhere Screenplay Maker runs.
      </p>
      <div className="cuebar seg">
        <button aria-pressed={view === 'page'} onClick={() => setView('page')}>
          Page view
        </button>
        <button aria-pressed={view === 'colour'} onClick={() => setView('colour')}>
          Formatted view
        </button>
      </div>
      <select
        className="jump"
        aria-label="Jump to a scene"
        value=""
        onChange={(e) => document.getElementById('at-' + e.target.value)?.scrollIntoView()}
      >
        <option value="">Jump to a scene</option>
        {tl.live.map((s) => (
          <option key={s.id} value={s.id}>
            {tl.by[s.id].n}. {s.title}
          </option>
        ))}
      </select>
      {view === 'colour' ? (
        <>
          <Legend off={off} setOff={setOff} />
          <Cast ids={lists.people.map((p) => p.id)} />
          {tl.live.map((s) => (
            <section id={'at-' + s.id} key={s.id} style={{ marginTop: 26 }}>
              <h3 style={{ marginBottom: 8 }}>
                <a href={'#scene-' + s.id}>
                  {tl.by[s.id].n}. {s.title}
                </a>
              </h3>
              <Formatted s={s} off={off} />
            </section>
          ))}
        </>
      ) : (
        <div className="page">
          {tl.live.map((s) => (
            <div id={'at-' + s.id} key={s.id}>
              <p style={{ font: '600 16px var(--cond)' }}>
                <a href={'#scene-' + s.id}>
                  {tl.by[s.id].n}. {s.title}
                </a>
              </p>
              <ScriptPage s={s} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
