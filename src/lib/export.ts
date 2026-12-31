import { type Person, type FilmData, type Place, type Project, type Dict } from '../types';
import { type Timeline } from './timeline';
import { clock, hhmm, dayName } from '../lib/time';
import { heading } from '../lib/timeline';

export const toFountain = (tl: Timeline, project: Project, places: Dict<Place>) =>
  `Title: ${project.title}\n\n` +
  tl.live
    .map((s) => {
      const body = (s.script || '').trim(),
        has = /^(INT|EXT)[. ]/i.test(body);
      return (
        (has ? '' : heading(s, tl.by[s.id], places) + '\n\n') +
        (body || `[[${s.title}: ${s.summary || 'not written yet'}]]`)
      );
    })
    .join('\n\n');

export const toMarkdown = (tl: Timeline, project: Project, D: FilmData) => {
  const nm = (m: Dict<Person>, a?: string[]) =>
      (a || [])
        .map((i) => m[i]?.name)
        .filter(Boolean)
        .join(', '),
    O = [`# ${project.title}`, '', project.logline || '', '', `Running time ${clock(tl.total)}`, ''];
  (project.acts || []).forEach((a) => {
    O.push(`## ${a.name}`, '');
    tl.live
      .filter((s) => s.act === a.id)
      .forEach((s) => {
        const t = tl.by[s.id];
        O.push(
          `### ${t.n}. ${s.title}`,
          `- **Film:** ${clock(t.start)} to ${clock(t.end)}`,
          `- **Story:** ${dayName(t.from)}, ${hhmm(t.from)}`,
          `- **Place:** ${D.places[s.place ?? '']?.name || 'not set'}`,
          `- **Characters:** ${nm(D.people, s.people) || 'none yet'}`,
          '',
          s.summary || '',
          '',
          s.why ? `Why it is here: ${s.why}` : '',
          '',
        );
      });
  });
  O.push('## Characters', '');
  Object.values(D.people).forEach((p) =>
    O.push(
      `### ${p.name}`,
      ...(['role', 'want', 'need', 'secret', 'arc', 'fate', 'voice', 'notes'] as const)
        .filter((k) => p[k])
        .map((k) => `- **${k}:** ${p[k]}`),
      '',
    ),
  );
  O.push('## Places', '');
  Object.values(D.places).forEach((p) =>
    O.push(
      `### ${p.name}`,
      ...(['area', 'today', 'look', 'notes'] as const).filter((k) => p[k]).map((k) => `- **${k}:** ${p[k]}`),
      '',
    ),
  );
  O.push('## Story notes', '');
  Object.values(D.notes).forEach((p) => O.push(`- **${p.name}** (${p.type}): ${p.text || ''}`));
  return O.join('\n').replace(/\n{3,}/g, '\n\n');
};
