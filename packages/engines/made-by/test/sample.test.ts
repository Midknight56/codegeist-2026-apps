import { describe, it, expect } from 'vitest';
import { buildSample, gate, headline, computeRoll, reconcileBuild, awardStatement, storeStatement, reviewDone, SAMPLE_TODAY, SAMPLE_SPAN, matchBuild, creditsRoll } from '../src/index';

describe('Lanternfall sample (plan section 13)', () => {
  const s = buildSample();
  const b41 = s.builds.find((b) => b.name === '0.41')!;
  const b42 = s.builds.find((b) => b.name === '0.42')!;
  it('has 214 assets and 64 people', () => {
    expect(s.record.assets).toHaveLength(214);
    expect(s.record.people).toHaveLength(64);
  });
  it('the gate for build 0.41 is red with the two lines of the plan', () => {
    const g = gate(s.record, b41, SAMPLE_TODAY, SAMPLE_SPAN);
    expect(g.state).toBe('red');
    expect(g.reasons.filter((r) => r.level === 'red').map((r) => r.text)).toEqual([
      '2 placeholders are still in this build.',
      '7 people are missing from the credits.',
    ]);
    expect(g.summary).toBe('2 placeholders are still in this build. 7 people are missing from the credits.');
  });
  it('the two placeholder file names', () => {
    const g = gate(s.record, b41, SAMPLE_TODAY, SAMPLE_SPAN);
    const ids = g.reasons.find((r) => r.code === 'placeholder')!.ids!;
    const files = s.record.assets.filter((a) => ids.includes(a.id)).map((a) => a.file).sort();
    expect(files).toEqual(['env/rock_07_placeholder.png', 'ui/menu_bg_temp.png']);
    for (const id of ids) expect(s.record.assets.find((a) => a.id === id)).toMatchObject({ origin: 'made-ai', placeholder: true });
  });
  it('the number lines of section 8', () => {
    const h = headline(s.record, b41, SAMPLE_SPAN);
    expect(h.assets).toBe('214 assets. 12 made or edited with AI. 2 placeholders are still in build 0.41.');
    expect(h.people).toBe('64 people worked on it. The credits list 57. 7 are missing. 3 of them left the studio.');
  });
  it('the roll: 64 worked, 57 listed, 7 missing, 3 left', () => {
    expect(computeRoll(s.record, SAMPLE_SPAN).counts).toMatchObject({ worked: 64, listed: 57, missing: 7, missingLeft: 3, namesWithoutWork: 0 });
  });
  it('the file lists match the record without unknown files', () => {
    expect(matchBuild(s.record.assets, b41.files).unknown).toEqual([]);
    expect(matchBuild(s.record.assets, b42.files).unknown).toEqual([]);
  });
  it('adding the 7 and dropping the list of 0.42 gives green and the award line', () => {
    const roll = computeRoll(s.record, SAMPLE_SPAN);
    const ids = new Set(roll.missing.map((m) => m.id));
    let rec = { ...s.record, people: s.record.people.map((p) => (ids.has(p.id) ? { ...p, listed: true } : p)) };
    rec = reconcileBuild(rec, b42);
    expect(gate(rec, b42, SAMPLE_TODAY, SAMPLE_SPAN).state).toBe('green');
    const a = awardStatement(rec, '0.42');
    expect(a.lines).toContain('2 AI placeholders were used in development and removed in build 0.42.');
    expect(a.text.toLowerCase()).not.toContain('no generative ai');
  });
  it('the review is already done on the sample date', () => {
    expect(reviewDone(s.record, SAMPLE_TODAY)).toBe(true);
  });
  it('the store statement names shipped AI content only', () => {
    expect(storeStatement(s.record).text).toMatch(/^AI content that ships in this game: /);
  });
  it('the credits roll has frames', () => {
    const listed = { ...s.record, people: s.record.people.map((p) => ({ ...p, listed: true })) };
    expect(creditsRoll(computeRoll(listed, SAMPLE_SPAN)).length).toBeGreaterThan(100);
  });
  it('no store, game, award or tool names in sample text', () => {
    const text = JSON.stringify(s.record) + s.builds.map((b) => b.files.join(' ')).join(' ');
    for (const w of ['steam', 'itch', 'unity', 'unreal', 'godot', 'midjourney', 'photoshop', 'jira']) expect(text.toLowerCase()).not.toMatch(new RegExp('\\b' + w));
  });
});
