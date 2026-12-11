import type { Section } from './types';

/** The default form: ten sections, each from a named source (BUSINESS-FACTS A4). */
export const DEFAULT_TEMPLATE: Section[] = [
  { id: 'achievements', title: 'Achievements', type: 'work', source: 'Work you finished' },
  { id: 'last-goals', title: 'Goals from the last review', type: 'work', source: 'Goals your work fed, and work you were given' },
  { id: 'strengths', title: 'Strengths and areas to improve', type: 'reflection', source: 'Your own view' },
  { id: 'skills', title: 'Skills learned', type: 'work', source: 'Work you finished in new areas' },
  { id: 'collaboration', title: 'Collaboration and help given', type: 'work', source: 'Comments and reviews on other people\'s work' },
  { id: 'documents', title: 'Documents written', type: 'work', source: 'Pages you wrote or improved' },
  { id: 'wider-company', title: 'Work for the wider company', type: 'work', source: 'Work outside your own team' },
  { id: 'next-goals', title: 'Goals for the next period', type: 'reflection', source: 'Your own view' },
  { id: 'support', title: 'Support I need', type: 'reflection', source: 'Your own view' },
  { id: 'outside', title: 'Outside work', type: 'reflection', source: 'Your own view' },
];

const MAX_QUESTIONS = 30;

/** Reads a firm's own questions: one a line. A line ending in "(reflection)" is a section of opinion. */
export function parseTemplate(text: string, previous: Section[] = []): Section[] {
  const out: Section[] = [];
  // The draft is stored by section id. A question that stays keeps its id; a new one never takes the id of another.
  const used = new Set<string>();
  const taken = new Set(previous.map((s) => s.id));
  const idFor = (title: string): string => {
    const same = previous.find((s) => s.title.toLowerCase() === title.toLowerCase() && !used.has(s.id));
    if (same) return same.id;
    const base = `q-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'question'}`;
    let id = base;
    for (let n = 2; used.has(id) || taken.has(id); n++) id = `${base}-${n}`;
    return id;
  };
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    let type: Section['type'] = 'work';
    const m = line.match(/\s*\(reflection\)\s*$/i);
    if (m) {
      type = 'reflection';
      line = line.slice(0, m.index).trim();
    }
    if (!line) continue;
    const title = line.slice(0, 200);
    const id = idFor(title);
    used.add(id);
    out.push({ id, title, type, source: 'The firm\'s own question' });
    if (out.length >= MAX_QUESTIONS) break;
  }
  return out;
}
