export interface Photo {
  id: string;
  cap: string;
}
/** Anything that can hold images. */
export interface HasPhotos {
  id: string;
  name?: string;
  title?: string;
  photos?: Photo[];
  main?: string;
}

export interface Act {
  id: string;
  name: string;
}
export interface Project {
  id: string;
  title: string;
  logline?: string;
  storyStart: string;
  acts: Act[];
}

export type Setting = 'INT' | 'EXT';
export type Light = 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
export type Status = 'idea' | 'draft' | 'rework' | 'locked' | 'parked';

export interface Scene extends HasPhotos {
  title: string;
  /** Order in the film. Moving a scene picks a number between its neighbours. */
  pos: number;
  act: string;
  summary?: string;
  why?: string;
  script?: string;
  status?: Status;
  /** The status to go back to when a scene is un-parked. */
  was?: Status;
  people?: string[];
  /** Characters heard or cut to, but not in this place. Left out of the travel check. */
  remote?: string[];
  notes?: string[];
  place?: string;
  ie?: Setting;
  tod?: Light | 'AUTO';
  /** Screen time in seconds. Ignored when durMode is 'script' and there is script to measure. */
  dur: number;
  durMode?: 'set' | 'script';
  /** Story minutes between the previous scene and this one. */
  gap?: number;
  /** Story minutes the scene covers. */
  storyLen?: number;
  /** When pinned, the scene starts at `at` whatever comes before it. */
  pinned?: boolean;
  at?: string;
  flashback?: boolean;
}

export interface Person extends HasPhotos {
  name: string;
  role?: string;
  age?: string;
  want?: string;
  need?: string;
  secret?: string;
  arc?: string;
  fate?: string;
  voice?: string;
  notes?: string;
  links?: { to: string; text: string }[];
  /** Script colour, as a hue from 0 to 359. */
  hue?: number;
  /** Set on import: the script uses the full name as the cue. */
  asCue?: boolean;
}
export interface Place extends HasPhotos {
  name: string;
  area?: string;
  today?: string;
  look?: string;
  notes?: string;
  lat?: number | null;
  lng?: number | null;
}
export interface Note extends HasPhotos {
  name: string;
  type: string;
  text?: string;
}

export type Dict<T> = Record<string, T>;
export interface FilmData {
  project: Dict<Project>;
  scenes: Dict<Scene>;
  people: Dict<Person>;
  places: Dict<Place>;
  notes: Dict<Note>;
}
export type Col = keyof FilmData;
export type EntityCol = 'people' | 'places' | 'notes';
export type PhotoCol = EntityCol | 'scenes';
export interface Entities {
  people: Person;
  places: Place;
  notes: Note;
}

/** A row in the list of films. */
export interface FilmRow {
  id: string;
  title: string;
  logline?: string;
  made?: number;
}

export const COLS: Col[] = ['project', 'scenes', 'people', 'places', 'notes'];
export const emptyFilm = (): FilmData => ({ project: {}, scenes: {}, people: {}, places: {}, notes: {} });
export const newId = () => Math.random().toString(36).slice(2, 10);
