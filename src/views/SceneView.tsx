import { flushSync } from 'react-dom';
import { type Off } from '../components/Formatted';
import { type Status, type Setting } from '../types';
import { KIND } from '../constants';
import { useState, useRef } from 'react';
import { Grow, Parts, useKeyboardGap, useNarrow } from '../components/mobile';
import { type Scene } from '../types';
import { Thumb, usePhotos, Gallery, Viewer, mainOf } from '../components/photos';
import { useDesk } from '../desk';
import { clock, hhmm, dayName } from '../lib/time';
import { cues, matchPerson } from '../lib/script';
import { nick } from '../lib/text';
import { STATUS, go } from '../constants';
import { Field, Length, Pick } from '../components/fields';
import { FilmStrip } from '../components/strips';
import { ScriptPage } from '../components/ScriptPage';
import { StoryTime } from '../components/StoryTime';
import { Formatted, Legend, useView } from '../components/Formatted';

/** The part last looked at, so Next scene stays on it. */
let lastPart = 'script';

export const SceneView = ({ id }: { id: string }) => {
  const { tl, D, S, lists, project, park, place, remove, create } = useDesk(),
    s: Scene | undefined = D.scenes[id],
    ta = useRef<HTMLTextAreaElement>(null),
    [view, setView] = useView('desk-scene-view', 'write'),
    [off, setOff] = useState<Off>({}),
    [pic, setPic] = useState<string | null>(null),
    ph = usePhotos('scenes', id),
    narrow = useNarrow(),
    [part, setPart] = useState(lastPart),
    [typing, setTyping] = useState(false),
    gap = useKeyboardGap(narrow && typing),
    docked = narrow && typing && gap !== null;
  if (!s)
    return (
      <p>
        That scene no longer exists. <a href="#board">Back to the board</a>
      </p>
    );
  const t = tl.by[id],
    ed = (p: Partial<Scene>) => S.edit('scenes', id, p),
    i = tl.live.findIndex((x) => x.id === id),
    prev = tl.live[i - 1],
    next = i >= 0 ? tl.live[i + 1] : undefined,
    where = D.places[s.place ?? ''],
    remote = s.remote || [];
  const insert = (txt: string) => {
    const el = ta.current;
    if (!el) return;
    const v = s.script || '',
      a = el.selectionStart,
      b = el.selectionEnd,
      before = v.slice(0, a),
      gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n',
      add = gap + txt;
    flushSync(() => ed({ script: before + add + v.slice(b) }));
    el.focus();
    el.selectionStart = el.selectionEnd = a + add.length;
  };
  const missing = cues(s.script)
    .map((c) => ({ c, p: matchPerson(c, lists.people) }))
    .filter((x) => !x.p || !(s.people || []).includes(x.p.id));
  const addTo = (f: 'people' | 'notes') => (v: string) => {
    const nid = v === '+new' ? create(f) : v;
    ed({ [f]: [...(s[f] || []), nid] });
  };
  const chips = (f: 'people' | 'notes') => (
    <div className="chips">
      {(s[f] || [])
        .filter((x) => D[f][x])
        .map((x) => (
          <span key={x} className="chip">
            {mainOf(D[f][x]) && <Thumb p={D[f][x]} kind="tiny" />}
            <a href={`#${KIND[f].k}-${x}`}>{D[f][x].name}</a>
            {f === 'people' && (
              <button
                className="sm"
                aria-pressed={remote.includes(x)}
                title="On the phone, on a recording or cut to from elsewhere. Skips the travel check."
                onClick={() =>
                  ed({
                    remote: remote.includes(x) ? remote.filter((y) => y !== x) : [...remote, x],
                  })
                }
              >
                elsewhere
              </button>
            )}
            <button
              aria-label={'Remove ' + D[f][x].name}
              onClick={() => ed({ [f]: (s[f] || []).filter((y) => y !== x) })}
            >
              ×
            </button>
          </span>
        ))}
    </div>
  );
  return (
    <div className="parts" data-part={part}>
      <div className="top">
        <div>
          <Grow
            single
            className="plain"
            id="title"
            aria-label="Scene title"
            value={s.title}
            onText={(title) => ed({ title })}
          />
        </div>
        <div className="chips pager">
          <button disabled={!prev} onClick={() => prev && go('scene-' + prev.id)}>
            {narrow ? 'Previous' : 'Previous scene'}
          </button>
          <span className="sm phone">{t.n ? `${t.n} of ${tl.live.length}` : 'Parked'}</span>
          <button disabled={!next} onClick={() => next && go('scene-' + next.id)}>
            {narrow ? 'Next' : 'Next scene'}
          </button>
        </div>
      </div>
      <FilmStrip on={id} />
      <Parts
        at={part}
        set={(k) => {
          lastPart = k;
          setPart(k);
        }}
        items={[
          ['script', 'Script'],
          ['details', 'Details'],
          ['photos', s.photos?.length ? `Photos (${s.photos.length})` : 'Photos'],
        ]}
      />
      <div className="two">
        <section data-in="script">
          <div className={'slug ' + t.tone}>
            {s.ie || 'INT'}.{' '}
            {where ? (
              <a href={'#place-' + s.place} title="Open this place">
                {where.name.toUpperCase()}
              </a>
            ) : (
              'PLACE'
            )}{' '}
            - {t.tod}
          </div>
          {s.summary && <p className="sm phone brief">{s.summary}</p>}
          <div className="cuebar seg">
            <button aria-pressed={view === 'write'} onClick={() => setView('write')}>
              Write
            </button>
            <button aria-pressed={view === 'page'} onClick={() => setView('page')}>
              Page view
            </button>
            <button aria-pressed={view === 'colour'} onClick={() => setView('colour')}>
              Formatted view
            </button>
          </div>
          {view === 'write' && (
            // Keeping the press from taking focus leaves the keyboard open.
            <div
              className={'cuebar cues' + (docked ? ' docked' : '')}
              style={docked ? { bottom: gap } : undefined}
              onMouseDown={(e) => e.preventDefault()}
            >
              {(s.people || [])
                .filter((x) => D.people[x])
                .map((x) => (
                  <button
                    key={x}
                    title="Insert this character’s name"
                    onClick={() => insert(nick(D.people[x]).toUpperCase() + '\n')}
                  >
                    {nick(D.people[x])}
                  </button>
                ))}
              <button onClick={() => insert('CUT TO:\n\n')}>Cut to</button>
              {docked && (
                <button className="main" onClick={() => ta.current?.blur()}>
                  Done
                </button>
              )}
            </div>
          )}
          {view === 'write' ? (
            <Grow
              box={ta}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              id="script"
              className="script"
              aria-label="Script"
              spellCheck={true}
              placeholder={
                'Describe the action in plain lines.\n\nJACK\n(quietly)\nPut a name in capitals, then the dialogue underneath.'
              }
              value={s.script || ''}
              onText={(script) => ed({ script })}
            />
          ) : view === 'colour' ? (
            <>
              <Legend off={off} setOff={setOff} />
              <Formatted head={false} s={s} off={off} />
            </>
          ) : (
            <div className="page">
              <ScriptPage s={s} />
            </div>
          )}
          <p className="sm" style={{ marginTop: 6 }}>
            {t.pages.toFixed(1)} pages, about {clock(t.pages * 60)} of screen time
          </p>
          {missing.map(({ c, p }) => (
            <p key={c} className="chips" style={{ marginTop: 6 }}>
              <span>{c} speaks but isn’t listed in this scene.</span>
              <button
                onClick={() => {
                  const pid = p ? p.id : create('people', { name: c.charAt(0) + c.slice(1).toLowerCase() });
                  ed({ people: [...(s.people || []), pid] });
                }}
              >
                {p ? 'Add ' + p.name : 'Create ' + c}
              </button>
            </p>
          ))}
        </section>
        <aside className="side" data-in="details">
          <Field id="summary" label="What happens" rows={5} value={s.summary} onChange={(v) => ed({ summary: v })} />
          <Field id="why" label="Why the film needs it" rows={3} value={s.why} onChange={(v) => ed({ why: v })} />
          <div className="f">
            <span className="lab">Characters</span>
            {chips('people')}
            <Pick
              id="addp"
              label="Add a character"
              all={lists.people}
              chosen={s.people || []}
              onAdd={addTo('people')}
            />
          </div>
          <div className="f">
            <label htmlFor="place">Place</label>
            <select
              id="place"
              value={s.place || ''}
              onChange={(e) => ed({ place: e.target.value === '+new' ? create('places') : e.target.value })}
            >
              <option value="">Not set</option>
              {lists.places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="+new">New…</option>
            </select>
            {where && <a href={'#place-' + s.place}>Open {where.name}</a>}
          </div>
          <div className="row">
            <Field id="ie" label="Setting">
              <select id="ie" value={s.ie || 'INT'} onChange={(e) => ed({ ie: e.target.value as Setting })}>
                <option value="INT">Interior</option>
                <option value="EXT">Exterior</option>
              </select>
            </Field>
            <Field id="tod" label="Light">
              <select id="tod" value={s.tod || 'AUTO'} onChange={(e) => ed({ tod: e.target.value as Scene['tod'] })}>
                <option value="AUTO">From story time</option>
                {['DAWN', 'DAY', 'DUSK', 'NIGHT'].map((x) => (
                  <option key={x} value={x}>
                    {x[0] + x.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="box">
            <h3>Screen time</h3>
            {t.n && (
              <p>
                {clock(t.start)} to {clock(t.end)}
              </p>
            )}
            <Field id="dm" label="Length comes from">
              <select
                id="dm"
                value={s.durMode || 'set'}
                onChange={(e) => ed({ durMode: e.target.value as Scene['durMode'] })}
              >
                <option value="set">A length I set</option>
                <option value="script">The script, at a minute a page</option>
              </select>
            </Field>
            {s.durMode !== 'script' ? (
              <Field id="dur" label="Length (min:sec)">
                <Length id="dur" value={s.dur} onSave={(v) => ed({ dur: v })} />
              </Field>
            ) : (
              !t.pages && <p className="sm">Using {clock(s.dur)} until there is some script.</p>
            )}
          </div>
          {t.n && (
            <div className="box">
              <h3>Story time</h3>
              <p>
                {dayName(t.from)}, {hhmm(t.from)} to {hhmm(t.to)}
              </p>
              {t.warn.map((w) => (
                <p key={w} className="warn">
                  {w}
                </p>
              ))}
              <StoryTime s={s} />
            </div>
          )}
          <div className="f">
            <span className="lab">Story notes</span>
            {chips('notes')}
            <Pick id="addn" label="Link a note" all={lists.notes} chosen={s.notes || []} onAdd={addTo('notes')} />
          </div>
          <div className="row">
            <Field id="status" label="Status">
              <select
                id="status"
                value={s.status || 'draft'}
                onChange={(e) => (e.target.value === 'parked' ? park(id) : ed({ status: e.target.value as Status }))}
              >
                {Object.entries(STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="act" label="Act">
              <select id="act" value={s.act} onChange={(e) => place(id, e.target.value)}>
                {project.acts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="chips">
            <button className="danger" onClick={() => remove('scenes', id)}>
              Delete scene
            </button>
          </div>
        </aside>
      </div>
      <div data-in="photos">
        <Gallery p={s} ph={ph} open={setPic} />
      </div>
      {pic && <Viewer p={s} ph={ph} at={pic} open={setPic} />}
    </div>
  );
};
