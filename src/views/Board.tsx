import { SceneCard } from '../components/SceneCard';
import { type Scene, type Act } from '../types';
import { type DragEvent, useState } from 'react';
import { useDesk } from '../desk';
import { newId } from '../types';
import { clock } from '../lib/time';
import { plural } from '../lib/text';
import { STATUS } from '../constants';
import { StripKey, FilmStrip } from '../components/strips';

export const Board = () => {
  const { tl, project, S, lists, addScene, place, park } = useDesk();
  const [q, setQ] = useState(''),
    [who, setWho] = useState(''),
    [st, setSt] = useState(''),
    [drag, setDrag] = useState<string | null>(null),
    [ov, setOv] = useState('');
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
  const written = tl.live.filter((s) => (s.script || '').trim()).length;
  return (
    <div>
      <div className="top">
        <div>
          <input
            className="plain"
            aria-label="Film title"
            value={project.title}
            onChange={(e) => S.edit('project', 'main', { title: e.target.value })}
          />
          <input
            aria-label="Logline"
            placeholder="One-sentence version of the story"
            value={project.logline || ''}
            onChange={(e) => S.edit('project', 'main', { logline: e.target.value })}
            style={{ marginTop: 6 }}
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
        <StripKey />
      </div>
      {project.acts.map((a) => {
        const all = tl.live.filter((s) => s.act === a.id),
          list = all.filter(hit),
          d = all.reduce((n, s) => n + tl.by[s.id].dur, 0);
        return (
          <section key={a.id} {...zone(a.id, a.id, false)}>
            <div className="acthead">
              <input
                className="plain act"
                aria-label="Act name"
                value={a.name}
                onChange={(e) => setActs(project.acts.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)))}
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
              {list.map((s) => (
                <SceneCard key={s.id} s={s} drag={drag} setDrag={setDrag} drop={drop} />
              ))}
              {!list.length && (
                <p className="sm">{all.length ? 'No scenes match the filters.' : 'Drag a scene here, or add one.'}</p>
              )}
            </div>
          </section>
        );
      })}
      <p style={{ marginTop: 18 }}>
        <button onClick={() => setActs([...project.acts, { id: newId(), name: 'New act' }])}>Add act</button>
      </p>
      <section className={'drop' + (ov === 'park' ? ' over' : '')} {...zone('park', '', true)}>
        <h2>Parked scenes</h2>
        <p className="sm" style={{ margin: '4px 0 12px' }}>
          Drag scenes here to take them out of the film without losing them. They don’t count towards the running time.
        </p>
        <div className="cards">
          {tl.parked.filter(hit).map((s) => (
            <SceneCard key={s.id} s={s} drag={drag} setDrag={setDrag} drop={drop} />
          ))}
        </div>
      </section>
    </div>
  );
};
