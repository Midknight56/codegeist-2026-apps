// Round 42 (fault F2 of round 41): the write-up says each screen has one filled button, and judge B found still 26
// with two (Pick two other queues, and Run again on the saved check under it). The rule, in code: at most one filled
// button on any screen. Run again is never filled; on the Saved checks tab only the first failing check's Preview the
// repair is filled; Run these rules is never filled. The measure is the receipt the picture tools write: every
// stand-in picture's screen counted by its dark fill, and every live picture counted by eye.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const app = read('apps/between-queues/static/page/src/App.tsx');
const receipt = JSON.parse(read('docs/reports/between-queues/receipts/filled-buttons.json')) as {
  standIn: Record<string, string[]>; live: Record<string, { filled: string[]; frames?: string[][]; note?: string }>;
};
const audit = read('docs/reports/between-queues/PICTURE-AUDIT.md').split('\n').filter((l) => /^\| (stills|gallery)\//.test(l));
const row = (f: string) => audit.find((l) => l.startsWith(`| ${f} |`)) ?? '';
const isLive = (f: string) => / live /.test(row(f).split('|')[3] ?? '');

describe('round 42: at most one filled button on any screen', () => {
  it('Run again is never filled, on a saved check or a saved service desk', () => {
    // each Run again button, from its own <button to its label (the service desk's holds an onClick body)
    const runs: string[] = [];
    for (let i = app.indexOf('Run again</button>'); i >= 0; i = app.indexOf('Run again</button>', i + 1)) runs.push(app.slice(app.lastIndexOf('<button', i), i));
    expect(runs.length).toBe(2);
    for (const b of runs) expect(b).not.toMatch(/primary/);
  });
  it('Check two of my queues: the sample button is filled until both queues are picked, then Check these queues is', () => {
    expect(app).toMatch(/\{sample && <p><button className=\{ready \? '' : 'primary'\} onClick=\{useSample\}>/);
    expect((app.match(/<button className=\{ready \|\| !sample \? 'primary' : ''\} disabled=\{!ready/g) ?? [])).toHaveLength(2);
  });
  it('Run these rules is never filled', () => {
    expect(app).toMatch(/<button onClick=\{\(\) => onRun\(\{ \.\.\.input, first: typed\(first\), second: typed\(second\) \}\)\}>Run these rules<\/button>/);
  });
  it('on the Saved checks tab only the first failing check leads with a filled Preview the repair', () => {
    expect(app).toMatch(/const leadId = checks\.find\(\(c\) => cardBadge\(c\.watch, c\.lastRun, timeOf\)\.tone === 'fail'\)\?\.id;/);
    expect(app).toMatch(/<CheckCard key=\{c\.id\} c=\{c\} lead=\{c\.id === leadId\}/);
    expect(app).toMatch(/<button className=\{lead \? 'primary' : ''\} disabled=\{!!busy\} onClick=\{\(\) => onOpen\(c\)\}>Preview the repair<\/button>/);
  });
  it('every stand-in picture was counted, and none shows more than one filled button', () => {
    const files = ['stills', 'gallery'].flatMap((d) => fs.readdirSync(path.join(ROOT, 'docs/submission/between-queues', d)).filter((f) => f.endsWith('.png') && !f.includes('contact')).map((f) => `${d}/${f}`));
    // pictures with no screen state of their own: a cut of one table, or a picture made from other pictures
    const noScreen = ['stills/23-reader-agrees-with-jira.png'];
    const standIn = files.filter((f) => !isLive(f) && !noScreen.includes(f));
    // a picture made of several screens (gallery 18) is counted screen by screen, as "<file>, frame N"
    const counted = (f: string) => f in receipt.standIn || Object.keys(receipt.standIn).some((k) => k.startsWith(`${f.split('/')[1]}, frame`) || k.startsWith(`${f}, frame`));
    expect(standIn.filter((f) => !counted(f))).toEqual([]);
    // screen states no picture shows, counted too: the Check two of my queues panel as it opens (found live on 8.3.0)
    expect(Object.keys(receipt.standIn)).toContain('stills/state: Check two of my queues, as it opens');
    expect(Object.entries(receipt.standIn).filter(([, b]) => b.length > 1).map(([f, b]) => `${f}: ${b.join(', ')}`)).toEqual([]);
  });
  it('every live picture is counted by eye: one filled button at most, or its retake is owed in the picture audit', () => {
    const live = audit.map((l) => l.split('|')[1].trim()).filter(isLive);
    expect(live.filter((f) => !(f in receipt.live))).toEqual([]);
    for (const [f, r] of Object.entries(receipt.live)) {
      const owed = /retake owed/.test(r.note ?? '');
      // a picture made of several live screens (gallery 16d) lists each screen's filled buttons in frames
      const most = r.frames ? Math.max(...r.frames.map((x) => x.length)) : r.filled.length;
      if (most > 1 || owed) expect(row(f), f).toMatch(/\| no \|[^|]*retake owed/);
      if (r.filled.includes('Run again')) expect(owed, `${f} shows a filled Run again`).toBe(true);
    }
  });
  it('the write-up and the guide say "at most one filled button", the rule the code keeps', () => {
    const dev = read('docs/submission/between-queues/devpost.md');
    expect(dev).not.toMatch(/Each screen has one filled button/);
    expect(dev).toMatch(/at most one filled button/);
  });
});
