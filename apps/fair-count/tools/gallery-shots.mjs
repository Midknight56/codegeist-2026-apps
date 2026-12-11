// The Devpost gallery of Fair Count: 9 pictures, each one area of the real screen (built with `vite build --mode mock`), at device
// scale 2, under a short title on a 1500 x 1000 card. Usage: node apps/fair-count/tools/gallery-shots.mjs <out folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, sheet } from '../../../docs/reports/gallery-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? 'shots');
const g = await start({ root: path.join(here, '..', 'static', 'desk', 'build-mock'), out, viewport: { width: 760, height: 1000 }, bg: '#f7f3ec', ink: '#2b2620', band: '#0f766e', setup: () => { localStorage.setItem('fc.view', JSON.stringify({ presentation: true })); } });
const { page } = g;
const wide = async (n) => { await page.setViewportSize({ width: n, height: 1000 }); await page.waitForTimeout(250); };
const tab = async (name) => { const b = page.locator('nav button', { hasText: name }).first(); if (!(await b.count())) { await page.locator('nav button', { hasText: 'More' }).click(); await page.waitForTimeout(250); } await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
// the cell page is a drawer: set it in the page flow so its place is on the page
const flat = () => page.addStyleTag({ content: '.detail{position:absolute!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;width:720px!important;max-height:none!important;box-shadow:none!important}' });
await page.goto(g.url); await page.waitForTimeout(800);
await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
await tab('Two bars');
await g.grab('01-the-count-blames-one-the-share-another.png', 'The count blames 5.1. The share blames 5.2', [page.locator('.headline'), page.locator('.twobars')]);
await tab('Heat map');
await g.grab('02-one-cell-is-above-its-fair-share.png', 'One cell is above its fair share', [page.locator('p.legend'), page.locator('table.heat')]);
await page.locator('td', { hasText: '4.1' }).first().click(); await page.waitForTimeout(500);
await page.locator('.notecheck input').fill('5.2 has 5 times the login loops'); await page.getByRole('button', { name: 'Check the note' }).click(); await page.waitForTimeout(300);
// the heat map with its teal cell, and the cell page beside it: what a lead sees after one click
await page.setViewportSize({ width: 1280, height: 1150 }); await page.waitForTimeout(400);
// the page it opens is let down beside the table, so no column of the heat map is under it
await page.evaluate(() => {
  const t = document.querySelector('table.heat').getBoundingClientRect();
  const a = document.querySelector('aside.detail');
  a.style.cssText += `;position:absolute!important;left:${Math.round(t.right + window.scrollX + 18)}px!important;top:${Math.round(t.top + window.scrollY)}px!important;right:auto!important;bottom:auto!important;width:430px!important;max-height:none!important;box-shadow:none!important`;
  const sc = document.querySelector('.scrim'); if (sc) sc.style.display = 'none';
});
await page.waitForTimeout(300);
await g.grab('03-4-1-times-its-share-and-what-to-do-next.png', 'The teal cell, and the page it opens', [page.locator('table.heat'), page.locator('aside.detail')]);
await flat(); await wide(900);
await g.grab('04-a-note-with-a-wrong-number-is-refused.png', 'A note with a wrong number is refused', [page.locator('.notecheck'), page.getByText(/^Refused\./).first()]);
await page.getByRole('button', { name: /^Close/ }).first().click(); await page.waitForTimeout(300);
await tab('New since last time'); await wide(780);
await g.grab('05-cells-that-became-over-since-last-time.png', 'New since last time', [page.locator('section > div.card').first()]);
await tab('Public trackers'); await wide(900);
await page.locator('select').last().selectOption({ index: 4 }); await page.waitForTimeout(400);
await page.locator('.bars').nth(1).locator('button.bar', { hasText: '3.8.0' }).click(); await page.waitForTimeout(500);
await flat();
await g.grab('06-a-real-cell-and-how-it-moves.png', 'A real cell, and how it moves', [page.locator('p.bigline'), page.locator('div.trend')]);
await page.getByRole('button', { name: /^Close/ }).first().click(); await page.waitForTimeout(300);
await tab('Public trackers'); await wide(900);
await g.grab('07-where-the-count-and-the-share-disagree.png', 'Where the count and the share disagree', [page.locator('table.grid').first()]);
await tab('Settings'); await wide(780);
await page.locator('summary:has-text("More choices")').click();
await g.grab('08-one-ticket-counted-once-if-you-choose.png', 'One ticket, counted once, if you choose', [page.locator('details.more').first()]);
await page.setViewportSize({ width: 700, height: 190 }); await page.goto(`${g.url}?panel=1`); await page.waitForTimeout(1200);
await g.grab('09-on-the-work-item.png', 'The panel on a work item', [page.locator('body > div, #root > *').first()], 0);
await g.done();
await sheet(out, fs.readdirSync(out).filter((f) => /^\d\d-.*\.png$/.test(f)));
