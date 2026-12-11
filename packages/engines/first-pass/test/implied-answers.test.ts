// Behaviour held here: what a build already says, offered as answers the person confirms with one press.
import { describe, expect, it } from 'vitest';
import { impliedAnswers, IMPLIABLE } from '../src';

const kit = (kind: 'ads' | 'analytics' | 'login' | 'crash') => ({ kind, name: `${kind} kit`, vendor: 'v' });
const android = (kits: ReturnType<typeof kit>[]) => ({ kind: 'apk', kits } as never);
const ios = (kits: ReturnType<typeof kit>[]) => ({ kind: 'ipa', kits } as never);

describe('answers a build already gives', () => {
  it('offers a yes for ad data when the Android build holds an ads kit, with the reason', () => {
    const r = impliedAnswers({ android: android([kit('ads')]), answers: {} });
    expect(r).toEqual([{ id: 'google.dataFormAds', value: true, because: 'The build holds an ads kit.' }]);
  });
  it('offers analytics, and a login answer for each store, from the kits of that build', () => {
    expect(impliedAnswers({ android: android([kit('analytics')]), answers: {} }).map((x) => x.id)).toEqual(['google.dataFormAnalytics']);
    expect(impliedAnswers({ ios: ios([kit('login')]), answers: {} }).map((x) => x.id)).toEqual(['apple.hasLogin', 'apple.thirdPartyLogin']);
  });
  it('never offers a no: a build can show that something is there, not that it is missing', () => {
    expect(impliedAnswers({ android: android([]), ios: ios([]), answers: {} })).toEqual([]);
    expect(impliedAnswers({ android: android([kit('crash')]), answers: {} })).toEqual([]);
  });
  it('leaves a question alone that the team has answered, whatever the answer', () => {
    const answers = { 'google.dataFormAds': { value: false, answeredAt: '2026-01-01' } };
    expect(impliedAnswers({ android: android([kit('ads')]), answers })).toEqual([]);
  });
  it('offers nothing with no build', () => {
    expect(impliedAnswers({ answers: {} })).toEqual([]);
  });
});

describe('how many questions a build can answer', () => {
  it('names the four questions that a kit in a build can answer, and no more', () => {
    expect(IMPLIABLE).toEqual(['google.dataFormAds', 'google.dataFormAnalytics', 'apple.hasLogin', 'apple.thirdPartyLogin']);
  });
  it('is every question that impliedAnswers can ever offer', () => {
    const all = impliedAnswers({ android: android([kit('ads'), kit('analytics')]), ios: ios([kit('login')]), answers: {} }).map((x) => x.id).sort();
    expect(all).toEqual([...IMPLIABLE].sort());
  });
});
