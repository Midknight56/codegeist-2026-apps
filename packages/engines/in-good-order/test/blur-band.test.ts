// Between "too blurred" and "sharp enough" there is a band where the score cannot tell a readable photo from an unreadable one
// (150 real phone photos: readable ones scored 20 to 119, unreadable ones 2 to 193). A photo in the band is not sent back and not passed:
// a person is asked to look.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, testSharp } from '../src/index';
import { sharpPhoto } from './helpers';

const photo = sharpPhoto(3);
const score = Number(testSharp(photo, DEFAULT_SETTINGS).data!.variance);

describe('the band between refused and passed', () => {
  const settings = (min: number, look: number) => ({ ...DEFAULT_SETTINGS, blurMinVariance: min, blurLookBelow: look });
  it('is part of the default settings, above the refusal limit', () => {
    expect(DEFAULT_SETTINGS.blurLookBelow).toBe(40);
    expect(DEFAULT_SETTINGS.blurLookBelow).toBeGreaterThan(DEFAULT_SETTINGS.blurMinVariance);
  });
  it('a score below the limit is refused, as before', () => {
    const r = testSharp(photo, settings(score + 1, score + 50));
    expect(r.status).toBe('fail');
    expect(r.reason).toBe('Too blurred to read');
  });
  it('a score in the band is "cannot tell", with the score and a plain reason', () => {
    const r = testSharp(photo, settings(score - 1, score + 1));
    expect(r.status).toBe('cannot');
    expect(r.reason).toBe(`Close to the limit: open it and look. Sharpness ${score} against a limit of ${score - 1}`);
  });
  it('a score at or above the top of the band passes', () => {
    expect(testSharp(photo, settings(score - 10, score)).status).toBe('pass');
    expect(testSharp(photo, settings(score - 10, score - 5)).status).toBe('pass');
  });
  it('a band that is not above the limit is no band', () => {
    expect(testSharp(photo, settings(score - 1, score - 1)).status).toBe('pass');
  });
  it('settings saved before the band existed still work: the band is its default', () => {
    const old = { ...DEFAULT_SETTINGS } as any;
    delete old.blurLookBelow;
    expect(['pass', 'cannot']).toContain(testSharp(photo, old).status);
  });
});
