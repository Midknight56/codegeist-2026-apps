// The weekly report of the accounts that hold stored declarations (Atlassian's personal data rule, F162 to F164) and the erase of closed
// accounts. It runs with no person, so it touches only the app's own storage.
import { privacy } from '@forge/api';
import { closedAccounts } from '@cg/engine-step-out';
import { eraseAccount, heldAccounts } from './store';

/** Up to 90 accounts in one report (F163). */
const BATCH = 90;

export async function weeklyReport(): Promise<void> {
  const held = await heldAccounts();
  if (held.length === 0) return;
  const now = new Date().toISOString();
  const closed: string[] = [];
  for (let i = 0; i < held.length; i += BATCH) {
    const batch = held.slice(i, i + BATCH);
    const answer = (await privacy.reportPersonalData(batch.map((a) => ({ accountId: a.id, updatedAt: a.lastOpened ?? now })))) as { accountId: string; status: string }[] | undefined;
    closed.push(...closedAccounts(batch.map((a) => a.id), answer ?? []));
  }
  for (const id of closed) await eraseAccount(id);
  console.log(`STEPOUT weekly: ${held.length} accounts reported, ${closed.length} closed and erased`);
}
