// A5 was measured on 98 real usage texts, labelled by hand (docs/submission/first-pass/a5-labelled.json). The short or
// no-example check was right for 8 of the 85 texts it flagged, so it is a hint now, not a warning. A text that only
// restates the permission is still a default.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readIpa, runPacks } from '../src';
import { ipaClean } from '../src/fixtures';

const set = JSON.parse(readFileSync(new URL('../../../../docs/submission/first-pass/a5-labelled.json', import.meta.url), 'utf8'));
const base = await readIpa(ipaClean());
const a5 = (key: string, text: string) => {
  const ios = { ...base, usageStrings: { [key]: text }, signals: { ...base.signals, permissionApis: [] } };
  return runPacks({ ios, answers: {}, links: {}, now: new Date('2026-12-09T00:00:00Z') } as any, ['apple']).filter((r: any) => r.ruleId === 'A5');
};
const top = (key: string, text: string) => a5(key, text).find((r: any) => !r.secondary)!;

describe('A5 on texts that explain a purpose', () => {
  it('a short text that says what it is for is not a warning', () => {
    const r = top('NSPhotoLibraryUsageDescription', 'Aidoku needs permission to save pages in your photo library');
    expect(['pass', 'fail']).toContain(r.status);
    if (r.status === 'fail') expect(r.level).toBe('INFO');
  });
  it('a text with a purpose and no example word is not a warning', () => {
    const r = top('NSLocalNetworkUsageDescription', 'Metrolist uses the local network to find nearby cast devices.');
    expect(r.status === 'pass' || r.level === 'INFO').toBe(true);
  });
});

describe('A5 on texts that only restate the permission', () => {
  it.each([
    ['NSCalendarsUsageDescription', 'The app needs to access your calendar.'],
    ['NSMicrophoneUsageDescription', 'The app needs access to your microphone.'],
    ['NSPhotoLibraryUsageDescription', 'Usage images'],
    ['NSPhotoLibraryUsageDescription', ''],
    ['NSPhotoLibraryUsageDescription', 'Allow Runner to access your photos.'],
  ])('%s: %s is a default', (key, text) => {
    const r = top(key, text);
    expect(r.status).toBe('fail');
    expect(r.level).toBe('MUST');
  });
  it('a text with a purpose after "needs access" is not a default', () => {
    expect(top('NSCameraUsageDescription', 'The app needs access to your camera to scan barcodes.').level).not.toBe('MUST');
  });
});

describe('A5 against the hand labels', () => {
  const rows = set.items.map((it: any) => ({ it, r: top(it.key, it.text) }));
  it('every text flagged as a default (a blocker) was labelled weak', () => {
    const wrong = rows.filter(({ it, r }: any) => r.status === 'fail' && r.level === 'MUST' && it.label !== 'weak');
    expect(wrong.map(({ it }: any) => it.text)).toEqual([]);
  });
  it('at least 15 of the 16 texts labelled weak are a blocker', () => {
    const hit = rows.filter(({ it, r }: any) => it.label === 'weak' && r.status === 'fail' && r.level === 'MUST').length;
    expect(hit).toBeGreaterThanOrEqual(15);
  });
  it('no text labelled fine is a warning', () => {
    const wrong = rows.filter(({ it, r }: any) => it.label === 'ok' && r.status === 'fail' && r.level === 'WARN');
    expect(wrong.length).toBe(0);
  });
});
