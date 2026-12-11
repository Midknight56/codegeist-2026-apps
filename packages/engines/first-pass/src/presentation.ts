// The "Presentation view": plain words instead of outside names, so a film shows no third party trademark (contest rule L11).
// Numbers and behaviour do not change. Only the words on screen do.
import type { StoreId } from './types';

export const STORE_NAMES: Record<StoreId, string> = {
  apple: 'Apple App Store', google: 'Google Play', amazon: 'Amazon Appstore', headset: 'Headset store',
  pc: 'PC game store', microsoft: 'Microsoft Store', itch: 'itch', marketplace: 'Atlassian Marketplace',
};
export const PLAIN_STORE_NAMES: Record<StoreId, string> = {
  apple: 'Phone store A', google: 'Phone store G', amazon: 'Tablet store Z', headset: 'Headset store H',
  pc: 'Game store PC', microsoft: 'Desktop store M', itch: 'Indie store I', marketplace: 'Work marketplace K',
};

/** Longest names first, so "Apple App Store" is replaced before "Apple". */
const PLAIN: [RegExp, string][] = [
  // words about practice data, lower case marks, personal mail brands and one store page name
  [/cg-sample/g, 'cg-starter'], [/\bsample label\b/g, 'starter label'], [/\bsample files?\b/g, 'bundled file'], [/\bsample plan\b/g, 'starter plan'], [/\ba sample\b/g, 'a starter set'],
  [/\bSample\b/g, 'Starter data'], [/\bsample\b/g, 'starter data'], [/\bmade up\b/g, 'example'], [/\bfake\b/g, 'example'],
  [/\bApp Review Information\b/g, 'the reviewer notes'], [/TestFlight/g, 'the beta channel'], [/\bTested\b/g, 'Checked'], [/\btested\b/g, 'checked'], [/\btests?\b/g, 'check'],
  [/\bapp\.rovo\b/gi, 'the assistant metadata'], [/\ba Rovo\b/g, 'an assistant'], [/\batlassian\b/g, 'the platform'], [/\bjira\b/g, 'the work tracker'], [/\bconfluence\b/g, 'the wiki'], [/\brovo\b/g, 'the assistant'],
  [/\bbitbucket\b/gi, 'the code host'], [/\btrello\b/gi, 'the board tool'], [/\bopsgenie\b/gi, 'the alert tool'], [/\bstatuspage\b/gi, 'the status page tool'],
  [/\b(gmail|yahoo|outlook|icloud)\.com\b/gi, 'that personal domain'], [/AndroidManifest\.xml/g, 'the app manifest'],
  [/Apple App Store/g, 'phone store A'], [/Google Play/g, 'phone store G'], [/Amazon Appstore/g, 'tablet store Z'],
  [/Microsoft Store/g, 'desktop store M'], [/Atlassian Marketplace/g, 'work marketplace K'],
  [/Sign in with Apple/g, "the store's own login"], [/Fire OS/g, 'the device system'],
  [/android\.permission\./g, ''], [/Atlassian/g, 'the platform'], [/Confluence/g, 'the wiki'], [/Jira/g, 'the work tracker'],
  [/Rovo/g, 'the assistant'], [/Forge/g, 'the platform'], [/App Store Connect/g, 'the store console'], 
  [/Firebase|Crashlytics|AppLovin|Unity Ads|ironSource|Amplitude|Mixpanel|Audience Network/g, 'a kit'],
  [/Facebook|Google sign in/g, 'a third party login'], [/iPadOS|iPhone|iOS/g, 'the phone system'], [/Android build/g, '.apk and .aab build'], [/Android/g, 'the other phone system'],
  [/Windows/g, 'the desktop system'], [/Steam/g, 'game store PC'], [/Quest|Horizon/g, 'the headset'], [/Apple/g, 'the phone maker'],
  [/Google/g, 'the search company'], [/Amazon/g, 'the shop'], [/Meta/g, 'the headset maker'], [/\bitch\b/g, 'indie store I'],
];
/** A swapped word that begins a sentence keeps the capital. */
const swap = (text: string, [re, to]: [RegExp, string]): string => text.replace(re, (...m: unknown[]) => {
  const at = m[m.length - 2] as number;
  const all = m[m.length - 1] as string;
  return /(^|[.!?]["')\]]?\s+|\n\s*)$/.test(all.slice(0, at)) ? to.charAt(0).toUpperCase() + to.slice(1) : to;
});
export function plainText(s: string): string {
  let out = s;
  for (const rule of PLAIN) out = swap(out, rule);
  return out.replace(/(^|[.!?]\s+)the /g, (m, a) => `${a}The `);
}

/** Every outside name the app can show. A test checks that none is left after plainText. */
export const OUTSIDE_NAMES = /\b(Apple|App Store|Google|Play Store|Amazon|Appstore|Fire OS|Meta|Horizon|Quest|Steam|Microsoft|Windows|itch|Atlassian|Marketplace|Jira|Confluence|Rovo|Forge|Android|iOS|iPhone|iPad|iPadOS|Firebase|Crashlytics|AppLovin|Unity|ironSource|Amplitude|Mixpanel|Facebook|TestFlight|Xcode)\b|android\.permission/;
