// The customer portal panel sits in Atlassian's narrow right column, about 170 px wide (seen live, 7 Dec 2026): tall cards showed 4 of 6
// documents. One short row a document, all six in view, the count at the top, and what to send again first. The rows are measured in a
// real headless browser with the app's own style sheet. Written first.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';

vi.mock('@forge/bridge', () => ({ invoke: async () => ({}) }));

import { PortalList, countLine, inOrder } from '../static/ui/src/Portal';
import type { PortalView } from '../static/ui/src/types';

const slot = (name: string, status: 'pass' | 'fail' | 'waiting', why: string | null = null, required = true) => ({ name, status, why, required });
const view: PortalView = {
  tested: true,
  allIn: false,
  message: 'Hello',
  seenBefore: ["You sent 'address-proof.pdf' before, on HM-1 (7 Dec 2026)."],
  slots: [
    slot('Photo ID, front', 'fail', 'Too blurred to read'),
    slot('Photo ID, back', 'pass'),
    slot('Proof of address', 'pass'),
    slot('Bank letter', 'fail', 'Page 2 is blank'),
    slot('Business registration', 'pass'),
    slot('Signed contract', 'fail', 'Locked with a password'),
  ],
};

describe('the count at the top', () => {
  it('says how many can be used and how many to send', () => {
    expect(countLine(view.slots)).toBe('3 of 6 can be used. Please send 3 again.');
    expect(countLine([slot('a', 'pass'), slot('b', 'waiting'), slot('c', 'waiting')])).toBe('1 of 3 can be used. Please send 2 more.');
    expect(countLine([slot('a', 'fail', 'x'), slot('b', 'waiting'), slot('c', 'pass')])).toBe('1 of 3 can be used. Please send 1 again and 1 more.');
  });
  it('does not ask for a document that is optional and was never sent', () => {
    expect(countLine([slot('a', 'pass'), slot('b', 'fail', 'x'), slot('c', 'waiting', null, false)])).toBe('1 of 2 can be used. Please send 1 again.');
  });
});

describe('what to send comes first, and each keeps its own number', () => {
  it('orders failed, then not received, then good', () => {
    expect(inOrder(view.slots).map((r) => `${r.n} ${r.slot.status}`)).toEqual(['1 fail', '4 fail', '6 fail', '2 pass', '3 pass', '5 pass']);
  });
});

describe('the layout in the narrow column', () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  }, 60000);
  afterAll(async () => {
    await browser?.close();
  });

  const measure = async (width: number) => {
    const css = readFileSync(new URL('../static/ui/src/styles.css', import.meta.url), 'utf8');
    const page = await browser.newPage({ viewport: { width, height: 600 } });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><body class="portal"><div id="root">${renderToStaticMarkup(createElement(PortalList, { v: view }))}</div></body>`);
    const out = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.prow')].map((r) => r.getBoundingClientRect());
      const count = document.querySelector('.pcount')!.getBoundingClientRect();
      return { heights: rows.map((r) => r.height), lastBottom: Math.max(...rows.map((r) => r.bottom)), firstTop: rows[0].top, countTop: count.top, wide: document.documentElement.scrollWidth };
    });
    // PORTAL_SHOT=<folder> saves a picture of the column at this width.
    if (process.env.PORTAL_SHOT) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${process.env.PORTAL_SHOT}/portal-${width}.png` });
    }
    await page.close();
    return out;
  };

  it.each([170, 300])('at %i px: six short rows under the count, all within 360 px of the top, nothing sideways', async (width) => {
    const m = await measure(width);
    expect(m.heights.length).toBe(6);
    for (const h of m.heights) expect(h).toBeLessThanOrEqual(40);
    expect(m.countTop).toBeLessThan(m.firstTop);
    expect(m.lastBottom).toBeLessThanOrEqual(360);
    expect(m.wide).toBeLessThanOrEqual(width);
  }, 60000);
});
