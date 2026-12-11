import { describe, expect, it, beforeAll } from 'vitest';
import { RULES, QUESTIONS, MANUAL_CHECKS, runPacks, STORE_IDS, plainText, PLAIN_STORE_NAMES, STORE_NAMES, OUTSIDE_NAMES, readIpa, readApk, type Context } from '../src';
import { ipaWithFaults, apkWithAds, sampleAnswers, SAMPLE_LINKS } from '../src/fixtures';
import { goodContext, clone, setAns } from './helpers';

let good: Context;
beforeAll(async () => { good = await goodContext(); });

describe('Presentation view: no outside name is left on screen', () => {
  it('the plain store names hold no outside name', () => {
    for (const n of Object.values(PLAIN_STORE_NAMES)) expect(n).not.toMatch(OUTSIDE_NAMES);
  });
  it('the real names do hold some, so the test can fail', () => {
    expect(Object.values(STORE_NAMES).filter((n) => OUTSIDE_NAMES.test(n)).length).toBeGreaterThanOrEqual(6);
  });
  it('every rule title, question, manual check and message, once through plainText, is free of outside names', async () => {
    const texts: string[] = [...RULES.map((r) => r.title), ...QUESTIONS.map((q) => q.text), ...MANUAL_CHECKS.map((c) => c.text)];
    // messages of every rule, passing and failing, on the good context, on the faulty sample, and on a context with nothing answered
    const faulty: Context = { now: good.now, ios: await readIpa(ipaWithFaults()), android: await readApk(apkWithAds()), answers: sampleAnswers(), links: SAMPLE_LINKS };
    const empty: Context = { now: good.now, answers: {}, links: {} };
    const bad = clone(good);
    bad.forge!.runtime = 'nodejs20.x';
    bad.forge!.hasRovoModules = true;
    bad.forge!.hasRovoMeta = false;
    setAns(bad, 'marketplace.name', 'Jira Helper');
    setAns(bad, 'marketplace.contactEmail', 'a@gmail.com');
    for (const ctx of [good, faulty, empty, bad]) for (const r of runPacks(ctx, STORE_IDS)) texts.push(r.message);
    const leaks = texts.map(plainText).filter((t) => OUTSIDE_NAMES.test(t));
    expect([...new Set(leaks)]).toEqual([]);
  });
  it('plainText leaves numbers and behaviour words alone', () => {
    expect(plainText('Target level is 34. 36 or more is needed.')).toBe('Target level is 34. 36 or more is needed.');
    expect(plainText('Apple App Store and Google Play')).toBe('Phone store A and phone store G');
  });
});

describe('a swapped name at the start of a sentence keeps the capital', () => {
  it('capital at the start, small in the middle', () => {
    expect(plainText('Firebase is in the build. Facebook is too.')).toBe('A kit is in the build. A third party login is too.');
    expect(plainText('jira keeps it. fake data stays out.')).toBe('The work tracker keeps it. Example data stays out.');
    expect(plainText('It holds Firebase and runs on Windows.')).toBe('It holds a kit and runs on the desktop system.');
  });
});

describe('the plain store names carry the letter of their rule codes', () => {
  it('each plain name ends with the letters of its own rules, so no key is needed', () => {
    const letters: Record<string, string> = { apple: 'A', google: 'G', amazon: 'Z', headset: 'H', microsoft: 'M', itch: 'I', marketplace: 'K', pc: 'PC' };
    for (const [id, letter] of Object.entries(letters)) expect(PLAIN_STORE_NAMES[id as keyof typeof PLAIN_STORE_NAMES]).toMatch(new RegExp(`\\b${letter}$`));
  });
});
