import apiNs, { route } from '@forge/api';
// The bundle is CommonJS, so a default export may sit one level down.
const api: typeof apiNs = (apiNs as any).default ?? apiNs;
export { route };

import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Who a call runs as. The default is the person who clicked, so Jira shows only what they may see. `withApp` runs one call chain as the app,
 * for work with no person (a scheduled run, the self test). The mode lives in the call chain, not in a module variable, so a request that
 * runs at the same time on the same warm container is never switched.
 */
const actor = new AsyncLocalStorage<'app'>();
export function withApp<T>(fn: () => Promise<T>): Promise<T> {
  return actor.run('app', fn);
}
/** Runs one call chain as the person again, inside work that otherwise runs as the app. */
export function asPerson<T>(fn: () => Promise<T>): Promise<T> {
  return actor.exit(fn);
}
export const currentActor = (): 'app' | 'user' => (actor.getStore() === 'app' ? 'app' : 'user');
const who = () => (actor.getStore() === 'app' ? api.asApp() : api.asUser());

export const jira = (path: ReturnType<typeof route>, init?: any): Promise<any> => who().requestJira(path, init);
export const confluence = (path: ReturnType<typeof route>, init?: any): Promise<any> => who().requestConfluence(path, init);

/** A Teamwork Graph query as the person. A missing scope gives an empty answer, not an error (F90); an error in the query is thrown. */
export async function teamworkGraph(query: string, variables: Record<string, unknown>): Promise<any> {
  // The gateway wants the operation name here as well as in the query text.
  const res = await who().requestTeamworkGraph(query, variables, query.match(/(?:query|mutation)\s+(\w+)/)?.[1]);
  const j: any = await res.json();
  if (!res.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message ?? `the graph answered ${res.status}`);
  return j.data;
}
