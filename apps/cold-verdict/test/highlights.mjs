// The three Marketplace highlight pictures (1840 by 900, every card whole) and the gallery stills that need their own
// setup: the real screens and server code, Presentation view on. Run: node apps/cold-verdict/test/highlights.mjs
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(app, '..', '..', 'docs', 'submission', 'cold-verdict');
// extra captures are for looking at while working, not part of the submission: the stills row is made by apps/made-by/test/stills.mjs
const still = (name) => join(tmpdir(), name);
const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,9.4', '2026-04-01,09:00:00,5'].join('\n');
const jira = (u) => {
  if (u.includes('/attachment/content/')) return csv;
  if (u.includes('?fields=project')) return { key: 'GOODS-7', fields: { project: { key: 'GOODS' } } };
  if (u.includes('/issue/GOODS-7?')) return { fields: { attachment: [{ id: '1', filename: 'truck_7.csv', size: 120 }] } };
  if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
  if (u.includes('/project/QA')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
  if (u.endsWith('/rest/api/3/issue')) return { key: 'QA-14' };
  return {};
};
const graph = (query) => (/team/i.test(query) ? { data: { atlassianUserInTeams: { edges: [{ node: { displayName: 'Quality' } }, { node: { displayName: 'Warehouse' } }] } } } : undefined);
const fit = 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").resize((1840, 900), Image.LANCZOS).save(sys.argv[1])';

const h = await harness(app, { viewport: { width: 1472, height: 720 }, scale: 2, jira, graph });
const quiet = async () => { await h.f.locator('body').evaluate((b) => { b.ownerDocument.activeElement?.blur(); b.ownerDocument.defaultView.scrollTo(0, 0); }); await h.page.mouse.move(2, 2); await h.page.waitForTimeout(400); };
/** `last` is the card that must be whole; the window grows until it is */
const highlight = async (n, last) => {
  await h.page.setViewportSize({ width: 1472, height: 720 });
  await quiet();
  const box = await last().boundingBox();
  const height = Math.max(720, Math.ceil(box.y + box.height + 12));
  await h.page.setViewportSize({ width: Math.round((height * 1840) / 900), height });
  await quiet();
  const file = join(out, 'listing', `highlight-${n}.png`);
  await h.page.screenshot({ path: file });
  execFileSync('python', ['-c', fit, file]);
  copyFileSync(file, join(out, 'marketplace', `highlight-${n}.png`));
};
const take = async (name, height = 720) => {
  await h.page.setViewportSize({ width: 1280, height });
  await quiet();
  await h.page.screenshot({ path: still(name) });
};
const reload = async () => { await h.f.locator('body').evaluate(() => location.reload()); await h.page.waitForTimeout(900); };
try {
  await h.invoke('loadSample');
  await h.invoke('saveSettings', { settings: { presentation: true } });
  await reload();
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.f.locator('svg').first().waitFor({ timeout: 8000 });
  await highlight(1, () => h.f.locator('.panel', { hasText: "The lot's allowance" }).first());
  await h.tab('Lot');
  await h.f.getByLabel('Hours of the next trip').fill('5');
  await h.f.getByLabel('Temperature of the next trip').fill('10');
  await h.settle();
  await highlight(2, () => h.f.locator('.panel', { hasText: 'Plan the next trip' }));
  // an earlier hold of another lot, decided, beside the hold that waits
  const rows = ['Date,Time,Temperature C', ...Array.from({ length: 12 }, (_, i) => `2026-02-10,${String(8 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:00,${i > 3 && i < 8 ? 26 : 5}`)].join('\n');
  const s = await h.invoke('getState');
  await h.invoke('saveTicket', { ticket: { id: 'NWD-099', summary: 'Temperature record, receipt at the depot', lot: 'L-2270', fileName: 'logger_receipt.csv', fingerprint: 'r'.repeat(64), hasText: true, product: s.profile.product }, text: rows });
  const r = await h.invoke('decideHold', { ticket: 'NWD-099', decision: 'reject', reason: 'Above 25 degrees on the dock. Quarantined and returned.' });
  assert.equal(r.notice, undefined);

  // the team is looked up before a work item is opened
  await reload();
  await h.tab('Holds');
  // "Find my team" sits in the fold "Send it to a project", which starts closed
  const openSend = () => h.f.locator('details.send').first().evaluate((d) => { d.open = true; });
  await openSend();
  await h.press('Find my team');
  await h.settle();
  await take('name-your-team.png', 800);

  await h.invoke('openHoldItem', { ticket: 'NWD-103', projectKey: 'QA' });
  await reload();
  await h.tab('Holds');
  await h.f.getByRole('radio', { name: 'Reject' }).check();
  await h.f.locator('textarea').fill('76 of 72 allowed hours used over three trips. Quarantine the lot.');
  await openSend();
  await h.settle();
  await highlight(3, () => h.f.locator('.panel', { hasText: 'Decided' }).last());

  await h.action('saveNoteAction', { ticket: 'NWD-103', text: 'The lot is within its limits and may be released.' });
  await reload();
  await h.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
  await h.f.locator('svg').first().waitFor({ timeout: 8000 });
  await take('agent-refuses.png');

  await h.invoke('saveWatch', { projects: 'GOODS' });
  await h.action('onAttachment', { attachment: { id: '1', issueId: '500', fileName: 'truck_7.csv', size: 120 } });
  await reload();
  await take('arrived-not-judged.png');
  await h.tab('Lot');
  await h.f.locator('.panel', { hasText: 'The lot record' }).scrollIntoViewIfNeeded();
  await h.page.mouse.move(2, 2);
  await h.page.waitForTimeout(400);
  await h.page.screenshot({ path: still('the-lot-record.png') });
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('3 highlight pictures and 4 stills written');
} finally {
  await h.close();
}

const box = await harness(app, { viewport: { width: 1280, height: 720 }, scale: 1.5, jira, context: { extension: { type: 'jira:issuePanel', issue: { key: 'GOODS-7' } } } });
try {
  await box.invoke('loadSample');
  await box.invoke('saveSettings', { settings: { presentation: true } });
  await box.f.locator('body').evaluate(() => location.reload());
  await box.page.waitForTimeout(900);
  await box.f.getByLabel('Lot of the file').fill('L-2291');
  await box.press('Judge truck_7.csv');
  await box.settle(); await box.settle();
  await box.page.mouse.move(2, 2);
  await box.page.screenshot({ path: still('the-box-on-a-work-item.png') });
  assert.deepEqual(box.errors, [], 'no errors on the page');
  console.log('1 still of the box written');
} finally {
  await box.close();
}
