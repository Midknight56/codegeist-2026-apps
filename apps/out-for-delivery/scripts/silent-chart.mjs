// Draws the impact picture from the rows of studies S4 and S7 (scripts/headline.mjs): the 11 work items whose fix became
// installable while they were open and that had no comment since, each with its days of silence on the day of the read,
// beside a same day wake.
//   node apps/out-for-delivery/scripts/silent-chart.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
import { headline } from './headline.mjs';
const h = headline();
const rows = h.silentRows;
if (rows.length !== 11) throw new Error(`expected the 11 silent work items of S4 and S7, found ${rows.length}`);
const median = h.median;
const S4 = { readAt: rows[0].readAt };
const readDay = new Date(S4.readAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const day = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const max = Math.ceil(rows[0].days / 50) * 50;
const W = 420; // the bar track, in pixels
const bar = (d) => Math.max(4, Math.round((d / max) * W));

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0; background: #faf6ef; font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #2a2118; }
.wrap { padding: 28px 32px 24px; width: 900px; }
h1 { font-size: 26px; margin: 0 0 4px; } p.sub { margin: 0 0 20px; color: #6b5d4d; font-size: 16px; }
.row { display: grid; grid-template-columns: 210px 1fr; align-items: center; height: 34px; }
.key { font-weight: 600; font-size: 16px; font-variant-numeric: tabular-nums; }
.track { position: relative; height: 18px; border-left: 1px solid #e4d9c8; display: flex; align-items: center; gap: 10px; }
.b { height: 18px; border-radius: 0 4px 4px 0; background: #b3361e; }
.b.go { background: #1f7a4c; }
.val { font-size: 15px; color: #2a2118; font-variant-numeric: tabular-nums; white-space: nowrap; }
.muted { color: #6b5d4d; } hr { border: 0; border-top: 1px solid #e4d9c8; margin: 12px 0; }
.note { font-size: 14px; color: #6b5d4d; margin-top: 14px; }
</style></head><body><div class="wrap">
<h1>The fix shipped. Nobody said a word.</h1>
<p class="sub">11 open work items on public Jira sites, days with no comment since their fix could be installed (median ${median} days).<br>Read 9 Dec 2026.</p>
${rows.map((r) => `<div class="row"><span class="key">${r.key}</span><div class="track"><div class="b" style="width:${bar(r.days)}px"></div><span class="val">${Math.round(r.days)} days <span class="muted">since ${day(r.since)}</span></span></div></div>`).join('\n')}
<hr>
<div class="row"><span class="key">With Out for Delivery</span><div class="track"><div class="b go" style="width:4px"></div><span class="val"><strong>0 days.</strong> The work item is woken the day the fix can be installed.</span></div></div>
<p class="note">Source: studies S4 and S7 (17 public Jira sites, 670 work items read; 31 saw the fix arrive while open). Each key, its fix and its dates are in studies/S4-cases.txt and studies/S7-leftout-cases.txt.</p>
</div></body></html>`;

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 964, height: 900 }, deviceScaleFactor: 2 });
await page.setContent(html);
const box = await page.locator('.wrap').boundingBox();
const file = `${root}docs/submission/out-for-delivery/stills/18-eleven-work-items-left-silent-and-a-same-day-wake.png`;
await page.screenshot({ path: file, clip: { x: 0, y: 0, width: Math.ceil(box.width), height: Math.ceil(box.height) } });
await browser.close();
writeFileSync(`${root}docs/reports/out-for-delivery/silent-chart-rows.json`, JSON.stringify({ from: 'S4-cases.json and S7-leftout-cases.json, by scripts/headline.mjs', median, rows }, null, 1) + '\n');
console.log(file, rows.length, median);
