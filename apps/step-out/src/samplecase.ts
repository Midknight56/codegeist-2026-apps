// The case a new starter project holds: one approver with a declared interest and the deputy who decides instead. A new site often
// has one user, so the two are made up people. Their ids are not Atlassian accounts: they are never asked, reported or looked up.
import { kvs, WhereConditions } from '@forge/kvs';

export const SAMPLE_PEOPLE: Record<string, string> = { 'sample-dana': 'Dana', 'sample-omar': 'Omar' };
export const isSamplePerson = (id: string) => id in SAMPLE_PEOPLE;
export const SAMPLE_VENDOR = 'Northwind Ltd';

export async function seedSampleCase(): Promise<void> {
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  await kvs.set('decl:sample-dana', [{ id: 'd-sample-case', person: 'sample-dana', counterparty: SAMPLE_VENDOR, otherNames: [], kind: 'ownership', share: 12, since }]);
  await kvs.set('declidx:sample-dana', true);
  await kvs.set('dep:sample-dana', ['sample-omar']);
}

/**
 * The person who makes the starter project is also an approver on its work item, with an interest of 12% in the same firm, so the first
 * look shows them that they must step out and they can reach Jira's refusal in two presses. Only this one declaration is theirs to
 * lose: it is taken out again with the sample and nothing else of theirs is touched.
 */
export const SAMPLE_OWN_DECL = 'd-sample-case-own';
export async function seedOwnInterest(me: string): Promise<void> {
  const since = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const mine = ((await kvs.get(`decl:${me}`)) as { id: string }[] | undefined) ?? [];
  if (mine.some((d) => d.id === SAMPLE_OWN_DECL)) return;
  await kvs.set(`decl:${me}`, [...mine, { id: SAMPLE_OWN_DECL, person: me, counterparty: SAMPLE_VENDOR, otherNames: [], kind: 'ownership', share: 12, since }]);
  await kvs.set(`declidx:${me}`, true);
}
export async function clearOwnInterest(me: string): Promise<void> {
  const mine = ((await kvs.get(`decl:${me}`)) as { id: string }[] | undefined) ?? [];
  const rest = mine.filter((d) => d.id !== SAMPLE_OWN_DECL);
  if (rest.length === mine.length) return;
  if (rest.length === 0) { await kvs.delete(`decl:${me}`); await kvs.delete(`declidx:${me}`); } else await kvs.set(`decl:${me}`, rest);
}

/** Takes the made up people out again, with any log line about them. */
export async function clearSampleCase(): Promise<void> {
  await kvs.delete('decl:sample-dana');
  await kvs.delete('declidx:sample-dana');
  await kvs.delete('dep:sample-dana');
  let cursor: string | undefined;
  const gone: string[] = [];
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith('log:')).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany();
    for (const r of page.results) if (((r.value as { out?: string[] }).out ?? []).some(isSamplePerson)) gone.push(r.key);
    cursor = page.nextCursor;
  } while (cursor);
  for (const key of gone) await kvs.delete(key);
}
