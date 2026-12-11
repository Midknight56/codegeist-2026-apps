// "Find my team" for a person on no team: one plain line, nothing red, and nothing said twice.
// Run: node apps/cold-verdict/test/find-my-team-no-team.e2e.mjs
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.SHOTS;
let failed = false;
// the graph answers with no error and no team, and the person's groups only give access to products
const h = await harness(app, {
  graph: () => ({ data: { atlassianUserInTeams: { edges: [] } } }),
  jira: (u) => (u.includes('/myself') ? { accountId: 'acc-dana', displayName: 'Dana Lee', groups: { items: [{ name: 'confluence-users-acme' }, { name: 'site-admins' }] } } : undefined),
});
try {
  await h.press('Load lot L-2291');
  await h.tab('Holds');
  await h.f.locator('details.send').first().evaluate((d) => { d.open = true; });
  await h.press('Find my team');
  await h.settle();
  const line = h.f.locator('details.send p.muted', { hasText: 'team' }).first();
  assert.equal((await line.innerText()).trim(), 'No team is on record for you. A hold works the same without one.');
  console.log('  ok  one line: ' + (await line.innerText()).trim());
  assert.equal(await line.locator('.errline').count(), 0);
  const colours = await line.evaluate((p) => [p, ...p.querySelectorAll('*')].map((e) => getComputedStyle(e).color));
  assert.equal(new Set(colours).size, 1, `one quiet colour, got ${colours.join(' ')}`);
  console.log('  ok  nothing red: ' + colours[0]);
  assert.deepEqual(h.errors, [], 'no errors on the page');
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'team.png') });
} catch (e) {
  failed = true;
  console.log('FAIL:', e.message.split('\n').slice(0, 8).join(' '));
  if (SHOTS) await h.page.screenshot({ path: join(SHOTS, 'fail.png') });
} finally {
  await h.close();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
