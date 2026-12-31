import { createContext, useContext } from 'react';
import type { CastColours } from './lib/cast';
import type { Timeline } from './lib/timeline';
import type { Backend } from './storage/backend';
import type { FilmStore } from './storage/filmStore';
import type { Films } from './storage/films';
import type { Col, Entities, EntityCol, FilmData, Project } from './types';

export type Lists = { [K in EntityCol]: Entities[K][] };
/** The open film and everything a view can do to it. */
export interface Desk {
  backend: Backend;
  films: Films;
  S: FilmStore;
  D: FilmData;
  project: Project;
  tl: Timeline;
  cast: CastColours;
  lists: Lists;
  create(col: EntityCol, start?: { name?: string }): string;
  addScene(act: string): void;
  /** Puts a scene in an act, before another scene or at the end. */
  place(id: string, act: string, before?: string | null): void;
  park(id: string): void;
  move(id: string, by: 1 | -1): void;
  remove(col: Exclude<Col, 'project'>, id: string): void;
  say(text: string, undo?: boolean): void;
  ask(text: string, yes: string, run: () => void): void;
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = (): Desk => {
  const d = useContext(DeskContext);
  if (!d) throw new Error('useDesk needs an open film');
  return d;
};
