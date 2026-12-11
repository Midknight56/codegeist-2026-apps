import { describe, expect, it } from 'vitest';
import { readApk, readIpa, BuildError, readForgeManifest, zipEntries, parsePlist, decodeAxml, readElf, readDex, textSignals } from '../src';
import { writeZip } from '../src/readers/zip';
import { encodeAxml } from '../src/readers/axml';
import { writeBinaryPlist, writeXmlPlist } from '../src/readers/plist';
import { makeElf } from '../src/readers/elf';
import { makeDex } from '../src/readers/dex';
import { makeApk, makeIpa, apkWithAds, ipaWithFaults, ipaClean, CAMERA_DEFAULT } from '../src/fixtures';
import { FORGE_MANIFEST } from './helpers';
import { AAB_MANIFEST } from './aab-manifest';

const enc = (s: string) => new TextEncoder().encode(s);

describe('zip', () => {
  it('reads the directory and the entries it wrote', async () => {
    const z = writeZip([{ name: 'a.txt', data: enc('hello') }, { name: 'dir/b.bin', data: new Uint8Array([1, 2, 3]) }]);
    const e = zipEntries(z);
    expect(e.map((x) => x.name)).toEqual(['a.txt', 'dir/b.bin']);
    expect(e[1].size).toBe(3);
  });
  it('says what is wrong with a file that is not a zip', async () => {
    await expect(readApk(enc('this is not a zip file at all, just text'))).rejects.toThrow(/not a build we can read/);
  });
  it('reads a deflate entry made by the platform', async () => {
    // build a zip with one deflated entry using CompressionStream
    const data = enc('x'.repeat(5000));
    const comp = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const name = enc('d.txt');
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, 8, true); lv.setUint32(18, comp.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, 8, true); cv.setUint32(20, comp.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true);
    cd.set(name, 46);
    const eo = new Uint8Array(22);
    const ev = new DataView(eo.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, cd.length, true); ev.setUint32(16, lh.length + comp.length, true);
    const zip = new Uint8Array([...lh, ...comp, ...cd, ...eo]);
    const { zipEntry } = await import('../src/readers/zip');
    const out = await zipEntry(zip, zipEntries(zip), 'd.txt');
    expect(new TextDecoder().decode(out!)).toBe(data.length === 5000 ? 'x'.repeat(5000) : '');
  });
});

describe('Android binary manifest', () => {
  it('round trips attributes of all kinds', () => {
    const root = decodeAxml(encodeAxml({ name: 'manifest', attrs: { package: 'a.b', versionCode: 7, flag: true }, children: [{ name: 'uses-sdk', attrs: { targetSdkVersion: 36 }, children: [] }] }));
    expect(root.attrs).toMatchObject({ package: 'a.b', versionCode: 7, flag: true });
    expect(root.children[0].attrs.targetSdkVersion).toBe(36);
  });
  it('refuses a file that is not binary XML', () => {
    expect(() => decodeAxml(enc('<manifest/>'))).toThrow(/Not Android binary XML/);
  });
});

describe('plist', () => {
  const doc = { CFBundleIdentifier: 'a.b', n: 12, flag: true, off: false, list: ['x', 'y'], nested: { k: 'v & <w>' } };
  it('reads a text plist', () => expect(parsePlist(enc(writeXmlPlist(doc)))).toEqual(doc));
  it('reads a binary plist', () => expect(parsePlist(writeBinaryPlist(doc))).toEqual(doc));
  it('reads a binary plist with a non ASCII string', () => expect(parsePlist(writeBinaryPlist({ t: 'café – jardín' }))).toEqual({ t: 'café – jardín' }));
  it('a text and a binary plist give the same facts in an IPA', async () => {
    const base = { bundleId: 'a.b', version: '1.0.0', build: '5', usage: { NSCameraUsageDescription: 'x' } };
    const a = await readIpa(makeIpa({ ...base }));
    const b = await readIpa(makeIpa({ ...base, binaryPlist: true }));
    expect({ ...a, size: 0 }).toEqual({ ...b, size: 0 });
    expect(a.bundleId).toBe('a.b');
  });
});

describe('ELF program headers', () => {
  it('reads a library aligned to 16 KB', () => {
    const e = readElf(makeElf({ aligns: [16384, 16384] }));
    expect(e).toMatchObject({ ok: true, machine: 'arm64', aligned16k: true });
    expect(e.loads).toHaveLength(2);
  });
  it('reads a library aligned to 4 KB', () => {
    expect(readElf(makeElf({ aligns: [4096, 16384] })).aligned16k).toBe(false);
    expect(readElf(makeElf({ aligns: [4096], machine: 'x86_64' }))).toMatchObject({ machine: 'x86_64', aligned16k: false });
  });
  it('says so for a file that is not ELF', () => expect(readElf(enc('nope'.repeat(30)))).toMatchObject({ ok: false }));
});

describe('dex', () => {
  it('reads the method count', () => expect(readDex(makeDex(41200))).toEqual({ ok: true, methods: 41200 }));
  it('refuses other files', () => expect(readDex(new Uint8Array(200)).ok).toBe(false));
});

describe('APK', () => {
  it('reads the manifest, the libraries, the code files and the kits', async () => {
    const a = await readApk(apkWithAds());
    expect(a).toMatchObject({ packageName: 'net.pocketgarden.app', versionCode: 240, versionName: '2.4.0', targetSdk: 36, abis: ['arm64-v8a'] });
    expect(a.permissions).toEqual(['android.permission.INTERNET']);
    expect(a.dexFiles).toEqual([{ name: 'classes.dex', methods: 41200 }]);
    expect(a.libs[0]).toMatchObject({ segmentsAligned: true, zipAligned: true, stored: true, machine: 'arm64' });
    expect(a.kits.map((k) => k.kind)).toContain('ads');
  });
  it('sees a library whose segments are 4 KB aligned and whose zip offset is not 16 KB aligned', async () => {
    const a = await readApk(makeApk({ packageName: 'a.b', versionCode: 1, versionName: '1', targetSdk: 36, libs: [{ abi: 'arm64-v8a', aligns: [4096] }] }));
    expect(a.libs[0].segmentsAligned).toBe(false);
    expect(a.libs[0].zipAligned).toBe(false);
  });
  it('lists what it could not read', async () => {
    const a = await readApk(makeApk({ packageName: 'a.b', versionCode: 1, versionName: '1' }));
    expect(a.notRead.join(' ')).toMatch(/target level/);
  });
  const bundle = (manifest: Uint8Array) => writeZip([
    { name: 'BundleConfig.pb', data: enc('x') },
    { name: 'base/manifest/AndroidManifest.xml', data: manifest },
    { name: 'base/dex/classes.dex', data: makeDex(120, 'Lcom/google/android/gms/ads/MobileAds;') },
    { name: 'base/lib/arm64-v8a/libgame.so', data: makeElf({ aligns: [4096] }) },
  ]);
  it('reads an app bundle: the manifest as Protocol Buffers, the libraries and the program files under base/', async () => {
    const a = await readApk(bundle(AAB_MANIFEST));
    expect(a).toMatchObject({ kind: 'apk', bundle: true, manifestParsed: true, packageName: 'net.example.garden', versionCode: 42, versionName: '2.4.0', targetSdk: 35, minSdk: 24 });
    expect(a.permissions).toEqual(['android.permission.INTERNET', 'android.permission.CAMERA']);
    expect(a.abis).toEqual(['arm64-v8a']);
    // the store cuts the APKs from a bundle, so where a file sits in the bundle says nothing
    expect(a.libs).toEqual([expect.objectContaining({ path: 'base/lib/arm64-v8a/libgame.so', segmentsAligned: false, zipAligned: null })]);
    expect(a.dexFiles).toEqual([{ name: 'base/dex/classes.dex', methods: 120 }]);
    expect(a.kits.map((k) => k.kind)).toContain('ads');
    expect(a.notRead).toEqual([]);
  });
  it('says so when the manifest of a bundle is damaged, and guesses nothing', async () => {
    for (const bad of [enc('not a message'), AAB_MANIFEST.slice(0, 200), new Uint8Array(0)]) {
      const a = await readApk(bundle(bad));
      expect(a.manifestParsed).toBe(false);
      expect(a.targetSdk).toBeUndefined();
      expect(a.notRead.join(' ')).toMatch(/manifest/);
    }
  });
  it('says what it found when the file is a zip but not a build', async () => {
    await expect(readApk(writeZip([{ name: 'readme.txt', data: enc('hi') }]))).rejects.toThrowError(BuildError);
  });
});

describe('IPA', () => {
  it('reads identity, texts, modes, privacy file, frameworks and signals', async () => {
    const i = await readIpa(ipaWithFaults());
    expect(i).toMatchObject({ bundleId: 'net.pocketgarden.app', version: '2.4.0', build: '240', backgroundModes: ['audio'] });
    expect(i.usageStrings.NSCameraUsageDescription).toBe(CAMERA_DEFAULT);
    expect(i.privacy).toMatchObject({ found: true, parsed: true, tracking: false });
    expect(i.privacy.trackingDomains).toHaveLength(2);
    expect(i.privacy.accessedApis[0]).toEqual({ category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] });
    expect(i.frameworks).toEqual(['PGCore.framework']);
    expect(i.signals).toMatchObject({ signIn: true, createAccount: true, deleteAccount: true, termsLink: true, thirdPartyLogin: false });
    expect(i.signals.apis).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
  });
  it('a build with no privacy file, and one with a broken one', async () => {
    expect((await readIpa(makeIpa({ bundleId: 'a.b', version: '1', build: '1', privacy: null }))).privacy.found).toBe(false);
    const broken = (await readIpa(makeIpa({ bundleId: 'a.b', version: '1', build: '1', privacy: 'broken' }))).privacy;
    expect(broken).toMatchObject({ found: true, parsed: false });
  });
  it('the clean build has no tracking domains', async () => expect((await readIpa(ipaClean())).privacy.trackingDomains).toEqual([]));
  it('refuses a zip with no app folder', async () => {
    await expect(readIpa(writeZip([{ name: 'x.txt', data: enc('x') }]))).rejects.toThrow(/Payload/);
  });
});

describe('Forge manifest', () => {
  it('reads scopes, actions, runtime and Rovo data', () => {
    const f = readForgeManifest(FORGE_MANIFEST);
    expect(f.scopes).toEqual(['read:jira-work', 'storage:app']);
    expect(f.actions.map((a) => [a.key, a.verb])).toEqual([['read-status', 'GET'], ['file-rejection', 'CREATE']]);
    expect(f).toMatchObject({ runtime: 'nodejs24.x', hasRovoMeta: true });
  });
  it('says when the file does not parse', () => expect(() => readForgeManifest('a: [')).toThrow(/does not parse/));
});

describe('text signals', () => {
  it('finds login patterns of the owner\'s own tool', () => {
    expect(textSignals('GoogleSignin.configure()').thirdPartyLogin).toBe(true);
    expect(textSignals('AppleAuthentication.signInAsync').appleLogin).toBe(true);
    expect(textSignals('nothing here')).toMatchObject({ signIn: false, deleteAccount: false, apis: [] });
  });
});
