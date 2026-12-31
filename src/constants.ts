import { type EntityCol, type Scene, type Status } from './types';
export const STATUS: Record<Status, string> = {
  idea: 'Idea',
  draft: 'Draft',
  rework: 'Needs rework',
  locked: 'Locked',
  parked: 'Parked',
};

export const NOTE = ['Prop', 'Clue', 'Theme', 'Rule', 'Problem', 'Question', 'Idea'];

type FieldRow<K> = [key: K, label: string, rows?: number];
export const PERSON: FieldRow<'role' | 'age' | 'want' | 'need' | 'secret' | 'arc' | 'fate' | 'voice' | 'notes'>[] = [
  ['role', 'Role in the story'],
  ['age', 'Age'],
  ['want', 'What they want', 2],
  ['need', 'What they need', 2],
  ['secret', 'What they hide', 2],
  ['arc', 'How they change', 3],
  ['fate', 'Where they end up', 2],
  ['voice', 'How they talk', 3],
  ['notes', 'Notes', 5],
];

export const PLACE: FieldRow<'area' | 'today' | 'look' | 'notes'>[] = [
  ['area', 'Area'],
  ['today', 'What it is like today', 3],
  ['look', 'Look, sound and weather', 3],
  ['notes', 'Notes', 4],
];

/** k: used in links. f: the scene field that lists them. */
export const KIND: Record<EntityCol, { k: string; one: string; many: string; f: 'people' | 'notes' | 'place' }> = {
  people: { k: 'person', one: 'character', many: 'Characters', f: 'people' },
  places: { k: 'place', one: 'place', many: 'Places', f: 'place' },
  notes: { k: 'note', one: 'note', many: 'Story notes', f: 'notes' },
};

const linked = (s: Scene, col: EntityCol) =>
  col === 'places' ? [s.place] : ((col === 'people' ? s.people : s.notes) ?? []);
export const inScenes = (all: Scene[], col: EntityCol, id: string) => all.filter((s) => linked(s, col).includes(id));

export const go = (h: string) => {
  location.hash = h;
};
