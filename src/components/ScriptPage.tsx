import { type Scene } from '../types';
import { useDesk } from '../desk';
import { parseScript } from '../lib/script';
import { heading } from '../lib/timeline';

/** The scene laid out like a printed script page. */
export const ScriptPage = ({ s }: { s: Scene }) => {
  const { tl, D } = useDesk(),
    els = parseScript(s.script),
    t = tl.by[s.id];
  return (
    <div>
      {els[0]?.k !== 'heading' && <p className="heading">{heading(s, t, D.places)}</p>}
      {els.length ? (
        els.map((e, i) => (
          <p key={i} className={e.k}>
            {e.t}
          </p>
        ))
      ) : (
        <p className="miss">{s.title}. Not written yet.</p>
      )}
    </div>
  );
};
