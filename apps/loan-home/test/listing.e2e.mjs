// The Marketplace listing copy works in Jira only: its screens must offer no page read, so a reviewer never sees one fail.
// Run: npm run e2e:listing -w @cg/app-loan-home
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from '../../made-by/test/harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
let failed = false;
for (const listing of [false, true]) {
  const h = await harness(app, { listing });
  try {
    await h.press('Load loan L-2026-014');
    await h.tab('Loan file');
    // the linked papers are folded until a person opens them (the copy for the listing has no such panel)
    if (!listing) await h.f.getByText('Linked papers', { exact: true }).click();
    const screen = await h.text();
    await h.tab('Settings');
    const settings = await h.text();
    for (const [where, words] of [[screen, 'Read the linked papers'], [screen, "This loan's page: paste its address or number"]]) {
      assert.equal(where.toLowerCase().includes(words.toLowerCase()), !listing, `${listing ? 'the copy shows' : 'the judges lost'} "${words}"`);
      console.log(`  ok  ${listing ? 'copy: no' : 'judges: has'} "${words}"`);
    }
    assert.deepEqual(h.errors, []);
  } catch (e) {
    failed = true;
    console.log('  FAIL ' + e.message);
  } finally {
    await h.close();
  }
}
console.log(failed ? 'FAIL' : 'PASS');
process.exit(failed ? 1 : 0);
