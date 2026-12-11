// The gallery still of a wake on a work item, drawn from the work item's data exactly as Jira's REST API returned it
// (docs/submission/out-for-delivery/wake-on-ofds-4.txt): the summary, the description, the app's comment, the change
// history and the field. The panel on the right is the app's own panel picture. Headless: no window, no sound.
//   node apps/out-for-delivery/scripts/workitem-still.mjs [receipt file] [still file] [breadcrumb]
//   e.g. live-wake-mob-22.txt 15-example-drawn-from-api-output.png "Mobile Application"  (no panel picture)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const sub = join(root, 'docs/submission/out-for-delivery');
const [receipt = 'wake-on-ofds-4.txt', stillName = '13-the-wake-with-its-history-drawn-from-jira-data.png', crumb = 'Out for Delivery starter'] = process.argv.slice(2);
const d = JSON.parse(readFileSync(join(sub, 'records', receipt), 'utf8'));
// the panel picture belongs to the starter's first work item; another work item is drawn without it
const panel = receipt === 'wake-on-ofds-4.txt' ? readFileSync(join(sub, 'stills/04-panel-the-fix-arrived.png')).toString('base64') : null;
const readDay = new Date(d.readAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const t = (s) => new Date(s).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/Jamaica' });
const secs = (a) => ((Date.parse(a) - Date.parse(d.created)) / 1000).toFixed(1);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
// a flag put on by the run's own setup, before the wake, is not drawn: the app takes flags off and never puts one on
const history = d.history.filter((h) => !(h.field === 'Flagged' && !h.from)).map((h) => `<tr><td>${t(h.at)}</td><td>${esc(h.by === 'out-for-delivery' ? 'Out for Delivery' : h.by)}</td><td><b>${esc(h.field)}</b></td><td>${esc(h.from) || '<i>none</i>'}</td><td>&rarr;</td><td>${esc(h.to) || '<i>none</i>'}</td><td class="m">${secs(h.at)} s after it was made</td></tr>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font:14px/1.45 -apple-system,"Segoe UI",Roboto,sans-serif;color:#172b4d;background:#fff}
.top{padding:14px 28px;border-bottom:1px solid #dfe1e6;color:#5e6c84;font-size:13px}
.wrap{display:flex;gap:28px;padding:18px 28px}
.main{flex:1;min-width:0}.side{width:400px}
h1{font-size:22px;margin:4px 0 14px}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:#5e6c84;margin:18px 0 8px}
.desc{background:#f7f8f9;border-radius:6px;padding:10px 14px}
.comment{border:2px solid #1f7a4d;border-radius:8px;padding:12px 16px;background:#f3faf6}
.who{font-weight:600}.when{color:#5e6c84;font-weight:400;margin-left:8px}
.comment p{margin:6px 0}.comment a{color:#0c66e4}
.comment a[href="#"]{background:#e9f2ff;border-radius:10px;padding:1px 6px;text-decoration:none}
table{border-collapse:collapse;font-size:13px}td{padding:4px 8px 4px 0}td.m{color:#5e6c84}
.det td:first-child{color:#5e6c84;width:120px}
.lz{display:inline-block;background:#dcfff1;color:#216e4e;font-weight:700;font-size:11px;padding:1px 6px;border-radius:3px;text-transform:uppercase}
.panel{border:1px solid #dfe1e6;border-radius:8px;margin-top:14px;overflow:hidden}
.panel b{display:block;padding:8px 12px;border-bottom:1px solid #dfe1e6;background:#f7f8f9}
.panel img{display:block;width:100%}
.foot{padding:8px 28px 14px;color:#5e6c84;font-size:12px}
</style></head><body>
<div class="top">Projects / ${esc(crumb)} / <b>${esc(d.key)}</b></div>
<div class="wrap"><div class="main">
<h1>${esc(d.summary)}</h1>
<h2>Description</h2><div class="desc">${d.descriptionHtml}</div>
<h2>Comment</h2>
<div class="comment"><div class="who">Out for Delivery <span class="when">${t(d.comment.created)}, ${secs(d.comment.created)} s after the work item was made</span></div>${d.comment.bodyHtml}</div>
<h2>History</h2><table>${history}</table>
</div><div class="side">
<h2>Details</h2><table class="det">
<tr><td>Status</td><td>${esc(d.status)}</td></tr>
<tr><td>Assignee</td><td>${esc(d.assignee)}</td></tr>
<tr><td>Flagged</td><td>${d.flaggedNow ? esc(JSON.stringify(d.flaggedNow)) : '<i>none (taken off by the app)</i>'}</td></tr>
<tr><td>Upstream fix</td><td><span class="lz">${esc(d.upstreamFix)}</span></td></tr>
</table>
${panel ? `<div class="panel"><b>Out for Delivery</b><img src="data:image/png;base64,${panel}"></div>` : ''}
</div></div>
<div class="foot">Drawn from ${esc(d.key)} exactly as Jira's API returned it on ${readDay} (${esc(receipt)}). ${receipt === 'wake-on-ofds-4.txt' ? 'Nobody pressed anything: the work item was made with "Blocked by" and the link in its description, and the app did the rest.' : 'The development self check made this work item in an ordinary project with "Blocked by" and the link in its description, and flagged it, as a person would. Then the app found the link, read the fix, set the field, commented and took the flag off. The first flag entry shows as Out for Delivery because the self check ran as the app.'}</div>
</body></html>`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
// the gallery asks for one part only: WI_CLIP holds selectors split by |, WI_DSF the scale, WI_OUT the file
const page = await browser.newPage({ viewport: { width: Number(process.env.WI_W || 1280), height: 400 }, deviceScaleFactor: Number(process.env.WI_DSF || 1) });
await page.setContent(html);
const out = process.env.WI_OUT || join(sub, `stills/${stillName}`);
const clip = process.env.WI_CLIP ? await page.evaluate((ss) => {
  const rs = ss.map((q) => { const e = document.querySelector(q); if (!e) throw new Error(`not on the page: ${q}`); return e.getBoundingClientRect(); });
  const x = Math.min(...rs.map((b) => b.left)) - 8, y = Math.min(...rs.map((b) => b.top)) - 3;
  return { x, y, width: Math.max(...rs.map((b) => b.right)) - x + 8, height: Math.max(...rs.map((b) => b.bottom)) - y + 8 };
}, process.env.WI_CLIP.split('|')) : undefined;
await page.screenshot({ path: out, fullPage: true, clip });
await browser.close();
console.log(out);
