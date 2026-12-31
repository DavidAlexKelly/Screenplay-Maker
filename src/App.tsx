import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon, useNarrow, useScrollMemory } from './components/mobile';
import { KIND, go } from './constants';
import { type Desk, DeskContext } from './desk';
import { castOf } from './lib/cast';
import { near } from './lib/text';
import { buildTimeline } from './lib/timeline';
import type { Backend } from './storage/backend';
import { type Boot, type FilmStore, type Op, createFilmStore } from './storage/filmStore';
import { FIRST, type Films, filmRoot, lastFilm, rememberFilm, threeActs } from './storage/films';
import { type EntityCol, type Project, type Scene, newId } from './types';
import { Board } from './views/Board';
import { EntityList, EntityPage } from './views/EntityViews';
import { FilmsPage } from './views/FilmsPage';
import { FullScript } from './views/FullScript';
import { SceneView } from './views/SceneView';
import { TimelineView } from './views/TimelineView';

const NAV = [
  ['board', 'Beat sheet', 'Beats'],
  ['timeline', 'Timeline', 'Timeline'],
  ['people', 'Characters', 'Characters'],
  ['places', 'Places', 'Places'],
  ['notes', 'Story notes', 'Notes'],
  ['script', 'Full script', 'Script'],
];
const PARENT: Record<string, string> = { scene: 'board', person: 'people', place: 'places', note: 'notes' };
const START = '2026-06-11T09:00';
const useHash = () => {
  const [hash, setHash] = useState(location.hash.slice(1));
  useEffect(() => {
    const f = () => setHash(location.hash.slice(1));
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return hash;
};
const byName = <T extends { name?: string }>(d: Record<string, T>) =>
  Object.values(d).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
/** Pages are addressed as #board, or #scene-<id>. */
const pageFor = (kind: string, id = ''): ReactNode => {
  switch (kind) {
    case 'timeline':
      return <TimelineView />;
    case 'people':
    case 'places':
    case 'notes':
      return <EntityList key={kind} col={kind} />;
    case 'script':
      return <FullScript />;
    case 'scene':
      return <SceneView key={id} id={id} />;
    case 'person':
      return <EntityPage key={id} col="people" id={id} />;
    case 'place':
      return <EntityPage key={id} col="places" id={id} />;
    case 'note':
      return <EntityPage key={id} col="notes" id={id} />;
    default:
      return null;
  }
};

/** One open film. */
const FilmDesk = ({ S, films, backend, fid }: { S: FilmStore; films: Films; backend: Backend; fid: string }) => {
  const st = useSyncExternalStore(S.subscribe, S.get),
    D = st.data,
    hash = useHash(),
    narrow = useNarrow();
  useScrollMemory(hash);
  const [toast, setToast] = useState<{ t: string; undo?: boolean } | null>(null),
    [modal, setModal] = useState<{ t: string; yes: string; run(): void } | null>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === 'z' &&
        !e.shiftKey &&
        !/INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')
      ) {
        e.preventDefault();
        S.undo();
      }
      if (e.key === 'Escape') setModal(null);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  // A message about the last page would sit over the next one.
  useEffect(() => {
    if (hash.includes('-')) setToast(null);
    document.querySelector('.bar [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [hash]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);
  const main: Project | undefined = D.project.main;
  // The list of films keeps its own copy of the title and logline.
  useEffect(() => {
    const f = films.get().list.find((x) => x.id === fid);
    if (
      !main ||
      !f ||
      fid === FIRST ||
      st.mode !== 'ready' ||
      (f.title === main.title && (f.logline || '') === (main.logline || ''))
    )
      return;
    const t = setTimeout(() => void films.rename(fid, { title: main.title, logline: main.logline || '' }), 1200);
    return () => clearTimeout(t);
  }, [main?.title, main?.logline, st.mode]);

  const project: Project = {
    ...main,
    id: 'main',
    title: main?.title ?? '',
    storyStart: main?.storyStart ?? START,
    acts: main?.acts ?? [],
  };
  const tl = useMemo(() => buildTimeline(Object.values(D.scenes), project, D.places, D.people), [D]);
  const cast = useMemo(() => castOf(D.people, tl.live), [D]);
  const lists = useMemo(() => ({ people: byName(D.people), places: byName(D.places), notes: byName(D.notes) }), [D]);
  if (st.mode !== 'ready')
    return (
      <p className="wait" role="status">
        {st.msg || 'Opening your saved work…'}
      </p>
    );

  const scene = (id: string, patch: Partial<Scene>) => S.batch([{ col: 'scenes', id, patch }]);
  const actIndex = (id: string) => project.acts.findIndex((a) => a.id === id);
  const say: Desk['say'] = (t, undo) => setToast({ t, undo });
  const desk: Desk = {
    backend,
    films,
    S,
    D,
    project,
    tl,
    cast,
    lists,
    say,
    ask: (t, yes, run) => setModal({ t, yes, run }),
    create(col, start = {}) {
      const id = newId();
      S.batch([
        {
          col,
          id,
          patch: { name: 'New ' + KIND[col].one, ...(col === 'notes' && { type: 'Idea', text: '' }), ...start, id },
        },
      ]);
      return id;
    },
    addScene(act) {
      const mine = tl.live.filter((s) => s.act === act),
        after = mine[mine.length - 1] ?? [...tl.live].reverse().find((s) => actIndex(s.act) < actIndex(act));
      const next = after ? tl.live[tl.live.indexOf(after) + 1] : tl.live[0],
        id = newId();
      const blank: Scene = {
        id,
        title: 'New scene',
        act,
        pos: near(after?.pos, next?.pos),
        dur: 120,
        durMode: 'set',
        script: '',
        summary: '',
        why: '',
        status: 'idea',
        people: [],
        notes: [],
        place: '',
        ie: 'INT',
        tod: 'AUTO',
        gap: 0,
        storyLen: 10,
        pinned: false,
        flashback: false,
      };
      scene(id, blank);
      go('scene-' + id);
    },
    place(id, act, before) {
      const cur = D.scenes[id],
        rest = tl.live.filter((s) => s.id !== id);
      let i = rest.findIndex((s) => (before ? s.id === before : actIndex(s.act) > actIndex(act)));
      if (i < 0) i = rest.length;
      scene(id, {
        act,
        pos: near(rest[i - 1]?.pos, rest[i]?.pos),
        status: cur.status === 'parked' ? (cur.was ?? 'draft') : (cur.status ?? 'draft'),
      });
    },
    park(id) {
      const { status } = D.scenes[id];
      scene(id, { status: 'parked', ...(status !== 'parked' && { was: status ?? 'draft' }) });
      say('Scene parked', true);
    },
    move(id, by) {
      const L = tl.live,
        i = L.findIndex((s) => s.id === id),
        other = L[i + by];
      if (!other) return;
      // Crossing into the next act keeps the order and changes only the act.
      if (other.act !== L[i].act) return scene(id, { act: other.act });
      scene(id, { pos: by < 0 ? near(L[i - 2]?.pos, other.pos) : near(other.pos, L[i + 2]?.pos) });
    },
    remove(col, id) {
      const ops: Op[] = [{ col, id, patch: null }];
      if (col !== 'scenes')
        for (const s of Object.values(D.scenes)) {
          if (col === 'places') {
            if (s.place === id) ops.push({ col: 'scenes', id: s.id, patch: { place: '' } });
          } else if (s[col]?.includes(id))
            ops.push({ col: 'scenes', id: s.id, patch: { [col]: s[col].filter((x) => x !== id) } });
        }
      S.batch(ops);
      go(col === 'scenes' ? 'board' : (col as EntityCol));
      say('Deleted', true);
    },
  };

  const cut = hash.indexOf('-'),
    kind = cut < 0 ? hash : hash.slice(0, cut),
    page = pageFor(kind, cut < 0 ? '' : hash.slice(cut + 1)),
    here = page ? (PARENT[kind] ?? kind) : 'board',
    up = page ? PARENT[kind] : undefined;
  const begin = () =>
    S.batch([
      {
        col: 'project',
        id: 'main',
        patch: { id: 'main', title: 'Untitled film', logline: '', storyStart: START, acts: threeActs() },
      },
    ]);
  return (
    <DeskContext.Provider value={desk}>
      <div className="bar">
        {narrow ? (
          <a className="back" href={'#' + (up ?? 'films')}>
            {up ? NAV.find(([k]) => k === up)?.[1] : 'All films'}
          </a>
        ) : (
          <nav aria-label="Sections">
            <a href="#films">All films</a>
            {NAV.map(([k, l]) => (
              <a key={k} href={'#' + k} aria-current={here === k ? 'page' : undefined}>
                {l}
              </a>
            ))}
          </nav>
        )}
        <span className="save" role="status">
          {st.saving ? 'Saving…' : backend.kind === 'memory' ? 'Not saved in this window' : 'Saved'}
        </span>
        <button disabled={!st.canUndo} onClick={S.undo}>
          Undo
        </button>
      </div>
      {st.msg && (
        <p className="note" role="alert">
          {st.msg}
        </p>
      )}
      <main>
        {main ? (
          (page ?? <Board />)
        ) : (
          <div className="side welcome">
            <h1>Start a film</h1>
            <p>Set up three acts, then add scenes, characters and places as you go.</p>
            <p>
              <button className="main" onClick={begin}>
                Start with three acts
              </button>
            </p>
          </div>
        )}
      </main>
      {narrow && (
        <nav className="tabs" aria-label="Sections">
          {NAV.map(([k, l, short]) => (
            <a
              key={k}
              href={'#' + k}
              aria-label={l}
              aria-current={here === k ? 'page' : undefined}
              onClick={(e) => {
                // Tapping the open section goes back to its top.
                if (here !== k || up) return;
                e.preventDefault();
                scrollTo({ top: 0 });
              }}
            >
              <Icon name={k} />
              {short}
            </a>
          ))}
        </nav>
      )}
      {modal && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Confirm">
          <div>
            <p>{modal.t}</p>
            <div className="chips">
              <button
                className="main"
                autoFocus
                onClick={() => {
                  modal.run();
                  setModal(null);
                }}
              >
                {modal.yes}
              </button>
              <button onClick={() => setModal(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast.t}
          {toast.undo && (
            <button
              onClick={() => {
                S.undo();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </DeskContext.Provider>
  );
};

/** Chooses between the list of films and the open one. */
export const App = ({ backend, films, boot }: { backend: Backend; films: Films; boot?: Boot }) => {
  const st = useSyncExternalStore(films.subscribe, films.get),
    hash = useHash(),
    [cur, setCur] = useState<string | null>(null);
  const desk = useRef<{ id: string; S: FilmStore } | null>(null),
    fresh = useRef('');
  if (st.mode !== 'ready')
    return (
      <p className="wait" role="status">
        {st.mode === 'slow'
          ? 'Still connecting to your saved work.'
          : st.mode === 'failed'
            ? 'Couldn’t reach your saved work. Reload the page to try again.'
            : 'Opening your saved work…'}
      </p>
    );
  // A film just created may not be in the list yet.
  const has = (id: string | null): id is string => !!id && (id === fresh.current || st.list.some((f) => f.id === id));
  const saved = lastFilm(),
    want = has(cur) ? cur : has(saved) ? saved : (st.list[0]?.id ?? null);
  const open = (id: string) => {
    fresh.current = id;
    rememberFilm(id);
    setCur(id);
    go('board');
  };
  if (hash === 'films' || !want)
    return (
      <>
        <div className="bar">
          <nav aria-label="Sections">
            <a href="#films" aria-current="page">
              All films
            </a>
            {want && <a href="#board">Back to {st.list.find((f) => f.id === want)?.title || 'film'}</a>}
          </nav>
        </div>
        <FilmsPage films={films} backend={backend} st={st} open={open} cur={want} />
      </>
    );
  if (desk.current?.id !== want) {
    void desk.current?.S.stop();
    desk.current = { id: want, S: createFilmStore(backend, filmRoot(want), boot) };
  }
  return <FilmDesk key={want} fid={want} films={films} backend={backend} S={desk.current.S} />;
};
