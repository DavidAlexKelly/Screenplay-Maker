import { type Scene } from '../types';
import { useDesk } from '../desk';
import { toLocal } from '../lib/time';
import { Field, Minutes } from '../components/fields';

export const StoryTime = ({ s }: { s: Scene }) => {
  const { tl, S } = useDesk(),
    t = tl.by[s.id],
    ed = (p: Partial<Scene>) => S.edit('scenes', s.id, p);
  return (
    <>
      <Field id="stm" label="Starts">
        <select
          id="stm"
          value={s.pinned ? 'pin' : 'auto'}
          onChange={(e) => ed(e.target.value === 'pin' ? { pinned: true, at: toLocal(t.from) } : { pinned: false })}
        >
          <option value="auto">After the previous scene</option>
          <option value="pin">At a fixed date and time</option>
        </select>
      </Field>
      <div className="row">
        {s.pinned ? (
          <Field
            id="at"
            type="datetime-local"
            label="Date and time"
            value={s.at}
            onChange={(v) => v && ed({ at: v })}
          />
        ) : (
          <Field id="gap" label="Gap before (min)">
            <Minutes id="gap" value={s.gap || 0} onSave={(v) => ed({ gap: v })} />
          </Field>
        )}
        <Field id="sl" label="Lasts (min)">
          <Minutes id="sl" value={s.storyLen || 10} onSave={(v) => ed({ storyLen: Math.max(1, v) })} />
        </Field>
      </div>
      <label>
        <input
          type="checkbox"
          style={{ width: 20, minHeight: 20, verticalAlign: '-4px', marginRight: 8 }}
          checked={!!s.flashback}
          onChange={(e) => ed({ flashback: e.target.checked })}
        />
        Flashback, outside the main clock
      </label>
    </>
  );
};
