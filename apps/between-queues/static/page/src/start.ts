// The first open of the page. Under the monthly fair use cap the server reads the person's own saved filters ("opening")
// and counts. Past the cap the server counts nothing, public or live, so the page counts the saved snapshot itself with
// the same check code (server/core.ts), loaded only then, as its own file. The snapshot ships inside the app: no Jira
// call and no server run.
import { EXAMPLES } from './words';

type Call = <T = any>(name: string, payload?: unknown) => Promise<T & { ok: boolean; error?: string }>;
export const START = { scope: { source: 'public' as const }, first: { kind: 'typed' as const, jql: EXAMPLES[0]!.first }, second: { kind: 'typed' as const, jql: EXAMPLES[0]!.second } };

export interface Opened<I, A> { input: I | null; answer: A | null; opened: string; run: I | null }

/** What the page opens on. answer is set when the page counted it itself; run asks the server to count it. */
export async function firstOpen<I = typeof START, A = any>(call: Call, fairOk: boolean): Promise<Opened<I, A>> {
  if (!fairOk) {
    const { queueCheck } = await import('../../../server/core');
    const { split: _s, ...answer } = await queueCheck(null, START);
    return { input: START as I, answer: answer as A, opened: '', run: null };
  }
  const o = await call<{ read: number; pairs: number; checked: number; open: { input: I; answer: A } | null }>('opening');
  if (o.ok && o.open) {
    return { input: o.open.input, answer: o.open.answer, opened: `Opened on your own saved filters: of ${o.pairs} ${o.pairs === 1 ? 'pair' : 'pairs'} meant to split one project, this one loses the most tickets.`, run: null };
  }
  // nothing of the person's own leaks: say what was read, then show a real team's leak instead
  const opened = o.ok && o.read ? `Read ${o.read} saved filters and queues on this site: none of the pairs loses a ticket. Here is a real team's leak instead.`
    : o.ok ? "This site has no saved filters or queues to check yet. Here is a real team's leak instead." : '';
  return { input: null, answer: null, opened, run: START as I };
}
