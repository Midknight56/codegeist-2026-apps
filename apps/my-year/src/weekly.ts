// The weekly report of the accounts that hold stored data (Atlassian's personal data rule, F162 to F164), the erase of closed accounts,
// and the erase of drafts nobody opened for more than 365 days. It runs with no person, so it touches only the app's own storage.
import { privacy } from '@forge/api';
import { applyPersonalDataReport, sweepPlan } from '@cg/engine-my-year';
import { eraseAccount, heldAccounts, sweepCaches } from './store';
import { remindAll } from './reminder';

/** Up to 90 accounts in one report (F163). */
const BATCH = 90;

/** `remind` is false past the monthly fair use: the report and the erasing are duties and always run, the reminders are not. */
export async function weeklyReport(remind = true): Promise<void> {
  await sweepCaches();
  if (remind) await remindAll().catch((e) => console.log(`MYYEAR reminder: ${String((e as Error)?.message ?? e).slice(0, 120)}`));
  const held = await heldAccounts();
  if (held.length === 0) return;
  const now = new Date().toISOString();
  const closed: string[] = [];
  for (let i = 0; i < held.length; i += BATCH) {
    const batch = held.slice(i, i + BATCH);
    const answer = (await privacy.reportPersonalData(batch.map((a) => ({ accountId: a.id, updatedAt: a.lastOpened ?? now })))) as { accountId: string; status: string }[] | undefined;
    closed.push(...applyPersonalDataReport(batch.map((a) => a.id), answer ?? []).erase);
  }
  const plan = sweepPlan(held, now, closed);
  for (const id of plan.erase) await eraseAccount(id);
  console.log(`MYYEAR weekly: ${held.length} accounts reported, ${closed.length} closed, ${plan.erase.length} erased`);
}
