import { type PointerEvent, useState } from 'react';
import { type Scene } from '../types';
import { useDesk } from '../desk';
import { clock, toLocal, hhmm, dayName } from '../lib/time';
import { plural } from '../lib/text';
import { go } from '../constants';
import { Minutes, Stepper } from '../components/fields';
import { useNarrow } from '../components/mobile';
import { StripKey } from '../components/strips';

export const TimelineView = () => {
  const [mode, setMode] = useState('film');
  return (
    <div>
      <div className="top">
        <div>
          <h1>Timeline</h1>
          <p className="sm">
            {mode === 'film'
              ? 'Drag the right edge of a scene, or change its length below. Everything after it moves.'
              : 'Scenes follow each other unless you fix a time. Change one and the rest shift with it.'}
          </p>
        </div>
        <div className="chips seg">
          <button aria-pressed={mode === 'film'} onClick={() => setMode('film')}>
            Screen time
          </button>
          <button aria-pressed={mode === 'story'} onClick={() => setMode('story')}>
            Story time
          </button>
        </div>
      </div>
      {mode === 'film' ? <FilmTime /> : <StoryTimeView />}
    </div>
  );
};

const FilmTime = () => {
  const { tl, S, lists } = useDesk(),
    [z, setZ] = useState(26),
    [live, setLive] = useState<{ id: string; v: number } | null>(null),
    px = (s: number) => (s / 60) * z,
    names = useNarrow() ? 84 : 124,
    at = (s: number) => names + px(s);
  const rows = lists.people
    .map((p) => ({ p, sc: tl.live.filter((s) => (s.people || []).includes(p.id)) }))
    .filter((r) => r.sc.length)
    .sort((a, b) => b.sc.length - a.sc.length);
  const step = z > 45 ? 1 : z > 18 ? 5 : 10,
    marks = Array.from({ length: Math.floor(tl.total / 60 / step) + 1 }, (_, i) => i * step);
  const grip = (e: PointerEvent<HTMLElement>, s: Scene) => {
    e.preventDefault();
    e.stopPropagation();
    const x = e.clientX,
      d0 = tl.by[s.id].dur;
    let v = d0;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (m: globalThis.PointerEvent) => {
      v = Math.max(5, Math.round((d0 + ((m.clientX - x) / z) * 60) / 5) * 5);
      setLive({ id: s.id, v });
    };
    el.onpointerup = el.onpointercancel = () => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null;
      setLive(null);
      if (v !== d0) S.edit('scenes', s.id, { dur: v, durMode: 'set' });
    };
  };
  let shift = 0;
  return (
    <div>
      <div className="tools">
        <label htmlFor="zoom">Zoom</label>
        <input id="zoom" type="range" min="6" max="90" value={z} onChange={(e) => setZ(+e.target.value)} />
        <StripKey />
      </div>
      <div className="scroll" tabIndex={0} aria-label="Screen-time tracks">
        <div className="tl" style={{ width: at(tl.total) + 40 }}>
          <div className="ruler">
            {marks.map((m) => (
              <span key={m} style={{ left: at(m * 60) }}>
                {clock(m * 60)}
              </span>
            ))}
          </div>
          <div className="lane big">
            {tl.live.map((s) => {
              const t = tl.by[s.id],
                d = live?.id === s.id ? live.v : t.dur,
                left = t.start + shift;
              if (live?.id === s.id) shift = d - t.dur;
              return (
                <div
                  key={s.id}
                  className={'blk ' + t.tone}
                  style={{ left: at(left), width: px(d) }}
                  onClick={() => go('scene-' + s.id)}
                  title={s.title}
                >
                  {t.n}. {px(d) > 60 ? s.title : ''}
                  {px(d) > 34 && <small>{clock(d)}</small>}
                  <span className="grip" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => grip(e, s)} />
                </div>
              );
            })}
          </div>
          {rows.map(({ p, sc }) => (
            <div key={p.id} className="lane">
              <b style={{ width: names - 4 }}>{p.name}</b>
              {sc.map((s) => (
                <i
                  key={s.id}
                  className={tl.by[s.id].tone}
                  style={{ left: at(tl.by[s.id].start), width: px(tl.by[s.id].dur) - 2 }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <h2 style={{ margin: '26px 0 8px' }}>Running order</h2>
      <div className="scroll">
        <table className="order">
          <thead>
            <tr>
              <th></th>
              <th>Scene</th>
              <th>Starts</th>
              <th>Length</th>
              <th>Ends</th>
            </tr>
          </thead>
          <tbody>
            {tl.live.map((s) => {
              const t = tl.by[s.id];
              return (
                <tr key={s.id}>
                  <td className={'n ' + t.tone}>{t.n}</td>
                  <td>
                    <a href={'#scene-' + s.id}>{s.title}</a>
                  </td>
                  <td className="sm-phone">
                    {clock(t.start)}
                    <span className="phone"> to {clock(t.end)}</span>
                  </td>
                  <td>
                    {s.durMode === 'script' && t.pages ? (
                      <>
                        {clock(t.dur)} <span className="sm">from script</span>
                      </>
                    ) : (
                      <Stepper name={s.title} value={s.dur} onSave={(v) => S.edit('scenes', s.id, { dur: v })} />
                    )}
                  </td>
                  <td className="wide">{clock(t.end)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const StoryTimeView = () => {
  const { tl, S, project, lists, D } = useDesk(),
    DAY = 864e5,
    [who, setWho] = useState(''),
    days: Record<string, Scene[]> = {};
  const shown = tl.live.filter((s) => !who || (s.people || []).includes(who));
  shown.forEach((s) => {
    const k = Math.floor(tl.by[s.id].from / DAY) * DAY;
    (days[k] = days[k] || []).push(s);
  });
  return (
    <div>
      <div className="tools">
        <label htmlFor="ss">Story begins</label>
        <input
          id="ss"
          type="datetime-local"
          value={project.storyStart}
          onChange={(e) => e.target.value && S.edit('project', 'main', { storyStart: e.target.value })}
        />
        <select id="whos" aria-label="Follow one character" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Follow everyone</option>
          {lists.people.map((p) => (
            <option key={p.id} value={p.id}>
              Follow {p.name}
            </option>
          ))}
        </select>
        <StripKey />
      </div>
      {tl.warn.length > 0 ? (
        <div className="box">
          <h3>{plural(tl.warn.length, 'timing problem')}</h3>
          {tl.warn.map((w, i) => (
            <p key={i}>
              <a href={'#scene-' + w.id}>
                {w.n}. {w.title}
              </a>
              : {w.t}
            </p>
          ))}
          <p className="sm">Travel times are rough estimates from map positions.</p>
        </div>
      ) : (
        <p className="sm">No timing problems. Everyone has time to get where they need to be.</p>
      )}
      {Object.keys(days)
        .sort((a, b) => +a - +b)
        .map((k) => (
          <section className="day" key={k}>
            <h2>{dayName(+k)}</h2>
            <div className="hours">
              {days[k].map((s) => {
                const t = tl.by[s.id];
                return (
                  <a
                    key={s.id}
                    href={'#scene-' + s.id}
                    className={t.tone}
                    title={s.title}
                    style={{
                      left: ((t.from - +k) / DAY) * 100 + '%',
                      width: `max(16px, ${(Math.min(DAY - (t.from - +k), t.to - t.from) / DAY) * 100}%)`,
                    }}
                  >
                    {t.n}
                  </a>
                );
              })}
            </div>
            <div className="hl">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
            <div className="scroll">
              <table className="days">
                <thead>
                  <tr>
                    <th></th>
                    <th>Starts</th>
                    <th>Scene</th>
                    <th>Place</th>
                    <th>Gap before</th>
                    <th>Lasts</th>
                    <th>Fixed time</th>
                  </tr>
                </thead>
                <tbody>
                  {days[k].map((s) => {
                    const t = tl.by[s.id];
                    return (
                      <tr key={s.id}>
                        <td className={'n ' + t.tone}>{t.n}</td>
                        <td>{hhmm(t.from)}</td>
                        <td>
                          <a href={'#scene-' + s.id}>{s.title}</a>
                          {t.warn.length > 0 && <span className="warn"> Check timing</span>}
                        </td>
                        <td className="where-td">{D.places[s.place ?? '']?.name || ''}</td>
                        <td data-l="Gap before">
                          {s.pinned ? (
                            <span className="sm">fixed</span>
                          ) : (
                            <Minutes
                              aria-label={'Gap before ' + s.title}
                              value={s.gap || 0}
                              onSave={(v) => S.edit('scenes', s.id, { gap: v })}
                            />
                          )}
                        </td>
                        <td data-l="Lasts">
                          <Minutes
                            aria-label={'Story length of ' + s.title}
                            value={s.storyLen || 10}
                            onSave={(v) => S.edit('scenes', s.id, { storyLen: Math.max(1, v) })}
                          />
                        </td>
                        <td className={s.pinned ? 'fixed' : ''} data-l={s.pinned ? 'Fixed time' : 'Time'}>
                          {s.pinned ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <input
                                type="datetime-local"
                                aria-label={'Fixed time of ' + s.title}
                                value={s.at}
                                onChange={(e) => e.target.value && S.edit('scenes', s.id, { at: e.target.value })}
                              />
                              <button onClick={() => S.edit('scenes', s.id, { pinned: false })}>Unfix</button>
                            </div>
                          ) : (
                            <button onClick={() => S.edit('scenes', s.id, { pinned: true, at: toLocal(t.from) })}>
                              Fix
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
    </div>
  );
};
