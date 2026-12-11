import { describe, expect, it, beforeAll } from 'vitest';
import { RULES, RULE_BY_ID, runRule, runPacks, STORE_IDS, QUESTION_BY_ID, ruleForCitation, bundleStem, titlePadded, type Context, type Level, type Status } from '../src';
import { goodContext, clone, setAns, delAns, NOW } from './helpers';

interface Case {
  id: string;
  /** turns the good context into one that must fail this rule */
  fail: (c: Context) => void;
  status?: Status;
  level?: Level;
  msg: RegExp;
  /** changes the good context for this rule before both fixtures */
  prep?: (c: Context) => void;
  /** a second pass fixture */
  alsoPass?: (c: Context) => void;
}

const CASES: Case[] = [
  // Apple
  { id: 'A1', fail: (c) => setAns(c, 'apple.demoLogin', false), msg: /no demo login/, alsoPass: (c) => { setAns(c, 'apple.hasLogin', false); c.ios!.signals.signIn = false; } },
  { id: 'A1', fail: (c) => { setAns(c, 'apple.hasLogin', false); }, level: 'WARN', msg: /program text has a sign in call/ },
  { id: 'A2', fail: (c) => { c.ios!.backgroundModes = ['audio', 'voip']; }, msg: /voip/ },
  { id: 'A3', fail: (c) => setAns(c, 'apple.bundleIds', ['net.pocketgarden.app', 'net.pocketgarden.app2']), msg: /same app/ },
  { id: 'A4', fail: (c) => { setAns(c, 'apple.thirdPartyLogin', true); setAns(c, 'apple.appleLogin', false); }, msg: /store's own login is not/ },
  { id: 'A5', fail: (c) => { c.ios!.usageStrings.NSCameraUsageDescription = 'Allow $(PRODUCT_NAME) to access your camera'; }, msg: /camera text is a default/ },
  { id: 'A6', fail: (c) => setAns(c, 'apple.accountDeletion', false), msg: /cannot delete/ },
  { id: 'A7', fail: (c) => setAns(c, 'apple.screenshots', 0), msg: /no screenshots/ },
  { id: 'A8', fail: (c) => { setAns(c, 'apple.userContent', 'public'); setAns(c, 'apple.blockControl', false); }, msg: /no block control/, alsoPass: (c) => { setAns(c, 'apple.userContent', 'public'); setAns(c, 'apple.blockControl', true); } },
  { id: 'A9', fail: (c) => { c.ios!.privacy = { found: false, parsed: false, trackingDomains: [], accessedApis: [] }; }, msg: /No PrivacyInfo/ },
  { id: 'A10', fail: (c) => { c.ios!.privacy.trackingDomains = ['a.example.invalid', 'b.example.invalid']; }, msg: /2 tracking domains but says tracking is off/ },
  { id: 'A11', fail: (c) => { c.ios!.privacy.accessedApis = []; }, msg: /UserDefaults/ },
  { id: 'A12', fail: (c) => setAns(c, 'apple.paywallLinks', false), msg: /no terms and privacy links/ },
  // Google
  { id: 'G1', fail: (c) => { c.android!.targetSdk = 34; }, msg: /Target level is 34/, alsoPass: (c) => { c.android!.targetSdk = 35; setAns(c, 'google.formFactor', 'wear'); } },
  { id: 'G2', fail: (c) => { c.android!.libs[0].segmentsAligned = false; }, level: 'WARN', msg: /not aligned for 16 KB/ },
  { id: 'G3', fail: (c) => setAns(c, 'google.dataFormAds', false), msg: /ads kit\. The data form says no ad data/ },
  { id: 'G4', fail: (c) => { c.links = {}; }, status: 'cannot_tell', msg: /not been checked/, alsoPass: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 200 }; } },
  { id: 'G5', fail: (c) => setAns(c, 'google.deletionInApp', false), msg: /cannot start deletion/ },
  { id: 'G6', fail: (c) => setAns(c, 'google.lastVersionCode', 240), msg: /not higher/ },
  // Amazon
  { id: 'Z1', fail: (c) => { c.android = undefined; }, msg: /IPA/, alsoPass: (c) => { c.ios = undefined; } },
  { id: 'Z1', fail: (c) => { c.android = undefined; c.ios = undefined; }, status: 'cannot_tell', msg: /Drop an APK/ },
  { id: 'Z2', fail: (c) => setAns(c, 'amazon.lastVersionCode', 999), msg: /not higher/ },
  { id: 'Z3', prep: (c) => { c.android!.abis = ['arm64-v8a', 'armeabi-v7a']; }, fail: (c) => { c.android!.abis = ['armeabi-v7a']; }, msg: /No 64 bit/, alsoPass: (c) => { c.android!.abis = []; } },
  { id: 'Z3', prep: (c) => { c.android!.abis = ['arm64-v8a', 'armeabi-v7a']; }, fail: (c) => { c.android!.abis = ['arm64-v8a']; }, level: 'WARN', msg: /32 bit/ },
  { id: 'Z4', fail: (c) => { c.android!.targetSdk = 33; }, msg: /34 or more/, alsoPass: (c) => { c.android!.targetSdk = 30; setAns(c, 'amazon.fireOs', '8'); } },
  // a build split over several code files is normal: the first is filled to the limit. Real builds showed that (22 of 46 split builds were flagged)
  { id: 'Z5', fail: (c) => { c.android!.dexFiles = [{ name: 'classes.dex', methods: 65100 }]; }, msg: /65,100 methods/, alsoPass: (c) => { c.android!.dexFiles = [{ name: 'classes.dex', methods: 65512 }, { name: 'classes2.dex', methods: 40000 }]; } },
  // Headset
  { id: 'H1', fail: (c) => { c.android!.abis = ['arm64-v8a', 'armeabi-v7a']; }, msg: /armeabi-v7a/ },
  { id: 'H2', fail: (c) => setAns(c, 'headset.engineVersion', '2024.9'), msg: /not on your list/ },
  { id: 'H3', fail: (c) => { c.android!.permissions = ['android.permission.INTERNET', 'android.permission.RECORD_AUDIO']; }, msg: /RECORD_AUDIO/ },
  { id: 'H4', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 404 }; }, msg: /answers 404/ },
  { id: 'H5', fail: (c) => setAns(c, 'headset.trailerSeconds', 121), msg: /limit is 120/, alsoPass: (c) => setAns(c, 'headset.trailerSeconds', 120) },
  { id: 'H6', fail: (c) => setAns(c, 'headset.screenshots', 0), msg: /No screenshots/ },
  { id: 'H7', fail: (c) => setAns(c, 'headset.obbBytes', 4.5e9), msg: /expansion file/ },
  // PC
  { id: 'PC1', fail: (c) => { setAns(c, 'pc.aiShipped', 'yes'); setAns(c, 'pc.aiShippedDetail', ''); }, msg: /not described/ },
  { id: 'PC2', fail: (c) => { setAns(c, 'pc.liveModel', true); setAns(c, 'pc.guardrailText', ''); }, msg: /no guardrails/ },
  { id: 'PC3', fail: (c) => setAns(c, 'pc.survey2', false), msg: /part not answered: 2/ },
  { id: 'PC4', fail: (c) => setAns(c, 'pc.gameplayShots', 3), msg: /3 of 5/ },
  { id: 'PC5', fail: (c) => setAns(c, 'pc.sysReqPlatforms', ['windows']), msg: /linux/ },
  { id: 'PC6', fail: (c) => setAns(c, 'pc.buildLive', false), msg: /No build is live/ },
  // Microsoft
  { id: 'M1', fail: (c) => setAns(c, 'microsoft.title', 'Garden: Best Free Plant Game, Plant Garden Plant'), msg: /padded/ },
  { id: 'M2', fail: (c) => { c.links = {}; }, status: 'cannot_tell', msg: /not been checked/ },
  { id: 'M3', fail: (c) => setAns(c, 'microsoft.languagesWithText', ['en']), msg: /es/ },
  { id: 'M4', fail: (c) => setAns(c, 'microsoft.inputDevicesNamed', false), msg: /input devices/ },
  { id: 'M5', fail: (c) => setAns(c, 'microsoft.usesStorePurchaseApi', false), msg: /without the store purchase kit/ },
  // itch
  { id: 'I1', fail: (c) => delAns(c, 'itch.usesAi'), status: 'cannot_tell', msg: /Answer needed/ },
  { id: 'I2', fail: (c) => { setAns(c, 'itch.usesAi', true); setAns(c, 'itch.projectType', 'asset'); setAns(c, 'itch.aiTagOn', false); }, msg: /strictly enforced/, alsoPass: (c) => { setAns(c, 'itch.usesAi', true); setAns(c, 'itch.projectType', 'game'); } },
  { id: 'I3', fail: (c) => { setAns(c, 'itch.aiTagOn', true); setAns(c, 'itch.description', 'A cosy garden game.'); }, msg: /does not say so/ },
  { id: 'I4', fail: (c) => setAns(c, 'itch.automatedPages', true), msg: /mass made/ },
  // Marketplace
  { id: 'K1', fail: (c) => setAns(c, 'marketplace.banner', false), msg: /banner/ },
  { id: 'K2', fail: (c) => setAns(c, 'marketplace.name', 'Jira Garden Helper'), msg: /holds jira/ },
  { id: 'K3', fail: (c) => { c.links = {}; }, status: 'cannot_tell', msg: /not been checked/ },
  { id: 'K4', fail: (c) => setAns(c, 'marketplace.contactEmail', 'me@gmail.com'), msg: /personal domain/ },
  { id: 'K5', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 200, 'https://pocketgarden.example.invalid/delete-account': 500 }; }, msg: /answers 500/ },
  { id: 'K6', fail: (c) => setAns(c, 'marketplace.listingText', 'Also check out our other apps for more!'), level: 'WARN', msg: /advertise/ },
  { id: 'K7', fail: (c) => { c.forge!.scopes.push('manage:jira-project'); }, msg: /manage:jira-project/ },
  { id: 'K8', fail: (c) => { c.forge!.actions.push({ key: 'update-issue', name: 'Update issue', verb: 'GET' }); }, msg: /update-issue/ },
  { id: 'K9', fail: (c) => { c.forge!.runtime = 'nodejs20.x'; }, msg: /not on the supported list/ },
  { id: 'K10', fail: (c) => { c.forge!.hasRovoModules = true; c.forge!.hasRovoMeta = false; c.now = new Date('2027-01-06T00:00:00Z'); }, msg: /app\.rovo data is not complete/ },
  // more fail fixtures, so no branch of a rule can be deleted without a test failing
  { id: 'G4', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 404 }; }, msg: /answers 404/ },
  { id: 'G4', fail: (c) => setAns(c, 'google.privacyUrl', ''), msg: /link is not set/ },
  { id: 'M2', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 0 }; }, msg: /network error/ },
  { id: 'K3', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 301 }; }, msg: /answers 301/ },
  { id: 'G1', fail: (c) => { c.android!.targetSdk = 35; }, msg: /Target level is 35/ },
  { id: 'A10', fail: (c) => { c.ios!.privacy.tracking = true; c.ios!.privacy.trackingDomains = []; }, msg: /lists no tracking domains/ },
  { id: 'A9', fail: (c) => { c.ios!.privacy = { found: true, parsed: false, error: 'bad', trackingDomains: [], accessedApis: [] }; }, msg: /does not parse/ },
  { id: 'A11', fail: (c) => { c.ios!.privacy.accessedApis = [{ category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: [] }]; }, msg: /no reason code/ },
  { id: 'A7', fail: (c) => setAns(c, 'apple.ageAnswered', false), msg: /age questions/ },
  { id: 'G3', fail: (c) => setAns(c, 'google.dataFormAnswered', false), msg: /not answered/ },
  { id: 'G3', fail: (c) => { c.android!.kits = [{ kind: 'analytics', name: 'analytics kit', vendor: 'x' }]; setAns(c, 'google.dataFormAnalytics', false); }, msg: /analytics kit/ },
  { id: 'G5', fail: (c) => { c.links = { 'https://pocketgarden.example.invalid/privacy': 200, 'https://pocketgarden.example.invalid/delete-account': 404 }; }, msg: /deletion link answers 404/ },
  { id: 'H7', fail: (c) => { c.android!.size = 1.2e9; }, msg: /app file is/ },
  { id: 'PC4', fail: (c) => setAns(c, 'pc.trailers', 0), msg: /no trailer/ },
  { id: 'K1', fail: (c) => setAns(c, 'marketplace.logo', false), msg: /logo/ },
  { id: 'K1', fail: (c) => setAns(c, 'marketplace.screenshots', 0), msg: /screenshots/ },
];

let good: Context;
beforeAll(async () => { good = await goodContext(); });

describe('rule packs', () => {
  it('has 55 rules with the plan\'s pack sizes', () => {
    expect(RULES).toHaveLength(55);
    const by = (s: string) => RULES.filter((r) => r.store === s).length;
    expect([by('apple'), by('google'), by('amazon'), by('headset'), by('pc'), by('microsoft'), by('itch'), by('marketplace')]).toEqual([12, 6, 5, 7, 6, 5, 4, 10]);
  });
  it('every rule has a unique id, a source link, a read date and known questions', () => {
    const ids = new Set(RULES.map((r) => r.id));
    expect(ids.size).toBe(55);
    for (const r of RULES) {
      expect(r.source).toMatch(/^https:\/\//);
      expect(r.readAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const q of r.questions) expect(QUESTION_BY_ID[q], `${r.id} asks ${q}`).toBeDefined();
    }
  });
  it('every rule has a pass fixture and a fail fixture', () => {
    expect(new Set(CASES.map((c) => c.id))).toEqual(new Set(RULES.map((r) => r.id)));
    expect(CASES.length).toBeGreaterThanOrEqual(55);
  });

  const forCase = (c: Case): Context => {
    const ctx = clone(good);
    c.prep?.(ctx);
    return ctx;
  };
  for (const c of CASES) {
    describe(`${c.id} ${c.level ?? c.status ?? ''}`.trim() + ` ${c.msg.source.slice(0, 20)}`, () => {
      it('passes on the good fixture', () => {
        const [r] = runRule(RULE_BY_ID[c.id], forCase(c));
        expect(r.status, r.message).toBe('pass');
        expect(r.blocks).toBe(false);
      });
      it('fails on the fail fixture', () => {
        const ctx = forCase(c);
        c.fail(ctx);
        const [r] = runRule(RULE_BY_ID[c.id], ctx);
        expect(r.status, r.message).toBe(c.status ?? 'fail');
        expect(r.message).toMatch(c.msg);
        expect(r.level).toBe(c.level ?? RULE_BY_ID[c.id].level);
        expect(r.blocks).toBe((c.level ?? RULE_BY_ID[c.id].level) === 'MUST');
      });
      if (c.alsoPass) {
        it('passes on the second pass fixture', () => {
          const ctx = forCase(c);
          c.alsoPass!(ctx);
          const [r] = runRule(RULE_BY_ID[c.id], ctx);
          expect(r.status, r.message).toBe('pass');
        });
      }
      it('the finding comes from this rule: take the rule out of the packs and it is gone', () => {
        const ctx = forCase(c);
        c.fail(ctx);
        const finding = (rules: typeof RULES) => runPacks(ctx, STORE_IDS, [], rules).filter((r) => r.ruleId === c.id && (r.status === 'fail' || r.status === 'cannot_tell'));
        expect(finding(RULES).length, 'with the rule').toBeGreaterThan(0);
        expect(finding(RULES.filter((r) => r.id !== c.id)).length, 'without the rule').toBe(0);
      });
    });
  }
});

describe('cannot tell counts as a MUST', () => {
  it('an unanswered question blocks', () => {
    const ctx = clone(good);
    delAns(ctx, 'apple.hasLogin');
    const [r] = runRule(RULE_BY_ID.A1, ctx);
    expect(r.status).toBe('cannot_tell');
    expect(r.blocks).toBe(true);
  });
  it('a missing build blocks the rules that need one', () => {
    const ctx = clone(good);
    ctx.ios = undefined;
    const [r] = runRule(RULE_BY_ID.A9, ctx);
    expect(r.status).toBe('cannot_tell');
    expect(r.blocks).toBe(true);
  });
  it('a WARN never blocks', () => {
    const ctx = clone(good);
    setAns(ctx, 'marketplace.listingText', 'download our other apps');
    const [r] = runRule(RULE_BY_ID.K6, ctx);
    expect(r.level).toBe('WARN');
    expect(r.blocks).toBe(false);
  });
});

describe('A5 default beats short; the short text also warns', () => {
  it('a default camera text blocks and a short microphone text adds one hint (measured: a short text was a real problem in 8 of 85 flagged)', () => {
    const ctx = clone(good);
    ctx.ios!.usageStrings.NSCameraUsageDescription = 'Allow $(PRODUCT_NAME) to access your camera';
    ctx.ios!.usageStrings.NSMicrophoneUsageDescription = 'Used to record a voice note.';
    const rs = runRule(RULE_BY_ID.A5, ctx);
    expect(rs).toHaveLength(2);
    expect(rs[0].blocks).toBe(true);
    expect(rs[1]).toMatchObject({ level: 'INFO', status: 'fail', blocks: false, secondary: true });
  });
  it('the tracking text is exempt from the example test', () => {
    const ctx = clone(good);
    ctx.ios!.usageStrings.NSUserTrackingUsageDescription = 'Your device id lets us show ads that fit what you play, and measure whether they worked.';
    expect(runRule(RULE_BY_ID.A5, ctx)[0].status).toBe('pass');
  });
});

describe('dated levels', () => {
  it('G2 is a WARN before 1 Feb 2027 and a MUST after', () => {
    const ctx = clone(good);
    ctx.android!.libs[0].zipAligned = false;
    expect(runRule(RULE_BY_ID.G2, ctx)[0]).toMatchObject({ level: 'WARN', blocks: false });
    ctx.now = new Date('2027-02-02T00:00:00Z');
    expect(runRule(RULE_BY_ID.G2, ctx)[0]).toMatchObject({ level: 'MUST', blocks: true });
  });
  it('K10 passes before 5 Jan 2027, and says the date and what the CLI does today', () => {
    const ctx = clone(good);
    ctx.forge!.hasRovoModules = true;
    ctx.forge!.hasRovoMeta = false;
    const r = runRule(RULE_BY_ID.K10, ctx)[0];
    expect(r).toMatchObject({ status: 'pass', blocks: false, say: true });
    expect(r.message).toContain('5 Jan 2027');
    expect(r.message).toContain("app should NOT have additional property 'rovo'");
  });
  it('a rule older than 90 days says "read again"', () => {
    const r = runRule(RULE_BY_ID.A1, { ...good, now: new Date('2027-03-10T00:00:00Z') })[0];
    expect(r.readAgain).toBe(true);
    expect(runRule(RULE_BY_ID.A1, good)[0].readAgain).toBe(false);
    expect(runRule(RULE_BY_ID.A1, { ...good, now: new Date('2027-03-05T00:00:00Z') })[0].readAgain).toBe(false);
  });
});

describe('small helpers', () => {
  it('bundleStem', () => {
    expect(bundleStem('net.pocketgarden.app')).toBe('pocketgarden');
    expect(bundleStem('net.pocketgarden.garden2')).toBe('garden');
    expect(bundleStem('net.x.gardenlite')).toBe('garden');
  });
  it('titlePadded', () => {
    expect(titlePadded('Pocket Garden')).toBe(false);
    expect(titlePadded('Garden - Best Plant Game - Free Plants')).toBe(true);
  });
  it('ruleForCitation maps a guideline number to a rule', () => {
    expect(ruleForCitation('5.1.1(ii)')?.id).toBe('A5');
    expect(ruleForCitation('Guideline 2.5.4')?.id).toBe('A2');
    expect(ruleForCitation('9.9.9')).toBeUndefined();
  });
  it('NOW is fixed', () => expect(NOW.toISOString()).toBe('2026-12-06T12:00:00.000Z'));
});
