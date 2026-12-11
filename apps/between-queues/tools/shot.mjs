// Takes pictures of the page built with `vite build --mode mock` (the real check code on a small fake site), in a
// headless browser. No window opens and nothing plays.
//   node tools/shot.mjs <out folder> [presentation 0 (default) or 1]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'static', 'page', 'build-mock');
const out = path.resolve(process.argv[2] ?? 'shots');
const pres = process.argv[3] ?? '0'; // round 41: Presentation view off, the view a judge sees after install
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?presentation=${pres}`;
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const shell = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = path.join(base, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
// UTC, so the times on still 14 read as TEST-RUN.md writes them
const page = await browser.newPage({ viewport: { width: 1180, height: 860 }, timezoneId: 'UTC' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// round 42: every filled button on the screen when a picture is taken, found by its look (a dark fill), not by its
// class, so a filled button made any other way is counted too. Written to filled-buttons.json in the out folder.
const filled = {};
const countFilled = async (n) => {
  filled[n] = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => {
    if (!b.offsetParent || getComputedStyle(b).visibility === 'hidden') return false;
    const m = getComputedStyle(b).backgroundColor.match(/[\d.]+/g);
    if (!m || (m[3] !== undefined && Number(m[3]) < 0.5)) return false;
    const [r, g, bl] = m.slice(0, 3).map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl < 90;
  }).map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
};
// no picture while anything says it is busy ("Counting...", "Running the check...")
const shot = async (n, full = true) => {
  await page.waitForFunction(() => !document.querySelector('.busy') && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  await countFilled(n);
  return page.screenshot({ path: path.join(out, n), fullPage: full });
};
const say = async (what) => console.log(what, '|', (await page.locator('.headline').first().innerText()).replace(/\s+/g, ' '));

// the pictures follow JUDGES.md: the short path (01 to 05), then the full walk
// a button in the row under the result (See every ticket, Scan, Check two of my queues, Try other rules)
const more = async () => { if (await page.locator('.tasks').count()) return; if (!(await page.getByRole('button', { name: 'Try an example', exact: true }).count())) await page.getByRole('button', { name: 'Check', exact: true }).click(); await page.getByRole('button', { name: 'Try an example', exact: true }).click(); };
const press = async (name) => { await more(); await page.locator('.tasks').getByRole('button', { name, exact: true }).click(); };
await page.goto(url);
await page.locator('.headline').waitFor();
await say('first screen');
await shot('01-first-screen.png');
// the second trap, opened: two components on one ticket, and the kinds of ticket not made yet
await more();
await page.locator('.trap', { hasText: 'listed by name' }).click();
await page.locator('.cmp-row', { hasText: 'Tickets not made yet' }).waitFor();
console.log('second trap:', (await page.locator('.traps .fixcmp').innerText()).replace(/\s+/g, ' ').slice(0, 300));
await page.locator('.traps').scrollIntoViewIfNeeded();
await shot('19-second-trap.png', false);
await page.locator('.trap', { hasText: 'listed by name' }).click();
await page.getByRole('button', { name: 'Check', exact: true }).click();
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
console.log('proposed:', await page.locator('pre.rule.big').innerText());
await shot('02-repair-preview.png');
await page.getByRole('button', { name: 'Save as a check' }).click();
await page.locator('.saved.centre').waitFor();
await shot('03-saved-check.png');
await page.getByRole('button', { name: 'Use this repair' }).click();
await page.locator('.headline', { hasText: '0 missing' }).waitFor();
await page.locator('.saved.centre.pass').waitFor();
await say('after the repair');
console.log('check:', await page.locator('.saved.centre p.good').innerText());
await shot('04-repaired-check-passes.png');
await page.locator('.saved.centre').getByRole('button', { name: 'Put the old rule back' }).click();
await page.locator('.saved.centre.fail').waitFor();
await page.locator('.headline', { hasText: '3 missing' }).waitFor();
await say('after restore');
console.log('check:', await page.locator('.saved.centre p.bad').innerText());
await shot('05-old-rule-fails-again.png');
await press('See every ticket');
await page.locator('.card.neither').waitFor();
await shot('06-show-tickets.png');
await press('See every ticket');
await page.getByRole('button', { name: /Saved checks/ }).click();
await page.locator('.saved.fail').waitFor();
await shot('07-saved-checks.png');
await page.getByRole('button', { name: 'Check', exact: true }).click();
await press('Check two of my queues');
await page.getByRole('button', { name: /Check (the sample project|project) BQ/ }).click();
await page.locator('.headline', { hasText: '4 missing' }).waitFor();
await say('my queues (sample project)');
await shot('08-my-queues.png');
await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await page.getByRole('button', { name: 'Save as a check' }).click();
await page.locator('.saved.centre').waitFor();
await page.getByRole('button', { name: /^Use this repair in filter/ }).click();
await page.locator('.confirm').waitFor();
await page.locator('.confirm').scrollIntoViewIfNeeded();
await shot('09-write-confirm.png');
await page.getByRole('button', { name: 'Write it into Jira' }).click();
await page.locator('.note', { hasText: 'Written into filter' }).waitFor();
await page.locator('.saved.centre.pass').waitFor();
await say('live: filter written');
console.log('note:', await page.locator('.note').innerText());
await shot('10-filter-written.png');
await page.locator('.note').getByRole('button', { name: 'Undo' }).click();
await page.locator('.note', { hasText: 'Undone' }).waitFor();
await page.locator('.saved.centre.fail').waitFor();
await page.locator('.headline', { hasText: '4 missing' }).waitFor();
await say('live: undone');
console.log('check:', await page.locator('.saved.centre p.bad').innerText());
await shot('11-undo-fails-again.png');
await press('Find leaking pairs in my filters');
await page.locator('.pairs li').first().waitFor();
await page.waitForFunction(() => document.querySelectorAll('.pair-line').length && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')));
console.log('scan:', (await page.locator('.pairs').innerText()).replace(/\s+/g, ' ').slice(0, 300));
await shot('12-scan-my-filters.png');
await page.locator('.pairs li').first().getByRole('button', { name: 'Open' }).click();
await page.locator('.headline', { hasText: '4 missing' }).waitFor();
await say('scan: common and every other component');
await shot('13-scan-pair-opened.png');
await page.getByRole('button', { name: 'Try an example' }).click();
await page.getByRole('button', { name: 'Back to the public tickets' }).click();
await page.locator('.headline', { hasText: '90 tickets. 3 missing' }).waitFor();
await press('Try other rules');
// a queue set: three teams on the same public tickets
await page.getByRole('button', { name: 'Check these 3 queues' }).click();
await page.locator('.set-result').waitFor();
console.log('queue set:', (await page.locator('.set-result').innerText()).replace(/\s+/g, ' ').slice(0, 200));
await page.locator('.set-example').scrollIntoViewIfNeeded();
await shot('20-queue-set.png', false);
// the set repair: the "everything else" queue is rewritten, tested on the same tickets first
await page.locator('.set-example').getByRole('button', { name: 'Preview the repair for this set' }).click();
await page.locator('.set-fix').waitFor();
console.log('set repair:', (await page.locator('.set-fix').innerText()).replace(/\s+/g, ' ').slice(0, 300));
await page.locator('.set-fix').scrollIntoViewIfNeeded();
await shot('21-queue-set-repaired.png', false);
await page.getByRole('button', { name: /Two fields/ }).click();
await page.locator('.headline', { hasText: '4 in both queues' }).waitFor();
await say('two fields');
await page.evaluate(() => window.scrollTo(0, 0));
await shot('15-two-fields-counted-twice.png', false);
await page.getByRole('button', { name: 'Help' }).click();
await shot('16-help.png');
await page.getByRole('button', { name: 'Settings' }).click();
await shot('17-settings.png', false);
// the daily watch: a saved check the daily run found failing (the page opened fresh with that state)
await page.goto(`${url}&watch=1`);
await page.locator('.headline').waitFor();
const tab = page.getByRole('button', { name: /Saved checks/ });
console.log('tab:', await tab.innerText());
await tab.click();
await page.locator('.watch.bad').waitFor();
console.log('watch:', await page.locator('.watch.bad').innerText());
// still 14 is taken live on the development site, on the labels sample's own daily run (PROOF.md), so this tool leaves it alone
// the guard: someone edited a saved filter, and the check ran at once (the page opened fresh with that state)
await page.goto(`${url}&guard=1`);
await page.locator('.headline').waitFor();
await page.getByRole('button', { name: /Saved checks/ }).click();
await page.locator('.watch.future').waitFor();
console.log('guard:', (await page.locator('.watch.bad').first().innerText()).replace(/\s+/g, ' '), '|', (await page.locator('.watch.future').innerText()).replace(/\s+/g, ' '));
await shot('22-filter-edit-guard.png', false);
// a site with saved filters: the page opens on the person's own pair that loses the most tickets
await page.goto(`${url}&own=1`);
await page.locator('.opened').waitFor();
await say('opens on your own filters');
console.log('opened:', await page.locator('.opened').innerText());
await shot('18-opens-on-your-own-filters.png', false);
// Help: the reader beside Jira's own search, 10 rules on 166 real tickets, run again in the page
await page.getByRole('button', { name: 'Help' }).click();
const agree = page.locator('.agree-table');
await agree.waitFor();
console.log('agree:', (await agree.locator('p').last().innerText()).replace(/\s+/g, ' '));
await page.waitForTimeout(150);
await agree.screenshot({ path: path.join(out, '23-reader-agrees-with-jira.png') });
// the states a person can meet: a site with nothing saved yet, saved filters not shared with you, and Jira failing
await page.goto(url);
await page.locator('.headline').waitFor();
await page.getByRole('button', { name: /Saved checks/ }).click();
await page.waitForTimeout(200);
await shot('25-empty-saved-checks.png', false);
// still 26 is taken live on the development site since round 40 (PICTURE-AUDIT.md), so this tool leaves it alone
// round 42: the Check two of my queues panel as it opens, before any check (no picture shows it; the lead found it on
// dev 8.3.0 with two filled buttons: the sample button and Check these queues)
{
  await page.goto(url);
  await page.locator('.headline').waitFor();
  await more();
  await page.locator('.tasks').getByRole('button', { name: 'Check two of my queues', exact: true }).click();
  await page.getByRole('button', { name: /^Check (project|the sample project) BQ/ }).waitFor();
  await page.waitForTimeout(200);
  await countFilled('state: Check two of my queues, as it opens');
  // and with both queues picked, so Check these queues is ready
  const picks = page.locator('.own-site select, .mine select');
  console.log('panel selects:', await picks.count());
}
// round 42: its screen state is still counted for filled buttons. The stand-in page holds no saved check on this pair,
// so the saved check card of the live picture is measured by its own test (one-filled-button.test.ts)
{
  await page.goto(`${url}&noperm=1`);
  await page.locator('.headline').waitFor();
  await more();
  await page.locator('.tasks').getByRole('button', { name: 'Check two of my queues', exact: true }).click();
  await page.getByRole('button', { name: /^Check (project|the sample project) BQ/ }).click();
  await page.locator('.headline', { hasText: 'Not counted' }).waitFor();
  await page.waitForFunction(() => !document.querySelector('.busy'), null, { timeout: 15000 });
  await countFilled('26-no-permission.png (state only: the picture is live)');
}
for (const [flag, n] of [['jiraerror', '27-jira-error.png']]) {
  await page.goto(`${url}&${flag}=1`);
  await page.locator('.headline').waitFor();
  await more();
  await page.locator('.tasks').getByRole('button', { name: 'Check two of my queues', exact: true }).click();
  await page.getByRole('button', { name: /^Check (project|the sample project) BQ/ }).click();
  await page.locator('.headline', { hasText: 'Not counted' }).waitFor();
  console.log(flag + ':', (await page.locator('.result').first().innerText()).replace(/\s+/g, ' ').slice(0, 300));
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(n, false);
}
fs.writeFileSync(path.join(out, 'filled-buttons.json'), JSON.stringify(filled, null, 2) + '\n');
for (const [n, b] of Object.entries(filled)) if (b.length > 1) console.log('MORE THAN ONE FILLED BUTTON:', n, b);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
