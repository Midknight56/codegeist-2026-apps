import type { Asset, GameRecord, Person, WorkEvent } from '../src/types';
import { defaultRules } from '../src/index';

export function asset(p: Partial<Asset> & { id: string }): Asset {
  return { name: p.id, kind: 'art', ships: 'ships', origin: 'handmade', ...p };
}
export function person(p: Partial<Person> & { id: string }): Person {
  return { name: p.id, role: 'Artist', discipline: 'Art', group: 'creative-technical', listed: true, ...p };
}
export function days(personId: string, n: number, start = '2026-01-01'): WorkEvent[] {
  const out: WorkEvent[] = [];
  const d = new Date(start + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    out.push({ personId, date: d.toISOString().slice(0, 10), source: 'items' });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
export function record(p: Partial<GameRecord> = {}): GameRecord {
  return {
    game: 'Test Game', assets: [], people: [], work: [], builds: [], rules: defaultRules(),
    disciplineOrder: ['Design', 'Art', 'Engineering', 'Audio', 'Production'], ...p,
  };
}
