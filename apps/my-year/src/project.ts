import type { Ledger } from '@cg/engine-my-year';

/**
 * The project a person means, among those their own work is in: by its key, or by its name as they say it ("the My Year work project").
 * Names are asked for as the person, so only projects they may see are ever named back.
 */
export async function projectNamed(ledger: Ledger, asked: string, nameOf: (key: string) => Promise<string | null>): Promise<{ key: string } | { reason: string }> {
  const keys = [...new Set(ledger.items.flatMap((i) => (i.source === 'jira' && i.project ? [i.project] : [])))].slice(0, 30);
  const plain = (s: string) => s.trim().toLowerCase().replace(/^the\s+/, '').replace(/\s+(project|space)$/, '').trim();
  const want = plain(asked);
  const direct = keys.find((k) => k.toLowerCase() === want);
  if (direct) return { key: direct };
  const named: string[] = [];
  for (const key of keys) {
    const name = await nameOf(key);
    if (name && plain(name) === want) return { key };
    named.push(name ? `${name} (${key})` : key);
  }
  return { reason: `None of your work is in a project called "${asked.slice(0, 80)}". Your work is in: ${named.join(', ')}` };
}
