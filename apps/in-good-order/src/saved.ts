// A copy of each request's last result in the app's own storage. Past the month's use the Documents panel and the
// customer page show it from there, so opening them asks Jira nothing.
import { kvs } from '@forge/kvs';
import { monthKey } from '@cg/kit';
import type { State } from './service';

const copyKey = (key: string) => `copy:${key}`;
const markKey = (key: string) => `paused:${key}`;

/** Kept after every check and every finish, so the copy says what the screen last said. */
export async function saveCopy(state: State): Promise<void> {
  if (!state.report) return;
  try {
    await kvs.set(copyKey(state.issueKey), state);
    await kvs.delete(markKey(state.issueKey));
  } catch (e) {
    console.log(`IGGO copy of ${state.issueKey} not kept: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

export const readCopy = async (key: string): Promise<State | null> => ((await kvs.get(copyKey(key))) as State | undefined) ?? null;

export async function dropCopy(key: string): Promise<void> {
  await kvs.delete(copyKey(key));
  await kvs.delete(markKey(key));
}

/** Runs the write once in a month for one request: opening a page again writes nothing. */
export async function onceThisMonth(key: string, write: () => Promise<void>): Promise<void> {
  const month = monthKey(new Date());
  if ((await kvs.get(markKey(key))) === month) return;
  await write();
  await kvs.set(markKey(key), month);
}
