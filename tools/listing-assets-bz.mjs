// Marketplace pictures for In Good Order, My Year and Step Out, at the exact sizes of docs/lanes/MARKETPLACE-LISTING.md.
// Logo and banner are drawn from each entry's own palette and signature mark (docs/submission/_look/LOOK.md). Highlights and crops are
// PLACEHOLDERS ONLY from docs/submission/<app>/stills (the app's own screens and code with made up data, not captured in Jira): the lead
// replaces them with real Jira captures. Headless: no window opens.
// Run from the repo root:  node tools/listing-assets-bz.mjs                      logo and banner only
//                          node tools/listing-assets-bz.mjs --placeholders       also overwrites highlight-N and crop-N
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const sheet = (w, h, body, css = '') => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}svg{display:block}${css}</style>${body}`;

// ---- signature marks, drawn once and used by the logo and the banner ---------------------------------------------

/** In Good Order: a numbered document slot with its tick. */
const slot = (x, y, s, n, good) => `
  <g transform="translate(${x},${y}) scale(${s})">
    <path d="M0 18 L0 4 Q0 0 4 0 L34 0 Q38 0 38 4 L38 18 Z" fill="#f5c518" stroke="#1c1b17" stroke-width="3"/>
    <rect x="0" y="16" width="100" height="112" rx="5" fill="${good ? '#e7f4ea' : '#fbeae8'}" stroke="#1c1b17" stroke-width="3"/>
    ${n ? `<text x="19" y="13" font-family="Franklin Gothic Medium, Arial" font-size="13" font-weight="700" text-anchor="middle" fill="#1c1b17">${n}</text>` : ''}
    ${good
      ? '<path d="M24 74 L43 93 L78 52" fill="none" stroke="#1d7a3c" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>'
      : '<path d="M30 52 L72 94 M72 52 L30 94" fill="none" stroke="#b3261e" stroke-width="13" stroke-linecap="round"/>'}
  </g>`;

/** My Year: the ring of twelve months, with the gold dots of the items a draft names. */
function ring(cx, cy, r, w) {
  let out = '';
  for (let m = 0; m < 12; m++) {
    const a = (d) => [cx + r * Math.sin((d * Math.PI) / 180), cy - r * Math.cos((d * Math.PI) / 180)];
    const [x1, y1] = a(m * 30 + 3);
    const [x2, y2] = a(m * 30 + 27);
    out += `<path d="M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}" fill="none" stroke="#1d2f6f" stroke-width="${w}"/>`;
  }
  for (const m of [5, 6, 7, 8, 10]) {
    const d = ((m * 30 + 15) * Math.PI) / 180;
    out += `<circle cx="${cx + (r - w * 1.15) * Math.sin(d)}" cy="${cy - (r - w * 1.15) * Math.cos(d)}" r="${w * 0.24}" fill="#b8860b"/>`;
  }
  return out;
}

/** Step Out: the person on the way out through the open door. */
const door = (x, y, s, ink, person, leaf) => `
  <g transform="translate(${x},${y}) scale(${s})">
    <rect x="58" y="8" width="44" height="112" fill="none" stroke="${ink}" stroke-width="6"/>
    <path d="M58 8 L86 20 L86 108 L58 120 Z" fill="${leaf}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="24" cy="40" r="14" fill="${person}"/>
    <rect x="9" y="60" width="30" height="60" rx="13" fill="${person}"/>
    <line x1="0" y1="123" x2="112" y2="123" stroke="${ink}" stroke-width="6"/>
  </g>`;

const logos = {
  'in-good-order': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#1c1b17"/>${slot(22, 12, 1, '', true).replace('#e7f4ea', '#ffffff')}</svg>`,
  'my-year': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#f7f1e1"/>${ring(72, 72, 52, 21)}</svg>`,
  'step-out': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#00843d"/>${door(17, 9, 0.98, '#ffffff', '#ffffff', '#006a31')}</svg>`,
};

const banners = {
  'in-good-order': {
    css: `body{background:#fff;color:#1c1b17;font-family:"Franklin Gothic Medium","Arial Narrow",Arial,sans-serif;position:relative}
      h1{position:absolute;left:70px;top:70px;margin:0;font-size:84px}p{position:absolute;left:72px;top:184px;margin:0;font-size:32px;color:#6b685c}
      svg{position:absolute;left:70px;top:290px}`,
    body: `<h1>In Good Order</h1><p>Know which customer files cannot be used, and why.</p>
      <svg width="980" height="200">${[false, true, true, false, true, false].map((g, i) => slot(i * 164, 4, 1.38, String(i + 1), g)).join('')}</svg>`,
  },
  'my-year': {
    css: `body{background:#f7f1e1;color:#1d2f6f;font-family:"Palatino Linotype",Palatino,Georgia,serif;position:relative}
      h1{position:absolute;left:76px;top:130px;margin:0;font-size:104px;font-weight:600}p{position:absolute;left:80px;top:290px;margin:0;font-size:36px;line-height:1.4;color:#25242a;width:540px}
      svg{position:absolute;right:70px;top:74px}`,
    body: `<h1>My Year</h1><p>Your yearly review, written from what you really did.</p><svg width="400" height="400">${ring(200, 200, 168, 52)}</svg>`,
  },
  'step-out': {
    css: `body{background:#e9ebee;color:#1b1f24;font-family:Arial,Helvetica,sans-serif;position:relative}
      h1{position:absolute;left:76px;top:130px;margin:0;font-size:104px;font-weight:800}p{position:absolute;left:80px;top:282px;margin:0;font-size:34px;line-height:1.45;width:560px}
      svg{position:absolute;right:90px;top:80px}`,
    body: `<h1>Step Out</h1><p>See who must step out of an approval, and who can decide instead.</p>
      <svg width="360" height="390">${door(12, 4, 3, '#1b1f24', '#00843d', '#9198a1')}</svg>`,
  },
};

// ---- highlights and crops, in the pixels of the 1920 by 1080 captures -------------------------------------------

const shots = {
  'in-good-order': [
    // the "Hand to" line is blanked: its team name was made up by the capture harness
    { still: '01-request-panel', top: 0, crop: [20, 20, 1400], blank: [20, 204, 1000, 44] },
    { still: '03-one-message', top: 0, crop: [20, 505, 1080] },
    { still: '05-customer-page', top: 0, crop: [20, 20, 930] },
  ],
  'my-year': [
    { still: '03-sentence-refused', top: 0, crop: [380, 655, 720] },
    { still: '04-forgotten-work', top: 0, crop: [370, 324, 1300] },
    { still: '01-year-ring', top: 0, crop: [20, 255, 855] },
  ],
  'step-out': [
    { still: '04-on-the-work-item', top: 0, crop: [10, 62, 475] },
    { still: '05-look-back', top: 0, crop: [20, 150, 1640] },
    { still: '02-what-others-see', top: 0, crop: [20, 296, 1250] },
  ],
};

/** The part of a capture that is `w` wide from (x, y), shown `outW` wide. */
const cut = (data, x, y, w, outW, outH, blank) => {
  const k = outW / w;
  const hide = blank ? `<div style="position:absolute;background:#fff;left:${(blank[0] - x) * k}px;top:${(blank[1] - y) * k}px;width:${blank[2] * k}px;height:${blank[3] * k}px"></div>` : '';
  return sheet(outW, outH, `<img src="${data}" style="position:absolute;width:${1920 * k}px;left:${-x * k}px;top:${-y * k}px">${hide}`, 'body{position:relative}');
};

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
const draw = async (file, w, h, html) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(html, { waitUntil: 'load' });
  writeFileSync(file, await page.screenshot());
  await page.close();
};
for (const app of Object.keys(logos)) {
  const out = `docs/submission/${app}/listing`;
  mkdirSync(out, { recursive: true });
  await draw(`${out}/logo.png`, 144, 144, sheet(144, 144, logos[app]));
  await draw(`${out}/banner.png`, 1120, 548, sheet(1120, 548, banners[app].body, banners[app].css));
  // Never write over real captures by accident.
  for (const [i, s] of process.argv.includes('--placeholders') ? shots[app].entries() : []) {
    const data = `data:image/png;base64,${readFileSync(`docs/submission/${app}/stills/${s.still}.png`).toString('base64')}`;
    await draw(`${out}/highlight-${i + 1}.png`, 1840, 900, cut(data, 0, s.top, 1920, 1840, 900, s.blank));
    const [x, y, w] = s.crop;
    await draw(`${out}/crop-${i + 1}.png`, 580, 330, cut(data, x, y, w, 580, 330, s.blank));
  }
  console.log(`${app}: written`);
}
await browser.close();
