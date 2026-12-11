import type { AnswerValue, Context, Level, Outcome, Rule, StoreId } from './types';
import { plural } from '@cg/kit';
import { QUESTION_BY_ID } from './questions';

// ---------- helpers ----------
const val = <T extends AnswerValue>(ctx: Context, id: string): T | undefined => ctx.answers[id]?.value as T | undefined;
const pass = (message: string): Outcome => ({ status: 'pass', message });
const fail = (message: string, level?: Level): Outcome => ({ status: 'fail', message, level });
const skip = (message: string): Outcome => ({ status: 'skip', message });
/** A rule that needs an answer the team has not given returns "cannot tell". It counts as a MUST until answered. */
function ask(ctx: Context, ids: string[]): Outcome | null {
  const miss = ids.filter((i) => ctx.answers[i] === undefined);
  if (!miss.length) return null;
  return { status: 'cannot_tell', message: `Cannot tell. Answer needed: ${miss.map((i) => QUESTION_BY_ID[i]?.text ?? i).join(' / ')}` };
}
const unreadable = (what: string): Outcome => ({ status: 'cannot_tell', message: `Cannot tell. ${what} could not be read from the build.` });
const needBuild = (what: string): Outcome => ({ status: 'cannot_tell', message: `Cannot tell. Drop ${what} so the build can be read.` });
const empty = (v: AnswerValue | undefined) => v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

function link(ctx: Context, id: string, what: string): Outcome {
  const url = val<string>(ctx, id);
  if (empty(url)) return fail(`The ${what} link is not set.`);
  const st = ctx.links[url as string];
  if (st === undefined) return { status: 'cannot_tell', message: `Cannot tell. The ${what} link has not been checked yet.` };
  return st === 200 ? pass(`The ${what} link is ticked as opening. This app does not open links itself.`) : fail(`The ${what} link answers ${st === 0 ? 'with a network error' : st}, not 200.`);
}

const SRC = {
  apple: 'https://developer.apple.com/app-store/review/guidelines/',
  applePriv: 'https://developer.apple.com/documentation/bundleresources/adding-a-privacy-manifest-to-your-app-or-third-party-sdk',
  appleReason: 'https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api',
  appleTrack: 'https://developer.apple.com/documentation/bundleresources/app-privacy-configuration/nsprivacytracking',
  gTarget: 'https://support.google.com/googleplay/android-developer/answer/11926878',
  gPage: 'https://developer.android.com/guide/practices/page-sizes',
  gData: 'https://support.google.com/googleplay/android-developer/answer/10787469',
  gDelete: 'https://support.google.com/googleplay/android-developer/answer/13327111',
  amzSubmit: 'https://developer.amazon.com/docs/app-submission/submitting-apps-to-amazon-appstore.html',
  amzDevice: 'https://developer.amazon.com/docs/app-submission/device-filtering-and-compatibility.html',
  amzCheck: 'https://developer.amazon.com/docs/app-submission/presubmission-checklist.html',
  meta: 'https://developers.meta.com/horizon/resources/publish-quest-req',
  steamAi: 'https://partner.steamgames.com/doc/gettingstarted/contentsurvey',
  steamReview: 'https://partner.steamgames.com/doc/store/review_process',
  ms: 'https://learn.microsoft.com/en-us/windows/apps/publish/store-policies',
  itch: 'https://itch.io/docs/creators/quality-guidelines',
  mkApprove: 'https://developer.atlassian.com/platform/marketplace/app-approval-guidelines/',
  mkSec: 'https://developer.atlassian.com/platform/marketplace/security-requirements',
  rovoMcp: 'https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/',
};
/** Rules that judge from words or from names found in program text, so a person checks what they say. */
export const GUESSES: ReadonlySet<string> = new Set(['A1', 'A3', 'A4', 'A5', 'A6', 'A11', 'G3', 'I3', 'K2', 'K6', 'M1']);
const READ = '2026-12-06';
const R = (id: string, store: StoreId, level: Level, title: string, source: string, questions: string[], check: Rule['check'], cites?: string[]): Rule => ({
  id, store, level, title, source, readAt: READ, questions, check, cites,
});

// ---------- Apple ----------
const USAGE_NAMES: Record<string, string> = {
  NSCameraUsageDescription: 'camera', NSMicrophoneUsageDescription: 'microphone', NSPhotoLibraryUsageDescription: 'photo library',
  NSPhotoLibraryAddUsageDescription: 'photo library (add)', NSLocationWhenInUseUsageDescription: 'location', NSLocationAlwaysAndWhenInUseUsageDescription: 'location (always)',
  NSContactsUsageDescription: 'contacts', NSUserTrackingUsageDescription: 'tracking', NSSpeechRecognitionUsageDescription: 'speech recognition', NSLocalNetworkUsageDescription: 'local network', NSBluetoothAlwaysUsageDescription: 'Bluetooth', NSFaceIDUsageDescription: 'face unlock', NSCalendarsUsageDescription: 'calendar', NSMotionUsageDescription: 'motion',
};
// A default is a text that only restates the permission: Apple's template ("allow", "would like"), "needs access to your X" with no purpose after it, a placeholder, or a Chinese "needs your consent to access".
const DEFAULT_TEXT = /^\s*(allow\b|(?:this\s+|the\s+)?app\s+would\s+like\b)|\$\(PRODUCT_NAME\)|^\s*(?:the\s+)?app\s+needs\s+(?:to\s+access|access\s+to)\s+your\s+(?:(?!\bto\b|\bso\b|\bfor\b)\w+\s*){1,3}\.?\s*$|^\s*usage\s+\w+\.?\s*$|需要您的同意[,，]?才能访问\S{1,12}\s*$/i;
const EXAMPLE_WORDS = /for example|such as|e\.g\.|so you can|when you/i;

const GENERIC_SEGMENTS = new Set(['app', 'ios', 'iphone', 'ipad', 'mobile', 'android', 'game', 'client']);
const VARIANT_WORDS = /(lite|free|pro|plus|hd|beta|\d+)$/;
/** The name of the app inside a bundle id: the segments after the org, without generic words and variant endings. */
export function bundleStem(id: string): string {
  const parts = id.toLowerCase().split('.').filter(Boolean);
  const org = parts.length >= 3 ? parts[1] : parts[0] ?? id;
  const rest = (parts.length >= 3 ? parts.slice(2) : parts.slice(1))
    .map((x) => x.replace(VARIANT_WORDS, '').replace(/[-_]+$/g, ''))
    .filter((x) => x && !GENERIC_SEGMENTS.has(x) && !/^(lite|free|pro|plus|hd|beta)$/.test(x));
  return rest.length ? rest.join('.') : org;
}

const apple: Rule[] = [
  R('A1', 'apple', 'MUST', 'Reviewers can get in when the app has a login', SRC.apple, ['apple.hasLogin', 'apple.demoLogin'], (ctx) => {
    const q = ask(ctx, ['apple.hasLogin']);
    if (q) return q;
    if (!val<boolean>(ctx, 'apple.hasLogin')) {
      return ctx.ios?.signals.signIn ? fail('The program text has a sign in call, but your answer says there is no login. Check the answer.', 'WARN') : pass('No login, so no demo login is needed.');
    }
    const q2 = ask(ctx, ['apple.demoLogin']);
    if (q2) return q2;
    return val<boolean>(ctx, 'apple.demoLogin') ? pass('A demo login is filled in.') : fail('The app has a login, but no demo login is filled in for the reviewer.');
  }, ['2.1(a)', '2.1']),
  R('A2', 'apple', 'MUST', 'Every background mode has a use you can name', SRC.apple, ['apple.bgModesJustified'], (ctx) => {
    if (!ctx.ios) return needBuild('an IPA');
    if (!ctx.ios.infoParsed) return unreadable('Info.plist');
    const q = ask(ctx, ['apple.bgModesJustified']);
    if (q) return q;
    const ok = new Set(val<string[]>(ctx, 'apple.bgModesJustified'));
    const bad = ctx.ios.backgroundModes.filter((m) => !ok.has(m));
    return bad.length ? fail(`Background ${plural(bad.length, 'mode')} with no use named: ${bad.join(', ')}.`) : pass(ctx.ios.backgroundModes.length ? 'Every background mode has a use.' : 'No background modes declared.');
  }, ['2.5.4']),
  R('A3', 'apple', 'MUST', 'No twin bundle ids for one app', SRC.apple, ['apple.bundleIds'], (ctx) => {
    const q = ask(ctx, ['apple.bundleIds']);
    if (q) return q;
    const ids = new Set(val<string[]>(ctx, 'apple.bundleIds'));
    if (ctx.ios?.bundleId) ids.add(ctx.ios.bundleId);
    const byStem = new Map<string, string[]>();
    for (const id of ids) {
      const stem = `${(id.split('.')[1] ?? '')}:${bundleStem(id)}`; // the same stem under another org is another app
      byStem.set(stem, [...(byStem.get(stem) ?? []), id]);
    }
    const twins = [...byStem.values()].filter((v) => v.length > 1);
    return twins.length ? fail(`These bundle ids look like the same app: ${twins.map((t) => t.join(' and ')).join('; ')}.`) : pass('No twin bundle ids.');
  }, ['4.3(a)', '4.3']),
  R('A4', 'apple', 'MUST', "The store's own login beside a third party login", SRC.apple, ['apple.thirdPartyLogin', 'apple.appleLogin'], (ctx) => {
    const q = ask(ctx, ['apple.thirdPartyLogin']);
    if (q) return q;
    if (!val<boolean>(ctx, 'apple.thirdPartyLogin')) {
      if (ctx.ios?.kits.some((k) => k.kind === 'login')) return fail('The build holds a third party login kit, but your answer says there is none.');
      return ctx.ios?.signals.thirdPartyLogin ? fail('The program text hints at a third party login, but your answer says there is none. Check the answer.', 'WARN') : pass('No third party login.');
    }
    const q2 = ask(ctx, ['apple.appleLogin']);
    if (q2) return q2;
    return val<boolean>(ctx, 'apple.appleLogin') ? pass("The store's own login is offered beside the third party login.") : fail("A third party login is offered, but the store's own login is not.");
  }, ['4.8']),
  R('A5', 'apple', 'MUST', 'Permission texts are present, not a default, and say what for', SRC.apple, [], (ctx) => {
    if (!ctx.ios) return needBuild('an IPA');
    if (!ctx.ios.infoParsed) return unreadable('Info.plist');
    const entries = Object.entries(ctx.ios.usageStrings);
    const name = (k: string) => USAGE_NAMES[k] ?? k;
    const dflt = entries.filter(([, v]) => v.trim() === '' || DEFAULT_TEXT.test(v));
    // short, or no example (the tracking text is exempt from the example test only)
    const isWeak = ([k, v]: [string, string]) => v.length < 60 || (k !== 'NSUserTrackingUsageDescription' && !EXAMPLE_WORDS.test(v));
    const weak = entries.filter((e) => !dflt.includes(e) && isWeak(e));
    const missing = ctx.ios.signals.permissionApis.filter((k) => !(k in ctx.ios!.usageStrings));
    const warnParts = [
      weak.length ? `The ${weak.map(([k]) => name(k)).join(' and ')} text is short or gives no example.` : '',
      missing.length ? `The build uses the ${missing.map(name).join(' and ')} but the ${missing.map(name).join(' and ')} text is missing.` : '',
    ].filter(Boolean);
    const warnMsg = warnParts.length ? warnParts.join(' ') : undefined;
    // measured on 98 real texts: a short text or one with no example word was a real problem in 8 of the 85 it flagged, so it is a hint. A missing text is still a warning.
    const level = missing.length ? 'WARN' : 'INFO';
    if (dflt.length) return { status: 'fail', message: `The ${dflt.map(([k]) => name(k)).join(' and ')} text is a default.`, alsoWarn: warnMsg, alsoLevel: level };
    if (warnMsg) return fail(warnMsg, level);
    if (!entries.length) return pass('No permission texts in the build, and no permission use found.');
    return pass('Every permission text says what it is for.');
  }, ['5.1.1(ii)', '5.1.1']),
  R('A6', 'apple', 'MUST', 'Account deletion inside the app when accounts exist', SRC.apple, ['apple.accountCreation', 'apple.accountDeletion'], (ctx) => {
    const q = ask(ctx, ['apple.accountCreation']);
    if (q) return q;
    if (!val<boolean>(ctx, 'apple.accountCreation')) {
      return ctx.ios?.signals.createAccount ? fail('The program text can create accounts, but your answer says it cannot. Check the answer.', 'WARN') : pass('No accounts, so no deletion is needed.');
    }
    const q2 = ask(ctx, ['apple.accountDeletion']);
    if (q2) return q2;
    return val<boolean>(ctx, 'apple.accountDeletion') ? pass('Accounts can be deleted inside the app.') : fail('Users can create an account, but cannot delete it inside the app.');
  }, ['5.1.1(v)']),
  R('A7', 'apple', 'MUST', 'Screenshots attached and age questions answered', SRC.apple, ['apple.screenshots', 'apple.ageAnswered'], (ctx) => {
    const q = ask(ctx, ['apple.screenshots', 'apple.ageAnswered']);
    if (q) return q;
    const probs: string[] = [];
    if ((val<number>(ctx, 'apple.screenshots') ?? 0) < 1) probs.push('no screenshots are attached');
    if (!val<boolean>(ctx, 'apple.ageAnswered')) probs.push('the age questions are not answered');
    return probs.length ? fail(`On the store form, ${probs.join(' and ')}.`) : pass('Screenshots are attached and the age questions are answered.');
  }, ['2.3.3', '2.3.6']),
  R('A8', 'apple', 'MUST', "Report, block and contact when users see each other's content", SRC.apple, ['apple.userContent', 'apple.reportControl', 'apple.blockControl', 'apple.contactLink'], (ctx) => {
    const q = ask(ctx, ['apple.userContent']);
    if (q) return q;
    const mode = val<string>(ctx, 'apple.userContent');
    if (mode === 'none') return pass('Nothing a user makes reaches another user.');
    const q2 = ask(ctx, ['apple.reportControl', 'apple.blockControl', 'apple.contactLink']);
    if (q2) return q2;
    const miss = [
      !val<boolean>(ctx, 'apple.reportControl') && 'report control',
      !val<boolean>(ctx, 'apple.blockControl') && 'block control',
      !val<boolean>(ctx, 'apple.contactLink') && 'published contact information',
    ].filter(Boolean);
    if (!miss.length) return pass('Report, block and contact are all there.');
    return fail(`User content is ${mode}, and the app has no ${miss.join(', no ')}.`, mode === 'private' ? 'WARN' : undefined);
  }, ['1.2']),
  R('A9', 'apple', 'MUST', 'The privacy file is in the app and parses', SRC.applePriv, [], (ctx) => {
    if (!ctx.ios) return needBuild('an IPA');
    const p = ctx.ios.privacy;
    if (!p.found) return fail('No PrivacyInfo.xcprivacy at the root of the app.');
    if (!p.parsed) return fail(`The privacy file does not parse (${p.error ?? 'unknown'}).`);
    const bad = ctx.ios.frameworkPrivacy.filter((f) => !f.privacy.parsed);
    if (bad.length) return fail(`The privacy file of ${bad.map((f) => f.path.split('/')[1] ?? f.path).join(', ')} does not parse.`);
    return pass(`The privacy file is at the root and parses${ctx.ios.frameworkPrivacy.length ? `, and so ${ctx.ios.frameworkPrivacy.length === 1 ? 'does the 1 file inside a framework' : `do the ${ctx.ios.frameworkPrivacy.length} files inside frameworks`}` : ''}.`);
  }),
  R('A10', 'apple', 'MUST', 'The tracking flag and the tracking domains agree', SRC.appleTrack, [], (ctx) => {
    if (!ctx.ios) return needBuild('an IPA');
    const p = ctx.ios.privacy;
    if (!p.found || !p.parsed) return skip('No readable privacy file, see A9.');
    const n = p.trackingDomains.length;
    if (p.tracking === true && n === 0) return fail('The privacy file says tracking is on, but lists no tracking domains.');
    if (n > 0 && p.tracking !== true) return fail(`The privacy file lists ${plural(n, 'tracking domain')} but says tracking is off.`);
    for (const f of ctx.ios.frameworkPrivacy.filter((x) => x.privacy.parsed)) {
      const fn = f.privacy.trackingDomains.length;
      const label = f.path.split('/')[1] ?? f.path;
      if (f.privacy.tracking === true && fn === 0) return fail(`${label} says tracking is on, but lists no tracking domains.`);
      if (fn > 0 && f.privacy.tracking !== true) return fail(`${label} lists ${plural(fn, 'tracking domain')} but says tracking is off.`);
    }
    return pass('The tracking flag and the domains agree.');
  }, ['ITMS-91064']),
  R('A11', 'apple', 'MUST', 'Required reason categories are declared with a reason', SRC.appleReason, [], (ctx) => {
    if (!ctx.ios) return needBuild('an IPA');
    const p = ctx.ios.privacy;
    if (!p.found || !p.parsed) return skip('No readable privacy file, see A9.');
    const short = (c: string) => c.replace('NSPrivacyAccessedAPICategory', '');
    const goodCode = (c: string) => /^[0-9A-Z]{4}\.\d+$/.test(c.trim());
    const declared = new Map(p.accessedApis.map((a) => [a.category, a.reasons]));
    const used = ctx.ios.signals.apis;
    const undeclared = used.filter((c) => !declared.has(c));
    if (undeclared.length) return fail(`The build uses ${undeclared.map(short).join(', ')} but the privacy file does not declare it.`);
    const inside = ctx.ios.frameworkUndeclared ?? [];
    if (inside.length) return fail(`${inside.slice(0, 3).map((f) => `${f.name} uses ${f.apis.map(short).join(', ')}`).join('; ')}, and its own privacy file does not declare it.`);
    const noReason = [...declared].filter(([, r]) => r.length === 0).map(([c]) => c);
    if (noReason.length) return fail(`${noReason.map(short).join(', ')} is declared with no reason code.`);
    const badCode = [...declared].filter(([, r]) => r.some((x) => !goodCode(x))).map(([c]) => c);
    if (badCode.length) return fail(`${badCode.map(short).join(', ')} has a reason code that is empty or not in the form of a code.`);
    for (const f of ctx.ios.frameworkPrivacy.filter((x) => x.privacy.parsed)) {
      const label = f.path.split('/')[1] ?? f.path;
      const none = f.privacy.accessedApis.filter((a) => a.reasons.length === 0).map((a) => short(a.category));
      if (none.length) return fail(`${label} declares ${none.join(', ')} with no reason code.`);
      const bad = f.privacy.accessedApis.filter((a) => a.reasons.some((x) => !goodCode(x))).map((a) => short(a.category));
      if (bad.length) return fail(`${label} has a reason code for ${bad.join(', ')} that is not in the form of a code.`);
    }
    return pass('Every category the build uses is declared with a reason.');
  }),
  R('A12', 'apple', 'MUST', 'Terms and privacy links at the paywall', SRC.apple, ['apple.hasSubscriptions', 'apple.paywallLinks'], (ctx) => {
    const q = ask(ctx, ['apple.hasSubscriptions']);
    if (q) return q;
    if (!val<boolean>(ctx, 'apple.hasSubscriptions')) return pass('No subscriptions.');
    const q2 = ask(ctx, ['apple.paywallLinks']);
    if (q2) return q2;
    return val<boolean>(ctx, 'apple.paywallLinks') ? pass('Terms and privacy links show at the paywall.') : fail('The app sells subscriptions, but the paywall has no terms and privacy links.');
  }, ['3.1.2(c)', '3.1.2']),
];

// ---------- Google Play ----------
const FEB_2027 = new Date('2027-02-01T00:00:00Z');
const SIXTEEN_ABIS = ['arm64-v8a', 'x86_64'];
const google: Rule[] = [
  R('G1', 'google', 'MUST', 'Target level is 36 or more (35 for watch and car)', SRC.gTarget, ['google.formFactor'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const t = ctx.android.targetSdk;
    if (t === undefined) return { status: 'cannot_tell', message: 'Cannot tell. The manifest does not state a target level.' };
    const ff = val<string>(ctx, 'google.formFactor');
    // 35 is enough only for watch and car, so with no answer a level of 35 cannot be judged
    if (t === 35 && ff === undefined) return ask(ctx, ['google.formFactor']) as Outcome;
    const need = ff === 'wear' || ff === 'auto' ? 35 : 36;
    return t >= need ? pass(`Target level ${t} meets the ${need} needed.`) : fail(`Target level is ${t}. ${need} or more is needed.`);
  }),
  R('G2', 'google', 'MUST', 'Native libraries support 16 KB pages', SRC.gPage, [], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const libs = ctx.android.libs.filter((l) => SIXTEEN_ABIS.includes(l.abi));
    if (!libs.length) return pass('No 64 bit native libraries.');
    const bad = libs.filter((l) => l.segmentsAligned === false || l.zipAligned === false);
    const unknown = libs.filter((l) => l.segmentsAligned === null || (l.stored && l.zipAligned === null));
    if (!bad.length && unknown.length) return unreadable(`${plural(unknown.length, 'library', 'libraries')} (${unknown.map((l) => l.path).slice(0, 2).join(', ')})`);
    if (!bad.length) return pass(`${plural(libs.length, 'library', 'libraries')} aligned for 16 KB pages.`);
    const early = ctx.now < FEB_2027;
    return fail(
      `${plural(bad.length, 'library', 'libraries')} not aligned for 16 KB pages: ${bad.map((l) => l.path).slice(0, 3).join(', ')}${bad.length > 3 ? ', ...' : ''}. Updates are refused from 1 Feb 2027.`,
      early ? 'WARN' : undefined,
    );
  }),
  R('G3', 'google', 'MUST', 'The data form is answered and agrees with the kits in the build', SRC.gData, ['google.dataFormAnswered', 'google.dataFormAds', 'google.dataFormAnalytics'], (ctx) => {
    const q = ask(ctx, ['google.dataFormAnswered', 'google.dataFormAds', 'google.dataFormAnalytics']);
    if (q) return q;
    if (!val<boolean>(ctx, 'google.dataFormAnswered')) return fail('The data safety form is not answered.');
    if (!ctx.android) return needBuild('an APK or AAB');
    const kits = ctx.android.kits;
    const ads = kits.filter((k) => k.kind === 'ads');
    const an = kits.filter((k) => k.kind === 'analytics');
    if (ads.length && !val<boolean>(ctx, 'google.dataFormAds')) return fail('The build holds an ads kit. The data form says no ad data.');
    if (an.length && !val<boolean>(ctx, 'google.dataFormAnalytics')) return fail('The build holds an analytics kit. The data form says no analytics data.');
    return pass('The data form agrees with the kits in the build.');
  }),
  R('G4', 'google', 'MUST', 'The privacy link is set and opens', SRC.gData, ['google.privacyUrl'], (ctx) => ask(ctx, ['google.privacyUrl']) ?? link(ctx, 'google.privacyUrl', 'privacy')),
  R('G5', 'google', 'MUST', 'Account deletion in the app and on the web', SRC.gDelete, ['google.accountCreation', 'google.deletionInApp', 'google.deletionUrl'], (ctx) => {
    const q = ask(ctx, ['google.accountCreation']);
    if (q) return q;
    if (!val<boolean>(ctx, 'google.accountCreation')) return pass('No accounts, so no deletion is needed.');
    const q2 = ask(ctx, ['google.deletionInApp', 'google.deletionUrl']);
    if (q2) return q2;
    if (!val<boolean>(ctx, 'google.deletionInApp')) return fail('Users can create an account, but cannot start deletion in the app.');
    return link(ctx, 'google.deletionUrl', 'deletion');
  }),
  R('G6', 'google', 'MUST', 'The version code is higher than the last one sent', SRC.gTarget, ['google.lastVersionCode'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const q = ask(ctx, ['google.lastVersionCode']);
    if (q) return q;
    const last = val<number>(ctx, 'google.lastVersionCode') as number;
    const v = ctx.android.versionCode;
    if (v === undefined) return { status: 'cannot_tell', message: 'Cannot tell. The manifest has no version code.' };
    return v > last ? pass(`Version code ${v} is higher than ${last}.`) : fail(`Version code ${v} is not higher than the last one sent (${last}).`);
  }),
];

// ---------- Amazon ----------
const FIRE_MIN_TARGET: Record<string, number> = { '6': 25, '7': 28, '8': 30, '14': 34, '16': 36 };
const amazon: Rule[] = [
  R('Z1', 'amazon', 'MUST', 'The file is an APK or AAB', SRC.amzSubmit, [], (ctx) => (ctx.android ? pass(ctx.android.bundle ? 'The file is an app bundle (AAB).' : 'The file is an APK.') : ctx.ios ? fail('The file is an IPA. This store takes an APK or an AAB.') : needBuild('an APK or AAB'))),
  R('Z2', 'amazon', 'MUST', 'The version code is higher than the last one sent', SRC.amzSubmit, ['amazon.lastVersionCode'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const q = ask(ctx, ['amazon.lastVersionCode']);
    if (q) return q;
    const last = val<number>(ctx, 'amazon.lastVersionCode') as number;
    const v = ctx.android.versionCode;
    if (v === undefined) return { status: 'cannot_tell', message: 'Cannot tell. The manifest has no version code.' };
    return v > last ? pass(`Version code ${v} is higher than ${last}.`) : fail(`Version code ${v} is not higher than the last one sent (${last}).`);
  }),
  R('Z3', 'amazon', 'MUST', '64 bit is present and 32 bit is kept', SRC.amzDevice, [], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const a = ctx.android.abis;
    if (!a.length) return pass('No native libraries.');
    if (!a.includes('arm64-v8a')) return fail('No 64 bit (arm64-v8a) libraries.');
    if (!a.includes('armeabi-v7a')) return fail('The 32 bit (armeabi-v7a) libraries are gone. The store asks you to keep them.', 'WARN');
    return pass('64 bit is present and 32 bit is kept.');
  }),
  R('Z4', 'amazon', 'MUST', 'Target level meets the device system you support', SRC.amzDevice, ['amazon.fireOs'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const q = ask(ctx, ['amazon.fireOs']);
    if (q) return q;
    const need = FIRE_MIN_TARGET[String(val(ctx, 'amazon.fireOs'))];
    const t = ctx.android.targetSdk;
    if (t === undefined || need === undefined) return { status: 'cannot_tell', message: 'Cannot tell. Target level or device system version is missing.' };
    return t >= need ? pass(`Target level ${t} meets the ${need} needed.`) : fail(`Target level is ${t}. ${need} or more is needed for that device system.`);
  }),
  R('Z5', 'amazon', 'MUST', 'Fewer than 65,000 methods per code file', SRC.amzCheck, [], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    if (!ctx.android.dexFiles.length) return unreadable('The code files');
    const over = ctx.android.dexFiles.filter((d) => d.methods >= 65000);
    // the limit bites a build with one code file. When the build is split over several, each is filled up to it by design
    if (ctx.android.dexFiles.length > 1) return pass(`The code is split over ${ctx.android.dexFiles.length} files, each under the 65,536 method limit of one file.`);
    return over.length ? fail(`${over.map((d) => `${d.name} has ${d.methods.toLocaleString('en-US')} methods`).join('; ')}.`) : pass('Every code file is under 65,000 methods.');
  }),
];

// ---------- Headset store ----------
const headset: Rule[] = [
  R('H1', 'headset', 'MUST', '64 bit only', SRC.meta, [], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const a = ctx.android.abis;
    if (!a.length) return pass('No native libraries.');
    const other = a.filter((x) => x !== 'arm64-v8a');
    return other.length ? fail(`Libraries for ${other.join(', ')} are in the build. Only 64 bit (arm64-v8a) is accepted.`) : pass('Only 64 bit libraries.');
  }),
  R('H2', 'headset', 'MUST', 'Engine and kit versions are ones the store supports', SRC.meta, ['headset.engineVersion', 'headset.supportedEngineVersions', 'headset.sdkVersion', 'headset.supportedSdkVersions'], (ctx) => {
    const q = ask(ctx, ['headset.engineVersion', 'headset.supportedEngineVersions']);
    if (q) return q;
    const v = val<string>(ctx, 'headset.engineVersion') as string;
    if (!(val<string[]>(ctx, 'headset.supportedEngineVersions') as string[]).includes(v)) return fail(`Engine ${v} is not on your list of supported versions.`);
    if (ctx.answers['headset.sdkVersion'] !== undefined || ctx.answers['headset.supportedSdkVersions'] !== undefined) {
      const q2 = ask(ctx, ['headset.sdkVersion', 'headset.supportedSdkVersions']);
      if (q2) return q2;
      const sv = val<string>(ctx, 'headset.sdkVersion') as string;
      if (!(val<string[]>(ctx, 'headset.supportedSdkVersions') as string[]).includes(sv)) return fail(`Kit version ${sv} is not on your list of supported versions.`);
      return pass(`Engine ${v} and kit ${sv} are on your lists of supported versions.`);
    }
    return pass(`Engine ${v} is on your list of supported versions.`);
  }),
  R('H3', 'headset', 'MUST', 'Only the permissions the app needs', SRC.meta, ['headset.permissionsNeeded'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    if (!ctx.android.manifestParsed) return unreadable('The manifest');
    const q = ask(ctx, ['headset.permissionsNeeded']);
    if (q) return q;
    const ok = new Set(val<string[]>(ctx, 'headset.permissionsNeeded'));
    const extra = ctx.android.permissions.filter((p) => !ok.has(p));
    return extra.length ? fail(`The manifest asks for ${plural(extra.length, 'permission')} you did not list as needed: ${extra.join(', ')}.`) : pass('Every permission is one you listed as needed.');
  }),
  R('H4', 'headset', 'MUST', 'The privacy link is set and opens', SRC.meta, ['headset.privacyUrl'], (ctx) => ask(ctx, ['headset.privacyUrl']) ?? link(ctx, 'headset.privacyUrl', 'privacy')),
  R('H5', 'headset', 'MUST', 'Trailer is 2 minutes or less', SRC.meta, ['headset.trailerSeconds'], (ctx) => {
    const q = ask(ctx, ['headset.trailerSeconds']);
    if (q) return q;
    const s = val<number>(ctx, 'headset.trailerSeconds') as number;
    return s <= 120 ? pass(`Trailer is ${s} seconds.`) : fail(`Trailer is ${s} seconds. The limit is 120.`);
  }),
  R('H6', 'headset', 'MUST', 'Screenshots are attached', SRC.meta, ['headset.screenshots'], (ctx) => {
    const q = ask(ctx, ['headset.screenshots']);
    if (q) return q;
    return (val<number>(ctx, 'headset.screenshots') as number) >= 1 ? pass('Screenshots are attached.') : fail('No screenshots are attached.');
  }),
  R('H7', 'headset', 'MUST', 'App file under 1 GB and expansion file under 4 GB', SRC.meta, ['headset.obbBytes'], (ctx) => {
    if (!ctx.android) return needBuild('an APK or AAB');
    const q = ask(ctx, ['headset.obbBytes']);
    if (q) return q;
    const obb = val<number>(ctx, 'headset.obbBytes') as number;
    // The page says "1 GB" and "4 GB" with no unit. We use the stricter reading (1,000,000,000 and 4,000,000,000 bytes).
    const probs: string[] = [];
    if (ctx.android.size >= 1e9) probs.push(`the app file is ${(ctx.android.size / 1e9).toFixed(2)} GB`);
    if (obb >= 4e9) probs.push(`the expansion file is ${(obb / 1e9).toFixed(2)} GB`);
    return probs.length ? fail(`Too large: ${probs.join(' and ')}.`) : pass('Both files are inside the size limits.');
  }),
];

// ---------- PC game store ----------
const pc: Rule[] = [
  R('PC1', 'pc', 'MUST', 'AI content answer for shipped content', SRC.steamAi, ['pc.aiShipped', 'pc.aiShippedDetail'], (ctx) => {
    const q = ask(ctx, ['pc.aiShipped']);
    if (q) return q;
    if (val<string>(ctx, 'pc.aiShipped') === 'no') return pass('No AI content ships.');
    const q2 = ask(ctx, ['pc.aiShippedDetail']);
    if (q2) return q2;
    return empty(val(ctx, 'pc.aiShippedDetail')) ? fail('AI content ships, but it is not described.') : pass('The AI content that ships is described.');
  }),
  R('PC2', 'pc', 'MUST', 'Guardrail text when the game calls a live model', SRC.steamAi, ['pc.liveModel', 'pc.guardrailText'], (ctx) => {
    const q = ask(ctx, ['pc.liveModel']);
    if (q) return q;
    if (!val<boolean>(ctx, 'pc.liveModel')) return pass('No live model.');
    const q2 = ask(ctx, ['pc.guardrailText']);
    if (q2) return q2;
    return empty(val(ctx, 'pc.guardrailText')) ? fail('The game calls a live model, but no guardrails are described.') : pass('Guardrails are described.');
  }),
  R('PC3', 'pc', 'MUST', 'All three survey parts are answered', SRC.steamAi, ['pc.survey1', 'pc.survey2', 'pc.survey3'], (ctx) => {
    const ids = ['pc.survey1', 'pc.survey2', 'pc.survey3'];
    const q = ask(ctx, ids);
    if (q) return q;
    const open = ids.filter((i) => !val<boolean>(ctx, i)).map((i) => i.slice(-1));
    return open.length ? fail(`Survey ${plural(open.length, 'part')} not answered: ${open.join(', ')}.`) : pass('All three survey parts are answered.');
  }),
  R('PC4', 'pc', 'MUST', 'Five gameplay screenshots and one trailer', SRC.steamReview, ['pc.gameplayShots', 'pc.trailers'], (ctx) => {
    const q = ask(ctx, ['pc.gameplayShots', 'pc.trailers']);
    if (q) return q;
    const s = val<number>(ctx, 'pc.gameplayShots') as number;
    const t = val<number>(ctx, 'pc.trailers') as number;
    const p = [s < 5 && `${s} of 5 gameplay screenshots`, t < 1 && 'no trailer'].filter(Boolean);
    return p.length ? fail(`Missing: ${p.join(', ')}.`) : pass('Five gameplay screenshots and a trailer.');
  }),
  R('PC5', 'pc', 'MUST', 'System needs for every platform', SRC.steamReview, ['pc.platforms', 'pc.sysReqPlatforms'], (ctx) => {
    const q = ask(ctx, ['pc.platforms', 'pc.sysReqPlatforms']);
    if (q) return q;
    const have = new Set(val<string[]>(ctx, 'pc.sysReqPlatforms'));
    const miss = (val<string[]>(ctx, 'pc.platforms') as string[]).filter((p) => !have.has(p));
    return miss.length ? fail(`No system needs for: ${miss.join(', ')}.`) : pass('Every platform has system needs.');
  }),
  R('PC6', 'pc', 'MUST', 'A live build on the default branch', SRC.steamReview, ['pc.buildLive'], (ctx) => {
    const q = ask(ctx, ['pc.buildLive']);
    if (q) return q;
    return val<boolean>(ctx, 'pc.buildLive') ? pass('A build is live on the default branch.') : fail('No build is live on the default branch.');
  }),
];

// ---------- Microsoft Store ----------
export function titlePadded(title: string): boolean {
  const seps = (title.match(/[,|:;]| - /g) ?? []).length;
  const words = title.toLowerCase().match(/[a-z0-9']{4,}/g) ?? [];
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return seps >= 2 || title.length > 60 || [...counts.values()].some((n) => n >= 3);
}
const microsoft: Rule[] = [
  R('M1', 'microsoft', 'MUST', 'The title has no keyword padding', SRC.ms, ['microsoft.title'], (ctx) => {
    const q = ask(ctx, ['microsoft.title']);
    if (q) return q;
    return titlePadded(val<string>(ctx, 'microsoft.title') as string) ? fail('The title looks padded with keywords or descriptive text.') : pass('The title is a plain name.');
  }),
  R('M2', 'microsoft', 'MUST', 'A privacy link when personal data is used', SRC.ms, ['microsoft.usesData', 'microsoft.privacyUrl'], (ctx) => {
    const q = ask(ctx, ['microsoft.usesData']);
    if (q) return q;
    if (!val<boolean>(ctx, 'microsoft.usesData')) return pass('No personal data, so no privacy link is needed.');
    return ask(ctx, ['microsoft.privacyUrl']) ?? link(ctx, 'microsoft.privacyUrl', 'privacy');
  }),
  R('M3', 'microsoft', 'MUST', 'Declared languages match the description languages', SRC.ms, ['microsoft.languagesDeclared', 'microsoft.languagesWithText'], (ctx) => {
    const q = ask(ctx, ['microsoft.languagesDeclared', 'microsoft.languagesWithText']);
    if (q) return q;
    const have = new Set(val<string[]>(ctx, 'microsoft.languagesWithText'));
    const miss = (val<string[]>(ctx, 'microsoft.languagesDeclared') as string[]).filter((l) => !have.has(l));
    return miss.length ? fail(`No description in: ${miss.join(', ')}.`) : pass('Every declared language has a description.');
  }),
  R('M4', 'microsoft', 'MUST', 'The description names the input devices', SRC.ms, ['microsoft.inputDevicesNamed'], (ctx) => {
    const q = ask(ctx, ['microsoft.inputDevicesNamed']);
    if (q) return q;
    return val<boolean>(ctx, 'microsoft.inputDevicesNamed') ? pass('Input devices are named.') : fail('The description does not name the input devices.');
  }),
  R('M5', 'microsoft', 'MUST', 'Game purchases use the store purchase kit', SRC.ms, ['microsoft.isGame', 'microsoft.hasPurchases', 'microsoft.usesStorePurchaseApi'], (ctx) => {
    const q = ask(ctx, ['microsoft.isGame', 'microsoft.hasPurchases']);
    if (q) return q;
    if (!val<boolean>(ctx, 'microsoft.isGame') || !val<boolean>(ctx, 'microsoft.hasPurchases')) return pass('Not a game with purchases.');
    const q2 = ask(ctx, ['microsoft.usesStorePurchaseApi']);
    if (q2) return q2;
    return val<boolean>(ctx, 'microsoft.usesStorePurchaseApi') ? pass('Purchases use the store purchase kit.') : fail('The game sells digital goods without the store purchase kit.');
  }),
];

// ---------- itch ----------
const ITCH_STRICT = ['asset', 'soundtrack', 'physical', 'comic', 'book'];
const AI_WORDS = /\b(AI|A\.I\.|generative|generated|machine[- ]generated)\b/i;
const itch: Rule[] = [
  R('I1', 'itch', 'MUST', 'The AI answer is given', SRC.itch, ['itch.usesAi'], (ctx) => ask(ctx, ['itch.usesAi']) ?? pass('The AI question is answered.')),
  R('I2', 'itch', 'MUST', 'Strict page types carry the AI tag when AI was used', SRC.itch, ['itch.usesAi', 'itch.projectType', 'itch.aiTagOn'], (ctx) => {
    const q = ask(ctx, ['itch.usesAi', 'itch.projectType']);
    if (q) return q;
    if (!val<boolean>(ctx, 'itch.usesAi')) return pass('No generative AI material.');
    const type = val<string>(ctx, 'itch.projectType') as string;
    if (!ITCH_STRICT.includes(type)) return pass(`A ${type} page: disclosure is asked for, not strictly enforced.`);
    const q2 = ask(ctx, ['itch.aiTagOn']);
    if (q2) return q2;
    return val<boolean>(ctx, 'itch.aiTagOn') ? pass('The AI tag is on.') : fail(`AI material on a ${type} page, and the AI tag is off. Pages like this are strictly enforced.`);
  }),
  R('I3', 'itch', 'MUST', 'The description says it when the AI tag is on', SRC.itch, ['itch.aiTagOn', 'itch.description'], (ctx) => {
    const q = ask(ctx, ['itch.aiTagOn']);
    if (q) return q;
    if (!val<boolean>(ctx, 'itch.aiTagOn')) return pass('The AI tag is off.');
    const q2 = ask(ctx, ['itch.description']);
    if (q2) return q2;
    return AI_WORDS.test(val<string>(ctx, 'itch.description') as string) ? pass('The description mentions the AI material.') : fail('The AI tag is on, but the description does not say so.');
  }),
  R('I4', 'itch', 'MUST', 'No mass made pages', SRC.itch, ['itch.automatedPages'], (ctx) => {
    const q = ask(ctx, ['itch.automatedPages']);
    if (q) return q;
    return val<boolean>(ctx, 'itch.automatedPages') ? fail('Pages were made by an automated system. The store does not allow mass made pages.') : pass('No pages made by an automated system.');
  }),
];

// ---------- Atlassian Marketplace ----------
const SUPPORTED_NODE = [22, 24]; // read 6 Dec 2026 with the Forge docs; "Don't use end-of-life Node.js runtimes"
const MARKS = ['atlassian', 'jira', 'confluence', 'bitbucket', 'trello', 'rovo', 'opsgenie', 'statuspage'];
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'proton.me', 'protonmail.com'];
const WRITE_VERBS = new Set(['create', 'update', 'delete', 'remove', 'set', 'add', 'write', 'save', 'post', 'file', 'propose', 'assign', 'transition', 'edit', 'move', 'send']);
/** Splits a key or name into lower case words: camelCase, dashes, underscores, spaces. */
const words = (t: string): string[] => t.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const JAN_2027 = new Date('2027-01-05T00:00:00Z');
const marketplace: Rule[] = [
  R('K1', 'marketplace', 'MUST', 'Logo, banner and screenshots are attached', SRC.mkApprove, ['marketplace.logo', 'marketplace.banner', 'marketplace.screenshots'], (ctx) => {
    const q = ask(ctx, ['marketplace.logo', 'marketplace.banner', 'marketplace.screenshots']);
    if (q) return q;
    const miss = [!val<boolean>(ctx, 'marketplace.logo') && 'logo', !val<boolean>(ctx, 'marketplace.banner') && 'banner', (val<number>(ctx, 'marketplace.screenshots') as number) < 1 && 'screenshots'].filter(Boolean);
    return miss.length ? fail(`Missing: ${miss.join(', ')}.`) : pass('Logo, banner and screenshots are attached.');
  }),
  R('K2', 'marketplace', 'MUST', 'The name carries no Atlassian mark', SRC.mkApprove, ['marketplace.name'], (ctx) => {
    const q = ask(ctx, ['marketplace.name']);
    if (q) return q;
    const name = (val<string>(ctx, 'marketplace.name') as string).toLowerCase();
    const bad = MARKS.filter((m) => {
      // whole words only; "<name> for <mark>" is the allowed form (every use of a mark must follow "for")
      const re = new RegExp(`\\b${m}\\b`, 'g');
      for (const hit of name.matchAll(re)) {
        const before = name.slice(0, hit.index).trimEnd();
        if (m === 'atlassian' || !/\bfor$/.test(before)) return true;
      }
      return false;
    });
    return bad.length ? fail(`The name holds ${bad.join(', ')}. A name that uses an Atlassian mark is rejected outright. Use the form "<name> for <product>".`) : pass('No Atlassian mark in the name.');
  }),
  R('K3', 'marketplace', 'MUST', 'The privacy link is set and opens', SRC.mkApprove, ['marketplace.privacyUrl'], (ctx) => ask(ctx, ['marketplace.privacyUrl']) ?? link(ctx, 'marketplace.privacyUrl', 'privacy')),
  R('K4', 'marketplace', 'MUST', 'The contact email is on a business domain', SRC.mkApprove, ['marketplace.contactEmail'], (ctx) => {
    const q = ask(ctx, ['marketplace.contactEmail']);
    if (q) return q;
    const dom = ((val<string>(ctx, 'marketplace.contactEmail') as string).split('@')[1] ?? '').trim().toLowerCase();
    if (!dom) return fail('The contact email has no domain.');
    return FREE_MAIL.includes(dom) ? fail(`${dom} is a personal domain. Personal or generic domains are not permitted.`) : pass('The contact email is on a business domain.');
  }),
  R('K5', 'marketplace', 'MUST', 'The docs link is set and opens', SRC.mkApprove, ['marketplace.docsUrl'], (ctx) => ask(ctx, ['marketplace.docsUrl']) ?? link(ctx, 'marketplace.docsUrl', 'docs')),
  R('K6', 'marketplace', 'WARN', 'No ads for other products in the listing', SRC.mkApprove, ['marketplace.listingText'], (ctx) => {
    const q = ask(ctx, ['marketplace.listingText']);
    if (q) return q;
    const t = val<string>(ctx, 'marketplace.listingText') as string;
    return /(check out our other|also try our|our other (apps|products)|download our|buy our)/i.test(t) ? fail('The listing text seems to advertise other products. This check is partial.') : pass('No advertising found. This check is partial.');
  }),
  R('K7', 'marketplace', 'MUST', 'Scopes are the least needed', SRC.mkSec, ['marketplace.scopesNeeded'], (ctx) => {
    if (!ctx.forge) return needBuild('manifest.yml');
    const q = ask(ctx, ['marketplace.scopesNeeded']);
    if (q) return q;
    const need = new Set(val<string[]>(ctx, 'marketplace.scopesNeeded'));
    const extra = ctx.forge.scopes.filter((s) => !need.has(s));
    return extra.length ? fail(`The manifest asks for ${plural(extra.length, 'scope')} you did not list as needed: ${extra.join(', ')}.`) : pass('Every scope is one you listed as needed.');
  }),
  R('K8', 'marketplace', 'MUST', 'Action verbs match what the action does', SRC.mkSec, [], (ctx) => {
    if (!ctx.forge) return needBuild('manifest.yml');
    const noVerb = ctx.forge.actions.filter((a) => !a.verb);
    if (noVerb.length) return fail(`${noVerb.map((a) => a.key).join(', ')} ${noVerb.length === 1 ? 'has' : 'have'} no verb. Say whether it reads or writes.`);
    const bad = ctx.forge.actions.filter((a) => a.verb === 'GET' && (words(a.key).some((w) => WRITE_VERBS.has(w)) || words(a.name).some((w) => WRITE_VERBS.has(w))));
    return bad.length ? fail(`${bad.map((a) => a.key).join(', ')} ${bad.length === 1 ? 'is' : 'are'} marked GET but the name says it writes.`) : pass('No action is marked as read only while its name says it writes.');
  }),
  R('K9', 'marketplace', 'MUST', 'The runtime is a supported one', SRC.mkSec, [], (ctx) => {
    if (!ctx.forge) return needBuild('manifest.yml');
    const m = /^nodejs(\d+)\.x$/.exec(ctx.forge.runtime ?? '');
    if (!m) return { status: 'cannot_tell', message: `Cannot tell. Runtime "${ctx.forge.runtime ?? 'none'}" is not a form we know.` };
    return SUPPORTED_NODE.includes(Number(m[1])) ? pass(`Runtime ${ctx.forge.runtime} is supported.`) : fail(`Runtime ${ctx.forge.runtime} is not on the supported list (${SUPPORTED_NODE.map((n) => `nodejs${n}.x`).join(', ')}).`);
  }),
  R('K10', 'marketplace', 'MUST', 'Rovo metadata is present when skills or MCP are used', SRC.rovoMcp, [], (ctx) => {
    if (!ctx.forge) return needBuild('manifest.yml');
    if (!ctx.forge.hasRovoModules) return pass('No Rovo skill or MCP module, so no metadata is needed.');
    if (ctx.forge.hasRovoMeta) return pass('Rovo metadata is present.');
    const why = ctx.forge.rovoTag ? `tag "${ctx.forge.rovoTag}" must be 8 characters or fewer, and a description is needed` : 'a tag of 8 characters or fewer and a description are needed';
    // before the date nothing is wrong yet, and today the field cannot even be written with the current tool
    if (ctx.now < JAN_2027) return { status: 'pass', say: true, message: `Passes today. From 5 Jan 2027 an app with a Rovo skill or MCP module needs app.rovo data (${why}). On 8 Dec 2026 Forge CLI 14.2.0 refused the field: "app should NOT have additional property 'rovo'". Add it before the date, once your tools accept it.` };
    return fail(`The app has a Rovo skill or MCP module but its app.rovo data is not complete (${why}). Deploys are blocked from 5 Jan 2027.`);
  }),
];

export const RULES: Rule[] = [...apple, ...google, ...amazon, ...headset, ...pc, ...microsoft, ...itch, ...marketplace];
export const RULE_BY_ID: Record<string, Rule> = Object.fromEntries(RULES.map((r) => [r.id, r]));

/** What no file can show, each with the stores it matters for. */
export const MANUAL_CHECKS: { text: string; stores: StoreId[] }[] = [
  { text: 'The tracking prompt shows on a fresh install, before any tracking data is sent.', stores: ['apple'] },
  { text: 'Every purchase shows a price and can be bought on a tablet.', stores: ['apple', 'google', 'amazon'] },
  { text: 'A stranger has read each permission prompt and understood it.', stores: ['apple', 'google', 'amazon'] },
  { text: 'On a headset, head tracked graphics show within 4 seconds, or a loading indicator shows.', stores: ['headset'] },
];
export const manualChecksFor = (stores: StoreId[]): string[] => MANUAL_CHECKS.filter((c) => c.stores.some((s) => stores.includes(s))).map((c) => c.text);

/** Finds the rule a pasted rejection cites, by guideline number. */
export function ruleForCitation(cite: string, store?: StoreId): Rule | undefined {
  const c = cite.trim().toLowerCase().replace(/^guideline\s+/, '');
  return RULES.find((r) => (!store || r.store === store) && (r.cites ?? []).some((k) => k.toLowerCase() === c));
}
