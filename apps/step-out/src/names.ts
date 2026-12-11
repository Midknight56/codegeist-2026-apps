// Names for accounts. Many are asked for in one read, so a register of hundreds does not mean hundreds of reads.
import { jira, route } from './jira';
import { SAMPLE_PEOPLE, isSamplePerson } from './samplecase';

/** Runs `fn` over every item, `size` at a time. */
export async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < items.length; at += size) out.push(...(await Promise.all(items.slice(at, at + size).map(fn))));
  return out;
}

async function one(id: string): Promise<string> {
  try {
    const r = await jira(route`/rest/api/3/user?accountId=${id}`);
    if (r.ok) return ((await r.json()) as any).displayName ?? id;
  } catch {
    /* keep the id */
  }
  return id;
}

/** A name for each account. One Jira says nothing about keeps its id. */
export async function namesOf(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const ask: string[] = [];
  for (const id of new Set(ids)) {
    if (isSamplePerson(id)) out[id] = SAMPLE_PEOPLE[id];
    else ask.push(id);
  }
  for (let at = 0; at < ask.length; at += 90) {
    const params = new URLSearchParams(ask.slice(at, at + 90).map((id): [string, string] => ['accountId', id]));
    params.append('maxResults', '90');
    try {
      const r = await jira(route`/rest/api/3/user/bulk?${params}`);
      if (r.ok) for (const u of ((await r.json()) as any).values ?? []) if (u.displayName) out[u.accountId] = u.displayName;
    } catch {
      /* asked one by one below */
    }
  }
  const left = ask.filter((id) => !out[id]);
  const found = await inBatches(left, 10, one);
  left.forEach((id, i) => { out[id] = found[i]; });
  return out;
}
