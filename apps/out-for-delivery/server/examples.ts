// The live examples on first paint: real public items, read from their trackers when the page opens (at most once an hour
// for each install). If a read fails, the last good read shows with its time; with none, the saved copy (9 Dec 2026).
import type { Route } from '@cg/engine-out-for-delivery';
import { fresh, loadRecord, type RouteRecord } from './routes';
import { parseLink, targetKey } from '@cg/engine-out-for-delivery';
import SAVED from './examples-saved.json';

import { EXAMPLES, type Example } from './examples-list';
export { EXAMPLES, type Example };
export const SAVED_EXAMPLES = SAVED as { readAt: string; routes: Route[] };

export async function examples(): Promise<{ example: Example; record: RouteRecord | null; route: Route; saved: boolean }[]> {
  return Promise.all(EXAMPLES.map(async (example, i) => {
    const t = parseLink(example.link)!;
    try {
      const record = await fresh(t, 60 * 60_000);
      return { example, record, route: record.route, saved: false };
    } catch (e) {
      const old = await loadRecord(targetKey(t)).catch(() => null);
      if (old) return { example, record: old, route: { ...old.route, couldNotRead: String((e as Error).message) }, saved: false };
      const copy = SAVED_EXAMPLES.routes[i];
      return { example, record: null, route: { ...copy, couldNotRead: `Could not read it now (${String((e as Error).message).slice(0, 120)}). This is the saved read.` }, saved: true };
    }
  }));
}
