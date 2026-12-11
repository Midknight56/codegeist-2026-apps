// The weekly reminder, only for a person who turned it on. It reads none of their work: it is a message hung on one work item of
// theirs that they were looking at when they turned it on, and it names nothing.
import { kvs } from '@forge/kvs';
import { jira, route, withApp } from './jira';
import { listReminders, reminderKey } from './store';

/** One run sends to this many at most. */
const MOST = 200;

export async function setReminder(accountId: string, issueKey: string | null): Promise<void> {
  if (issueKey) await kvs.set(reminderKey(accountId), { key: issueKey, since: new Date().toISOString() });
  else await kvs.delete(reminderKey(accountId));
}

export const reminderOn = async (accountId: string): Promise<boolean> => !!(await kvs.get(reminderKey(accountId)));

export async function remindAll(): Promise<void> {
  const due = (await listReminders()).slice(0, MOST);
  await withApp(async () => {
    for (const r of due) {
      if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(r.key)) continue;
      const res = await jira(route`/rest/api/3/issue/${r.key}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: 'Note what you finished this week', textBody: 'Open My Year and add it to your review while you remember. You can turn this reminder off on the Year tab.', to: { users: [{ accountId: r.accountId }] } }),
      }).catch(() => null);
      // The work item was deleted, or is no longer open to the app: the reminder has nowhere to hang, so it stops.
      if (res && res.status === 404) await setReminder(r.accountId, null);
      else if (!res?.ok) console.log(`MYYEAR reminder: not sent (HTTP ${res?.status ?? 'none'})`);
    }
  });
}
