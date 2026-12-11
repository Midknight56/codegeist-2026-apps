// Behaviour held here: large binaries.
import { describe, expect, it } from 'vitest';
import { readIpa, scanBytes, textSignals, writeZip, zipEntries, zipEntry } from '../src';
import { ipaClean } from '../src/fixtures';

const enc = (s: string) => new TextEncoder().encode(s);

describe('a large binary is read a piece at a time', () => {
  it('finds what lies across the border of two pieces', () => {
    const bytes = new Uint8Array(3000).fill(32);
    bytes.set(enc('NSUserDefaults'), 995);
    bytes.set(enc('com.applovin.sdk'), 2500);
    const r = scanBytes(bytes, 1000);
    expect(r.signals.apis).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
    expect(r.kits.map((k) => k.vendor)).toContain('AppLovin');
  });
});

describe('names inside machine code', () => {
  const apis = (t: string) => textSignals(t).apis.join(' ');
  it('reads a symbol, not a run of letters inside another word', () => {
    expect(apis('\0_statfs\0')).toContain('DiskSpace');
    expect(apis('\0_fstat\0')).toContain('FileTimestamp');
    expect(apis('myfstatistics outfstat_x thestatfsize')).toBe('');
  });
  it('knows native sign in calls too', () => {
    expect(textSignals('signInWithCredential:completion:').signIn).toBe(true);
    expect(textSignals('FIRAuth').signIn).toBe(true);
  });
});

describe('a privacy file in a bundle inside a framework counts for that framework', () => {
  it('does not fail a framework that declares there', async () => {
    const base = ipaClean();
    const files = await Promise.all(zipEntries(base).map(async (e) => ({ name: e.name, data: (await zipEntry(base, zipEntries(base), e.name))! })));
    const app = /^Payload\/[^/]+\.app\//.exec(files[0].name)![0];
    const privacy = '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>NSPrivacyAccessedAPITypes</key><array><dict><key>NSPrivacyAccessedAPIType</key><string>NSPrivacyAccessedAPICategoryUserDefaults</string><key>NSPrivacyAccessedAPITypeReasons</key><array><string>CA92.1</string></array></dict></array></dict></plist>';
    files.push({ name: `${app}Frameworks/Kit.framework/Kit`, data: enc('NSUserDefaults') }, { name: `${app}Frameworks/Kit.framework/Kit.bundle/PrivacyInfo.xcprivacy`, data: enc(privacy) });
    expect((await readIpa(writeZip(files))).frameworkUndeclared).toEqual([]);
  });
});
