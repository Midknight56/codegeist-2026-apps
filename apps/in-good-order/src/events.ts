// Tests on arrival. A file added to a request raises `avi:jira:created:attachment` within seconds (proof P20). A request often gets
// several files at once, so each event only sets a token and queues one run 20 seconds later. Only the run that holds the newest token
// does the work; the others stop. The run is an async event consumer, which may run up to 900 seconds (a long scan fits).
import { Queue } from '@forge/events';
import { kvs } from '@forge/kvs';
import * as jira from './jira';
import { counted, letItMove, spent } from './limit';
import { SMALL_MEMORY_MB } from './store';
import { dropCopy, readCopy } from './saved';
import { readState, runTests } from './service';

const queue = () => new Queue({ key: 'iggo-tests' });
const pendingKey = (issueId: string) => `pending:${issueId}`;

/** Past the month's use a request is let through only when it has no current result: never checked, or changed since. */
async function unlessCurrent(issueId: string): Promise<void> {
  if (!/^\d{1,12}$/.test(issueId)) return;
  await jira.withApp(async () => {
    try {
      if ((await readState(issueId)).stale) await letItMove(issueId);
    } catch (e) {
      console.log(`IGGO fair use: request ${issueId} could not be read: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    }
  });
}

/**
 * A work item was deleted: its saved copy goes with it, also in a spent month. Jira sends this for every deleted work
 * item of the site, so one with no copy is not counted against the site's use.
 */
export async function onDeleted(event: any): Promise<void> {
  const started = Date.now();
  const key = String(event?.issue?.key ?? '');
  if (!key || !(await readCopy(key))) return;
  await counted(() => dropCopy(key), SMALL_MEMORY_MB);
  console.log(`IGGO removed the saved result of ${key} in ${Date.now() - started} ms`);
}

/** The trigger: remember the newest token and queue one delayed run. */
export async function onAttachment(event: any): Promise<void> {
  if (await spent()) return counted(() => unlessCurrent(String(event?.attachment?.issueId ?? event?.issueId ?? event?.issue?.id ?? '')), SMALL_MEMORY_MB);
  await counted(() => queueRun(event), SMALL_MEMORY_MB);
}
async function queueRun(event: any): Promise<void> {
  const issueId = String(event?.attachment?.issueId ?? event?.issueId ?? event?.issue?.id ?? '');
  if (!/^\d{1,12}$/.test(issueId)) return;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await kvs.set(pendingKey(issueId), token);
  // Async events version 3: one object with the payload in `body` and the delay beside it.
  await queue().push({ body: { issueId, token }, delayInSeconds: 20 });
}

/** The consumer: run the tests once for the newest token, as the app, and only when the files changed. */
export async function runOnArrival(event: any): Promise<void> {
  if (await spent()) return counted(() => unlessCurrent(String((event?.body ?? event?.payload)?.issueId ?? '')));
  await counted(() => newestRun(event));
}
async function newestRun(event: any): Promise<void> {
  const { issueId, token } = event?.body ?? event?.payload ?? {};
  if (typeof issueId !== 'string' || typeof token !== 'string') return;
  if ((await kvs.get(pendingKey(issueId))) !== token) return;
  await kvs.delete(pendingKey(issueId));
  // No person is behind an event, so this chain runs as the app. Its results go into a stored result, never to a screen unfiltered.
  await jira.withApp(async () => {
    try {
      const state = await readState(issueId);
      if (!state.stale || state.attachments.length === 0) return;
      if (!state.fairUse.ok) return letItMove(issueId);
      await runTests(issueId);
    } catch (e) {
      // The request may be gone (deleted since the file arrived). Nothing to test then.
      console.log(`IGGO on arrival: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    }
  });
}
