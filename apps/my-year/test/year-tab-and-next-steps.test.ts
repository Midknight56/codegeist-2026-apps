// The Year tab shows three counts and keeps the rest under "More counts"; every tab ends with one visible next step.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(new URL(`../static/ui/src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('App.tsx');
const tabs = read('Tabs.tsx');

describe('the Year tab', () => {
  it('shows three counts and keeps the others under More counts', () => {
    expect(app).toContain('shownTiles(L.counts).slice(0, 3)');
    expect(app).toContain('<summary>More counts</summary>');
    expect(app).toContain('shownTiles(L.counts).slice(3)');
  });
});

describe('every tab has a visible next step', () => {
  it('Year, Forgotten work and Draft each end on a Next button, and the Draft tab has one main button at a time', () => {
    expect(app).toMatch(/className="primary"[^>]*onClick=\{\(\) => setTab\('forgotten'\)\}>Next: see what your draft leaves out/);
    expect(app).toMatch(/className="primary"[^>]*onClick=\{\(\) => setTab\('draft'\)\}>Next: open your draft/);
    expect(tabs).toMatch(/className=\{mainIsNext \? 'primary' : 'quiet'\} onClick=\{onNext\}>Next: export your draft/);
    expect(app).toContain('onNext={() => setTab(\'export\')}');
  });
  it('the Draft tab shows one main button at a time, a folded legend for the four answers, and the other buttons under More', () => {
    expect(tabs).toContain('const mainIsNext = !(first && !text.trim()) && !(text.trim() && !saved);');
    expect(tabs).toContain('<summary>More</summary>');
    expect(tabs).toContain('<summary>What the answers mean</summary>');
    for (const w of ['<b>Backed by your work</b>', '<b>Needs a look</b>', '<b>Refused</b>']) expect(tabs).toContain(w);
    expect(tabs.match(/className="primary"/g)?.length ?? 0).toBeLessThan(8);
  });
  it('the ledger offers pull requests, goals and teams only when there are some', () => {
    expect(tabs).toContain("data.ledger.items.some((i) => i.source === 'graph') && <option value=\"graph\">");
  });
  it('the first screen has one main action, "See a starter year", and the person\'s own count after it', () => {
    expect(app).toContain('<button className="primary" onClick={loadSample}');
    expect(app.indexOf('{c.sampleChoice && (')).toBeLessThan(app.indexOf('Count my own work</h2>'));
    expect(app).toContain('<button onClick={() => countMine(period)}');
    expect(app).not.toMatch(/className="primary" onClick=\{\(\) => countMine\(period\)\}/);
  });
  it('the Draft tab shows how many questions are proved', () => {
    expect(tabs).toContain('questions answered and proved');
  });
});

describe('the pill and the line under a sentence say what "Backed by your work" rests on', () => {
  it('shows, in words and not only on hover, that for most sentences only the item and the numbers match', () => {
    expect(tabs).toContain('data-testid="item-and-numbers"');
    expect(tabs).toContain('Item and numbers match; the other words are yours.');
  });
});

describe('a sentence that needs a look is not called backed', () => {
  it('counts it on its own, shows it amber, and puts a full stop before the next step', () => {
    expect(tabs).toContain("`${hinted.size} ${hinted.size === 1 ? 'sentence needs' : 'sentences need'} a look.`");
    expect(tabs).toContain("hinted.has(s) ? 'look' : ''");
    expect(tabs).toContain("/[.!?]$/.test(hinted.get(s) ?? '') ? '' : '.'");
    expect(readFileSync(new URL('../static/ui/src/styles.css', import.meta.url), 'utf8')).toContain('.sent.look {');
  });
});
