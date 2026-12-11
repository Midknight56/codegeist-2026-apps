// Makes small test builds (an IPA and an APK) from plain options. No real app is used.
import { writeZip, type ZipInput } from '../readers/zip';
import { encodeAxml, type XmlElement } from '../readers/axml';
import { writeBinaryPlist, writeXmlPlist, type PlistValue } from '../readers/plist';
import { makeElf } from '../readers/elf';
import { makeDex } from '../readers/dex';

const enc = (s: string) => new TextEncoder().encode(s);

export interface FakeIpa {
  bundleId: string;
  version: string;
  build: string;
  exe?: string;
  usage?: Record<string, string>;
  bgModes?: string[];
  /** null: no privacy file. 'broken': a file that does not parse */
  privacy?: null | 'broken' | { tracking?: boolean; domains?: string[]; apis?: { category: string; reasons: string[] }[] };
  frameworks?: { name: string; privacy?: boolean | 'broken' | { tracking?: boolean; domains?: string[]; apis?: { category: string; reasons: string[] }[] } }[];
  /** text put into the main program, for signals */
  exeText?: string;
  binaryPlist?: boolean;
}

export function makeIpa(o: FakeIpa): Uint8Array {
  const exe = o.exe ?? 'App';
  const info: PlistValue = {
    CFBundleIdentifier: o.bundleId,
    CFBundleShortVersionString: o.version,
    CFBundleVersion: o.build,
    CFBundleExecutable: exe,
    ...(o.bgModes?.length ? { UIBackgroundModes: o.bgModes } : {}),
    ...(o.usage ?? {}),
  };
  const root = `Payload/${exe}.app/`;
  const files: ZipInput[] = [
    { name: `${root}Info.plist`, data: o.binaryPlist ? writeBinaryPlist(info) : enc(writeXmlPlist(info)) },
    { name: `${root}${exe}`, data: enc(`MACHO-FAKE\n${o.exeText ?? ''}\n`) },
  ];
  if (o.privacy === 'broken') files.push({ name: `${root}PrivacyInfo.xcprivacy`, data: enc('<plist><dict><key>NSPrivacyTracking') });
  else if (o.privacy) {
    const p = o.privacy;
    const doc: PlistValue = {
      NSPrivacyTracking: p.tracking ?? false,
      NSPrivacyTrackingDomains: p.domains ?? [],
      NSPrivacyAccessedAPITypes: (p.apis ?? []).map((a) => ({ NSPrivacyAccessedAPIType: a.category, NSPrivacyAccessedAPITypeReasons: a.reasons })),
    };
    files.push({ name: `${root}PrivacyInfo.xcprivacy`, data: enc(writeXmlPlist(doc)) });
  }
  for (const f of o.frameworks ?? []) {
    files.push({ name: `${root}Frameworks/${f.name}.framework/${f.name}`, data: enc('FAKE') });
    const path = `${root}Frameworks/${f.name}.framework/PrivacyInfo.xcprivacy`;
    if (f.privacy === 'broken') files.push({ name: path, data: enc('<plist><dict><key>NSPrivacyTracking') });
    else if (f.privacy === true) files.push({ name: path, data: enc(writeXmlPlist({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: [], NSPrivacyAccessedAPITypes: [] })) });
    else if (f.privacy) {
      const p = f.privacy;
      files.push({ name: path, data: enc(writeXmlPlist({
        NSPrivacyTracking: p.tracking ?? false, NSPrivacyTrackingDomains: p.domains ?? [],
        NSPrivacyAccessedAPITypes: (p.apis ?? []).map((a) => ({ NSPrivacyAccessedAPIType: a.category, NSPrivacyAccessedAPITypeReasons: a.reasons })),
      })) });
    }
  }
  return writeZip(files);
}

export interface FakeApk {
  packageName: string;
  versionCode: number;
  versionName: string;
  targetSdk?: number;
  minSdk?: number;
  permissions?: string[];
  /** native libraries: alignment of each LOAD segment, and whether the zip data start is aligned to 16 KB */
  libs?: { abi: 'arm64-v8a' | 'x86_64' | 'armeabi-v7a'; name?: string; aligns: number[]; zipAligned?: boolean }[];
  dexMethods?: number[];
  adsKit?: boolean;
  analyticsKit?: boolean;
}

export function makeApk(o: FakeApk): Uint8Array {
  const app: XmlElement = { name: 'application', attrs: { label: 'Test' }, children: [] };
  if (o.adsKit) {
    app.children.push({ name: 'meta-data', attrs: { name: 'com.google.android.gms.ads.APPLICATION_ID', value: 'ca-app-pub-0000000000000000~0000000000' }, children: [] });
    app.children.push({ name: 'activity', attrs: { name: 'com.google.android.gms.ads.AdActivity' }, children: [] });
  }
  if (o.analyticsKit) app.children.push({ name: 'service', attrs: { name: 'com.google.firebase.analytics.connector.internal.Fake' }, children: [] });
  const manifest: XmlElement = {
    name: 'manifest',
    attrs: { package: o.packageName, versionCode: o.versionCode, versionName: o.versionName },
    children: [
      { name: 'uses-sdk', attrs: { minSdkVersion: o.minSdk ?? 26, ...(o.targetSdk !== undefined ? { targetSdkVersion: o.targetSdk } : {}) }, children: [] },
      ...(o.permissions ?? []).map((p) => ({ name: 'uses-permission', attrs: { name: p }, children: [] })),
      app,
    ],
  };
  const files: ZipInput[] = [{ name: 'AndroidManifest.xml', data: encodeAxml(manifest) }];
  (o.dexMethods ?? [1000]).forEach((m, i) => files.push({ name: i === 0 ? 'classes.dex' : `classes${i + 1}.dex`, data: makeDex(m) }));
  for (const l of o.libs ?? []) {
    files.push({
      name: `lib/${l.abi}/${l.name ?? 'libgame.so'}`,
      data: makeElf({ machine: l.abi === 'x86_64' ? 'x86_64' : 'arm64', aligns: l.aligns }),
      alignTo: l.zipAligned ? 16384 : undefined,
    });
  }
  return writeZip(files);
}
