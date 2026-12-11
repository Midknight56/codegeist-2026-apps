import { decodeAxml, walk, AxmlError } from './axml';
import { decodeProtoXml } from './protoxml';
import { zipEntries, zipEntry, zipEntryHead, dataOffset, ZipError, type ZipEntry } from './zip';
import { readElf, PAGE_16K } from './elf';
import { readDex } from './dex';
import { findKits, type Kit } from './kits';

export interface AndroidLib {
  path: string;
  abi: string;
  stored: boolean;
  /** every LOAD segment is aligned to 16 KB or more */
  segmentsAligned: boolean | null;
  /** for a stored file: the data starts on a 16 KB boundary. null for a compressed file */
  zipAligned: boolean | null;
  machine?: string;
}

export interface AndroidFacts {
  kind: 'apk';
  /** read from an app bundle (AAB): the store cuts the APKs from it */
  bundle?: boolean;
  size: number;
  packageName?: string;
  versionCode?: number;
  versionName?: string;
  targetSdk?: number;
  minSdk?: number;
  permissions: string[];
  abis: string[];
  libs: AndroidLib[];
  dexFiles: { name: string; methods: number }[];
  kits: Kit[];
  /** false when AndroidManifest.xml was missing or damaged */
  manifestParsed: boolean;
  /** things the reader could not read, shown on screen */
  notRead: string[];
}

export class BuildError extends Error {
  constructor(m: string) { super(m); this.name = 'BuildError'; }
}

export async function readApk(bytes: Uint8Array): Promise<AndroidFacts> {
  let entries: ZipEntry[];
  try {
    entries = zipEntries(bytes);
  } catch (e) {
    throw new BuildError(`This file is not a build we can read: ${(e as Error).message}`);
  }
  const names = entries.map((e) => e.name);
  const notRead: string[] = [];
  // an app bundle keeps the same parts under base/, with the manifest written as Protocol Buffers
  const bundle = names.includes('BundleConfig.pb') || names.some((n) => n.startsWith('base/manifest/'));
  const manifestName = bundle ? 'base/manifest/AndroidManifest.xml' : 'AndroidManifest.xml';
  const read = async (name: string, max?: number): Promise<Uint8Array | null> => {
    try {
      return await zipEntry(bytes, entries, name, max);
    } catch (e) {
      notRead.push(`${name} (${(e as Error).message})`);
      return null;
    }
  };
  if (!names.includes(manifestName)) throw new BuildError('This file is not a build we can read: no AndroidManifest.xml was found');
  const mBytes = await read(manifestName);
  const facts: AndroidFacts = {
    kind: 'apk', ...(bundle ? { bundle: true } : {}), size: bytes.length, permissions: [], abis: [], libs: [], dexFiles: [], kits: [], manifestParsed: false, notRead,
  };
  let manifestText = '';
  if (!mBytes) notRead.push('manifest (could not be unpacked)');
  else try {
    const root = bundle ? decodeProtoXml(mBytes) : decodeAxml(mBytes);
    facts.manifestParsed = true;
    facts.packageName = String(root.attrs.package ?? '');
    if (typeof root.attrs.versionCode === 'number') facts.versionCode = root.attrs.versionCode;
    if (root.attrs.versionName != null) {
      const written = String(root.attrs.versionName);
      if (/^@0x[0-9a-f]+$/i.test(written)) notRead.push("version name (it points to a string in the app's resources, which this reader does not open)");
      else facts.versionName = written;
    }
    const strs: string[] = [];
    walk(root, (el) => {
      if (el.name === 'uses-sdk') {
        if (typeof el.attrs.targetSdkVersion === 'number') facts.targetSdk = el.attrs.targetSdkVersion;
        if (typeof el.attrs.minSdkVersion === 'number') facts.minSdk = el.attrs.minSdkVersion;
      }
      if ((el.name === 'uses-permission' || el.name === 'uses-permission-sdk-23') && typeof el.attrs.name === 'string') facts.permissions.push(el.attrs.name);
      for (const v of Object.values(el.attrs)) if (typeof v === 'string') strs.push(v);
    });
    manifestText = strs.join('\n');
  } catch (e) {
    facts.manifestParsed = false;
    if (e instanceof AxmlError) notRead.push(`manifest (${e.message})`);
    else throw e;
  }
  if (facts.manifestParsed && facts.targetSdk === undefined) notRead.push('target level (the manifest does not state one)');

  const abis = new Set<string>();
  for (const e of entries) {
    const m = (bundle ? /^base\/lib\/([^/]+)\/(.+\.so)$/ : /^lib\/([^/]+)\/(.+\.so)$/).exec(e.name);
    if (!m) continue;
    abis.add(m[1]);
    const lib: AndroidLib = { path: e.name, abi: m[1], stored: e.method === 0, segmentsAligned: null, zipAligned: null };
    // the program headers sit at the start of the file, so only the first 64 KB is unpacked
    let head: Uint8Array | null = null;
    try {
      head = await zipEntryHead(bytes, entries, e.name, 65536);
    } catch (err) {
      notRead.push(`${e.name} (${(err as Error).message})`);
    }
    if (head) {
      const elf = readElf(head);
      if (elf.ok) {
        lib.segmentsAligned = elf.aligned16k;
        lib.machine = elf.machine;
      } else notRead.push(`${e.name} (${elf.reason})`);
    }
    if (lib.stored && !bundle) {
      try { lib.zipAligned = dataOffset(bytes, e) % PAGE_16K === 0; } catch { notRead.push(`${e.name} (local header damaged)`); }
    }
    facts.libs.push(lib);
  }
  facts.abis = [...abis].sort();

  let dexText = '';
  for (const e of entries.filter((x) => (bundle ? /^base\/dex\/classes\d*\.dex$/ : /^classes\d*\.dex$/).test(x.name))) {
    const d = await read(e.name, 48 * 1024 * 1024);
    if (!d) {
      if (!notRead.some((n) => n.startsWith(e.name))) notRead.push(`${e.name} (too large to read here)`);
      continue;
    }
    const info = readDex(d);
    if (info.ok) facts.dexFiles.push({ name: e.name, methods: info.methods });
    else notRead.push(`${e.name} (${info.reason})`);
    dexText += new TextDecoder('latin1').decode(d) + '\n';
  }
  facts.kits = findKits(manifestText + '\n' + dexText + '\n' + names.join('\n'));
  return facts;
}

export { ZipError };
