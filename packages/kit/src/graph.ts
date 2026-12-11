import type { CouldNotRead } from './couldnotread';

export async function graphOrFallback<T>(
  graph: () => Promise<T | null | undefined>,
  fallback: () => Promise<T>,
  cnr: CouldNotRead,
  source: string,
): Promise<{ data: T; from: 'graph' | 'fallback' }> {
  try {
    const result = await graph();
    if (result === null || result === undefined) {
      cnr.add(source, 'no data');
    } else if (Array.isArray(result) && result.length === 0) {
      cnr.add(source, 'empty result');
    } else {
      return { data: result, from: 'graph' };
    }
  } catch (err) {
    const reason =
      err instanceof Error && err.message ? err.message : String(err || 'graph error');
    cnr.add(source, reason);
  }

  // One log line per fallback, so the Forge log shows why (the gateway's words or 'empty result'; never a person's data).
  console.warn(`graph fallback: ${source}: ${String(cnr.list().filter((e) => e.source === source).map((e) => e.reason).join("; ")).replace(/[0-9a-f-]{20,}/gi, '<id>').slice(0, 300)}`);
  const data = await fallback();
  return { data, from: 'fallback' };
}
