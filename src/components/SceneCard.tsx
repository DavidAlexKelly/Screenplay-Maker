import { type Scene } from '../types';
import { StoredImage } from './photos';
import { type PointerEvent, useState } from 'react';
import { Thumb, mainOf } from '../components/photos';
import { useDesk } from '../desk';
import { clock } from '../lib/time';
import { nick } from '../lib/text';
import { STATUS } from '../constants';

interface CardProps {
  s: Scene;
  /** The scene being dragged */ drag: string | null;
  setDrag(id: string | null): void;
  drop(act: string, before: string | null, park: boolean): void;
  /** Which edge a scene dragged by its handle would land on */ edge: 'before' | 'after' | '';
  onGrab(e: PointerEvent<HTMLElement>, s: Scene): void;
  onMove(id: string): void;
}
export const SceneCard = ({ s, drag, setDrag, drop, edge, onGrab, onMove }: CardProps) => {
  const { tl, D, move } = useDesk(),
    t = tl.by[s.id],
    still = mainOf(s),
    where = D.places[s.place ?? ''],
    [over, setOver] = useState(false);
  return (
    <article
      className={'card' + (over ? ' over' : '') + (drag === s.id ? ' drag' : '') + (edge && ' land-' + edge)}
      data-scene={s.id}
      draggable={true}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', s.id);
        setDrag(s.id);
      }}
      onDragEnd={() => setDrag(null)}
      onDragOver={(e) => {
        if (drag) {
          e.preventDefault();
          setOver(drag !== s.id);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        drop(s.act, s.id, s.status === 'parked');
      }}
    >
      <header className={t.tone}>
        <span>
          {t.n ? (
            <>
              {t.n} <span className="at">{clock(t.start)}</span>
            </>
          ) : (
            'Parked'
          )}
        </span>
        <span>{clock(t.dur)}</span>
        <button
          className="handle"
          aria-label={'Move ' + s.title}
          draggable={false}
          onPointerDown={(e) => onGrab(e, s)}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => onMove(s.id)}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 6h14M3 10h14M3 14h14" />
          </svg>
        </button>
      </header>
      {still && (
        <a href={'#scene-' + s.id} draggable={false} tabIndex={-1} aria-hidden="true">
          <StoredImage id={still.id} className="still" alt="" loading="lazy" draggable={false} />
        </a>
      )}
      <div className="body">
        <h3>
          <a href={'#scene-' + s.id} draggable={false}>
            {s.title || 'Untitled scene'}
          </a>
        </h3>
        <p>{s.summary || 'No summary yet.'}</p>
        <p className="cast phone">
          {[where?.name, (s.people || []).flatMap((i) => (D.people[i] ? nick(D.people[i]) : [])).join(', ')]
            .filter(Boolean)
            .join(': ')}
        </p>
        <div className="chips">
          {where && (
            <a className="chip place" draggable={false} href={'#place-' + s.place}>
              {where.name}
            </a>
          )}
          {(s.people || [])
            .filter((i) => D.people[i])
            .map((i) => (
              <a key={i} className="chip" draggable={false} href={'#person-' + i}>
                {mainOf(D.people[i]) && <Thumb p={D.people[i]} kind="tiny" />}
                {nick(D.people[i])}
              </a>
            ))}
        </div>
        {t.warn.length > 0 && <span className="warn">Timing problem</span>}
      </div>
      <footer>
        <span>
          <b className="tag">{STATUS[s.status ?? 'draft']}</b>, {t.pages ? t.pages.toFixed(1) + ' pages' : 'no script'}
        </span>
        {t.n && (
          <>
            <button aria-label={'Move ' + s.title + ' earlier'} disabled={t.n === 1} onClick={() => move(s.id, -1)}>
              ←
            </button>
            <button
              aria-label={'Move ' + s.title + ' later'}
              disabled={t.n === tl.live.length}
              onClick={() => move(s.id, 1)}
            >
              →
            </button>
          </>
        )}
      </footer>
    </article>
  );
};
