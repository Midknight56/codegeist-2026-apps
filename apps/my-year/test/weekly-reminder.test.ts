// The forgetting is met as the year goes: this week's finished work is offered to the draft, and a person can ask to be reminded.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { finishedThisWeek, sampleYear } from '@cg/engine-my-year';

const mem = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const sent = vi.hoisted(() => [] as { path: string; actor: string; body: any }[]);
const site = vi.hoisted(() => ({ status: 204 }));
vi.mock('../src/jira', async () => {
  const real = await vi.importActual<any>('../src/jira');
  return {
    ...real,
    jira: async (path: any, init?: any) => {
      sent.push({ path: String(path.value_ ?? path), actor: real.currentActor(), body: init?.body ? JSON.parse(init.body) : null });
      return { ok: site.status < 300, status: site.status, json: async () => ({}), text: async () => '' };
    },
  };
});

const y = sampleYear();

describe('finished this week', () => {
  it('is what was closed in the last 7 days of the period and the draft does not name, newest first', () => {
    const week = finishedThisWeek(y.ledger, new Set());
    expect(week.length).toBeGreaterThan(0);
    expect(week.every((i) => i.kinds.includes('finished') && i.date >= '2026-11-30' && i.date <= y.ledger.period.end)).toBe(true);
    expect([...week].sort((a, b) => b.date.localeCompare(a.date))).toEqual(week);
    expect(finishedThisWeek(y.ledger, new Set([week[0].id])).map((i) => i.id)).not.toContain(week[0].id);
  });
});

describe('the reminder', () => {
  beforeEach(() => { mem.clear(); sent.length = 0; site.status = 204; });

  it('is a message to that person on one of their own work items, sent by the app, with no work named in it', async () => {
    const { setReminder, remindAll } = await import('../src/reminder');
    await setReminder('me-1', 'AB-7');
    await remindAll();
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toContain('/issue/AB-7/notify');
    expect(sent[0].actor).toBe('app');
    expect(sent[0].body.to.users).toEqual([{ accountId: 'me-1' }]);
    expect(`${sent[0].body.subject} ${sent[0].body.textBody}`).toBe('Note what you finished this week Open My Year and add it to your review while you remember. You can turn this reminder off on the Year tab.');
  });
  it('stops when the work item it hangs on is gone', async () => {
    const { setReminder, remindAll, reminderOn } = await import('../src/reminder');
    await setReminder('me-1', 'AB-7');
    site.status = 404;
    await remindAll();
    expect(await reminderOn('me-1')).toBe(false);
  });
  it('is turned off by the person, and is erased with their data', async () => {
    const { setReminder, reminderOn } = await import('../src/reminder');
    const { eraseAccount } = await import('../src/store');
    await setReminder('me-1', 'AB-7');
    expect(await reminderOn('me-1')).toBe(true);
    await setReminder('me-1', null);
    expect(await reminderOn('me-1')).toBe(false);
    await setReminder('me-1', 'AB-7');
    await eraseAccount('me-1');
    expect(await reminderOn('me-1')).toBe(false);
  });
});

describe('the screens', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const app = read('../static/ui/src/App.tsx');
  it('offers this week\'s work and the reminder on the Year tab, and says where to go next', () => {
    expect(app).toContain('Finished this week');
    expect(app).toContain('Remind me each week');
    expect(app).toContain('Next: see what your draft leaves out');
  });
  it('has no tab pushed to the side', () => {
    expect(app).not.toContain("' more'");
    expect(read('../static/ui/src/styles.css')).not.toMatch(/\.tab\.more/);
  });
  it('the weekly job sends the reminders', () => {
    expect(read('../src/weekly.ts')).toContain('remindAll(');
  });
});
