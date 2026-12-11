// Pocket Garden: a made up phone game. The sample of the First Pass entry (plan section 13).
import { makeApk, makeIpa } from './builds';
import type { Answers, Rejection } from '../types';
import { QUESTIONS } from '../questions';
import type { WorkItem } from '../engine';

export const SAMPLE_APP = 'Pocket Garden';
export const SAMPLE_VERSION_OPEN = '2.4.0';
export const SAMPLE_VERSION_RELEASED = '2.3.0';
export const SAMPLE_STORES = ['apple', 'google'] as const;
export const PRIVACY_URL = 'https://pocketgarden.example.invalid/privacy';
export const DELETE_URL = 'https://pocketgarden.example.invalid/delete-account';

const EXE_TEXT = [
  'signInWithEmail(', 'createAccount(', 'deleteAccount()', 'termsUrl privacyUrl',
  'NSUserDefaults standardUserDefaults', 'AVAudioRecorder',
].join('\n');

export const CAMERA_DEFAULT = 'Allow $(PRODUCT_NAME) to access your camera';
export const CAMERA_GOOD = 'Pocket Garden uses the camera so you can scan a plant, for example a fern on your windowsill.';
export const MIC_SHORT = 'Used to record a voice note.';

const baseIpa = {
  bundleId: 'net.pocketgarden.app',
  version: '2.4.0',
  build: '240',
  exe: 'PocketGarden',
  bgModes: ['audio'],
  exeText: EXE_TEXT,
  frameworks: [{ name: 'PGCore', privacy: true }],
};
const API = { category: 'NSPrivacyAccessedAPICategoryUserDefaults', reasons: ['CA92.1'] };

/** The IPA with planted faults: a default camera text and two tracking domains while tracking is off. */
export function ipaWithFaults(): Uint8Array {
  return makeIpa({
    ...baseIpa,
    usage: { NSCameraUsageDescription: CAMERA_DEFAULT },
    privacy: { tracking: false, domains: ['ads.pocketgarden.example.invalid', 'stats.pocketgarden.example.invalid'], apis: [API] },
  });
}
/** The clean IPA. */
export function ipaClean(): Uint8Array {
  return makeIpa({
    ...baseIpa,
    usage: { NSCameraUsageDescription: CAMERA_GOOD },
    privacy: { tracking: false, domains: [], apis: [API] },
  });
}
/** The APK: holds an ads kit. It passes once the data form answer is fixed. */
export function apkWithAds(): Uint8Array {
  return makeApk({
    packageName: 'net.pocketgarden.app',
    versionCode: 240,
    versionName: '2.4.0',
    targetSdk: 36,
    permissions: ['android.permission.INTERNET'],
    libs: [{ abi: 'arm64-v8a', name: 'libgarden.so', aligns: [16384, 16384], zipAligned: true }],
    dexMethods: [41200],
    adsKit: true,
  });
}

// ---------- answers ----------
const D_OLD = '2026-10-10T09:00:00Z';
const D_NEW = '2026-11-25T15:30:00Z';
const raw: Record<string, string | number | boolean | string[]> = {
  'apple.hasLogin': true, 'apple.demoLogin': true, 'apple.bgModesJustified': ['audio'], 'apple.bundleIds': ['net.pocketgarden.app'],
  'apple.thirdPartyLogin': false, 'apple.appleLogin': false, 'apple.accountCreation': true, 'apple.accountDeletion': true,
  'apple.screenshots': 6, 'apple.ageAnswered': true, 'apple.userContent': 'private', 'apple.reportControl': true,
  'apple.blockControl': false, 'apple.contactLink': true, 'apple.hasSubscriptions': true, 'apple.paywallLinks': true,
  'google.formFactor': 'phone', 'google.dataFormAnswered': true, 'google.dataFormAds': false, 'google.dataFormAnalytics': false,
  'google.privacyUrl': PRIVACY_URL, 'google.accountCreation': true, 'google.deletionInApp': true, 'google.deletionUrl': DELETE_URL,
  'google.lastVersionCode': 230,
};

export function sampleAnswers(): Answers {
  const out: Answers = {};
  for (const [id, value] of Object.entries(raw)) {
    // two answers were given before the change that touches them: the data form (ads) and the subscription answer
    const old = id === 'google.dataFormAds' || id === 'apple.hasSubscriptions';
    out[id] = { value, answeredAt: old ? D_OLD : D_NEW, by: 'sample', version: old ? '2.3.0' : '2.4.0' };
  }
  return out;
}

/** The one click fix of the sample: the data form now declares ad data. */
export function fixDataFormAds(answers: Answers, at: Date = new Date()): Answers {
  return { ...answers, 'google.dataFormAds': { value: true, answeredAt: at.toISOString(), by: 'sample', version: SAMPLE_VERSION_OPEN } };
}

export const SAMPLE_LINKS: Record<string, number> = { [PRIVACY_URL]: 200, [DELETE_URL]: 200 };

export const SAMPLE_REJECTIONS: Rejection[] = [
  { id: 'rej-1', store: 'apple', date: '2026-08-14', version: '2.2.0', ruleId: 'A5', reviewerWords: 'The text that explains camera use did not say what the camera is for.', fixItem: 'PG-188' },
  { id: 'rej-2', store: 'apple', date: '2026-07-02', version: '2.1.0', ruleId: 'A2', reviewerWords: 'The app lists background audio, but we found no audio playing in the background.', fixItem: 'PG-143' },
];

// ---------- work items (about 30) ----------
const T = (key: string, summary: string, version: string, done: boolean, resolvedAt?: string, tags: string[] = []): WorkItem => ({ key, summary, version, done, resolvedAt, tags });
export const SAMPLE_ITEMS: WorkItem[] = [
  T('PG-101', 'Watering can animation', '2.3.0', true, '2026-08-20T10:00:00Z'),
  T('PG-118', 'Seed shop prices', '2.3.0', true, '2026-08-28T10:00:00Z', ['purchases']),
  T('PG-124', 'Daily reward chest', '2.3.0', true, '2026-09-02T10:00:00Z'),
  T('PG-131', 'Fix crash when planting at night', '2.3.0', true, '2026-09-05T10:00:00Z'),
  T('PG-143', 'Keep background audio only for the music player', '2.3.0', true, '2026-07-05T10:00:00Z', ['permissions']),
  T('PG-150', 'Friend list', '2.3.0', true, '2026-09-12T10:00:00Z', ['user-content']),
  T('PG-156', 'Sign in with email', '2.3.0', true, '2026-09-15T10:00:00Z', ['sign-in']),
  T('PG-162', 'Delete account in settings', '2.3.0', true, '2026-09-18T10:00:00Z', ['sign-in']),
  T('PG-171', 'Spanish text', '2.3.0', true, '2026-09-25T10:00:00Z'),
  T('PG-188', 'Rewrite the camera permission text', '2.3.0', true, '2026-08-16T10:00:00Z', ['permissions']),
  T('PG-190', 'Greenhouse level 3', '2.3.0', true, '2026-09-28T10:00:00Z'),
  T('PG-195', 'Fix sound cut on phone call', '2.3.0', true, '2026-10-02T10:00:00Z'),
  T('PG-201', 'New fern plant', '2.4.0', true, '2026-11-03T10:00:00Z'),
  T('PG-203', 'Plant scanner with the camera', '2.4.0', true, '2026-11-06T10:00:00Z', ['permissions']),
  T('PG-205', 'Rain weather effect', '2.4.0', true, '2026-11-08T10:00:00Z'),
  T('PG-207', 'Faster save', '2.4.0', true, '2026-11-10T10:00:00Z'),
  T('PG-209', 'Garden gnome decorations', '2.4.0', true, '2026-11-12T10:00:00Z'),
  T('PG-211', 'Add the monthly Garden Plus subscription', '2.4.0', true, '2026-11-14T10:00:00Z', ['purchases']),
  T('PG-212', 'Add rewarded video ads', '2.4.0', true, '2026-11-20T10:00:00Z', ['ads']),
  T('PG-214', 'Fix wrong plant count on the home screen', '2.4.0', true, '2026-11-16T10:00:00Z'),
  T('PG-216', 'Settings page tidy up', '2.4.0', true, '2026-11-18T10:00:00Z'),
  T('PG-219', 'Voice note on a plant', '2.4.0', true, '2026-11-19T10:00:00Z', ['permissions']),
  T('PG-221', 'Seasonal event: autumn', '2.4.0', true, '2026-11-21T10:00:00Z'),
  T('PG-224', 'Fix tooltips on small phones', '2.4.0', true, '2026-11-22T10:00:00Z'),
  T('PG-226', 'Add a tracking domain list for the ad kit', '2.4.0', true, '2026-11-19T12:00:00Z', ['tracking']),
  T('PG-228', 'Compost bin', '2.4.0', false),
  T('PG-229', 'Trade plants with a friend', '2.4.0', false, undefined, ['user-content']),
  T('PG-230', 'Dark mode', '2.4.0', false),
  T('PG-231', 'Backup to the cloud', '2.4.0', false, undefined, ['sign-in']),
  T('PG-232', 'Beehive plant', '2.4.0', false),
  T('PG-233', 'Update the app icon', '2.4.0', true, '2026-11-24T10:00:00Z'),
  T('PG-234', 'Fix a typo on the shop screen', '2.4.0', true, '2026-11-24T12:00:00Z'),
];

export const SAMPLE_NOTES = [
  '- New fern plant and a plant scanner (PG-201, PG-203)',
  '- Rain weather effect (PG-205)',
  '- Faster save (PG-207)',
  '- Rewarded video ads (PG-212)',
  '- Smoother watering animation',
].join('\n');
