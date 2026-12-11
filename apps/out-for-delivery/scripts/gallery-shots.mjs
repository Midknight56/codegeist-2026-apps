// The Devpost gallery: 12 pictures in story order, 1500 x 1000, each one element of the screen taken at three times the scale
// and set under a short title. Screens come from the picture copy (vite build --mode mock); the two Jira parts are
// drawn by workitem-still.mjs from the work items exactly as Jira's API returned them; picture 1 is drawn from the
// public record of vitro-crate issue 534. Headless: no window opens and nothing plays.
//   node apps/out-for-delivery/scripts/gallery-shots.mjs
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const app = fileURLToPath(new URL('../', import.meta.url));
const root = join(app, 'static/ui/build-mock');
const sub = join(app, '../../docs/submission/out-for-delivery');
const out = join(sub, 'gallery');
const tmp = join(tmpdir(), `ofd-gallery-${process.pid}`);
mkdirSync(out, { recursive: true });
mkdirSync(tmp, { recursive: true });
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((req, res) => {
  const f = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html');
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0);
const base = `http://localhost:${server.address().port}/index.html`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
const errors = [];

const W = 1500, H = 1000, BAND = 150, PAD = 40;
const card = await browser.newPage({ viewport: { width: W, height: H } });
const frame = (title, body) => `<html><head><meta charset="utf-8"></head><body style="margin:0;width:${W}px;height:${H}px;background:#faf6ef;font-family:'Segoe UI',sans-serif;color:#2a2118">
  <div style="height:${BAND}px;display:flex;align-items:center;padding:0 ${PAD}px;box-sizing:border-box;font-size:60px;font-weight:700;letter-spacing:-0.5px">${title}</div>
  <div style="height:${H - BAND - PAD}px;display:flex;align-items:center;justify-content:center;padding:0 ${PAD}px">${body}</div></body></html>`;
// parts are taken at scale 3 and shown as large as fits in 85% of the frame width, text at most 3 times its size,
// so a thumbnail still reads
const DSF = 3;
const place = async (name, title, png, fill = 0.85) => {
  const pw = png.readUInt32BE(16), ph = png.readUInt32BE(20), boxW = W - 2 * PAD, boxH = H - BAND - PAD;
  const s = Math.min(fill * boxW / pw, boxH / ph, 3 / DSF);
  await card.setContent(frame(title, `<img src="data:image/png;base64,${png.toString('base64')}" style="width:${Math.round(pw * s)}px;height:${Math.round(ph * s)}px;border-radius:10px;box-shadow:0 4px 18px rgba(42,33,24,.18)">`));
  await card.waitForTimeout(100);
  const size = s * DSF;
  await card.screenshot({ path: join(out, name) });
  console.log(name, `text at ${size.toFixed(2)}x the page's own size`);
};

// one element of the app screen at device scale 2, nothing around it
const page = await browser.newPage({ viewport: { width: 780, height: 900 }, deviceScaleFactor: DSF, timezoneId: 'UTC' });
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
const grab = async (sels, width = 780) => {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(250);
  const r = await page.evaluate((ss) => {
    const rs = ss.map((s) => { const e = document.querySelector(s); if (!e) throw new Error(`not on the page: ${s}`); return e.getBoundingClientRect(); });
    const x = Math.min(...rs.map((b) => b.left)), y = Math.min(...rs.map((b) => b.top));
    return { x: x + window.scrollX - 6, y: y + window.scrollY - 6, width: Math.max(...rs.map((b) => b.right)) - x + 12, height: Math.max(...rs.map((b) => b.bottom)) - y + 12 };
  }, sels);
  return page.screenshot({ fullPage: true, clip: r });
};
const open = async (q, narrow = false) => {
  await page.setViewportSize({ width: narrow ? 440 : 780, height: 900 });
  await page.goto(`${base}${q ? `?${q}` : ''}`);
  await page.waitForSelector('.card, .empty, .panel');
};
const lookUp = async (link) => {
  await open('');
  await page.fill('input[aria-label="A public issue or pull request link"]', link);
  await page.click('text=Show the route');
  await page.waitForSelector('.track');
  await page.fill('input[aria-label="Work item key"]', 'OFDS-3');
};
// a part of a Jira work item, drawn from the API receipt by workitem-still.mjs
const jira = (receipt, crumb, clip, width) => {
  const f = join(tmp, `${receipt}.png`);
  execFileSync(process.execPath, [join(app, 'scripts/workitem-still.mjs'), receipt, 'unused.png', crumb], { env: { ...process.env, WI_DSF: String(DSF), WI_W: width, WI_CLIP: clip, WI_OUT: f } });
  return readFileSync(f);
};

const caps = [];
const shot = async (name, title, caption, png, fill) => { await place(name, title, await png, fill); caps.push(`${name}: ${caption}`); };

// 1 the story, drawn from the public record
{
  const steps = [['11 Aug 2026', 'The team starts waiting', 'vitro-crate issue 534', '#8a5a2b'], ['14 Sep', 'The fix is merged', 'crs4/rocrate-validator pull request 202', '#8a5a2b'],
    ['16 Sep', 'The fix can be installed', 'roc-validator 0.11.4 on PyPI', '#1f7a4d'], ['26 Oct', 'The patch is deleted', 'vitro-crate pull request 832', '#8a5a2b']];
  // the bracket runs from the dot where the fix can be installed (16 Sep) to the dot where the patch is deleted (26 Oct):
  // its label counts those two dates, and its ends sit on those two dots (4 columns of 350px, a dot in the middle of each)
  const gapDays = Math.round((Date.parse('2026-10-26') - Date.parse('2026-09-16')) / 86_400_000);
  const col = 350, centre = (i) => col * i + col / 2;
  const gapLeft = centre(2), gapWidth = centre(3) - centre(2), gapMid = gapLeft + gapWidth / 2;
  if (gapDays !== 40) throw new Error(`gallery 02: the bracket counts ${gapDays} days, the title says 40`);
  const dots = steps.map(([d, w, s, c]) => `<div style="flex:1;text-align:center"><div style="width:44px;height:44px;border-radius:50%;background:${c};margin:0 auto 22px;position:relative;z-index:1"></div>
    <div style="font-size:32px;font-weight:700">${d}</div><div style="font-size:28px;margin-top:4px">${w}</div><div style="font-size:21px;color:#6b5d4d;margin-top:6px">${s}</div></div>`).join('');
  await card.setContent(frame('A patch kept 40 days after the fix shipped', `<div style="width:1400px">
    <div style="position:relative;height:70px;margin-bottom:10px">
      <div style="position:absolute;left:${gapMid - 350}px;width:700px;top:0;text-align:center;color:#1f7a4d;font-size:32px;font-weight:700">${gapDays} days with no comment</div>
      <div style="position:absolute;left:${gapLeft}px;width:${gapWidth}px;top:46px;height:20px;border:4px solid #1f7a4d;border-bottom:none;box-sizing:border-box"></div></div>
    <div style="position:relative"><div style="position:absolute;top:20px;left:175px;width:700px;height:8px;background:#8a5a2b"></div>
      <div style="position:absolute;top:20px;left:875px;width:350px;height:0;border-top:8px dashed #e4d9c8"></div>
      <div style="display:flex">${dots}</div></div>
    <div style="margin-top:60px;background:#dcf2e5;border-radius:16px;padding:22px 30px;font-size:30px">With Out for Delivery, the work item wakes on 16 Sep with:<br>
      <code style="font:32px Consolas,monospace;color:#1f7a4d">pip install roc-validator==0.11.4</code></div>
    <div style="margin-top:22px;font-size:22px;color:#6b5d4d">A counterfactual: the team did not use the app. The dates are from the public GitHub and PyPI record, read on 9 Dec 2026.</div></div>`));
  await card.waitForTimeout(150);
  await card.screenshot({ path: join(out, '02-the-story.png') });
  caps.push('02-the-story.png: The wait was real: vitro-crate kept its own patch 40 days after the fix it waited for reached PyPI. A counterfactual: the team did not use the app; the dates are from the public record.');
  console.log('02-the-story.png drawn');
}

await open('compare');
await shot('01-the-route.png', 'Merged on 4.0, shipped on 3.14: found', 'aiohttp pull request 13830 was merged on master, the 4.0 line with no release. The fix shipped only as a copy in 3.14.4, on PyPI on 5 Oct 2026; the app finds it through the release notes. Below, a Rails fix merged on 25 Sep 2026 that no release holds yet. Saved live reads of 8 and 9 Dec 2026.',
  grab(['.compare'], 900));
await lookUp('https://github.com/vitejs/vite/pull/24322');
await shot('03-track-it-on-a-work-item.png', 'Watch it from a work item: a key, a choice, one press', 'After a route is shown: name the work item, choose when it wakes, and press "Track".', grab(['.track'], 420));
// a crop of still 00, the real Jira capture of the wake comment on production (no drawing): the comment, without the
// reaction row and the empty right side
const crop00 = async () => {
  const p = await browser.newPage({ viewport: { width: 1274, height: 424 } });
  await p.setContent(`<body style="margin:0"><img src="data:image/png;base64,${readFileSync(join(sub, 'stills/00-the-wake-on-a-work-item-in-jira.png')).toString('base64')}"></body>`);
  const png = await p.screenshot({ clip: { x: 0, y: 0, width: 640, height: 378 } });
  await p.close();
  return png;
};
await shot('04-the-wake-comment.png', 'The wake: every date and the install line', 'The comment the app leaves on the work item the day the fix can be installed: a crop of a live capture in Jira on the production install (still 00).',
  crop00());
const mob = JSON.parse(readFileSync(join(sub, 'records/live-wake-mob-22.txt'), 'utf8'));
const secs = ((Date.parse(mob.comment.created) - Date.parse(mob.created)) / 1000).toFixed(1);
await shot('05-a-wake-in-an-ordinary-project.png', 'One work item, fully woken in 4.9 seconds', `A live run in an ordinary project, from the work item\'s history. The work item carried a flag: the app set the "Upstream fix" field to On the registry at 3.8 seconds and took the flag off at 4.9 seconds. Its comment came at ${secs} seconds (records/live-wake-mob-22.txt). Drawn from Jira API output.`,
  jira('live-wake-mob-22.txt', 'Mobile Application', 'table', '1280'), 1);
await open('panel=OFDS-3&nofield', true);
await shot('06-the-field.png', 'An admin adds the field in one click', 'On a work item whose project screens lack the "Upstream fix" field, the panel shows an administrator one button: "Add to 2 screens".', grab(['.field-hint'], 440));
await open('gadget');
await shot('07-the-gadget.png', 'The gadget: 2 fixes ready to install, 2 still waiting', 'The dashboard gadget with the starter project: no fix arrived that week, 2 fixes that arrived earlier each with its install line, and 2 work items still waiting. filelock 4.3.0 was on PyPI on 22 Nov 2026, 13 days before the advisory that names it was published on 4 Dec 2026: the fix shipped first.', grab(['.panel.gadget'], 720));
await lookUp('https://github.com/vitejs/vite/pull/24322');
await shot('08-the-verdict.png', 'Wait, from the project\'s own releases', 'Vite releases about once a week, so for a fix merged on 9 Dec 2026 the app says Wait: by its usual gap the next release is due in about 6 days. The share of past cases like it that shipped within 30 days is behind "Why".', grab(['.card .advice'], 480));
await open('panel=OFDS-3', true);
await shot('09-the-panel.png', 'The stop and the verdict, inside Jira', 'The panel on a work item: where the fix is, the dates and the verdict, without leaving Jira.', grab(['.panel .card'], 440));
await open('panel=OFDS-3', true);
await page.click('summary:text-is("Track another link")');
await page.fill('input[aria-label="A public link to track on this work item"]', 'https://github.com/pydantic/pydantic/issues/99999999');
await page.click('form button:text-is("Track")');
await page.waitForSelector('.panel [role=status]');
await shot('10-a-wrong-number-is-refused.png', 'A wrong issue number is refused', 'Track on an issue number that does not exist in a public project: the panel says "Not tracked. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number." and stores nothing. A link to a project that is not public gets "Only public links can be tracked." instead. The words are the server\'s own.', grab(['.panel form', '.panel [role=status]'], 440));
await open('panel=OFDS-1&failedread', true);
await shot('11-a-read-that-failed.png', 'A failed read keeps the last good read', 'When a read fails, the card keeps the last good read and says what failed and when that read was made. The failure here is set for the picture, with the server\'s own words for a paused read.', grab(['.panel .card'], 440));
await open('');
await page.click('text=Track your first fix');
await page.waitForSelector('.track');
await page.fill('input[aria-label="Work item key"]', 'KAN-12');
await page.click('form.track button:text-is("Track")');
await page.waitForSelector('.banner[role=status]');
await shot('12-after-track-your-first-fix.png', 'After "Track your first fix"', 'On a new install, "Track your first fix" shows a live fix that is merged and not released. Type a work item key and press "Track": the app tracks it on that work item and says what it waits for. The message is the server\'s own words; the picture copy holds the saved read of 9 Dec 2026.', grab(['.card', '.banner[role=status]'], 780));

writeFileSync(join(out, 'CAPTIONS.md'), ['# Out for Delivery: gallery captions', '', 'In story order. One line for each picture in this folder.', '', ...caps.sort(), ''].join('\n'));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
rmSync(tmp, { recursive: true, force: true });
