// Pictures of a range of cards from one picture-copy page (vite build --mode mock), headless. Used for stills 14, 17, 20 and 21.
// node apps/out-for-delivery/scripts/cards-still.mjs <out.png> <query> <first card> <last card> <width> <pixel ratio>
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const [out, q, first, last, W, DSF] = process.argv.slice(2);
const root = new URL('../static/ui/build-mock/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((req, res) => { const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html'); if (!existsSync(p)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[extname(p)] ?? 'application/octet-stream' }); res.end(readFileSync(p)); }).listen(0);
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: Number(W), height: 900 }, deviceScaleFactor: Number(DSF) });
await page.goto(`http://localhost:${server.address().port}/index.html${q ? `?${q}` : ''}`);
await page.waitForSelector('.card');
await page.waitForTimeout(400);
const boxes = await page.$$eval('.card', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; }));
const a = boxes[Number(first)], b = boxes[Number(last)];
// HEAD=1: start at the section heading just above the first card (the gadget's "Arrived earlier", "Still waiting")
const heads = process.env.HEAD === '1' ? await page.$$eval('.g-h', (els) => els.map((e) => e.getBoundingClientRect().y + scrollY)) : [];
const top = Math.max(...heads.filter((y) => y < a.y && a.y - y < 60), -Infinity); // only a heading right above the card
const y0 = Number.isFinite(top) ? top - 6 : a.y - 8;
const clip = { x: Math.max(0, a.x - 8), y: y0, width: a.w + 16, height: b.y + b.h - y0 + 8 };
await page.screenshot({ path: out, fullPage: true, clip });
console.log(out, boxes.length, 'cards');
await browser.close(); server.close();
