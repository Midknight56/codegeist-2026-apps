// Blind round 3: counts cannot be swapped under other words, plain origin words, disciplines from the work.
import { describe, it, expect } from 'vitest';
import { buildSample, checkStatementText, emptyRecord, mergeWork, readOriginMark, workFromIssues } from '../src/index';

const rec = buildSample().record; // ships 7 art and 1 sound made with AI
const store = (text: string) => checkStatementText('store', text, rec, '0.41');

describe('a count cannot move to another kind under another word', () => {
  it('refuses swapped counts said with synonyms and adjectives', () => {
    expect(store('AI content that ships: 1 visual art and 7 music.').ok).toBe(false);
    expect(store('AI content that ships: 7 audio, 1 art.').ok).toBe(false);
    expect(store('Music: 7. Art: 1.').ok).toBe(false);
  });
  it('takes true counts said the same ways', () => {
    expect(store('AI content that ships: 7 pieces of visual art and 1 music track.')).toEqual({ ok: true });
    expect(store('Art: 7. Audio: 1.')).toEqual({ ok: true });
  });
});

describe('an origin mark is said in plain words', () => {
  it('names the origin it suggests', () => {
    const bytes = new TextEncoder().encode('<rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/>');
    expect(readOriginMark(bytes).message).toBe('An origin mark was found: made with AI.');
  });
});

describe('people read from work items get their part of the game', () => {
  const who = { accountId: 'u1', displayName: 'Kai', accountType: 'atlassian' };
  const item = (c: string) => ({ fields: { assignee: who, resolutiondate: '2026-03-01', components: [{ name: c }] } });
  it('takes the component they worked in most', () => {
    const found = workFromIssues([item('Audio'), item('Audio'), item('Art')]);
    expect(mergeWork(emptyRecord('g'), found).record.people[0].discipline).toBe('Audio');
  });
  it('never replaces a discipline a person set', () => {
    const once = mergeWork(emptyRecord('g'), workFromIssues([item('Audio')])).record;
    const edited = { ...once, people: once.people.map((p) => ({ ...p, discipline: 'Design' })) };
    expect(mergeWork(edited, workFromIssues([item('Art')])).record.people[0].discipline).toBe('Design');
  });
});
