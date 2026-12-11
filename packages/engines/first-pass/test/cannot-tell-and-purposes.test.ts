// Behaviour held here: cannot tell and purposes.
import { describe, expect, it, beforeAll } from 'vitest';
import {
  RULE_BY_ID, runRule, runPacks, verdict, rejectionMemory, staleAnswers, compareVersions, parseNotes, releaseNotesTruth, rejectionFilingProblems, bundleStem,
  readApk, readIpa, readForgeManifest, parsePlist, decodeAxml, readElf, textSignals, type Context, type WorkItem,
} from '../src';
import { writeZip } from '../src/readers/zip';
import { encodeAxml } from '../src/readers/axml';
import { writeBinaryPlist } from '../src/readers/plist';
import { makeElf } from '../src/readers/elf';
import { makeApk, makeIpa, apkWithAds, SAMPLE_REJECTIONS } from '../src/fixtures';
import { goodContext, clone, setAns, delAns } from './helpers';

const enc = (s: string) => new TextEncoder().encode(s);
let good: Context;
beforeAll(async () => { good = await goodContext(); });
const one = (id: string, ctx: Context) => runRule(RULE_BY_ID[id], ctx)[0];

describe('"cannot tell" counts as a MUST, whatever the rule level', () => {
  it('K6 (a WARN rule) blocks when its answer is missing', () => {
    const ctx = clone(good);
    delAns(ctx, 'marketplace.listingText');
    expect(one('K6', ctx)).toMatchObject({ status: 'cannot_tell', level: 'MUST', blocks: true });
  });
  it('a check that throws blocks', () => {
    const rule = { ...RULE_BY_ID.K6, check: () => { throw new Error('boom'); } };
    expect(runRule(rule, good)[0]).toMatchObject({ status: 'cannot_tell', blocks: true });
  });
});

describe('an unreadable or missing build part is "cannot tell", never a pass', () => {
  it('G2 when a library could not be read', () => {
    const ctx = clone(good);
    ctx.android!.libs[0].segmentsAligned = null;
    expect(one('G2', ctx)).toMatchObject({ status: 'cannot_tell', blocks: true });
  });
  it('G2 when a stored library has no zip alignment reading', () => {
    const ctx = clone(good);
    ctx.android!.libs[0].zipAligned = null;
    expect(one('G2', ctx).status).toBe('cannot_tell');
  });
  it('G3 with no APK dropped', () => {
    const ctx = clone(good);
    ctx.android = undefined;
    expect(one('G3', ctx)).toMatchObject({ status: 'cannot_tell' });
  });
  it('Z5 when no code file could be read', () => {
    const ctx = clone(good);
    ctx.android!.dexFiles = [];
    expect(one('Z5', ctx).status).toBe('cannot_tell');
  });
  it('A2 and A5 when Info.plist did not parse', () => {
    const ctx = clone(good);
    ctx.ios!.infoParsed = false;
    expect(one('A2', ctx).status).toBe('cannot_tell');
    expect(one('A5', ctx).status).toBe('cannot_tell');
  });
  it('H3 when the manifest did not parse', () => {
    const ctx = clone(good);
    ctx.android!.manifestParsed = false;
    expect(one('H3', ctx).status).toBe('cannot_tell');
  });
});

describe('A5 purpose strings', () => {
  it('warns when the build uses the camera and has no camera text', () => {
    const ctx = clone(good);
    delete ctx.ios!.usageStrings.NSCameraUsageDescription;
    ctx.ios!.signals.permissionApis = ['NSCameraUsageDescription'];
    expect(one('A5', ctx)).toMatchObject({ status: 'fail', level: 'WARN', blocks: false });
    expect(one('A5', ctx).message).toContain('camera text is missing');
  });
  it('the tracking text is exempt from the example test only, not from the length test', () => {
    const ctx = clone(good);
    ctx.ios!.usageStrings.NSUserTrackingUsageDescription = 'To show ads you may like.';
    expect(one('A5', ctx)).toMatchObject({ status: 'fail', level: 'INFO' });
    ctx.ios!.usageStrings.NSUserTrackingUsageDescription = 'Your device id lets us show ads that fit what you play, and measure whether they worked.';
    expect(one('A5', ctx).status).toBe('pass');
  });
  it('a custom text that has "would like" in it is not a default', () => {
    const ctx = clone(good);
    ctx.ios!.usageStrings.NSCameraUsageDescription = 'Pocket Garden uses the camera so you can scan a plant. You would like the result, for example a fern name.';
    expect(one('A5', ctx).status).toBe('pass');
    ctx.ios!.usageStrings.NSCameraUsageDescription = 'This app would like to access the camera.';
    expect(one('A5', ctx)).toMatchObject({ status: 'fail', blocks: true });
  });
  it('finds permission APIs in program text', () => {
    expect(textSignals('AVCaptureDevice requestAccess; CLLocationManager').permissionApis).toEqual(['NSCameraUsageDescription', 'NSLocationWhenInUseUsageDescription']);
  });
});

describe('privacy files inside frameworks are read', () => {
  const base = { bundleId: 'a.b', version: '1', build: '1', privacy: { tracking: false, domains: [], apis: [] } };
  it('lists every framework manifest with its own reading', async () => {
    const f = await readIpa(makeIpa({ ...base, frameworks: [{ name: 'Good', privacy: true }, { name: 'Bad', privacy: 'broken' }, { name: 'None' }] }));
    expect(f.frameworkPrivacy.map((x) => [x.path, x.privacy.parsed])).toEqual([['Frameworks/Bad.framework/PrivacyInfo.xcprivacy', false], ['Frameworks/Good.framework/PrivacyInfo.xcprivacy', true]]);
  });
  it('A9 fails for a framework file that does not parse', async () => {
    const ctx = clone(good);
    ctx.ios = await readIpa(makeIpa({ ...base, frameworks: [{ name: 'Bad', privacy: 'broken' }] }));
    expect(one('A9', ctx)).toMatchObject({ status: 'fail' });
    expect(one('A9', ctx).message).toContain('Bad.framework');
  });
  it('A10 fails for a framework whose tracking flag and domains disagree', async () => {
    const ctx = clone(good);
    ctx.ios = await readIpa(makeIpa({ ...base, frameworks: [{ name: 'Ads', privacy: { tracking: false, domains: ['x.example.invalid'] } }] }));
    expect(one('A10', ctx).message).toContain('Ads.framework');
  });
  it('A11 fails for a framework that declares a category with no reason', async () => {
    const ctx = clone(good);
    ctx.ios = await readIpa(makeIpa({ ...base, frameworks: [{ name: 'Kit', privacy: { apis: [{ category: 'NSPrivacyAccessedAPICategoryDiskSpace', reasons: [] }] } }] }));
    expect(one('A11', ctx).message).toContain('Kit.framework');
  });
});

describe('the plist reader does not crash on real files', () => {
  const xml = (body: string) => enc(`<?xml version="1.0"?><plist version="1.0">${body}</plist>`);
  it('self closing data, key, integer, real and date tags', () => {
    expect(parsePlist(xml('<dict><key>a</key><data/><key>b</key><integer/><key>c</key><real/><key>d</key><date/><key>e</key><string>x</string></dict>'))).toMatchObject({ e: 'x' });
  });
  it('a truncated file is a PlistError, not a TypeError', () => {
    expect(() => parsePlist(xml('<dict><key>a</key><array><string>x</string>'))).toThrowError(/PlistError|plist|end/i);
    try { parsePlist(xml('<dict><key>a</key><array>')); } catch (e) { expect((e as Error).name).toBe('PlistError'); }
  });
  it('a binary plist with an offset past the end is a PlistError', () => {
    const b = writeBinaryPlist({ a: 'x' });
    const bad = new Uint8Array(b);
    bad[bad.length - 32 + 28] = 0xff; // offset table position moves past the file
    expect(() => parsePlist(bad)).toThrowError(/Plist|range|offset/i);
  });
  it('a binary plist that points at itself does not loop', () => {
    const b = writeBinaryPlist([['x']]);
    const arr = new Uint8Array(b);
    // object 0 is the outer array. Make its first reference point at object 0.
    const outerAt = 8; // right after the magic
    arr[outerAt + 1 + 1] = 0;
    arr[outerAt + 1 + 0] = 0;
    expect(() => parsePlist(arr)).toThrowError(/Plist|loop|deep/i);
  });
});

describe('binary manifest edge cases', () => {
  it('a truncated manifest is an AxmlError, never a RangeError', () => {
    const full = encodeAxml({ name: 'manifest', attrs: { package: 'a.b' }, children: [] });
    for (const cut of [10, 40, full.length - 7]) {
      try { decodeAxml(full.slice(0, cut)); } catch (e) { expect((e as Error).name).toBe('AxmlError'); }
    }
    expect(() => decodeAxml(full.slice(0, 40))).toThrowError(/Axml|Damaged|manifest/i);
  });
  it('readApk lists a damaged manifest in notRead instead of crashing', async () => {
    const full = encodeAxml({ name: 'manifest', attrs: { package: 'a.b' }, children: [] });
    const apk = writeZip([{ name: 'AndroidManifest.xml', data: full.slice(0, 50) }]);
    expect((await readApk(apk)).notRead.join(' ')).toMatch(/manifest/);
  });
  it('a UTF-8 string pool is read', () => {
    const root = decodeAxml(encodeAxml({ name: 'manifest', attrs: { package: 'café.app', versionCode: 3 }, children: [] }, { utf8: true }));
    expect(root.attrs).toMatchObject({ package: 'café.app', versionCode: 3 });
  });
  it('attribute names that are empty in the pool are found through the resource map', () => {
    const root = decodeAxml(encodeAxml({ name: 'manifest', attrs: { versionCode: 7, versionName: '1.2' }, children: [{ name: 'uses-sdk', attrs: { targetSdkVersion: 36, minSdkVersion: 26 }, children: [] }] }, { resourceIds: true }));
    expect(root.attrs).toMatchObject({ versionCode: 7, versionName: '1.2' });
    expect(root.children[0].attrs).toMatchObject({ targetSdkVersion: 36, minSdkVersion: 26 });
  });
  it('an attribute in another namespace does not clobber the Android one', () => {
    const root = decodeAxml(encodeAxml({ name: 'manifest', attrs: { 'tools:name': 'wrong', name: 'right' }, children: [] }, { namespaces: true }));
    expect(root.attrs.name).toBe('right');
  });
  it('uses-permission-sdk-23 counts as a permission', async () => {
    const apk = writeZip([{ name: 'AndroidManifest.xml', data: encodeAxml({ name: 'manifest', attrs: { package: 'a.b', versionCode: 1, versionName: '1' }, children: [{ name: 'uses-permission-sdk-23', attrs: { name: 'android.permission.CAMERA' }, children: [] }, { name: 'uses-sdk', attrs: { targetSdkVersion: 36 }, children: [] }] }) }]);
    expect((await readApk(apk)).permissions).toEqual(['android.permission.CAMERA']);
  });
});

describe('zip and ELF', () => {
  it('a zip comment that holds the end signature does not fool the reader', async () => {
    const z = makeApk({ packageName: 'a.b', versionCode: 1, versionName: '1', targetSdk: 36 });
    const withComment = new Uint8Array([...z, ...enc('PK\x05\x06 trailing words')]);
    // the real end record says the comment length is 0, so the file is damaged for strict readers; we only need: no crash, plain error or a read
    await expect(readApk(withComment).then(() => 'read', (e) => (e as Error).name)).resolves.toMatch(/read|BuildError/);
  });
  it('an entry that runs past the end of the file is a BuildError note, not a TypeError', async () => {
    const z = writeZip([{ name: 'AndroidManifest.xml', data: encodeAxml({ name: 'manifest', attrs: { package: 'a.b' }, children: [] }) }, { name: 'classes.dex', data: enc('x'.repeat(200)) }]);
    // cut the middle of the file but keep the end record: sizes now point outside
    const bad = new Uint8Array([...z.slice(0, 60), ...z.slice(z.length - 300)]);
    await expect(readApk(bad).then(() => 'read', (e) => (e as Error).name)).resolves.toMatch(/read|BuildError/);
  });
  it('a corrupt deflate entry goes to notRead', async () => {
    const z = writeZip([{ name: 'AndroidManifest.xml', data: encodeAxml({ name: 'manifest', attrs: { package: 'a.b', versionCode: 1, versionName: '1' }, children: [{ name: 'uses-sdk', attrs: { targetSdkVersion: 36 }, children: [] }] }) }, { name: 'classes.dex', data: enc('x'.repeat(200)) }]);
    // mark classes.dex as deflate in both headers while its bytes are not deflate data
    const bad = new Uint8Array(z);
    const dv = new DataView(bad.buffer);
    for (let i = 0; i < bad.length - 4; i++) {
      if (dv.getUint32(i, true) === 0x04034b50 || dv.getUint32(i, true) === 0x02014b50) {
        const nameAt = i + (dv.getUint32(i, true) === 0x04034b50 ? 30 : 46);
        if (new TextDecoder().decode(bad.subarray(nameAt, nameAt + 11)) === 'classes.dex') dv.setUint16(i + (dv.getUint32(i, true) === 0x04034b50 ? 8 : 10), 8, true);
      }
    }
    const f = await readApk(bad);
    expect(f.notRead.join(' ')).toMatch(/classes\.dex/);
  });
  it('an ELF with a tiny program header size is not ok, and does not throw', () => {
    const e = makeElf({ aligns: [16384] });
    new DataView(e.buffer).setUint16(0x36, 8, true);
    expect(readElf(e)).toMatchObject({ ok: false });
  });
});

describe('the team\'s answer decides over a program text signal', () => {
  it('A1: "no login" with a sign in call in the program text is a WARN, not a blocker', () => {
    const ctx = clone(good);
    setAns(ctx, 'apple.hasLogin', false);
    expect(one('A1', ctx)).toMatchObject({ status: 'fail', level: 'WARN', blocks: false });
  });
  it('A6 the same', () => {
    const ctx = clone(good);
    setAns(ctx, 'apple.accountCreation', false);
    expect(one('A6', ctx)).toMatchObject({ level: 'WARN', blocks: false });
  });
  it('A4: a third party login kit in Frameworks with the answer "none" is a blocker', () => {
    const ctx = clone(good);
    ctx.ios!.kits = [{ kind: 'login', name: 'a login kit' }];
    setAns(ctx, 'apple.thirdPartyLogin', false);
    expect(one('A4', ctx)).toMatchObject({ status: 'fail', blocks: true });
  });
  it('A4: only a program text hint with the answer "none" is a WARN', () => {
    const ctx = clone(good);
    ctx.ios!.signals.thirdPartyLogin = true;
    setAns(ctx, 'apple.thirdPartyLogin', false);
    expect(one('A4', ctx)).toMatchObject({ level: 'WARN', blocks: false });
  });
});

describe('bundle id stems', () => {
  it('ignores the app word, the org and the variant words', () => {
    expect(bundleStem('com.co.game')).toBe(bundleStem('com.co.game.lite'));
    expect(bundleStem('com.co.foo.lite')).not.toBe(bundleStem('com.co.bar.pro'));
    expect(bundleStem('net.pocketgarden.app')).toBe(bundleStem('net.pocketgarden.app2'));
    expect(bundleStem('net.one.app')).not.toBe(bundleStem('net.two.app'));
  });
  it('A3 does not call two unrelated apps twins', () => {
    const ctx = clone(good);
    setAns(ctx, 'apple.bundleIds', ['net.pocketgarden.app', 'net.other.app']);
    expect(one('A3', ctx).status).toBe('pass');
    setAns(ctx, 'apple.bundleIds', ['com.co.foo.lite', 'com.co.bar.pro']);
    expect(one('A3', ctx).status).toBe('pass');
  });
});

describe('the Forge manifest rules', () => {
  const man = (extra: string) => readForgeManifest(`modules:\n  rovo:action:\n${extra}\napp:\n  runtime:\n    name: nodejs24.x\n`);
  it('reads rovo:action modules', () => {
    expect(man('    - key: file-thing\n      name: File thing\n      actionVerb: CREATE').actions).toHaveLength(1);
  });
  it('K8 does not call "get-settings" or "read-profile" a writer', () => {
    const ctx = clone(good);
    ctx.forge = man('    - key: get-settings\n      name: Get settings\n      actionVerb: GET\n    - key: read-profile\n      name: Read profile\n      actionVerb: GET\n    - key: get-address\n      name: Get address\n      actionVerb: GET');
    expect(one('K8', ctx).status).toBe('pass');
  });
  it('K8 flags a writer marked GET, and an action with no verb', () => {
    const ctx = clone(good);
    ctx.forge = man('    - key: createIssue\n      name: Create issue\n      actionVerb: GET');
    expect(one('K8', ctx).status).toBe('fail');
    ctx.forge = man('    - key: summarise\n      name: Summarise');
    expect(one('K8', ctx)).toMatchObject({ status: 'fail' });
    expect(one('K8', ctx).message).toContain('no verb');
  });
  it('K10 needs a tag of 8 characters or fewer and a description', () => {
    const ctx = clone(good);
    ctx.now = new Date('2027-01-06T00:00:00Z');
    ctx.forge = readForgeManifest('modules:\n  rovo:mcp:\n    - key: m\napp:\n  rovo:\n    tag: waytoolongtag\n    description: ok\n');
    expect(one('K10', ctx)).toMatchObject({ status: 'fail' });
    ctx.forge = readForgeManifest('modules:\n  rovo:mcp:\n    - key: m\napp:\n  rovo: {}\n');
    expect(one('K10', ctx).status).toBe('fail');
    ctx.forge = readForgeManifest('modules:\n  rovo:mcp:\n    - key: m\napp:\n  rovo:\n    tag: firstpas\n    description: Checks a build\n');
    expect(one('K10', ctx).status).toBe('pass');
  });
  it('K2 matches whole words, and every mark', () => {
    const ctx = clone(good);
    setAns(ctx, 'marketplace.name', 'Garden Helper for Jira Jira');
    expect(one('K2', ctx).status).toBe('fail');
    setAns(ctx, 'marketplace.name', 'Prorovo Tools');
    expect(one('K2', ctx).status).toBe('pass');
  });
});

describe('release notes, rejection memory, answers', () => {
  const items: WorkItem[] = [
    { key: 'PG-1', summary: 'a', tags: [], done: true, resolvedAt: '2026-11-01T00:00:00Z', version: '2.4.0' },
    { key: 'PG-2', summary: 'b', tags: [], done: false, version: '2.4.0' },
  ];
  it('checks every key on a line', () => {
    const p = releaseNotesTruth(parseNotes('- Two things (PG-1, PG-2)'), items, '2.4.0');
    expect(p).toEqual([{ line: 'Two things (PG-1, PG-2)', problem: 'PG-2 is not Done.' }]);
  });
  it('a skipped or "cannot tell" rule is not "checked again"', () => {
    const res = runPacks({ ...good, ios: { ...good.ios!, privacy: { found: false, parsed: false, trackingDomains: [], accessedApis: [] } } }, ['apple'], SAMPLE_REJECTIONS);
    const mem = rejectionMemory([{ ...SAMPLE_REJECTIONS[0], ruleId: 'A10' }], res);
    expect(mem.line).toBe('Rules you failed before: 0 of 1 checked again.');
  });
  it('the stale answer names the most recently finished item, and v10 is later than v2', () => {
    const answers = { 'apple.hasLogin': { value: true, answeredAt: '2026-10-01T00:00:00Z', version: '2.4.0' } };
    const mk = (key: string, at: string): WorkItem => ({ key, summary: '', tags: ['sign-in'], done: true, resolvedAt: at, version: '2.4.0' });
    expect(staleAnswers(answers, [mk('A-1', '2026-11-01T00:00:00Z'), mk('A-2', '2026-11-20T00:00:00Z'), mk('A-3', '2026-11-10T00:00:00Z')])[0].because.key).toBe('A-2');
    expect(compareVersions('v10.0.0', 'v2.4.0')).toBe(1);
    const a2 = { 'google.deletionUrl': { value: 'x', answeredAt: '2026-10-01T00:00:00Z' } };
    expect(staleAnswers(a2, [mk('A-1', '2026-11-01T00:00:00Z')])).toHaveLength(1);
  });
  it('G1, PC1 and PC2 ask before they fail', () => {
    const c1 = clone(good);
    delAns(c1, 'google.formFactor');
    c1.android!.targetSdk = 35;
    expect(one('G1', c1).status).toBe('cannot_tell');
    const c2 = clone(good);
    setAns(c2, 'pc.aiShipped', 'yes');
    delAns(c2, 'pc.aiShippedDetail');
    expect(one('PC1', c2).status).toBe('cannot_tell');
    const c3 = clone(good);
    setAns(c3, 'pc.liveModel', true);
    delAns(c3, 'pc.guardrailText');
    expect(one('PC2', c3).status).toBe('cannot_tell');
  });
});

describe('wording and small checks', () => {
  it('A8 reads "no block control", not "no a block control"', () => {
    const ctx = clone(good);
    setAns(ctx, 'apple.userContent', 'public');
    setAns(ctx, 'apple.blockControl', false);
    expect(one('A8', ctx).message).toBe('User content is public, and the app has no block control.');
  });
  it('A11 refuses an empty or malformed reason code', () => {
    const ctx = clone(good);
    ctx.ios!.privacy.accessedApis = [{ category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: [''] }];
    expect(one('A11', ctx).status).toBe('fail');
    ctx.ios!.privacy.accessedApis = [{ category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['FAKE'] }];
    expect(one('A11', ctx).status).toBe('fail');
  });
  it('H2 also checks the kit version against the team list', () => {
    const ctx = clone(good);
    setAns(ctx, 'headset.sdkVersion', '60.0');
    setAns(ctx, 'headset.supportedSdkVersions', ['70.0', '71.0']);
    expect(one('H2', ctx).status).toBe('fail');
    setAns(ctx, 'headset.sdkVersion', '70.0');
    expect(one('H2', ctx).status).toBe('pass');
  });
});

describe('a rejection is filed only when the rule is in the packs and the quote is in the text', () => {
  const text = 'Guideline 5.1.1(ii) - Legal.\nYour camera text did not explain the use.';
  it('refuses an unknown rule id', () => expect(rejectionFilingProblems({ pastedText: text, ruleId: '9.9.9' })).toEqual(['"9.9.9" is not a rule in the packs']));
  it('refuses a quote that is not in the text', () => expect(rejectionFilingProblems({ pastedText: text, ruleId: 'A5', quote: 'The app crashed on launch' })).toEqual(['The quoted line is not in the pasted text']));
  it('accepts a quote that is in the text, ignoring spacing and case', () => expect(rejectionFilingProblems({ pastedText: text, ruleId: 'A5', quote: 'your CAMERA text   did not explain' })).toEqual([]));
  it('refuses an empty quote', () => expect(rejectionFilingProblems({ pastedText: text, ruleId: 'A5', quote: ' ' })).toHaveLength(1));
});

describe('apk reading of a good build still works', () => {
  it('the sample apk', async () => expect((await readApk(apkWithAds())).versionCode).toBe(240));
});
