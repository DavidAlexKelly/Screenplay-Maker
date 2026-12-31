import { type InputHTMLAttributes, type ReactNode } from 'react';
import { useState } from 'react';
import { Grow } from './mobile';
import { clock, parseClock } from '../lib/time';

interface FieldProps {
  id: string;
  label: string;
  value?: string;
  onChange?(v: string): void;
  rows?: number;
  type?: string;
  children?: ReactNode;
}
/** A label with a box under it. Pass children for anything other than plain text. */
export const Field = ({ id, label, value, onChange, rows, type = 'text', children }: FieldProps) => (
  <div className="f">
    <label htmlFor={id}>{label}</label>
    {children ||
      (rows ? (
        <Grow id={id} rows={rows} value={value ?? ''} onText={(v) => onChange?.(v)} />
      ) : type === 'text' ? (
        <Grow single id={id} value={value ?? ''} onText={(v) => onChange?.(v)} />
      ) : (
        <input id={id} type={type} value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} />
      ))}
  </div>
);

/** Holds what is typed until Enter or leaving the box, so half-typed times never move the film. */
interface LateProps<T> extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value'> {
  value: T;
  parse(t: string): T | null;
  show(v: T): string;
  onSave(v: T): void;
}
type Ready<T> = Omit<LateProps<T>, 'parse' | 'show'>;
export const Late = <T,>({ value, parse, show, onSave, ...p }: LateProps<T>) => {
  const [t, set] = useState<string | null>(null);
  const done = () => {
    if (t !== null) {
      const v = parse(t);
      if (v !== null && v !== value) onSave(v);
      set(null);
    }
  };
  return (
    <input
      {...p}
      value={t ?? show(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => set(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') set(null);
      }}
    />
  );
};

export const Length = (p: Ready<number>) => (
  <Late
    {...p}
    inputMode="numeric"
    parse={(t) => {
      const v = parseClock(t);
      return v ? v : null;
    }}
    show={clock}
  />
);

/** Shorter and longer buttons beside a length, for touch. */
export const Stepper = ({ value, onSave, name }: { value: number; onSave(v: number): void; name: string }) => (
  <span className="step">
    <button aria-label={`Make ${name} 15 seconds shorter`} onClick={() => onSave(Math.max(5, value - 15))}>
      −
    </button>
    <Length aria-label={'Length of ' + name} value={value} onSave={onSave} />
    <button aria-label={`Make ${name} 15 seconds longer`} onClick={() => onSave(value + 15)}>
      +
    </button>
  </span>
);

export const Minutes = (p: Ready<number>) => (
  <Late {...p} inputMode="numeric" parse={(t) => (/^\d+$/.test(t.trim()) ? +t : null)} show={(v) => String(v ?? 0)} />
);

interface PickProps {
  id: string;
  label: string;
  all: { id: string; name: string }[];
  chosen: string[];
  /** An id, or '+new' */ onAdd(id: string): void;
}
export const Pick = ({ id, label, all, chosen, onAdd }: PickProps) => (
  <select id={id} aria-label={label} value="" onChange={(e) => e.target.value && onAdd(e.target.value)}>
    <option value="">{label}</option>
    {all
      .filter((x) => !chosen.includes(x.id))
      .map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    <option value="+new">New…</option>
  </select>
);
