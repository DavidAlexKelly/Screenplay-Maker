import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blocks, castOf } from '../src/lib/cast';
import { build, fromText } from '../src/lib/importer';
import { parseScript } from '../src/lib/script';

const LAID_OUT = `
1   EXT. HARBOUR - NIGHT                                              1

    Rain. A lamp swings over the empty
    dock.

                        MARA
                  (quietly)
              Nobody came. I told you nobody
              would.

    TOM steps out of the dark.

                                                       CUT TO:

2   INT. OFFICE - DAY                                                 2

    Mara counts money.
`;

describe('script importer', () => {
  it('reads all of Macbeth', () => {
    const { film, stats } = build(readFileSync('public/macbeth.fountain', 'utf8'));
    expect(stats.scenes).toBe(28);
    expect(film.project.main.title).toBe('Macbeth');
    expect(film.project.main.acts).toHaveLength(5);
    expect(stats.top[0]).toBe('Macbeth');
    const names = Object.values(film.people).map((p) => p.name);
    expect(names).toContain('First Witch');
    expect(new Set(names).size).toBe(names.length);
  });
  it('rebuilds a script that was laid out with spaces', () => {
    const { film, stats } = build(fromText(LAID_OUT));
    expect(stats).toMatchObject({ scenes: 2, people: 1, places: 2 });
    const [first, second] = Object.values(film.scenes);
    expect(first).toMatchObject({ title: 'Harbour', ie: 'EXT', tod: 'NIGHT' });
    expect(second).toMatchObject({ title: 'Office', ie: 'INT', tod: 'DAY' });
    expect(first.script).toContain('A lamp swings over the empty dock.');
    expect(parseScript(first.script).map((e) => e.k)).toEqual([
      'action',
      'cue',
      'paren',
      'dialogue',
      'action',
      'transition',
    ]);
  });
  it('says so when there is nothing to split on', () =>
    expect(() => build('Dear diary')).toThrowError(
      expect.objectContaining({ message: expect.stringContaining('No scene headings') }) as Error,
    ));
});

describe('formatted view', () => {
  const people = { m: { id: 'm', name: 'Mara Quinn' }, t: { id: 't', name: 'Tom' } };
  it('separates description, action and speech', () => {
    const got = blocks('Rain on the dock.\n\nA lamp swings.\n\nTom steps out.\n\nMARA\nHello.', castOf(people, []));
    expect(got.map((b) => b.k)).toEqual(['setting', 'setting', 'action', 'speech']);
  });
  it('gives each character a colour, and keeps chosen ones', () => {
    const { hue } = castOf({ ...people, m: { ...people.m, hue: 45 } }, []);
    expect(hue.m).toBe(45);
    expect(hue.t).not.toBe(45);
  });
});
