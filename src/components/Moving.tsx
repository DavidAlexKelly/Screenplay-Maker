import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { useDesk } from '../desk';
import type { Scene } from '../types';
import { Sheet } from './mobile';

/** Where a dragged scene would land. */
export interface Landing {
  act: string;
  /** The scene it goes in front of, or null for the end of the act */ before: string | null;
  /** Where to draw the line */ mark: string;
  after: boolean;
}
export const PARK = 'park';

/** Dragging scenes by their handle, for touch screens, where the browser's own drag and drop doesn't work. */
export const useHandleDrag = (land: (id: string, to: Landing) => void) => {
  const [held, setHeld] = useState<{ s: Scene; x: number; y: number; to: Landing | null } | null>(null),
    stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const find = (x: number, y: number, id: string): Landing | null => {
    const el = document.elementFromPoint(x, y),
      zone = el?.closest<HTMLElement>('[data-act]'),
      act = zone?.dataset.act;
    if (!zone || !act) return null;
    const card = el?.closest<HTMLElement>('[data-scene]'),
      over = card?.dataset.scene;
    if (!card || !over) return { act, before: null, mark: '', after: false };
    const all = [...zone.querySelectorAll<HTMLElement>('[data-scene]')],
      r = card.getBoundingClientRect(),
      oneColumn = r.width > zone.clientWidth * 0.6,
      after = oneColumn ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
    let next = all[all.indexOf(card) + 1]?.dataset.scene ?? null;
    if (next === id) next = all[all.indexOf(card) + 2]?.dataset.scene ?? null;
    return { act, before: after ? next : over, mark: over, after };
  };
  /** Returns true from `moved` when the press was a drag, so the click that follows can be ignored. */
  const moved = useRef(false);
  const start = (e: PointerEvent<HTMLElement>, s: Scene) => {
    if (e.button) return;
    const el = e.currentTarget,
      x0 = e.clientX,
      y0 = e.clientY;
    let x = x0,
      y = y0,
      to: Landing | null = null,
      frame = 0;
    moved.current = false;
    el.setPointerCapture(e.pointerId);
    const show = () => {
      to = find(x, y, s.id);
      setHeld({ s, x, y, to });
    };
    const roll = () => {
      const edge = 110,
        by = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (by) {
        scrollBy(0, by / 6);
        show();
      }
      frame = requestAnimationFrame(roll);
    };
    const end = () => {
      cancelAnimationFrame(frame);
      el.onpointermove = el.onpointerup = el.onpointercancel = null;
      stop.current = null;
      setHeld(null);
    };
    stop.current = end;
    el.onpointermove = (m) => {
      x = m.clientX;
      y = m.clientY;
      if (!moved.current) {
        if (Math.hypot(x - x0, y - y0) < 7) return;
        moved.current = true;
        frame = requestAnimationFrame(roll);
      }
      show();
    };
    el.onpointerup = () => {
      end();
      if (moved.current && to && to.before !== s.id) land(s.id, to);
    };
    el.onpointercancel = end;
  };
  return { held, start, moved };
};

/** Moving a scene without dragging it. */
export const MoveSheet = ({ id, close }: { id: string; close(): void }) => {
  const { tl, project, D, place, park, move, say } = useDesk(),
    s = D.scenes[id],
    t = tl.by[id];
  if (!s) return null;
  const inAct = (act: string) => tl.live.filter((x) => x.act === act && x.id !== id);
  const put = (v: string) => {
    if (!v) return;
    const [k, x] = [v.slice(0, 1), v.slice(1)];
    if (k === '^') place(id, x, inAct(x)[0]?.id ?? null);
    else {
      const act = D.scenes[x].act,
        row = inAct(act);
      place(id, act, row[row.findIndex((y) => y.id === x) + 1]?.id ?? null);
    }
    say('Scene moved', true);
    close();
  };
  return (
    <Sheet label={'Move ' + s.title} close={close}>
      <h2>{s.title || 'Untitled scene'}</h2>
      <p className="sm">{t.n ? `Scene ${t.n} of ${tl.live.length}` : 'Parked, so it isn’t in the film'}</p>
      {t.n && (
        <div className="half">
          <button disabled={t.n === 1} onClick={() => move(id, -1)}>
            Move earlier
          </button>
          <button disabled={t.n === tl.live.length} onClick={() => move(id, 1)}>
            Move later
          </button>
        </div>
      )}
      <div className="f">
        <label htmlFor="putafter">Put it after</label>
        <select id="putafter" value="" onChange={(e) => put(e.target.value)}>
          <option value="">Choose a scene</option>
          {project.acts.map((a) => (
            <optgroup key={a.id} label={a.name}>
              <option value={'^' + a.id}>Start of this act</option>
              {inAct(a.id).map((x) => (
                <option key={x.id} value={'=' + x.id}>
                  {tl.by[x.id].n}. {x.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="half">
        {t.n && (
          <button
            onClick={() => {
              park(id);
              close();
            }}
          >
            Park this scene
          </button>
        )}
        <button className="main" onClick={close}>
          Done
        </button>
      </div>
    </Sheet>
  );
};
