import { zipEntries, zipEntry, ZipError, type ZipEntry } from './zip';
import { parsePlist, type PlistValue } from './plist';
import { findKits, type Kit } from './kits';
import { BuildError } from './apk';
import { type TextSignals } from './signals';
import { scanBytes, emptySignals, mergeSignals, mergeKits } from './scan';

export interface PrivacyFacts {
  found: boolean;
  parsed: boolean;
  error?: string;
  tracking?: boolean;
  trackingDomains: string[];
  accessedApis: { category: string; reasons: string[] }[];
}

export interface IosFacts {
  kind: 'ipa';
  size: number;
  appDir?: string;
  bundleId?: string;
  version?: string;
  build?: string;
  usageStrings: Record<string, string>;
  backgroundModes: string[];
  privacy: PrivacyFacts;
  /** false when Info.plist was missing or did not parse */
  infoParsed: boolean;
  frameworks: string[];
  frameworksWithoutPrivacyFile: string[];
  /** the privacy file of every framework or bundle inside the app, each with its own reading */
  frameworkPrivacy: { path: string; privacy: PrivacyFacts }[];
  kits: Kit[];
  signals: TextSignals;
  /** for each framework whose binary was read: the required reason categories it uses and its own privacy file does not name */
  frameworkUndeclared?: { name: string; apis: string[] }[];
  notRead: string[];
}

const asObj = (v: PlistValue | undefined): { [k: string]: PlistValue } | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array) && !(v instanceof Date)
    ? (v as { [k: string]: PlistValue })
    : undefined;
const asStrs = (v: PlistValue | undefined): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function parsePrivacy(bytes: Uint8Array | null): PrivacyFacts {
  if (!bytes) return { found: false, parsed: false, trackingDomains: [], accessedApis: [] };
  try {
    const root = asObj(parsePlist(bytes));
    if (!root) throw new Error('the top level is not a dictionary');
    const types = Array.isArray(root.NSPrivacyAccessedAPITypes) ? root.NSPrivacyAccessedAPITypes : [];
    return {
      found: true,
      parsed: true,
      tracking: typeof root.NSPrivacyTracking === 'boolean' ? root.NSPrivacyTracking : undefined,
      trackingDomains: asStrs(root.NSPrivacyTrackingDomains),
      accessedApis: types.map((t) => {
        const o = asObj(t) ?? {};
        return { category: String(o.NSPrivacyAccessedAPIType ?? ''), reasons: asStrs(o.NSPrivacyAccessedAPITypeReasons) };
      }),
    };
  } catch (e) {
    return { found: true, parsed: false, error: (e as Error).message, trackingDomains: [], accessedApis: [] };
  }
}

export async function readIpa(bytes: Uint8Array): Promise<IosFacts> {
  let entries: ZipEntry[];
  try {
    entries = zipEntries(bytes);
  } catch (e) {
    throw new BuildError(`This file is not a build we can read: ${(e as Error).message}`);
  }
  const app = entries.map((e) => /^Payload\/([^/]+\.app)\//.exec(e.name)?.[1]).find(Boolean);
  if (!app) throw new BuildError('This file is not a build we can read: no Payload/<name>.app folder was found');
  const root = `Payload/${app}/`;
  const notRead: string[] = [];
  const facts: IosFacts = {
    kind: 'ipa', size: bytes.length, appDir: app, usageStrings: {}, backgroundModes: [],
    privacy: { found: false, parsed: false, trackingDomains: [], accessedApis: [] },
    infoParsed: false, frameworks: [], frameworksWithoutPrivacyFile: [], frameworkPrivacy: [], kits: [],
    signals: { signIn: false, thirdPartyLogin: false, appleLogin: false, createAccount: false, deleteAccount: false, termsLink: false, privacyLink: false, apis: [], permissionApis: [] },
    notRead,
  };
  const read = async (name: string, max?: number): Promise<Uint8Array | null> => {
    try {
      return await zipEntry(bytes, entries, name, max);
    } catch (e) {
      notRead.push(`${name} (${(e as Error).message})`);
      return null;
    }
  };
  const plistBytes = await read(`${root}Info.plist`);
  let exe: string | undefined;
  if (!plistBytes) notRead.push('Info.plist (not found)');
  else {
    try {
      const info = asObj(parsePlist(plistBytes)) ?? {};
      facts.infoParsed = true;
      facts.bundleId = typeof info.CFBundleIdentifier === 'string' ? info.CFBundleIdentifier : undefined;
      facts.version = typeof info.CFBundleShortVersionString === 'string' ? info.CFBundleShortVersionString : undefined;
      facts.build = info.CFBundleVersion != null ? String(info.CFBundleVersion) : undefined;
      exe = typeof info.CFBundleExecutable === 'string' ? info.CFBundleExecutable : undefined;
      facts.backgroundModes = asStrs(info.UIBackgroundModes);
      for (const [k, v] of Object.entries(info)) if (/^NS.+UsageDescription$/.test(k) && typeof v === 'string') facts.usageStrings[k] = v;
    } catch (e) {
      notRead.push(`Info.plist (${(e as Error).message})`);
    }
  }
  facts.privacy = parsePrivacy(await read(`${root}PrivacyInfo.xcprivacy`));
  for (const e of entries) {
    if (e.name === `${root}PrivacyInfo.xcprivacy` || !e.name.startsWith(root) || !e.name.endsWith('/PrivacyInfo.xcprivacy')) continue;
    facts.frameworkPrivacy.push({ path: e.name.slice(root.length), privacy: parsePrivacy(await read(e.name)) });
  }
  facts.frameworkPrivacy.sort((a, b) => a.path.localeCompare(b.path));
  const fw = new Set<string>();
  for (const e of entries) {
    const m = new RegExp(`^${root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}Frameworks/([^/]+\\.framework)/`).exec(e.name);
    if (m) fw.add(m[1]);
  }
  facts.frameworks = [...fw].sort();
  facts.frameworksWithoutPrivacyFile = facts.frameworks.filter(
    (f) => !entries.some((e) => e.name === `${root}Frameworks/${f}/PrivacyInfo.xcprivacy`),
  );
  let signals = emptySignals();
  let kits = findKits(facts.frameworks.join('\n'));
  const maybe = [exe && `${root}${exe}`, `${root}main.jsbundle`].filter(Boolean) as string[];
  for (const n of maybe) {
    const b = await read(n, 96 * 1024 * 1024);
    if (b) { const found = scanBytes(b); signals = mergeSignals(signals, found.signals); kits = mergeKits(kits, found.kits); }
    else if (entries.some((e) => e.name === n) && !notRead.some((x) => x.startsWith(n))) notRead.push(`${n} (too large to read here)`);
  }
  // a framework declares its own use in its own privacy file, so each is read by itself
  const undeclared: { name: string; apis: string[] }[] = [];
  let budget = 160 * 1024 * 1024;
  for (const f of facts.frameworks.slice(0, 60)) {
    const n = `${root}Frameworks/${f}/${f.replace(/\.framework$/, '')}`;
    const entry = entries.find((e) => e.name === n);
    if (!entry) continue;
    if (entry.size > budget) { notRead.push(`${n} (too large to read here)`); continue; }
    const b = await read(n, budget);
    if (!b) continue;
    budget -= b.length;
    const used = scanBytes(b).signals.apis;
    // the framework's own file, or one in a bundle inside it
    const declared = new Set(facts.frameworkPrivacy.filter((p) => p.path.startsWith(`Frameworks/${f}/`)).flatMap((p) => p.privacy.accessedApis.map((a) => a.category)));
    const missing = used.filter((c) => !declared.has(c));
    if (missing.length) undeclared.push({ name: f, apis: missing });
  }
  facts.frameworkUndeclared = undeclared;
  facts.signals = signals;
  facts.kits = kits;
  return facts;
}

export { ZipError };
