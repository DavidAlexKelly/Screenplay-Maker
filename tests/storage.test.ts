import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeBackup, readBackup } from '../src/lib/backup';
import type { Backend } from '../src/storage/backend';
import { browserBackend } from '../src/storage/browser';
import { createFilmStore } from '../src/storage/filmStore';
import { createFilms, filmRoot } from '../src/storage/films';
import type { Scene } from '../src/types';

let backend: Backend;
beforeEach(async () => {
  indexedDB = new IDBFactory();
  backend = await browserBackend();
});
const until = (check: () => void) => vi.waitFor(check, { timeout: 4000 });
const scene: Scene = { id: 's1', title: 'Opening', pos: 1000, act: 'a1', dur: 60 };
const openFilms = async () => {
  const films = createFilms(backend);
  await until(() => expect(films.get().mode).toBe('ready'));
  return films;
};
const openStore = async (id: string) => {
  const s = createFilmStore(backend, filmRoot(id));
  await until(() => expect(s.get().mode).toBe('ready'));
  return s;
};

describe('films', () => {
  it('keeps films apart, and duplicates and deletes them', async () => {
    const films = await openFilms(),
      a = await films.create('One'),
      one = await openStore(a);
    one.batch([{ col: 'scenes', id: 's1', patch: scene }]);
    await one.stop();
    const b = await films.create('Two', await films.load(a));
    expect((await films.load(b)).scenes.s1.title).toBe('Opening');
    expect((await films.load(b)).project.main.title).toBe('Two');
    await films.remove(b);
    await until(() => expect(films.get().list.map((f) => f.title)).toEqual(['One']));
    expect((await films.load(a)).scenes.s1.title).toBe('Opening');
  });
});

describe('one film', () => {
  it('shows edits at once, saves them, and reads them back', async () => {
    const films = await openFilms(),
      id = await films.create('One'),
      s = await openStore(id);
    s.batch([{ col: 'scenes', id: 's1', patch: scene }]);
    expect(s.get().data.scenes.s1.title).toBe('Opening');
    expect(s.get().saving).toBe(true);
    await until(() => expect(s.get().saving).toBe(false));
    expect((await openStore(id)).get().data.scenes.s1.title).toBe('Opening');
  });
  it('undoes typing as one step, and brings back what was deleted', async () => {
    const films = await openFilms(),
      s = await openStore(await films.create('One'));
    s.batch([{ col: 'scenes', id: 's1', patch: scene }]);
    s.edit('scenes', 's1', { title: 'O' });
    s.edit('scenes', 's1', { title: 'On' });
    s.undo();
    expect(s.get().data.scenes.s1.title).toBe('Opening');
    s.batch([{ col: 'scenes', id: 's1', patch: null }]);
    expect(s.get().data.scenes.s1).toBeUndefined();
    s.undo();
    expect(s.get().data.scenes.s1.title).toBe('Opening');
  });
});

describe('backups', () => {
  it('round-trips a film and refuses other files', async () => {
    const films = await openFilms(),
      film = await films.load(await films.create('One'));
    film.scenes.s1 = scene;
    expect(readBackup((await makeBackup(film, backend)).text)?.film).toEqual(film);
    expect(readBackup('{"hello":1}')).toBeNull();
    expect(readBackup('not json')).toBeNull();
  });
});
