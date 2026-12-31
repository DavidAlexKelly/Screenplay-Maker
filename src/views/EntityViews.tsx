import { type EntityCol, type Person, type HasPhotos, type Place } from '../types';
import { useState } from 'react';
import { Grow, Parts, useNarrow } from '../components/mobile';
import { Thumb, usePhotos, Hero, Gallery, Viewer } from '../components/photos';
import { useDesk } from '../desk';
import { clock } from '../lib/time';
import { plural } from '../lib/text';
import { NOTE, PERSON, PLACE, KIND, inScenes, go } from '../constants';
import { Field, Late, Pick } from '../components/fields';
import { Seen, SceneLinks } from '../components/strips';
import { Swatches } from '../components/Formatted';

/** The usual types, plus any others these notes already use, so opening an older note never changes it. */
const noteTypes = (notes: { type?: string }[]) => [...new Set([...NOTE, ...notes.flatMap((n) => n.type || [])])];

type AnyEntity = HasPhotos & { name: string; type?: string; text?: string } & Omit<Person, 'name'> &
  Omit<Place, 'name'>;

export const EntityList = ({ col }: { col: EntityCol }) => {
  const { lists, tl, create } = useDesk(),
    K = KIND[col],
    [q, setQ] = useState(''),
    [ty, setTy] = useState('');
  // One loose shape for all three kinds, so the list and page can share their markup.
  const rows = (lists[col] as AnyEntity[])
    .filter((p) => (!q || JSON.stringify(p).toLowerCase().includes(q.toLowerCase())) && (!ty || p.type === ty))
    .map((p) => ({ p, sc: inScenes(tl.live, col, p.id) }));
  if (col !== 'notes') rows.sort((a, b) => b.sc.length - a.sc.length);
  return (
    <div>
      <div className="top line">
        <h1>{K.many}</h1>
        <button className="main" onClick={() => go(K.k + '-' + create(col))}>
          Add {K.one}
        </button>
      </div>
      <div className="tools">
        <input
          id="ql"
          type="search"
          aria-label="Search"
          placeholder={'Search ' + K.many.toLowerCase()}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {col === 'notes' && (
          <select id="ty" aria-label="Type of note" value={ty} onChange={(e) => setTy(e.target.value)}>
            <option value="">All types</option>
            {noteTypes(lists.notes).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
      </div>
      <div className="list">
        {rows.map(({ p, sc }) => (
          <div className={'item ' + col} key={p.id}>
            <a href={`#${K.k}-${p.id}`} tabIndex={-1} aria-hidden="true">
              <Thumb p={p} />
            </a>
            <div>
              <h3>
                <a href={`#${K.k}-${p.id}`}>{p.name || 'Unnamed'}</a>
              </h3>
              <span className="sm">{col === 'notes' ? p.type : col === 'places' ? p.area : p.fate}</span>
            </div>
            <p>
              {(col === 'people' ? p.role : col === 'places' ? p.today || p.look : p.text) || 'Nothing written yet.'}
            </p>
            <div>
              <Seen scenes={sc} />
              <span className="sm">
                {sc.length
                  ? `${plural(sc.length, 'scene')}, ${clock(sc.reduce((n, s) => n + tl.by[s.id].dur, 0))}`
                  : 'Not in any scene'}
              </span>
            </div>
          </div>
        ))}
        {!rows.length && <p className="sm">Nothing here yet.</p>}
      </div>
    </div>
  );
};

export const EntityPage = ({ col, id }: { col: EntityCol; id: string }) => {
  const { D, S, tl, lists, remove, create } = useDesk(),
    K = KIND[col],
    p = (D[col] as Record<string, AnyEntity | undefined>)[id],
    [pic, setPic] = useState<string | null>(null),
    ph = usePhotos(col, id),
    narrow = useNarrow(),
    [part, setPart] = useState('details');
  if (!p)
    return (
      <p>
        That {K.one} no longer exists. <a href={'#' + col}>Back to {K.many.toLowerCase()}</a>
      </p>
    );
  const ed = (x: Partial<AnyEntity>) => S.editAny(col, id, x),
    sc = inScenes([...tl.live, ...tl.parked], col, id),
    live = sc.filter((s) => s.status !== 'parked'),
    rel = p.links || [];
  const num = (v: string) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const del = (
    <button className="danger" onClick={() => remove(col, id)}>
      Delete {K.one}
    </button>
  );
  return (
    <div className="parts" data-part={part}>
      {!narrow && (
        <p style={{ marginBottom: 10 }}>
          <a href={'#' + col}>{K.many}</a>
        </p>
      )}
      <div className={'head ' + col}>
        <Hero p={p} ph={ph} col={col} open={setPic} />
        <div>
          <div className="top">
            <div>
              <Grow
                single
                className="plain"
                id="name"
                aria-label="Name"
                value={p.name}
                onText={(name) => ed({ name })}
              />
            </div>
            {!narrow && del}
          </div>
          <p style={{ marginBottom: 14 }}>{col === 'people' ? p.role : col === 'places' ? p.area : p.type}</p>
          <Seen scenes={live} />
          <p className="sm" style={{ marginTop: 6 }}>
            {live.length
              ? `${plural(live.length, 'scene')}, ${clock(live.reduce((n, s) => n + tl.by[s.id].dur, 0))} on screen`
              : 'Not in any scene yet'}
          </p>
        </div>
      </div>
      <Parts
        at={part}
        set={setPart}
        items={[
          ['details', 'Details'],
          ['scenes', `Scenes (${sc.length})`],
          ['photos', p.photos?.length ? `Photos (${p.photos.length})` : 'Photos'],
        ]}
      />
      <div className="two" style={{ marginTop: 20 }}>
        <div className="side" data-in="details">
          {col === 'notes' && (
            <>
              <Field id="type" label="Type">
                <select id="type" value={p.type} onChange={(e) => ed({ type: e.target.value })}>
                  {noteTypes([p]).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </Field>
              <Field id="text" label="Note" rows={9} value={p.text} onChange={(v) => ed({ text: v })} />
            </>
          )}
          {(col === 'people' ? PERSON : col === 'places' ? PLACE : []).map(([k, l, r]) => (
            <Field key={k} id={'f-' + k} label={l} rows={r} value={p[k]} onChange={(v) => ed({ [k]: v })} />
          ))}
          {col === 'places' && (
            <>
              <div className="row">
                <Field id="lat" label="Latitude">
                  <Late
                    id="lat"
                    value={p.lat ?? null}
                    show={(v) => String(v ?? '')}
                    parse={num}
                    onSave={(v) => ed({ lat: v })}
                  />
                </Field>
                <Field id="lng" label="Longitude">
                  <Late
                    id="lng"
                    value={p.lng ?? null}
                    show={(v) => String(v ?? '')}
                    parse={num}
                    onSave={(v) => ed({ lng: v })}
                  />
                </Field>
              </div>
              <p className="sm">Positions are only used to check that characters have time to travel.</p>
            </>
          )}
        </div>
        <aside className="side">
          <div data-in="scenes">
            <h3>{sc.length ? plural(sc.length, 'scene') : 'Not in any scene yet'}</h3>
            <SceneLinks scenes={sc} />
          </div>
          {col === 'people' && (
            <div data-in="details">
              <Swatches p={p} set={(h) => ed({ hue: h })} />
            </div>
          )}
          {col === 'people' && (
            <div className="f" data-in="details">
              <h3>Relationships</h3>
              {rel.map((r, i) => (
                <div key={r.to} className="f">
                  <label htmlFor={'r' + i}>
                    <a href={'#person-' + r.to}>{D.people[r.to]?.name || 'Deleted character'}</a>
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id={'r' + i}
                      value={r.text}
                      onChange={(e) => ed({ links: rel.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                    />
                    <button
                      aria-label="Remove relationship"
                      onClick={() => ed({ links: rel.filter((_, j) => j !== i) })}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
              <Pick
                id="addr"
                label="Add a relationship"
                all={lists.people}
                chosen={[id, ...rel.map((r) => r.to)]}
                onAdd={(v) => ed({ links: [...rel, { to: v === '+new' ? create('people') : v, text: '' }] })}
              />
            </div>
          )}
          {col !== 'people' && (
            <div data-in="scenes">
              <h3>Characters seen here</h3>
              <div className="chips" style={{ marginTop: 6 }}>
                {[...new Set(sc.flatMap((s) => s.people || []))]
                  .filter((x) => D.people[x])
                  .map((x) => (
                    <a key={x} className="chip" href={'#person-' + x}>
                      {D.people[x].name}
                    </a>
                  ))}
              </div>
            </div>
          )}
          {narrow && <div data-in="details">{del}</div>}
        </aside>
      </div>
      <div data-in="photos">
        <Gallery p={p} ph={ph} open={setPic} />
      </div>
      {pic && <Viewer p={p} ph={ph} at={pic} open={setPic} />}
    </div>
  );
};
