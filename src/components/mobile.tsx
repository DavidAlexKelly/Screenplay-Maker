import {
  type ChangeEvent,
  type KeyboardEvent as KeyEvent,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

/** Phone layout. Keep in step with the same width in app.css. */
const query = matchMedia('(max-width: 700px)');
export const useNarrow = () =>
  useSyncExternalStore(
    (f) => {
      query.addEventListener('change', f);
      return () => query.removeEventListener('change', f);
    },
    () => query.matches,
  );

const ICON: Record<string, ReactNode> = {
  board: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  timeline: <path d="M3 5h9v4H3zM9 10h11v4H9zM5 15h8v4H5z" />,
  people: <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 20c0-4 3.5-6 8-6s8 2 8 6z" />,
  places: (
    <path d="M12 3c-4 0-7 3-7 6.5C5 14 12 21 12 21s7-7 7-11.5C19 6 16 3 12 3zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z" />
  ),
  notes: <path d="M5 3h14v12l-5 6H5zM8 8h8M8 12h8" />,
  script: <path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h4" />,
};
export const Icon = ({ name }: { name: string }) => (
  <svg
    viewBox="0 0 24 24"
    width="22"
    height="22"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    {ICON[name]}
  </svg>
);

/** Lists open where they were left. Pages about one thing open at the top. */
export const useScrollMemory = (page: string) => {
  const name = (h: string) => h || 'board',
    hash = name(page);
  const kept = useRef<Record<string, number>>({}),
    at = useRef(hash);
  useEffect(() => {
    history.scrollRestoration = 'manual';
    const f = () => {
      if (name(location.hash.slice(1)) === at.current) kept.current[at.current] = scrollY;
    };
    addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  useLayoutEffect(() => {
    at.current = hash;
    scrollTo(0, hash.includes('-') ? 0 : (kept.current[hash] ?? 0));
  }, [hash]);
};

interface GrowProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'className'> {
  value: string;
  onText(v: string): void;
  /** Goes on the outside, which sets the font */ className?: string;
  /** A title: Enter finishes instead of adding a line */ single?: boolean;
  box?: Ref<HTMLTextAreaElement>;
}
/** A text box as tall as its text, so nothing is cut off and nothing scrolls inside the page. */
export const Grow = ({ value, onText, className = '', single, box, ...rest }: GrowProps) => (
  <div className={'grow ' + className} data-text={value + ' '}>
    <textarea
      {...rest}
      ref={box}
      rows={single ? 1 : rest.rows}
      value={value}
      onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
        onText(single ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value)
      }
      onKeyDown={(e: KeyEvent<HTMLTextAreaElement>) => {
        if (single && e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  </div>
);

/** On a phone, a page's parts are shown one at a time. Mark each with data-in. */
export const Parts = ({ items, at, set }: { items: [string, string][]; at: string; set(k: string): void }) => (
  <div className="seg parts-nav phone" role="group" aria-label="Parts of this page">
    {items.map(([k, l]) => (
      <button key={k} aria-pressed={at === k} onClick={() => set(k)}>
        {l}
      </button>
    ))}
  </div>
);

/** Closes on Escape or a tap outside. Slides up from the bottom on phones. */
export const Sheet = ({ label, close, children }: { label: string; close(): void; children: ReactNode }) => {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div>{children}</div>
    </div>
  );
};

/** Buttons in a row on wide screens, folded into one button on phones. */
export const Menu = ({ label, children }: { label: string; children: ReactNode }) => {
  const narrow = useNarrow(),
    [open, setOpen] = useState(false);
  if (!narrow) return <>{children}</>;
  return (
    <>
      <button aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <Sheet label={label} close={() => setOpen(false)}>
          <div className="menu" onClick={() => setOpen(false)}>
            {children}
            <button className="quiet">Cancel</button>
          </div>
        </Sheet>
      )}
    </>
  );
};

/**
 * How far the on-screen keyboard covers the page, in pixels, or null where that can't be known.
 * Inside another page (Claude) the keyboard is invisible to us.
 */
export const useKeyboardGap = (on: boolean): number | null => {
  const vv = window.parent === window ? window.visualViewport : null,
    [gap, setGap] = useState(0);
  useEffect(() => {
    if (!vv || !on) return;
    const f = () => setGap(Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)));
    f();
    vv.addEventListener('resize', f);
    vv.addEventListener('scroll', f);
    return () => {
      vv.removeEventListener('resize', f);
      vv.removeEventListener('scroll', f);
    };
  }, [vv, on]);
  return vv ? gap : null;
};
