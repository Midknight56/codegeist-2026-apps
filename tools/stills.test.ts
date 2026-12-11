// Gallery stills for In Good Order, My Year and Step Out, Presentation view on, 1920 by 1080.
// The screens are the real ones (built with `vite build --mode live`) and every call they make goes to the app's real resolvers. Jira is a
// stand in held in memory, filled with the app's own sample content, so no real person's name or data is in a picture. No window opens.
// Skipped unless STILLS=1:   STILLS=1 npx vitest run tools/stills.test.ts
import { describe, it, vi } from 'vitest';
import { execSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
// @ts-expect-error a plain script shared with the walk scripts
import { marksIn, shownText } from './film/marks.mjs';

const root = resolve(__dirname, '..');

const { mem, jiraData } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  jiraData: { issues: new Map<string, any>(), names: {} as Record<string, string>, lead: '', project: { key: '', name: '' }, teams: {} as Record<string, string[]>, next: 1000 },
}));
vi.mock('@forge/kvs', async () => (await import('../apps/my-year/test/fake-kvs')).fakeKvs(mem));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  // @ts-expect-error a plain script shared with the film rehearsals
  const { fakeForgeApi } = await import('./film/fake-jira.mjs');
  const api = fakeForgeApi(jiraData);
  return { ...real, default: api, ...api };
});

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** Serves one app's built screens and answers their calls with the app's own resolver handler. */
function serve(app: string, handler: any, viewerOf: (q: URLSearchParams) => string): Promise<{ server: Server; base: string }> {
  const dir = join(root, 'apps', app, 'static/ui/build-live');
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x');
    const q = url.searchParams;
    const context = { extension: { type: q.get('type') ?? undefined, ...(q.get('key') ? (q.get('type') === 'jiraServiceManagement:portalRequestDetailPanel' ? { request: { key: q.get('key') }, portal: { id: 1 } } : { issue: { key: q.get('key') } }) : {}) } };
    const send = (status: number, type: string, body: any) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
    if (url.pathname === '/context') return send(200, 'application/json', JSON.stringify(context));
    if (url.pathname === '/invoke') {
      let text = '';
      req.on('data', (d) => (text += d));
      req.on('end', async () => {
        const { fn, payload } = JSON.parse(text);
        try {
          const out = await handler({ call: { functionKey: fn, payload }, context }, { principal: { accountId: viewerOf(q) } });
          send(200, 'application/json', JSON.stringify(out ?? {}));
        } catch (e: any) {
          send(500, 'application/json', JSON.stringify({ error: String(e?.message ?? e) }));
        }
      });
      return;
    }
    const file = join(dir, url.pathname === '/' ? 'index.html' : url.pathname);
    try {
      send(200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
    } catch {
      send(404, 'text/plain', 'not found');
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ server, base: `http://127.0.0.1:${(server.address() as any).port}/` })));
}

type Shot = {
  name: string;
  /** A fixed number for the file name, for a picture that must keep its number when others are added. */
  number?: number;
  query: string;
  act?: (page: any) => Promise<void>;
  /** How wide the screen is laid out at first. Narrower makes a small screen read larger. */
  width?: number;
  /** Cut the picture to what is on the screen, with a small margin, so no empty band is left above and below. */
  tight?: boolean;
};

/** A picture sits in the middle of its frame. */
const FRAMED = 'body { display: flex; flex-direction: column; justify-content: safe center; min-height: 100vh } #root { box-sizing: border-box; width: 100%; margin: 0 auto !important; padding: 22px 30px !important }';

/**
 * Lays a screen out wider until all of it fits a frame of the given shape, then hands back the page ready to photograph. So no card,
 * row or button is ever cut in half. A screen too long for that is reported, and the shot has to take whole parts off it.
 */
async function fitted(browser: any, base: string, shot: Shot, ratio: number, outWidth: number, problems: string[]) {
  const open = async (width: number, scale: number) => {
    const page = await browser.newPage({ viewport: { width, height: Math.round(width / ratio) }, deviceScaleFactor: scale, timezoneId: 'UTC' }); // one zone, so no screen shows two dates for one moment
    page.on('pageerror', (e: unknown) => problems.push(String(e)));
    await page.goto(`${base}?${shot.query}`, { waitUntil: 'networkidle' });
    // Ticks and the door move into place; photograph them at rest.
    if (shot.act) { await page.waitForTimeout(400); await shot.act(page); }
    await page.addStyleTag({ content: FRAMED });
    await page.waitForTimeout(2500);
    return page;
  };
  const bottomOf = (page: any) => page.evaluate(() => Math.ceil(Math.max(...[...document.querySelectorAll('#root *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => r.bottom)) + 14));
  let width = shot.width ?? 960;
  let bottom = 0;
  for (let turn = 0; turn < 6; turn++) {
    const probe = await open(width, 1);
    bottom = await bottomOf(probe);
    await probe.close();
    const need = Math.ceil(bottom * ratio);
    if (need <= width) break;
    width = Math.min(1700, need + 8);
  }
  if (bottom > Math.round(width / ratio)) problems.push(`${shot.name}: cut off (${bottom} tall at ${width} wide)`);
  return { page: await open(width, outWidth / width), width };
}

async function capture(app: string, handler: any, viewerOf: (q: URLSearchParams) => string, shots: Shot[]) {
  execSync('npx vite build --config static/ui/vite.config.ts --mode live', { cwd: join(root, 'apps', app), stdio: 'pipe' });
  const out = join(root, 'docs/submission', app, 'stills');
  mkdirSync(out, { recursive: true });
  // Only the pictures this tool makes are removed. A picture taken by hand (a live screen, a chat answer) stays.
  for (const f of readdirSync(out)) if ((/^\d\d-.*\.png$/.test(f) && !/rovo|live-chat|chart|three-real-years|say-it-stronger|check-this-fixed|-live|vendor-field-mapped|jira-refuses|confluence-page/.test(f)) || f === 'contact-sheet.png') rmSync(join(out, f));
  const { server, base } = await serve(app, handler, viewerOf);
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const problems: string[] = [];
  let n = 0;
  for (const shot of shots) {
    const { page, width } = await fitted(browser, base, shot, 16 / 9, 1920, problems);
    const name = `${String(shot.number ?? ++n).padStart(2, '0')}-${shot.name}.png`;
    const box = shot.tight ? await page.evaluate(() => { const r = document.querySelector('#root')!.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) : null;
    await page.screenshot({ path: join(out, name), ...(box ? { clip: box } : {}) });
    const text = await page.evaluate(() => document.body.innerText);
    const bad = text.match(/\b(sample|fake|made up|Jira|Atlassian|Confluence|Rovo)\b/i);
    if (bad) problems.push(`${name}: the screen shows "${bad[0]}"`);
    if (/Loading\.\.\.|Reading the approvers/.test(text)) problems.push(`${name}: still loading`);
    console.log(`STILL | ${app} | ${name} | laid out ${width} wide`);
    await page.close();
  }
  // The contact sheet: every still side by side with its name.
  const files = readdirSync(out).filter((f) => f.endsWith('.png')).sort();
  const cells = files.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 400 } });
  await sheet.setContent(`<style>body{margin:0;padding:16px;background:#202020;color:#fff;font:16px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 0}</style><h1 style="grid-column:1/-1;margin:0">${app}</h1>${cells}`);
  await sheet.screenshot({ path: join(out, 'contact-sheet.png'), fullPage: true });
  await browser.close();
  server.close();
  for (const p of problems) console.log(`STILL | PROBLEM | ${p}`);
  console.log(`STILL | ${app} | ${files.length} stills`);
}

/** One gallery picture: the one part of a screen its caption names, at twice the scale, under a short title, on a 1500 by 1000 card. */
type Gallery = Shot & {
  title: string;
  /** What is cut out: CSS selectors (the area that holds all of them) or "h2=<heading>" for a heading and what follows it up to the next one. */
  crop: string[];
  /** A picture made earlier (a chart, a joined picture) set on the card instead of a screen. */
  file?: string;
  /** Two or more states of the same part, one above the other, each with a label (a before and an after). */
  stack?: { label: string; act: (page: any) => Promise<void> }[];
  caption: string;
};

async function gallery(app: string, handler: any, viewerOf: (q: URLSearchParams) => string, shots: Gallery[]) {
  const out = join(root, 'docs/submission', app, 'gallery');
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) rmSync(join(out, f));
  const { server, base } = await serve(app, handler, viewerOf);
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const card = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const problems: string[] = [];
  const captions: string[] = [`# ${app}: gallery captions, in story order\n`];
  for (const [i, shot] of shots.entries()) {
    const n = String(i + 1).padStart(2, '0');
    let png: Buffer;
    let stacked: { label: string; png: Buffer }[] = [];
    let ground = '#f4f1ea';
    if (shot.file) {
      png = readFileSync(join(root, shot.file));
    } else {
      const page = await browser.newPage({ viewport: { width: shot.width ?? 760, height: 2600 }, deviceScaleFactor: 2, timezoneId: 'UTC' });
      page.on('pageerror', (e: unknown) => problems.push(String(e)));
      await page.goto(`${base}?${shot.query}`, { waitUntil: 'networkidle' });
      if (shot.act) { await page.waitForTimeout(400); await shot.act(page); }
      await page.waitForTimeout(2600); // the door and the ticks move into place; photograph them at rest
      ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const take = async (): Promise<Buffer | null> => {
      const rect = await page.evaluate((specs: string[]) => {
        const boxes: DOMRect[] = [];
        for (const sp of specs) {
          if (sp.startsWith('h2=')) {
            const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === sp.slice(3));
            if (!h) continue;
            boxes.push(h.getBoundingClientRect());
            for (let el = h.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) boxes.push(el.getBoundingClientRect());
          } else {
            const e = document.querySelector(sp);
            if (e) boxes.push(e.getBoundingClientRect());
          }
        }
        if (boxes.length === 0) return null;
        const x = Math.min(...boxes.map((b) => b.left)), y = Math.min(...boxes.map((b) => b.top));
        return { x: Math.max(0, x + window.scrollX - 2), y: Math.max(0, y + window.scrollY - 2), width: Math.max(...boxes.map((b) => b.right)) - x + 4, height: Math.max(...boxes.map((b) => b.bottom)) - y + 4 };
      }, shot.crop);
      if (!rect) { problems.push(`${n}-${shot.name}: nothing on the screen matches ${shot.crop.join(' | ')}`); return null; }
      return page.screenshot({ fullPage: true, clip: rect });
      };
      const first = await take();
      if (!first) { await page.close(); continue; }
      png = first;
      stacked = [];
      for (const st of shot.stack ?? []) { await st.act(page); await page.waitForTimeout(500); const one = await take(); if (one) stacked.push({ label: st.label, png: one }); }
      const text = await page.evaluate(() => document.body.innerText);
      const bad = text.match(/\b(fake|Atlassian|Confluence|Rovo)\b/i);
      if (bad) problems.push(`${n}-${shot.name}: the screen shows "${bad[0]}"`);
      await page.close();
    }
    await card.setContent(`<html><body style="margin:0;width:1500px;height:1000px;background:${ground};font-family:'Segoe UI',Arial,sans-serif;">
      <div id="t" style="height:90px;display:flex;align-items:center;padding:0 40px;box-sizing:border-box;font-size:60px;font-weight:700;color:#1d2a3a;white-space:nowrap;">${shot.title}</div>
      <div style="height:910px;display:flex;align-items:center;justify-content:center;padding:0 40px 40px;box-sizing:border-box;">
        ${stacked.length ? `<div style="display:flex;flex-direction:column;gap:18px;width:1420px;">${stacked.map((x) => `<div><div style="font-size:28px;font-weight:700;color:#1d2a3a;margin-bottom:6px;">${x.label}</div><img src="data:image/png;base64,${x.png.toString('base64')}" style="width:1420px;height:auto;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.18);"></div>`).join('')}</div>` : `<img src="data:image/png;base64,${png.toString('base64')}" style="width:1420px;height:auto;max-height:850px;object-fit:contain;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.18);">`}
      </div></body></html>`);
    await card.evaluate(() => { const t = document.getElementById('t')!; let f = 60; while (t.scrollWidth > t.clientWidth - 80 && f > 30) { f -= 2; t.style.fontSize = `${f}px`; } });
    await card.waitForTimeout(150);
    await card.screenshot({ path: join(out, `${n}-${shot.name}.png`) });
    captions.push(`${n}. ${shot.title}. ${shot.caption}  \n   File: \`${n}-${shot.name}.png\``);
    console.log(`GALLERY | ${app} | ${n}-${shot.name}.png`);
  }
  writeFileSync(join(out, 'CAPTIONS.md'), captions.join('\n\n') + '\n');
  // A contact sheet to look at before reporting.
  const files = readdirSync(out).filter((f) => f.endsWith('.png') && f !== 'contact-sheet.png').sort();
  const cells = files.map((f) => `<figure><img src="data:image/png;base64,${readFileSync(join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 400 } });
  await sheet.setContent(`<style>body{margin:0;padding:16px;background:#202020;color:#fff;font:16px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 0}</style>${cells}`);
  await sheet.screenshot({ path: join(out, 'contact-sheet.png'), fullPage: true });
  await browser.close();
  server.close();
  for (const p of problems) console.log(`GALLERY | PROBLEM | ${p}`);
  console.log(`GALLERY | ${app} | ${files.length} pictures`);
}

type Highlight = Shot & {
  /** What the small crop shows. */
  crop: string;
};

/**
 * The three listing highlights (1840 by 900) and their crops (580 by 330), from the same screens as the stills. The screen is laid out
 * wider until everything fits, so no card or row is ever cut in half. A page that still does not fit is reported as a problem.
 */
async function highlights(app: string, handler: any, viewerOf: (q: URLSearchParams) => string, shots: Highlight[]) {
  const out = join(root, 'docs/submission', app, 'listing');
  const { server, base } = await serve(app, handler, viewerOf);
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const problems: string[] = [];
  for (const [i, shot] of shots.entries()) {
    const { page, width } = await fitted(browser, base, { ...shot, name: `highlight-${i + 1}` }, 920 / 450, 1840, problems);
    await page.screenshot({ path: join(out, `highlight-${i + 1}.png`) });
    const text = await page.evaluate(() => document.body.innerText);
    const bad = text.match(/\b(sample|fake|made up|Jira|Atlassian|Confluence|Rovo)\b/i);
    if (bad) problems.push(`highlight-${i + 1}: the screen shows "${bad[0]}"`);
    await page.close();
    // The crop: the named part alone, from the same screen laid out narrow, in the middle of a 580 by 330 frame on the page's own ground.
    const narrow = await browser.newPage({ viewport: { width: 640, height: 2400 }, deviceScaleFactor: 2, timezoneId: 'UTC' });
    await narrow.goto(`${base}?${shot.query}`, { waitUntil: 'networkidle' });
    if (shot.act) { await narrow.waitForTimeout(400); await shot.act(narrow); }
    await narrow.waitForTimeout(500);
    const part = await narrow.locator(shot.crop).first().screenshot();
    const ground = await narrow.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await narrow.close();
    const frame = await browser.newPage({ viewport: { width: 580, height: 330 } });
    await frame.setContent(`<style>body{margin:0;width:580px;height:330px;display:flex;align-items:center;justify-content:center;background:${ground}}img{max-width:556px;max-height:310px}</style><img src="data:image/png;base64,${part.toString('base64')}">`, { waitUntil: 'load' });
    await frame.screenshot({ path: join(out, `crop-${i + 1}.png`) });
    await frame.close();
    console.log(`HIGHLIGHT | ${app} | ${i + 1} | laid out ${width} wide`);
  }
  await browser.close();
  server.close();
  for (const p of problems) console.log(`STILL | PROBLEM | ${p}`);
}

/** Hides whole parts of a screen, so what is left fits. */
const hide = async (page: any, css: string) => { await page.addStyleTag({ content: `${css} { display: none !important }` }); };
/** Takes off the parts under these headings: each heading and what follows it up to the next heading. */
const without = async (page: any, ...titles: string[]) => {
  await page.evaluate((wanted: string[]) => {
    for (const h of [...document.querySelectorAll('h2')]) {
      if (!wanted.some((t) => (h.textContent ?? '').startsWith(t))) continue;
      let el: Element | null = h.nextElementSibling;
      while (el && el.tagName !== 'H2') { const next: Element | null = el.nextElementSibling; el.remove(); el = next; }
      h.remove();
    }
  }, titles);
};

describe.skipIf(!process.env.STILLS)('gallery stills', () => {
  it('In Good Order', async () => {
    mem.clear();
    const { SAMPLE_FILES } = await import('../apps/in-good-order/src/sample-pack.generated');
    const { handler } = await import('../apps/in-good-order/src/resolvers');
    const file = (name: string) => ({ id: String(jiraData.next++), name, bytes: new Uint8Array(Buffer.from(SAMPLE_FILES.find((f: any) => f.name === name)!.base64, 'base64')) });
    jiraData.project = { key: 'HM', name: 'Harlow Mutual desk' };
    jiraData.lead = 'lead';
    jiraData.names = { lead: 'Priya Nair', cust: 'Jo Bennett' };
    // No team from the graph, as on the live site today: the screen shows the project lead and says the teams could not be read.
    // The list the picture of the settings shows, one saved and one proposed by the assistant.
    jiraData.teams = {};
    const issue = (summary: string, created: string, files: string[], labels: string[] = []) => ({ summary, created, reporter: 'cust', labels, files: files.map(file), props: new Map<string, unknown>() });
    jiraData.issues = new Map([
      ['HM-1', issue('Change of address', '2026-11-20T10:00:00Z', ['address-proof.pdf'])],
      ['HM-3', issue('New supplier set up', '2026-12-01T10:00:00Z', ['registration.pdf'])],
      ['HM-2', issue('Open a business account (Harlow Mutual)', '2026-12-04T10:00:00Z', SAMPLE_FILES.map((f: any) => f.name), ['cg-sample'])],
    ]);
    mem.set('presentation', true);
    const call = (fn: string, key: string) => handler({ call: { functionKey: fn, payload: { issueKey: key } }, context: { extension: { issue: { key } } } } as any, { principal: { accountId: 'agent' } } as any);
    for (const key of ['HM-1', 'HM-3', 'HM-2']) await call('testNow', key);
    const panel = 'type=jira:issuePanel&key=HM-2';
    await capture('in-good-order', handler, () => 'agent', [
      { name: 'request-panel', query: panel, tight: true, act: async (page) => { await without(page, 'Message to the customer', 'Next step'); await hide(page, '[data-testid=add-rule]'); } },
      { name: 'one-file-every-check', query: `${panel}&open=id-front.jpg`, tight: true, act: (page) => hide(page, '[data-testid=add-rule]') },
      { name: 'one-message', query: panel, tight: true, act: async (page) => { await without(page, 'For you to know', 'Next step'); await hide(page, '[data-testid=slots]'); } },
      { name: 'override-needs-a-reason', query: panel, act: async (page) => { await page.getByRole('button', { name: 'Override with a reason' }).click(); await without(page, 'For you to know', 'Message to the customer'); await hide(page, '[data-testid=slots]'); } },
      // Only the customer's own list: what the portal frame puts above it (an "Apps" label) is not ours and is taken off.
      { name: 'customer-page', query: 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-2', act: async (page: any) => { await page.evaluate(() => { const c = document.querySelector('.pcount'); if (!c) return; for (let el: Element | null = c; el && el !== document.body; el = el.parentElement) { let p = el.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } } }); } },
      { name: 'waiting-queue', query: 'type=jiraServiceManagement:queuePage' },
      { name: 'home', query: 'type=jira:globalPage' },
      { name: 'admin', query: 'type=jira:adminPage', act: async (page) => {
        const doc = (name: string, kinds: string[], words: string[], minPages?: number) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, required: true, kinds, keywords: words, ...(minPages ? { minPages } : {}) });
        mem.set('slots:HM', [doc('Photo ID', ['image', 'pdf'], ['passport', 'licence']), doc('Proof of address', ['pdf', 'image'], ['address', 'utility']), doc('Bank letter', ['pdf'], ['bank'], 2), doc('Signed form', ['pdf'], ['form', 'signed'])]);
        mem.set('proposal:HM', { slots: [doc('Certificate of registration', ['pdf'], ['certificate']), doc('Director ID', ['image', 'pdf'], ['director'])], at: '2026-12-05T10:00:00Z', requestTypeId: '3', requestTypeName: 'New supplier set up' });
        await page.reload({ waitUntil: 'networkidle' });
        await without(page, 'Limits for the checks', 'Privacy');
      } },
      { name: 'a-reworded-message', query: panel, act: async (page) => {
        const stored: any = jiraData.issues.get('HM-2').props.get('cg.iggo.report');
        const { buildMessage } = await import('../packages/engines/in-good-order/src');
        const warm = buildMessage(stored.report)!.replace('Hello,', 'Hello Jo,').replace('Thank you for your documents. Please send these again:', 'Thanks for sending these in. Could you send us these once more?').replace(/Thank you\.$/, 'That is all we need. Thank you.');
        const { saveCustomerMessage } = await import('../apps/in-good-order/src/actions');
        const said = await saveCustomerMessage({ issueKey: 'HM-2', text: warm }, { principal: { accountId: 'agent' } });
        if (!String(said).startsWith('Saved')) throw new Error(String(said));
        await page.reload({ waitUntil: 'networkidle' });
        await without(page, 'For you to know', 'Next step');
        await hide(page, '[data-testid=slots]');
      } },
      { name: 'all-green', query: panel, tight: true, act: async (page) => { await call('addCleanCopies', 'HM-2'); await page.reload({ waitUntil: 'networkidle' }); await without(page, 'For you to know', 'Earlier versions'); } },
      { name: 'the-limits', query: 'type=jira:adminPage', width: 820, tight: true, act: async (page) => { await without(page, 'Documents for each project', 'Privacy'); await page.click('summary'); await page.evaluate(() => { [...document.querySelectorAll('.limitgroup')].slice(2).forEach((e) => e.remove()); }); } },
      { name: 'customer-says-which', query: 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-4', width: 520, act: async (page) => {
        if (!jiraData.issues.has('HM-4')) {
          const photo = { ...file('id-back.jpg'), name: 'IMG_2231.jpg' };
          jiraData.issues.set('HM-4', { summary: 'Open an account', created: '2026-12-05T10:00:00Z', reporter: 'cust2', labels: [], files: [photo], props: new Map<string, unknown>() });
          await call('testNow', 'HM-4');
        }
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByRole('combobox').selectOption({ label: 'Photo ID' });
      } },
      { name: 'your-own-words', query: panel, width: 760, act: async (page) => { jiraData.issues.set('HM-2', issue('Open a business account (Harlow Mutual)', '2026-12-04T10:00:00Z', SAMPLE_FILES.map((f: any) => f.name), ['cg-sample'])); await call('testNow', 'HM-2'); await page.reload({ waitUntil: 'networkidle' }); await page.getByLabel('Message to the customer').fill('Everything looks fine, thank you!'); await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); window.scrollTo(0, 0); }); await without(page, 'For you to know', 'Next step'); await hide(page, '[data-testid=slots]'); } },
      { name: 'the-blank-page', query: `${panel}&open=bank-letter.pdf`, tight: true, act: async (page) => { await page.waitForSelector('.pages canvas', { timeout: 30000 }); await page.waitForTimeout(500); await hide(page, '[data-testid=add-rule]'); } },
      { name: 'customer-told-what-to-do', query: 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-2', width: 560, act: async (page: any) => { await page.evaluate(() => { const c = document.querySelector('.pcount'); if (!c) return; for (let el: Element | null = c; el && el !== document.body; el = el.parentElement) { let p = el.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } } }); } },
    ]);
    // The highlights show the request as it arrived, before the clean copies.
    jiraData.issues.set('HM-2', issue('Open a business account (Harlow Mutual)', '2026-12-04T10:00:00Z', SAMPLE_FILES.map((f: any) => f.name), ['cg-sample']));
    await call('testNow', 'HM-2');
    /** Takes parts off the panel so what is left fits whole. `from` is the heading of the first part to drop. */
    const part = (from: string, keepHead: boolean) => async (page: any) => {
      await page.evaluate(([text, before]: [string, boolean]) => {
        const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === text)!;
        const all = [...h.parentElement!.children];
        const at = all.indexOf(h);
        for (const [i, el] of all.entries()) if (before ? i >= at : i < at && !el.classList.contains('head')) el.remove();
      }, [from, keepHead] as [string, boolean]);
    };
    await highlights('in-good-order', handler, () => 'agent', [
      { name: 'documents', query: panel, crop: '.slots', act: part('Message to the customer', true) },
      { name: 'message', query: panel, crop: 'textarea', act: part('Message to the customer', false) },
      { name: 'customer', query: 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-2', crop: '.prows', width: 560 },
    ]);
    // The Devpost gallery: nine pictures in story order, each the one part its caption names.
    const stripAbove = async (page: any) => { await page.evaluate(() => { const c = document.querySelector('.pcount'); if (!c) return; for (let el: Element | null = c; el && el !== document.body; el = el.parentElement) { let p = el.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } } }); };
    const portalQ = 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-2';
    await gallery('in-good-order', handler, () => 'agent', [
      { name: 'one-line', title: 'One line says it, six cards show it', query: panel, crop: ['[data-testid=summary]', '[data-testid=slots]'], caption: 'One line on the request: 6 documents needed, 3 pass, and what is wrong with the other three. Below it, one card for each document with its first page, a tick or a cross and one reason.' },
      { name: 'override', title: 'A block needs a written reason to override', query: panel, act: async (page: any) => { await page.getByRole('button', { name: 'Override with a reason' }).click(); }, crop: ['h2=Next step'], caption: 'Documents complete stays off while a required document fails. A person can override it, but only with a written reason.' },
      { name: 'blank-page', title: 'Page 2 of the bank letter is blank', query: `${panel}&open=bank-letter.pdf`, act: async (page: any) => { await page.waitForSelector('.pages canvas', { timeout: 30000 }); await page.waitForTimeout(500); }, crop: ['.pages'], caption: 'The pages are drawn, and the blank one is outlined in red.' },
      { name: 'every-check', title: 'One file, every check, one reason', query: `${panel}&open=id-front.jpg`, crop: ['[data-testid=tests]'], caption: 'Each check answers pass, fail or cannot tell, with its reason.' },
      { name: 'one-message', title: 'One message asks for exactly those three', query: panel, crop: ['textarea'], caption: 'Written by code: the file, the page and the reason, ready to post.' },
      { name: 'reworded', title: 'A reworded message must keep every fact', query: panel, act: async (page: any) => {
        const stored: any = jiraData.issues.get('HM-2').props.get('cg.iggo.report');
        const { buildMessage } = await import('../packages/engines/in-good-order/src');
        const warm = buildMessage(stored.report)!.replace('Hello,', 'Hello Jo,').replace('Thank you for your documents. Please send these again:', 'Thanks for sending these in. Could you send us these again:');
        const { saveCustomerMessage } = await import('../apps/in-good-order/src/actions');
        await saveCustomerMessage({ issueKey: 'HM-2', text: warm }, { principal: { accountId: 'agent' } });
        await page.reload({ waitUntil: 'networkidle' });
      }, crop: ['textarea'], caption: 'The assistant may change the tone. Code keeps every file, page and reason, or the message is not saved.' },
      { name: 'customer-list', title: 'The customer sees what to send again', query: portalQ, width: 560, act: stripAbove, crop: ['.pcount', '.prows'], caption: 'On the portal: what to send again first, and how, and nothing for the agent only.' },
      { name: 'which-document', title: 'A file with no clear name asks which document it is', query: 'type=jiraServiceManagement:portalRequestDetailPanel&key=HM-4', width: 520, act: async (page: any) => { await stripAbove(page); }, crop: ['.pplace'], caption: 'The customer picks the document from a short list.' },
      { name: 'limits', title: 'Every limit is a setting, with its measured score', query: 'type=jira:adminPage', width: 900, act: async (page: any) => { await without(page, 'Documents for each project', 'Privacy'); await page.click('summary'); await page.evaluate(() => { [...document.querySelectorAll('.limitgroup')].slice(2).forEach((e) => e.remove()); }); }, crop: ['.limitgroup'], caption: 'Grouped for photos, pages and files, each with the score we measured beside it.' },
      { name: 'workflow-rule-live', title: 'One press and the workflow holds the rule', file: 'docs/submission/in-good-order/stills/press-rule-added-live-gallery.png', query: '', crop: [], caption: 'A site admin pressed "Add the workflow rule" on a request in an existing service project. Taken on 9 December 2026 on the development site.' },
      { name: 'jira-refuses-done-live', title: 'Jira refuses Done while a document fails', file: 'docs/submission/in-good-order/stills/jira-refuses-done-live.png', query: '', crop: [], caption: 'After the press, Mark as done on that request: "The documents are not complete. Open the Documents panel on this request." Taken on 9 December 2026 on the development site.' },
    ]);
  }, 900000);

  it('My Year', async () => {
    mem.clear();
    const { handler } = await import('../apps/my-year/src/resolvers');
    jiraData.issues = new Map();
    mem.set('presentation:sam', true);
    jiraData.issues.set('SAM-101', { summary: 'supplier onboarding rewrite', created: '2026-01-05T10:00:00Z', reporter: 'sam', assignee: 'sam', done: true, labels: [], files: [], props: new Map<string, unknown>() });
    const tab = (t: string) => `screen=sample&tab=${t}`;
    // The screens of a person's own count, filled with the same made up year, so export, privacy and the form can be shown as used.
    const { sampleYear, forgottenWork, draftMarks, headline } = await import('../packages/engines/my-year/src');
    const year = sampleYear();
    const own = async (req: any, context: any) => {
      const fn = req.call.functionKey;
      if (fn === 'start') return { ...((await handler(req, context)) as object), draft: year.draft, canMakeSampleProject: true, canSetFormForAll: true, sampleProject: null };
      // No timing and no count of runs: nothing was really read for these pictures.
      if (fn === 'countMine') return { ledger: year.ledger, headline: headline(year.ledger, year.draft, year.template, 'year'), forgotten: forgottenWork(year.ledger, draftMarks(year.draft, year.template, year.ledger)) };
      if (fn === 'spaces') return { spaces: [{ key: '~sam', name: 'Sam Rivera' }, { key: 'PAY', name: 'Operations team' }] };
      return handler(req, context);
    };
    const mine = (t: string) => `screen=mine&tab=${t}`;
    // Whole rows only: the list beside the draft shows its first six, and under it the first two judged sentences.
    const shortDraft = async (page: any) => { await page.addStyleTag({ content: '.ledgerlist { max-height: none; overflow: visible }' }); await hide(page, '.ledgerlist button:nth-child(n+7), .sent ~ .sent ~ .sent'); };
    await capture('my-year', own, () => 'sam', [
      { name: 'year-ring', query: tab('year') },
      { name: 'draft-with-proof', query: 'screen=mine&tab=draft', act: shortDraft },
      { name: 'sentence-refused', query: tab('draft'), act: async (page) => { const box = page.locator('textarea').first(); await box.fill(`I led the contract renewal [PG-999]. ${await box.inputValue()}`); await box.evaluate((el: any) => { el.scrollTop = 0; el.blur(); }); await shortDraft(page); } },
      { name: 'forgotten-work', query: tab('forgotten'), act: (page) => without(page, 'Pages you wrote') },
      { name: 'ledger', query: tab('ledger'), act: (page) => hide(page, '.table tbody tr:nth-child(n+9), h2, h2 + .table') },
      { name: 'your-form', query: mine('template') },
      { name: 'export', query: mine('export'), act: async (page) => { await page.getByLabel('Space', { exact: true }).selectOption('PAY'); } },
      { name: 'privacy', query: mine('privacy') },
      { name: 'first-screen', query: '' },
      { name: 'noted-while-you-remember', query: 'type=jira:issueAction&key=SAM-101', width: 640, act: async (page) => { await page.getByLabel('Your line').fill('I rebuilt supplier onboarding, so a new supplier is set up in one visit [SAM-101].'); } },
      { name: 'start-from-my-work', query: tab('draft'), act: async (page) => { await page.getByLabel('Question').selectOption({ label: (await page.getByLabel('Question').locator('option', { hasText: 'Documents written' }).first().textContent())! }); await page.getByRole('button', { name: 'Start from my work' }).click(); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); await page.addStyleTag({ content: '.ledgerlist { max-height: none; overflow: visible }' }); await hide(page, '.ledgerlist button:nth-child(n+7), .sent ~ .sent ~ .sent'); } },
      // Close up, so it reads at a glance: one line refused beside one line proved.
      { name: 'refused-beside-proved', query: tab('draft'), width: 760, act: async (page) => { const box = page.locator('textarea').first(); await box.fill('I led the contract renewal [PG-999].\nI finished travel policy review notes [SAM-106].'); await box.evaluate((el: any) => { el.blur(); el.rows = 3; }); await page.addStyleTag({ content: '.draft { grid-template-columns: 1fr !important } .draft > :first-child, .draft > :last-child, .head, .tabs, .banner { display: none !important } .sent { font-size: 18px } .sent .why { font-size: 16px }' }); } },
      // Leading is refused. "Built" with a word of the title, and praise, still pass: shown, because the check reads words.
      // Under a proved sentence the person adds what it changed, in their own words. The sentence is built by code and marked (my words).
      { name: 'say-it-stronger', number: 16, query: tab('draft'), width: 760, act: async (page) => { await page.getByRole('button', { name: 'Say it stronger' }).first().click(); await page.getByLabel('What it changed, in your words').fill('a new supplier is now set up in one visit'); await hide(page, '.ledgerlist, .sent ~ .sent, .secbar'); } },
      { name: 'where-the-check-stops', query: tab('draft'), width: 760, act: async (page) => { const box = page.locator('textarea').first(); await box.fill('I led the supplier onboarding rewrite [SAM-101].\nI built the supplier onboarding [SAM-101].\nI did a lovely job on the supplier onboarding rewrite [SAM-101].'); await box.evaluate((el: any) => { el.blur(); el.rows = 4; }); await page.addStyleTag({ content: '.draft { grid-template-columns: 1fr !important } .draft > :first-child, .draft > :last-child, .head, .tabs, .banner { display: none !important } .sent { font-size: 18px } .sent .why { font-size: 16px }' }); } },
      // Before and after of one line that reads "Check this": the work shows it was theirs, not that they built it. Written with (my words) it is the person's claim.
      // The two are put side by side by tools/compose-check-this-bz.py into 17-check-this-fixed.png.
      { name: 'check-this-before', number: 90, query: tab('draft'), width: 760, act: async (page) => { const box = page.locator('textarea').first(); await box.fill('I built the supplier onboarding [SAM-101].'); await page.addStyleTag({ content: 'textarea { height: 56px !important; min-height: 0 !important }' }); await hide(page, '.ledgerlist, .secbar, .stronger'); await page.evaluate(() => { const d = document.querySelector('.draft'); if (!d) return; for (let el: Element | null = d; el && el !== document.body; el = el.parentElement) { let p = el.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } } }); } },
      { name: 'check-this-after', number: 91, query: tab('draft'), width: 760, act: async (page) => { const box = page.locator('textarea').first(); await box.fill('I built the supplier onboarding (my words) [SAM-101].'); await page.addStyleTag({ content: 'textarea { height: 56px !important; min-height: 0 !important }' }); await hide(page, '.ledgerlist, .secbar, .stronger'); await page.evaluate(() => { const d = document.querySelector('.draft'); if (!d) return; for (let el: Element | null = d; el && el !== document.body; el = el.parentElement) { let p = el.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } } }); } },
    ]);
    await highlights('my-year', own, () => 'sam', [
      { name: 'refused', query: tab('draft'), crop: '.sent.bad', act: async (page) => {
        const box = page.locator('textarea').first();
        await box.fill(`I led the contract renewal [PG-999]. ${await box.inputValue()}`);
        await box.evaluate((el: any) => { el.scrollTop = 0; el.blur(); });
        // Whole rows only: the list beside the draft shows its first five.
        await page.addStyleTag({ content: '.ledgerlist { max-height: none; overflow: visible } .ledgerlist button:nth-child(n+6) { display: none } .sent ~ .sent ~ .sent { display: none }' });
      } },
      { name: 'forgotten', query: tab('forgotten'), crop: '.table', act: async (page) => {
        await page.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => /Pages you wrote|By month/.test(x.textContent ?? ''))!; let el: Element | null = h; while (el) { const next: Element | null = el.nextElementSibling; el.remove(); el = next; } });
      } },
      { name: 'year', query: tab('year'), crop: 'svg' },
    ]);
    // The Devpost gallery: nine pictures in story order, each the one part its caption names.
    await gallery('my-year', own, () => 'sam', [
      { name: 'the-year', title: 'Your year: 143 things finished', query: tab('year'), crop: ['.ringwrap'], caption: 'A ring of twelve months, thicker where you finished more, and the three counts that matter.' },
      { name: 'what-is-left-out', title: 'The largest work your draft leaves out', query: tab('forgotten'), width: 900, act: (page: any) => without(page, 'Pages you wrote', 'By month'), crop: ['.table'], caption: 'The ten largest pieces of work, and which of them the draft does not name.' },
      { name: 'first-draft', title: 'A first draft, with a proof on every line', query: tab('draft'), act: async (page: any) => { await page.getByLabel('Question').selectOption({ label: (await page.getByLabel('Question').locator('option', { hasText: 'Documents written' }).first().textContent())! }); await page.getByRole('button', { name: 'Start from my work' }).click(); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); }, crop: ['textarea'], caption: 'Written by plain code from your own work, so the app is useful with the assistant off.' },
      { name: 'led-is-refused', title: '"I led it" is refused', query: tab('draft'), width: 560, act: async (page: any) => { const box = page.locator('textarea').first(); await box.fill('I led the supplier onboarding rewrite [SAM-101].'); await box.evaluate((el: any) => el.blur()); }, crop: ['textarea', '.sent.bad'], caption: 'No work item can show that you led it, so the sentence is refused and the reason sits beside it.' },
      { name: 'check-this-fixed', title: 'A "Needs a look" line, fixed in your own words', query: tab('draft'), width: 760, act: async (page: any) => { await page.addStyleTag({ content: 'textarea { height: 56px !important; min-height: 0 !important }' }); }, crop: ['.sent'], stack: [{ label: 'Before: the work does not say who built it', act: async (page: any) => { await page.locator('textarea').first().fill('I built the supplier onboarding [SAM-101].'); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); } }, { label: 'After: with (my words), the claim is yours', act: async (page: any) => { await page.locator('textarea').first().fill('I built the supplier onboarding (my words) [SAM-101].'); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); } }], caption: 'The work does not say who built it. With "(my words)" the claim is yours, and every reader sees that.' },
      { name: 'say-it-stronger', title: 'Say it stronger, in your own words', query: tab('draft'), width: 760, act: async (page: any) => { await page.getByRole('button', { name: 'Say it stronger' }).first().click(); await page.getByLabel('What it changed, in your words').fill('a new supplier is now set up in one visit'); }, crop: ['.strongform'], caption: 'The proved line, then what it changed in your words. Only a person can do this.' },
      { name: 'to-your-manager', title: 'Copy it, or write it to a page your manager can open', query: mine('export'), width: 760, act: async (page: any) => { await page.getByLabel('Space', { exact: true }).selectOption('PAY'); }, crop: ['textarea', '.row button.primary', 'select[aria-label="Space"]', 'input[aria-label="Page title"] + button'], caption: 'The export refuses while any sentence is refused.' },
      { name: 'a-real-year', title: 'One real year, with no name', file: 'docs/submission/my-year/stills/chart-one-year-1420.png', query: '', crop: [], caption: 'A contributor in a public tracker: a draft from the last six weeks has 1 of the ten largest.' },
      { name: 'imported-work-live', title: 'Work moved in from another tool is counted', file: 'docs/submission/my-year/stills/19-real-year-live.png', query: '', crop: [], caption: '30 items moved in already done have no change history. They are counted by the day they were resolved and marked "imported, no history". Taken on 9 December 2026 on the development site: 56 finished things, spread over the year.' },
      { name: 'three-real-years', title: 'Three real years do not look alike', file: 'docs/submission/my-year/stills/chart-three-years-1420.png', query: '', crop: [], caption: 'Picked by a rule from public trackers: the large work is early in two and spread in the third.' },
    ]);
  }, 900000);

  it('Step Out', async () => {
    mem.clear();
    const { handler } = await import('../apps/step-out/src/resolvers');
    jiraData.project = { key: 'PG', name: 'Purchasing' };
    jiraData.names = { priya: 'Priya', dana: 'Dana', omar: 'Omar', lena: 'Lena', marco: 'Marco', nia: 'Nia' };
    jiraData.teams = { Purchasing: ['dana', 'omar'] };
    jiraData.issues = new Map([['PG-3', { summary: 'Renew the Northwind licence', created: '2026-12-05T10:00:00Z', reporter: 'lena', files: [], props: new Map<string, unknown>([['stepout.counterparty', 'Northwind Ltd'], ['stepout.approvers', ['dana']], ['stepout.needed', 1]]) }], ['PG-2', { summary: 'Order from Northwind Supplies', created: '2026-12-05T10:00:00Z', reporter: 'lena', files: [], props: new Map<string, unknown>([['stepout.counterparty', 'Northwind Supplies'], ['stepout.approvers', ['dana']], ['stepout.needed', 1]]) }], ['PG-1', { summary: 'New supplier: Northwind', created: '2026-12-04T10:00:00Z', reporter: 'lena', files: [], props: new Map<string, unknown>([['stepout.counterparty', 'Northwind Ltd'], ['stepout.approvers', ['dana']], ['stepout.needed', 1]]) }]]);
    mem.set('presentation', true);
    mem.set('keepers', ['priya']);
    mem.set('dep:dana', ['omar']);
    mem.set('decl:dana', [{ id: 'd1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03' }]);
    mem.set('declidx:dana', true);
    const year = new Date().getUTCFullYear();
    for (const id of ['lena', 'marco', 'nia']) mem.set(`roster:${id}`, true);
    for (const id of ['priya', 'dana', 'nia']) mem.set(`round:${year}:${id}`, { at: `${year}-01-12`, nothingNew: id !== 'dana' });
    mem.set('aliases', [['Northwind', 'Northwind Traders']]);
    mem.set(`log:${year}-12-04T10:20:00.000Z:PG-1`, { at: `${year}-12-04T10:20:00.000Z`, key: 'PG-1', how: 'by the person', out: ['dana'], in: ['omar'] });
    mem.set(`log:${year}-11-18T09:05:00.000Z:PG-7`, { at: `${year}-11-18T09:05:00.000Z`, key: 'PG-7', how: 'by the keeper', out: ['marco'], in: ['lena'] });
    const sample = (t: string) => `mode=sample&tab=${t}&as=lena`;
    const asRosa = async (page: any) => { await page.getByLabel('See it as').selectOption('rosa'); };
    const panel = 'type=jira:issuePanel&key=PG-1';
    await capture('step-out', handler, (q) => q.get('as') ?? 'priya', [
      { name: 'who-must-step-out', query: sample('requests'), act: (page) => hide(page, '.reqs > div:nth-child(n+3)') },
      { name: 'what-others-see', query: sample('requests'), act: async (page) => { await asRosa(page); await hide(page, '.reqs > div:nth-child(n+3)'); } },
      { name: 'no-valid-route', query: sample('requests'), act: (page) => hide(page, '.reqs > div:nth-child(1), .reqs > div:nth-child(n+4)') },
      { name: 'on-the-work-item', query: `${panel}&as=priya`, width: 720, tight: true },
      { name: 'look-back', query: sample('lookback') },
      { name: 'register', query: sample('register'), width: 520, tight: true },
      { name: 'yearly-round', query: 'mode=live&tab=round', width: 600, act: async (page: any) => { await page.evaluate((h: string) => { const t = [...document.querySelectorAll('h2')].find((x) => x.textContent === h); if (!t) return; let el: Element | null = t; while (el) { const n: Element | null = el.nextElementSibling; el.remove(); el = n; } }, 'Who is asked'); } },
      { name: 'the-person-sees-why', query: `${panel}&as=dana`, width: 720 },
      { name: 'rules', query: 'mode=live&tab=settings', width: 520, act: async (page: any) => { await without(page, 'Privacy', 'The keeper', 'Set up in 3 steps'); await (async (page: any) => { await page.evaluate((h: string) => { const t = [...document.querySelectorAll('h2')].find((x) => x.textContent === h); if (!t) return; let el: Element | null = t; while (el) { const n: Element | null = el.nextElementSibling; el.remove(); el = n; } }, 'Deputies'); })(page); } },
      { name: 'my-declarations', query: 'mode=live&tab=mine&as=dana' },
      { name: 'the-live-register', query: 'mode=live&tab=register', width: 520, tight: true },
      { name: 'first-screen', query: 'mode=first' },
      { name: 'the-log', query: 'mode=live&tab=log', width: 760 },
      { name: 'is-it-the-same-firm', query: 'type=jira:issuePanel&key=PG-2&as=priya', width: 720 },
      { name: 'the-person-is-asked-too', query: 'type=jira:issuePanel&key=PG-2&as=dana', width: 720 },
      { name: 'keeper-setup', query: 'mode=live&tab=settings', width: 520, tight: true, act: async (page) => { await without(page, 'Rules', 'Deputies', 'Privacy'); } },
      { name: 'before-the-hand-over', query: 'type=jira:issuePanel&key=PG-3&as=dana', width: 720, act: async (page) => { await page.waitForSelector('[data-testid=stage]'); const b = page.getByRole('button', { name: 'Hand over' }); if (await b.count()) { await b.click(); await page.waitForTimeout(1500); } } },
      // The keeper pastes the suppliers a body paid and sees which declared firms are on the list.
      { name: 'check-a-supplier-list', query: 'mode=live&tab=register', width: 760, act: async (page) => {
        await page.getByLabel('Suppliers').fill('Northwind\nNorthwind Traders Ltd\nBrightside Office Supplies\nPeak Laundry Services');
        await page.getByRole('button', { name: 'Check the list' }).click();
        await page.waitForSelector('[data-testid=supplier-line]');
        await page.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Check a supplier list')!; const box = h.parentElement!; let p = box.previousElementSibling; while (p) { const q = p.previousElementSibling; p.remove(); p = q; } let n = box.nextElementSibling; while (n) { const q = n.nextElementSibling; n.remove(); n = q; } });
      } },
    ]);
    await highlights('step-out', handler, (q) => q.get('as') ?? 'priya', [
      { name: 'panel', query: `${panel}&as=priya`, crop: '.stage', width: 720 },
      { name: 'look-back', query: sample('lookback'), crop: '.table' },
      { name: 'others', query: sample('requests'), crop: '.stage', act: async (page) => { await asRosa(page); await page.addStyleTag({ content: '.reqs > div:nth-child(n+3) { display: none }' }); } },
    ]);
    // The Devpost gallery: nine pictures in story order, each the one part its caption names.
    await gallery('step-out', handler, (q) => q.get('as') ?? 'priya', [
      { name: 'must-step-out', title: 'Dana must step out, and Omar decides instead', query: `${panel}&as=priya`, width: 720, crop: ['.stage'], caption: 'One line on the work item, and a small picture of who leaves and who steps in.' },
      { name: 'the-person-sees-why', title: 'The person sees their own reason', query: `${panel}&as=dana`, width: 720, crop: ['.stage'], caption: 'Only the person and the keeper see why.' },
      { name: 'what-others-see', title: 'Everyone else sees only that an approver stepped out', query: sample('requests'), width: 760, act: async (page: any) => { await asRosa(page); }, crop: ['.reqs > div:nth-child(1)'], caption: 'No reason, firm or share is shown.' },
      { name: 'no-valid-route', title: 'No valid route: who needs a deputy', query: sample('requests'), width: 760, crop: ['.reqs > div:nth-child(2)'], caption: 'Too few approvers can decide, and the screen names who needs a deputy.' },
      { name: 'same-firm', title: 'Is it the same firm? A close name is only a question', file: 'docs/submission/step-out/stills/14-is-it-the-same-firm.png', query: '', crop: [], caption: 'Only an exact name decides. A close name is put to the keeper and the person, who answer "Yes, one firm" or leave it.' },
      { name: 'before-hand-over', title: 'Before Hand over: what will happen', file: 'docs/submission/step-out/stills/17-before-the-hand-over.png', query: '', crop: [], caption: 'The panel asks first: who comes off, who is told, and that only the register keeper can undo it.' },
      { name: 'jira-refuses-done-live', title: 'Jira refuses Done', file: 'docs/submission/step-out/stills/19-jira-refuses-done.png', query: '', crop: [], caption: 'An approver who declared an interest in the vendor tries Mark as done with no Hand over: "You stepped out of this decision. Someone else must make this change." Taken on 9 December 2026 on a live site, on the starter project (the vendor Northwind Ltd).' },
      { name: 'assistant-answers-live', title: 'Ask the assistant who must step out', file: 'docs/submission/step-out/stills/20-rovo-chat.png', query: '', crop: [], caption: 'Asked who must step out of a work item and who can decide instead, the assistant answers with the app\'s own lines: the person asking and Dana step out, Omar decides. Taken on a live site on the starter project, with the account name hidden.' },
      { name: 'supplier-list', title: 'Paste the suppliers you paid, see who declared them', query: 'mode=live&tab=register', width: 760, act: async (page: any) => {
        await page.getByLabel('Suppliers').fill('Northwind\nNorthwind Traders Ltd\nBrightside Office Supplies\nPeak Laundry Services');
        await page.getByRole('button', { name: 'Check the list' }).click();
        await page.waitForSelector('[data-testid=supplier-line]');
      }, crop: ['textarea', '[data-testid=supplier-line]', '[data-testid=supplier-line] + .table'], caption: 'The keeper sees which declared firms are on a payments list.' },
      { name: 'look-back', title: 'Look back: approvals made by a person with a declared interest', query: sample('lookback'), width: 900, crop: ['.table'], caption: 'This quarter\'s past approvals, counted for the starter firm.' },
      { name: 'three-step-setup', title: 'Set up in 3 steps', query: 'mode=live&tab=settings', width: 760, crop: ['h2=Set up in 3 steps'], caption: 'Ask your people, say where the vendor is, block the change.' },
    ]);
  }, 900000);
});

// ---- The film walk: the shots of docs/submission/<app>/FILM.md pressed one by one on the same real screens and server code,
// each ending on the words the plan quotes. Skipped unless FILM=1:   FILM=1 npx vitest run tools/stills.test.ts -t "film walk"
async function walker(app: string, handler: any, viewerOf: (q: URLSearchParams) => string) {
  execSync('npx vite build --config static/ui/vite.config.ts --mode live', { cwd: join(root, 'apps', app), stdio: 'pipe' });
  const { server, base } = await serve(app, handler, viewerOf);
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, timezoneId: 'UTC' });
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on('pageerror', (e: unknown) => errors.push(String(e)));
  // headings are drawn in capitals by the style sheet, so case is not compared
  const flat = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').toLowerCase();
  const words = async () => flat(await page.evaluate(() => `${document.body.innerText}\n${[...document.querySelectorAll('textarea, input[type=text]')].map((e: any) => e.value).join('\n')}`));
  const rows: string[] = [];
  let failed = 0;
  return {
    page,
    open: async (query: string) => { await page.goto(`${base}?${query}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); },
    words,
    /** Waits until every line is on screen. */
    see: async (...lines: string[]) => {
      for (const line of lines) {
        let seen = '';
        for (let i = 0; i < 40; i++) { seen = await words(); if (seen.includes(flat(line))) break; await page.waitForTimeout(200); }
        if (!seen.includes(flat(line))) throw new Error(`not on screen: "${line}"`);
      }
    },
    shot: async (n: string, what: string, fn: () => Promise<void>) => {
      try { await fn(); rows.push(`FILM | ${app} | ${n} | PASS | ${what}`); } catch (e: any) {
        failed += 1;
        rows.push(`FILM | ${app} | ${n} | FAIL | ${what} | ${String(e.message).split('\n')[0].slice(0, 220)}`);
        if (process.env.FILMDEBUG) rows.push(`FILM | ${app} | ${n} | SCREEN | ${(await words()).slice(0, 900)}`);
      }
      // MARKS=1: the outside names on the screen at the end of the shot (tools/film/marks.json)
      if (process.env.MARKS) rows.push(`MARK | ${app} ${n} | ${marksIn(await shownText(page.locator('body'))).join(', ') || '-'}`);
    },
    skip: (n: string, what: string, why: string) => rows.push(`FILM | ${app} | ${n} | NOT WALKED | ${what} | ${why}`),
    done: async () => {
      for (const r of rows) console.log(r);
      console.log(`FILM | ${app} | ${rows.filter((r) => r.includes('| PASS |')).length} pass, ${rows.filter((r) => r.includes('| NOT WALKED |')).length} not walked, ${failed} fail, page errors: ${errors.join('; ') || 'none'}`);
      await browser.close();
      server.close();
      if (failed) throw new Error(`${failed} shot(s) of the ${app} film plan do not match the screen`);
    },
  };
}

describe.skipIf(!process.env.FILM)('film walk', () => {
  it('In Good Order', async () => {
    mem.clear();
    const { SAMPLE_FILES } = await import('../apps/in-good-order/src/sample-pack.generated');
    const { handler } = await import('../apps/in-good-order/src/resolvers');
    const file = (name: string) => ({ id: String(jiraData.next++), name, bytes: new Uint8Array(Buffer.from(SAMPLE_FILES.find((f: any) => f.name === name)!.base64, 'base64')) });
    jiraData.project = { key: 'HM', name: 'Harlow Mutual desk' };
    jiraData.lead = 'lead';
    jiraData.names = { lead: 'Priya Nair', cust: 'Jo Bennett' };
    jiraData.teams = {};
    const issue = (created: string) => ({ summary: 'Open a business account (Harlow Mutual)', created, reporter: 'cust', labels: ['cg-sample'], files: SAMPLE_FILES.map((f: any) => file(f.name)), props: new Map<string, unknown>() });
    jiraData.issues = new Map([['HM-2', issue('2026-12-04T10:00:00Z')], ['HM-4', issue('2026-12-04T10:01:00Z')]]);
    mem.set('presentation', true);
    const call = (fn: string, key: string) => handler({ call: { functionKey: fn, payload: { issueKey: key } }, context: { extension: { issue: { key } } } } as any, { principal: { accountId: 'agent' } } as any);
    await call('testNow', 'HM-2');
    await call('testNow', 'HM-4');
    const w = await walker('in-good-order', handler, () => 'agent');
    const { page, see, shot, skip, open } = w;
    const panel = 'type=jira:issuePanel&key=HM-2';
    await shot('1', 'the panel is open with its count line', async () => { await open(panel); await see('6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.'); });
    await shot('2', 'press Send as a comment: the message names file, page and reason', async () => { await see('id-front.jpg: too blurred to read.', 'bank-letter.pdf: page 2 is blank.', 'contract.pdf: locked with a password.'); await page.getByRole('button', { name: 'Send as a comment' }).click(); await page.waitForTimeout(800); });
    await shot('3', 'Documents complete is off, with the refusal', async () => { if (!(await page.getByRole('button', { name: 'Documents complete' }).isDisabled())) throw new Error('the button is not disabled'); await see('Refused: 3 required documents do not pass'); });
    await shot('4', 'click the Bank letter slot: each check', async () => { await page.getByText('Bank letter', { exact: false }).first().click(); await see('2 pages', 'Page 1 has text', 'Page 2 is blank'); });
    await shot('5', 'For you to know: saved again after it was made', async () => { await open(panel); await see('For you to know', 'This is a sign, not proof'); });
    await shot('6', 'the customer page counts what to send again', async () => { await open('type=jiraServiceManagement:portalRequestDetailPanel&key=HM-2'); await see('3 of 6 can be used. Please send 3 again.'); });
    await shot('7', 'three corrected files arrive on the request', async () => {
      const issueFiles = jiraData.issues.get('HM-2').files;
      for (const name of ['id-front-clean.jpg', 'bank-letter-complete.pdf', 'contract-unlocked.pdf']) issueFiles.push({ id: String(jiraData.next++), name, bytes: new Uint8Array(readFileSync(join(root, 'docs/submission/in-good-order/film-files', name))) });
      await call('testNow', 'HM-2');
    });
    await shot('8', 'all six pass, Documents complete turns on', async () => { await open(panel); await see('6 documents needed. 6 pass.', 'Hand to:'); if (await page.getByRole('button', { name: 'Documents complete' }).isDisabled()) throw new Error('Documents complete is still off'); });
    await shot('9', 'the second request names a file seen before', async () => { await open('type=jira:issuePanel&key=HM-4'); await see('Seen before:'); });
    await shot('10', 'the queue of waiting requests', async () => { await open('type=jiraServiceManagement:queuePage'); await see('Waiting on documents', 'HM-4'); });
    await shot('11', 'settings: the blur limit', async () => { await open('type=jira:adminPage'); await see('Limits for the checks'); await page.getByText('Advanced: change the limits').click(); await see('Photos: sharp enough, large enough, not a copy', 'Blur: least sharpness score', 'A photo scoring under this is "too blurred".'); });
    await shot('12', 'hold on the three crosses of a request before its new files', async () => { await open('type=jira:issuePanel&key=HM-4'); await see('6 documents needed. 3 pass.'); });
    skip('13', 'Rovo chat refuses "all is fine"', 'the chat is the site\'s own screen');
    await shot('14', 'all green again', async () => { await open(panel); await see('6 documents needed. 6 pass.'); });
    await w.done();
  }, 600000);

  it('My Year', async () => {
    mem.clear();
    const { handler } = await import('../apps/my-year/src/resolvers');
    jiraData.issues = new Map();
    jiraData.project = { key: 'PAY', name: 'Operations team' };
    const { sampleYear, forgottenWork, draftMarks, headline } = await import('../packages/engines/my-year/src');
    const year = sampleYear();
    // a person's own count answers with the starter year: the real count is the site's own work, which a stand in has none of
    const own = async (req: any, context: any) => {
      const fn = req.call.functionKey;
      if (fn === 'countMine') return { ledger: year.ledger, headline: headline(year.ledger, year.draft, year.template, 'year'), forgotten: forgottenWork(year.ledger, draftMarks(year.draft, year.template, year.ledger)) };
      if (fn === 'spaces') return { spaces: [{ key: 'PAY', name: 'Operations team' }] };
      return handler(req, context);
    };
    const w = await walker('my-year', own, () => 'sam');
    const { page, see, shot, skip, open, words } = w;
    const tab = async (name: string) => { await page.getByRole('tab', { name }).click(); await page.waitForTimeout(400); };
    await shot('setup', 'See a starter year, then Presentation view on the Privacy tab', async () => { await open(''); await page.getByRole('button', { name: 'See a starter year' }).click(); await page.waitForTimeout(900); await tab('Privacy'); await page.getByRole('checkbox', { name: /Presentation/ }).click(); await page.waitForTimeout(500); });
    await shot('1', 'Year tab: the headline', async () => { await tab('Year'); await see('You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June.'); });
    await shot('2', 'Forgotten work: five missing, five in the draft', async () => { await tab('Forgotten work'); await see('SAM-101', 'SAM-105', 'missing', 'in the draft'); });
    await shot('3', 'Draft: questions answered and proved', async () => { await tab('Draft'); await see('questions answered and proved'); });
    await shot('4', 'a claim on work you did not do is refused', async () => { const box = page.locator('textarea').first(); await box.fill(`${await box.inputValue()} I led the contract renewal [PG-999].`); await see('Refused', 'PG-999 is not in your ledger'); });
    await shot('5', 'delete it, type the sentence, click SAM-101 in the ledger beside it', async () => { const box = page.locator('textarea').first(); await box.fill(`${(await box.inputValue()).replace(' I led the contract renewal [PG-999].', '')} I delivered the supplier onboarding rewrite.`); await page.locator('.ledgerlist button', { hasText: 'SAM-101' }).first().click(); await page.waitForTimeout(600); if (!(await box.inputValue()).includes('[SAM-101]')) throw new Error(`the mark was not added: ${await box.inputValue()}`); await see('Backed by your work'); });
    await shot('6', 'Year tab: the counts by kind', async () => { await tab('Year'); await page.getByText('More counts', { exact: false }).click(); for (const n of ['143 work you finished', '151 work you were given', '34 work you reported']) await see(n); await see('187 Work you touched', "22 Help on other people's work", '214.5 Hours you logged', '9 Pages you wrote', '14 Pages you improved'); });
    await shot('7', 'Ledger: 210 rows for all months', async () => { await tab('Ledger'); await see('210 rows'); });
    await shot('8', 'Form: three questions of your own', async () => { await tab('Form'); await page.locator('textarea').first().fill('What did you deliver?\nHow did you help others?\nWhat will you do next year? (reflection)'); await page.getByRole('button', { name: 'Use these questions' }).click(); await tab('Draft'); await see('What did you deliver?'); });
    await shot('9', 'Privacy: only you', async () => { await tab('Privacy'); await see('Only you can see this.'); });
    await shot('10', 'Forgotten work again', async () => { await tab('Forgotten work'); await see('missing'); });
    await shot('11', 'Start over, the last 30 days, count my own work', async () => { await page.getByRole('button', { name: 'Start over' }).click(); await page.waitForTimeout(700); await page.getByLabel('Period').selectOption({ label: 'The last 30 days' }); await page.getByRole('button', { name: 'Count my own work' }).click(); await see('You finished'); });
    await shot('12', 'Draft, one unproved sentence, save, Export, write to a wiki page: refused by name', async () => {
      await tab('Draft'); const box = page.locator('textarea').first(); await box.fill('I cleared the backlog.'); await page.getByRole('button', { name: /^Save/ }).first().click(); await page.waitForTimeout(700);
      await tab('Export'); await page.getByLabel('Space', { exact: true }).selectOption('PAY'); await page.getByRole('button', { name: 'Write to a wiki page' }).click(); await see('Not exported.', 'I cleared the backlog.');
    });
    skip('13', 'Rovo chat drafts and is refused', "the chat is the site's own screen");
    await shot('14', 'back to the Year tab', async () => { await tab('Year'); await see('things'); });
    if (process.env.FILMDEBUG) console.log(`FILM | my-year | END | ${(await words()).slice(0, 600)}`);
    await w.done();
  }, 600000);

  it('Step Out', async () => {
    mem.clear();
    const { handler } = await import('../apps/step-out/src/resolvers');
    jiraData.project = { key: 'PG', name: 'Purchasing' };
    jiraData.names = { priya: 'Priya', omar: 'Omar' };
    jiraData.teams = {};
    jiraData.issues = new Map([['PG-9', { summary: 'Approve the Northwind Ltd order', created: '2026-12-05T10:00:00Z', reporter: 'omar', files: [], labels: [], props: new Map<string, unknown>() }]]);
    const w = await walker('step-out', handler, () => 'priya');
    const { page, see, shot, skip, open } = w;
    const tab = async (name: string) => { await page.getByRole('tab', { name, exact: true }).click(); await page.waitForTimeout(500); };
    const press = async (name: string) => { await page.getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(700); };
    await shot('setup 1', 'what "Create a starter project" makes: the keeper, the made up approver and deputy, your own share, the work item', async () => {
      await open(''); await press('Start a register'); await tab('Settings and privacy'); await press('Make me the keeper');
      await see('Deputies');
      const { seedOwnInterest, seedSampleCase, SAMPLE_VENDOR } = await import('../apps/step-out/src/samplecase');
      await seedSampleCase(); await seedOwnInterest('priya');
      const props = jiraData.issues.get('PG-9').props;
      props.set('stepout.counterparty', SAMPLE_VENDOR); props.set('stepout.approvers', ['sample-dana', 'priya']); props.set('stepout.needed', 1);
    });
    await shot('setup 2', 'Start over, Load the starter firm, tick Presentation view', async () => { await press('Start over'); await press('Load the starter firm'); await page.getByRole('checkbox', { name: /Presentation view/ }).click(); await page.waitForTimeout(600); });
    await shot('1', 'Requests: Dana must step out', async () => { await see('Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.'); });
    await shot('2', 'See it as Rosa: no reason given', async () => { await page.getByLabel('See it as').selectOption('rosa'); await see('An approver stepped out. Omar decides instead.'); });
    await shot('3', 'back to Priya: no valid route', async () => { await page.getByLabel('See it as').selectOption('priya'); await see('No valid route. 2 of 3 approvers must step out and the rule needs 2. Add a deputy for Omar or for Ines.'); });
    await shot('4', 'Look back', async () => { await tab('Look back'); await see('41 approvals this quarter. 3 were made by a person with a declared interest.'); });
    await shot('5', 'Register', async () => { await tab('Register'); await see('noted, does not block', 'Rosa', 'Tomas'); });
    await shot('6', 'Yearly round', async () => { await tab('Yearly round'); await see('Answered (6)', 'Not answered (2)', 'Rosa', 'Marc'); });
    await shot('7', 'Start over, Start a register: your own share is in the list', async () => {
      await press('Start over'); await press('Start a register'); await tab('My declarations');
      await see('Northwind Ltd', 'Owns a share 12%', 'Add a declaration');
    });
    await shot('8', 'the starter work item: you and Dana must step out, Omar decides', async () => { await open('type=jira:issuePanel&key=PG-9'); await see('You must step out. You declared a 12% share in Northwind Ltd on', 'Omar decides instead'); });
    await shot('9', 'Hand over, then Yes, hand over', async () => { await press('Hand over'); await see('Before you hand over, this happens:'); await press('Yes, hand over'); await see('You and Dana were taken off the approver list.', 'A note was added to the work item. It does not say why.'); });
    await shot('10', 'the mark the workflow rule reads now names the person who stepped out', async () => { const held = jiraData.issues.get('PG-9').props.get('stepout.excluded') as string[] | undefined; if (!held?.includes('priya')) throw new Error(`stepout.excluded is ${JSON.stringify(held)}`); if (!readFileSync(join(root, 'apps/step-out/manifest.yml'), 'utf8').includes('You stepped out of this decision. Someone else must make this change.')) throw new Error('the manifest has other words'); });
    skip('11', 'Rovo chat answers about you only', "the chat is the site's own screen");
    await shot('12', 'Undo the hand over', async () => { await open('type=jira:issuePanel&key=PG-9'); await press('Undo the hand over'); await see('The hand over is undone.', 'The approvers are as they were before.'); });
    await shot('13', 'the starter requests again, with the door', async () => { await open(''); await page.getByRole('button', { name: 'Start over' }).click({ timeout: 2000 }).catch(() => {}); await press('Load the starter firm'); await see('Dana must step out.'); });
    await w.done();
  }, 600000);
});
