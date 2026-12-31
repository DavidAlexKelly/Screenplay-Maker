import { type Scene } from '../types';
import { useDesk } from '../desk';
import { clock } from '../lib/time';
import { go } from '../constants';

/** Strip colours follow the film-production stripboard: interior or exterior, day or night. */
export const StripKey = () => (
  <div className="key">
    <span>
      <i className="int-day" />
      Interior, day
    </span>
    <span>
      <i className="ext-day" />
      Exterior, day
    </span>
    <span>
      <i className="int-night" />
      Interior, night
    </span>
    <span>
      <i className="ext-night" />
      Exterior, night
    </span>
  </div>
);

/** Where in the film something appears. */
export const Seen = ({ scenes }: { scenes: Scene[] }) => {
  const { tl } = useDesk();
  return (
    <div
      className="seen"
      role="img"
      aria-label={'Appears in scenes ' + (scenes.map((s) => tl.by[s.id].n).join(', ') || 'none')}
    >
      {scenes.map((s) => {
        const t = tl.by[s.id];
        return (
          <i
            key={s.id}
            className={t.tone}
            style={{
              left: (t.start / tl.total) * 100 + '%',
              width: (t.dur / tl.total) * 100 + '%',
              outline: '1px solid #1213',
            }}
          />
        );
      })}
    </div>
  );
};

export const SceneLinks = ({ scenes }: { scenes: Scene[] }) => {
  const { tl } = useDesk();
  return (
    <div className="links">
      {scenes.map((s) => {
        const t = tl.by[s.id];
        return (
          <a key={s.id} href={'#scene-' + s.id}>
            <b className={t.tone}>{t.n ?? '–'}</b>
            <span>{s.title}</span>
            <span className="sm" style={{ marginLeft: 'auto' }}>
              {t.n ? clock(t.start) : 'parked'}
            </span>
          </a>
        );
      })}
    </div>
  );
};

export const FilmStrip = ({ on }: { /** The open scene */ on?: string }) => {
  const { tl, project } = useDesk();
  return (
    <div>
      <div className="film">
        {tl.live.map((s) => {
          const t = tl.by[s.id];
          return (
            <button
              key={s.id}
              className={t.tone + (on === s.id ? ' on' : '')}
              style={{ flexGrow: t.dur }}
              title={`${t.n}. ${s.title}, ${clock(t.start)}`}
              aria-label={`Scene ${t.n}, ${s.title}`}
              onClick={() => go('scene-' + s.id)}
            >
              {t.dur / tl.total > 0.02 ? t.n : ''}
            </button>
          );
        })}
      </div>
      <div className="acts">
        {project.acts.map((a) => {
          const d = tl.live.filter((s) => s.act === a.id).reduce((n, s) => n + tl.by[s.id].dur, 0);
          return d ? (
            <span key={a.id} style={{ flexGrow: d }}>
              {a.name}, {Math.round(d / 60)} min
            </span>
          ) : null;
        })}
      </div>
    </div>
  );
};
