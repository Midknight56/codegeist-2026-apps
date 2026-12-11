// Marketplace logo (144 x 144) and banner (1120 x 548) for Made By, Cold Verdict and Loan Home, each from its own palette and
// signature mark. The highlights are real captures from Jira and are NOT made here. Headless: no window opens.
// Run from the repo root:  node tools/listing-assets-sp.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sheet = (w, h, body, css = '') => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}svg{display:block}${css}</style>${body}`;
const SERIF_M = "'Bodoni MT','Didot',Georgia,serif";
const SERIF_L = "'Palatino Linotype',Palatino,Georgia,serif";
const DIGITS = "'Bahnschrift','Arial Narrow',sans-serif";

/** Made By: the stamp that stops or clears a build. */
const stamp = (w, h, word, size, stroke) => `
  <g transform="rotate(-7 ${w / 2} ${h / 2})">
    <rect x="${stroke}" y="${stroke}" width="${w - 2 * stroke}" height="${h - 2 * stroke}" rx="${stroke * 1.4}" fill="#2a1210" stroke="#d9473f" stroke-width="${stroke}"/>
    <text x="${w / 2}" y="${h / 2 + size * 0.35}" font-family="${SERIF_M}" font-size="${size}" letter-spacing="${size * 0.06}" text-anchor="middle" fill="#d6a847">${word}</text>
  </g>`;

/** Cold Verdict: the allowance bar. Blue is time used inside the allowance, orange is time past the limit mark. */
const bar = (w, h, ink) => `
  <rect x="0" y="0" width="${w}" height="${h}" rx="${h * 0.14}" fill="#ffffff"/>
  <rect x="${h * 0.12}" y="${h * 0.12}" width="${w * 0.66}" height="${h * 0.76}" fill="#1f6fd0"/>
  <rect x="${h * 0.12 + w * 0.66}" y="${h * 0.12}" width="${w - h * 0.24 - w * 0.66}" height="${h * 0.76}" fill="#ef5f1a"/>
  <rect x="${h * 0.12 + w * 0.66 - h * 0.07}" y="${-h * 0.3}" width="${h * 0.14}" height="${h * 1.6}" fill="${ink}"/>`;

/** Loan Home: a museum label card with its brass head and the hole for the string. */
const card = (w, h) => `
  <rect x="0" y="0" width="${w}" height="${h}" rx="4" fill="#f3ead3" stroke="#b08d57" stroke-width="3"/>
  <rect x="0" y="0" width="${w}" height="${h * 0.1}" fill="#b08d57"/>
  <circle cx="${w / 2}" cy="${h * 0.22}" r="${w * 0.06}" fill="#1f3a2e"/>`;

const logos = {
  'made-by': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#0a0a0c"/><g transform="translate(10,28)">${stamp(124, 88, 'MB', 56, 7)}</g></svg>`,
  'cold-verdict': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#124d96"/><g transform="translate(14,54)">${bar(116, 40, '#10222e')}</g></svg>`,
  'loan-home': `<svg width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="#1f3a2e"/><g transform="translate(28,14)">${card(88, 116)}<text x="44" y="88" font-family="${SERIF_L}" font-size="46" font-weight="700" text-anchor="middle" fill="#1f3a2e">LH</text></g></svg>`,
};

const STEPS = ['Requested', 'Agreed', 'Ready to send', 'Sent', 'On loan', 'Extended', 'Returned', 'Closed'];
const rail = `<svg width="980" height="110">
  <line x1="60" y1="30" x2="920" y2="30" stroke="#b08d57" stroke-width="5"/>
  ${STEPS.map((s, i) => {
    const x = 60 + i * (860 / 7);
    return `<circle cx="${x}" cy="30" r="${i === 7 ? 20 : 14}" fill="${i === 7 ? '#f3ead3' : '#b08d57'}" stroke="#b08d57" stroke-width="5"/>
      <text x="${x}" y="86" font-family="${SERIF_L}" font-size="17" font-weight="700" text-anchor="middle" fill="#d9bc85">${s}</text>`;
  }).join('')}
</svg>`;

const banners = {
  'made-by': {
    css: `body{background:#0a0a0c;color:#ece8df;font-family:${SERIF_M};position:relative}
      h1{position:absolute;left:76px;top:110px;margin:0;font-size:92px;font-weight:400;letter-spacing:.22em;text-transform:uppercase;color:#d6a847}
      p{position:absolute;left:80px;top:268px;margin:0;font-size:38px;line-height:1.45;width:640px}
      svg{position:absolute;right:60px;bottom:60px}`,
    body: `<h1>Made By</h1><p>Who made your game, what was made with AI, and what must be credited.</p>
      <svg width="300" height="150" viewBox="0 0 300 150"><g transform="translate(10,10)">${stamp(280, 126, 'STOP', 66, 8)}</g></svg>`,
  },
  'cold-verdict': {
    css: `body{background:#f3f8fb;color:#10222e;font-family:'Segoe UI',sans-serif;position:relative}
      h1{position:absolute;left:76px;top:86px;margin:0;font-family:${DIGITS};font-size:104px;color:#124d96}
      p{position:absolute;left:80px;top:226px;margin:0;font-size:34px;line-height:1.45;width:900px}
      svg{position:absolute;left:80px;bottom:96px}
      .s{position:absolute;right:84px;top:92px;font-family:${DIGITS};font-weight:700;font-size:56px;letter-spacing:.12em;border:5px solid;border-radius:8px;padding:0 20px;transform:rotate(-4deg)}`,
    body: `<h1>Cold Verdict</h1><span class="s" style="color:#ef5f1a">HOLD</span>
      <p>Temperature records judged by a written rule, with the hours each lot has left.</p>
      <svg width="960" height="110" viewBox="0 -20 960 110"><g>${bar(960, 70, '#10222e')}</g></svg>`,
  },
  'loan-home': {
    css: `body{background:#1f3a2e;color:#f3ead3;font-family:${SERIF_L};position:relative}
      h1{position:absolute;left:70px;top:80px;margin:0;font-size:104px;font-weight:700}
      p{position:absolute;left:74px;top:230px;margin:0;font-size:36px;line-height:1.45;width:900px}
      svg{position:absolute;left:70px;bottom:64px}`,
    body: `<h1>Loan Home</h1><p>A museum loan that comes home with every mark accounted for.</p>${rail}`,
  },
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio'] });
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
  console.log(`${app}: logo and banner written`);
}
await browser.close();
