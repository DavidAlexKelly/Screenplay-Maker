import { useView } from '../components/Formatted';
import { MoveSheet, PARK, useHandleDrag } from '../components/Moving';
import { SceneCard } from '../components/SceneCard';
import { Grow } from '../components/mobile';
import { type Scene, type Act } from '../types';
import { type DragEvent, useState } from 'react';
import { useDesk } from '../desk';
import { newId } from '../types';
import { clock } from '../lib/time';
import { plural } from '../lib/text';
import { STATUS } from '../constants';
import { StripKey, FilmStrip } from '../components/strips';

export const Board = () => {
  const { tl, project, S, lists, addScene, place, park, say } = useDesk();
  const [q, setQ] = useState(''),
    [who, setWho] = useState(''),
    [st, setSt] = useState(''),
    [drag, setDrag] = useState<string | null>(null),
    [ov, setOv] = useState(''),
    [moving, setMoving] = useState<string | null>(null),
    [size, setSize] = useView('desk-cards', 'full');
  const hand = useHandleDrag((id, to) => {
    if (to.act === PARK) return park(id);
    place(id, to.act, to.before);
    say('Scene moved', true);
  });
  const hit = (s: Scene) =>
    (!q || (s.title + ' ' + s.summary + ' ' + s.script).toLowerCase().includes(q.toLowerCase())) &&
    (!who || (s.people || []).includes(who) || s.place === who) &&
    (!st || (st === 'empty' ? !(s.script || '').trim() : s.status === st));
  const drop = (act: string, before: string | null, parked: boolean) => {
    if (drag && drag !== before) {
      if (parked) park(drag);
      else place(drag, act, before);
    }
    setDrag(null);
    setOv('');
  };
  const zone = (k: string, act: string, parked: boolean) => ({
    onDragOver: (e: DragEvent) => {
      if (drag) {
        e.preventDefault();
        setOv(k);
      }
    },
    onDragLeave: () => setOv(''),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      drop(act, null, parked);
    },
  });
  const setActs = (acts: Act[]) => S.edit('project', 'main', { acts });
  const card = (s: Scene) => (
    <SceneCard
      key={s.id}
      s={s}
      drag={drag ?? hand.held?.s.id ?? null}
      setDrag={setDrag}
      drop={drop}
      edge={hand.held?.to?.mark === s.id && hand.held.s.id !== s.id ? (hand.held.to.after ? 'after' : 'before') : ''}
      onGrab={hand.start}
      onMove={(id) => !hand.moved.current && setMoving(id)}
    />
  );
  const written = tl.live.filter((s) => (s.script || '').trim()).length;
  return (
    <div>
      <div className="top">
        <div>
          <Grow
            single
            className="plain"
            aria-label="Film title"
            value={project.title}
            onText={(title) => S.edit('project', 'main', { title })}
          />
          <Grow
            single
            className="logline"
            aria-label="Logline"
            placeholder="One-sentence version of the story"
            value={project.logline || ''}
            onText={(logline) => S.edit('project', 'main', { logline })}
          />
        </div>
        <div className="stats">
          <span>
            <b>{clock(tl.total)}</b>running time
          </span>
          <span>
            <b>{tl.live.length}</b>scenes
          </span>
          <span>
            <b>{written}</b>with script
          </span>
        </div>
      </div>
      <FilmStrip />
      <div className="tools">
        <input
          id="q"
          type="search"
          placeholder="Search scenes and script"
          aria-label="Search scenes and script"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select id="who" aria-label="Filter by character or place" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Everyone, everywhere</option>
          <optgroup label="Characters">
            {lists.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Places">
            {lists.places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </optgroup>
        </select>
        <select id="st" aria-label="Filter by status" value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="">Any status</option>
          <option value="empty">No script yet</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button
          className="phone"
          aria-pressed={size === 'titles'}
          onClick={() => setSize(size === 'titles' ? 'full' : 'titles')}
        >
          Titles only
        </button>
        <StripKey />
      </div>
      {project.acts.map((a) => {
        const all = tl.live.filter((s) => s.act === a.id),
          list = all.filter(hit),
          d = all.reduce((n, s) => n + tl.by[s.id].dur, 0);
        return (
          <section className={'act-sec ' + size} data-act={a.id} key={a.id} {...zone(a.id, a.id, false)}>
            <div className="acthead">
              <Grow
                single
                className="plain act"
                aria-label="Act name"
                value={a.name}
                onText={(name) => setActs(project.acts.map((x) => (x.id === a.id ? { ...x, name } : x)))}
              />
              <span>
                {plural(all.length, 'scene')}, {clock(d)}
              </span>
              <button onClick={() => addScene(a.id)}>Add scene</button>
              {!all.length && project.acts.length > 1 && (
                <button className="quiet danger" onClick={() => setActs(project.acts.filter((x) => x.id !== a.id))}>
                  Remove act
                </button>
              )}
            </div>
            <div className="cards">
              {list.map(card)}
              {!list.length && (
                <p className="sm">{all.length ? 'No scenes match the filters.' : 'No scenes in this act yet.'}</p>
              )}
            </div>
          </section>
        );
      })}
      <p style={{ marginTop: 18 }}>
        <button onClick={() => setActs([...project.acts, { id: newId(), name: 'New act' }])}>Add act</button>
      </p>
      <section
        data-act={PARK}
        className={'drop ' + size + (ov === 'park' || hand.held?.to?.act === PARK ? ' over' : '')}
        {...zone('park', '', true)}
      >
        <h2>Parked scenes</h2>
        <p className="sm" style={{ margin: '4px 0 12px' }}>
          Move scenes here to take them out of the film without losing them. They don’t count towards the running time.
        </p>
        <div className="cards">{tl.parked.filter(hit).map(card)}</div>
      </section>
      {hand.held && (
        <div className="held" style={{ left: hand.held.x, top: hand.held.y }} aria-hidden="true">
          {hand.held.s.title}
        </div>
      )}
      {moving && <MoveSheet id={moving} close={() => setMoving(null)} />}
    </div>
  );
};
