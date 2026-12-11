// Jira's bulk create answers 400 when it made nothing, and 201 with a list of refusals when it made a part. The refused ones
// are sent again after a short wait (a refusal can pass by itself); what was made is never sent twice. This never throws,
// so the caller can write down everything that was made before it reports what was not.
export interface Made { id: string; key: string }
export interface BulkResult { made: (Made | null)[]; refused: number; reason: string }

/** Jira's own words for one refusal. */
function reasonOf(e: any, status: number): string {
  const el = e?.elementErrors ?? e;
  const parts = [...(el?.errorMessages ?? []), ...Object.entries(el?.errors ?? {}).map(([field, m]) => `${field}: ${String(m)}`)];
  return parts.join('; ').slice(0, 300) || `status ${status}`;
}

export async function bulkCreate(send: (updates: unknown[]) => Promise<{ status: number; text: string }>, updates: unknown[], waits: number[] = [1000, 2000, 3000]): Promise<BulkResult> {
  const made: (Made | null)[] = updates.map(() => null);
  let left = updates.map((_, i) => i);
  let reason = '';
  for (let attempt = 0; left.length; attempt++) {
    let status = 0;
    let body: any = null;
    try {
      const res = await send(left.map((i) => updates[i]));
      status = res.status;
      body = JSON.parse(res.text);
    } catch (e) {
      if (!status) { reason = String((e as Error).message ?? e).slice(0, 300); break; }
    }
    const errors: any[] = Array.isArray(body?.errors) ? body.errors : [];
    const issues: Made[] = Array.isArray(body?.issues) ? body.issues : [];
    // the made ones come back in the order they were sent, with the refused ones left out
    const failed = new Set(errors.map((e) => e.failedElementNumber));
    const sent = left.filter((_, n) => !failed.has(n));
    issues.forEach((m, n) => { if (n < sent.length) made[sent[n]] = m; });
    left = left.filter((i) => made[i] === null);
    if (!left.length) break;
    reason = errors.length ? reasonOf(errors[0], status) : reasonOf(body, status);
    // only a refusal of items, or "too many at once", is safe and useful to send again
    if (!(errors.length || status === 429) || attempt >= waits.length) break;
    // field names only: the words of a refusal can repeat what a person typed
    console.log(`BULK retry ${attempt + 1}: ${left.length} not made, status ${status}, fields: ${Object.keys(errors[0]?.elementErrors?.errors ?? {}).join(',') || 'none'}`);
    await new Promise((r) => setTimeout(r, waits[attempt]));
  }
  return { made, refused: left.length, reason };
}

export const refusedLine = (n: number, reason: string) => `The work tracker refused ${n} ${n === 1 ? 'work item' : 'work items'}. Its reason: ${reason}`;
