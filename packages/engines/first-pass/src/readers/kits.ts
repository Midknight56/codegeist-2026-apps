// What kits (ads, analytics, login) a build holds, found by name. Signals only: the team's answer decides.

export type KitKind = 'ads' | 'analytics' | 'login' | 'crash';
/** `name` is a plain word for the kind of kit. `vendor` is the maker's name, shown only when store and kit names are on. */
export interface Kit { kind: KitKind; name: string; vendor: string }
const GENERIC: Record<KitKind, string> = { ads: 'ads kit', analytics: 'analytics kit', login: 'third party login kit', crash: 'crash report kit' };

const KITS: { kind: KitKind; name: string; re: RegExp }[] = [
  { kind: 'ads', name: 'Google ads kit', re: /com\.google\.android\.gms\.ads|com\/google\/android\/gms\/ads|GoogleMobileAds/i },
  { kind: 'ads', name: 'AppLovin', re: /com\.applovin|com\/applovin|AppLovinSDK/i },
  { kind: 'ads', name: 'Unity Ads', re: /com\.unity3d\.ads|UnityAds/i },
  { kind: 'ads', name: 'ironSource', re: /com\.ironsource|IronSource/i },
  { kind: 'ads', name: 'Meta Audience Network', re: /com\.facebook\.ads|FBAudienceNetwork/i },
  { kind: 'analytics', name: 'Firebase Analytics', re: /com\.google\.firebase\.analytics|FirebaseAnalytics/i },
  { kind: 'analytics', name: 'Amplitude', re: /com\.amplitude|Amplitude\.framework/i },
  { kind: 'analytics', name: 'Mixpanel', re: /com\.mixpanel|Mixpanel/i },
  { kind: 'login', name: 'Google sign in', re: /com\.google\.android\.gms\.auth\.api\.signin|GoogleSignIn/i },
  { kind: 'login', name: 'Facebook login', re: /com\.facebook\.login|FBSDKLoginKit/i },
  { kind: 'crash', name: 'Crashlytics', re: /com\.google\.firebase\.crashlytics|FirebaseCrashlytics/i },
];

export function findKits(haystack: string): Kit[] {
  const seen = new Set<string>();
  const out: Kit[] = [];
  for (const k of KITS) {
    if (!seen.has(k.name) && k.re.test(haystack)) {
      seen.add(k.name);
      out.push({ kind: k.kind, name: GENERIC[k.kind], vendor: k.name });
    }
  }
  return out;
}
