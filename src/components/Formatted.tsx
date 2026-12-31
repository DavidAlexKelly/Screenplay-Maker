import { type CastColours } from '../lib/cast';
import { type Person, type Scene } from '../types';
import { type ReactNode, type CSSProperties } from 'react';
import { useDesk } from '../desk';
import { useState } from 'react';
import { cueName, matchPerson } from '../lib/script';
import { heading } from '../lib/timeline';
import { HUES, blocks } from '../lib/cast';

type Kind = 'heading' | 'setting' | 'action' | 'speech' | 'paren' | 'transition';
/** Kinds of line that are switched off. */
export type Off = Partial<Record<Kind, boolean>>;
const KINDS: [Kind, string][] = [
  ['heading', 'Scene heading'],
  ['setting', 'Scene description'],
  ['action', 'Action'],
  ['speech', 'Dialogue'],
  ['paren', 'Delivery notes'],
  ['transition', 'Transitions'],
];

const ink = (h?: number | null) => ({ '--h': h ?? 0 }) as CSSProperties;

/** Names inside description are marked in the character's colour. Lower-case matches are skipped: "will" is not Will. */
const marked = (t: string, cast: CastColours) => {
  if (!cast.find) return t;
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of t.matchAll(cast.find)) {
    if (!/^[A-Z]/.test(m[0])) continue;
    out.push(
      t.slice(at, m.index),
      <mark key={m.index} style={ink(cast.hue[cast.names[m[0].toLowerCase()]])}>
        {m[0]}
      </mark>,
    );
    at = m.index + m[0].length;
  }
  return [...out, t.slice(at)];
};

export const Formatted = ({ s, off = {}, head = true }: { s: Scene; off?: Off; head?: boolean }) => {
  const { D, cast, tl, lists } = useDesk(),
    t = tl.by[s.id],
    people = lists.people;
  const bs = blocks(s.script, cast);
  return (
    <div className="fmt">
      {head && !off.heading && bs[0]?.k !== 'heading' && (
        <p className={'b heading ' + t.tone}>{heading(s, t, D.places)}</p>
      )}
      {bs.map((b, i) => {
        if (off[b.k]) return null;
        if (b.k === 'speech') {
          const p = matchPerson(cueName(b.t), people),
            h = p ? cast.hue[p.id] : null,
            L = (b.lines ?? []).filter((l) => !(l.k === 'paren' && off.paren));
          return (
            <div key={i} className="speech" style={ink(h)}>
              {p ? (
                <a className="who" href={'#person-' + p.id}>
                  {b.t}
                </a>
              ) : (
                <span className="who none">{b.t}</span>
              )}
              <div className="says">
                {L.map((l, j) => (
                  <p key={j} className={l.k}>
                    {l.t}
                  </p>
                ))}
              </div>
            </div>
          );
        }
        return (
          <p key={i} className={'b ' + b.k + (b.k === 'heading' ? ' ' + t.tone : '')}>
            {/setting|action/.test(b.k) ? marked(b.t, cast) : b.t}
          </p>
        );
      })}
      {!bs.length && <p className="sm">Not written yet.</p>}
    </div>
  );
};

export const Legend = ({ off, setOff }: { off: Off; setOff(o: Off): void }) => (
  <div className="legend" role="group" aria-label="Show or hide kinds of line">
    {KINDS.map(([k, l]) => (
      <button key={k} className={k} aria-pressed={!off[k]} onClick={() => setOff({ ...off, [k]: !off[k] })}>
        {l}
      </button>
    ))}
  </div>
);

export const Cast = ({ ids }: { ids: string[] }) => {
  const { D, cast } = useDesk();
  return (
    <div className="chips castkey">
      {ids
        .filter((i) => D.people[i])
        .map((i) => (
          <a key={i} href={'#person-' + i} style={ink(cast.hue[i])}>
            {D.people[i].name}
          </a>
        ))}
    </div>
  );
};

export const Swatches = ({ p, set }: { p: Person; set(hue: number): void }) => {
  const { cast } = useDesk();
  return (
    <div className="f">
      <span className="lab">Script colour</span>
      <div className="swatches" role="group" aria-label="Script colour">
        {HUES.slice()
          .sort((a, b) => a - b)
          .map((h) => (
            <button
              key={h}
              style={ink(h)}
              aria-label={'Colour ' + h}
              aria-pressed={cast.hue[p.id] === h}
              onClick={() => set(h)}
            >
              {cast.hue[p.id] === h ? '✓' : ''}
            </button>
          ))}
      </div>
    </div>
  );
};

/** Remembers the last view used, in this browser. */
export const useView = (key: string, first: string): [string, (v: string) => void] => {
  const [v, set] = useState(() => {
    try {
      return localStorage.getItem(key) || first;
    } catch {
      return first;
    }
  });
  return [
    v,
    (x) => {
      set(x);
      try {
        localStorage.setItem(key, x);
      } catch {
        /* storage is off */
      }
    },
  ];
};
