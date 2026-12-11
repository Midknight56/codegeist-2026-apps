import type { Asset, Build, GameRecord } from './types';
import { countsAsAi, isPlaceholder } from './origins';

const UNZIP_LINE = /^\s*\d+\s+\d{4}-\d\d-\d\d\s+\d\d:\d\d\s+(.+)$/;

/** Forward slashes, no leading ./ or /, so a Windows path and a build list name one file alike. */
export function normalizePath(f: string): string {
  return f.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}
const normalize = normalizePath;

/** Reads a pasted file list or the output of a zip listing. Folders, .meta and .import lines are dropped. */
export function parseFileList(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    let line = raw;
    const u = UNZIP_LINE.exec(line);
    if (u) line = u[1];
    else if (/^\s*(Archive:|Length\b)/.test(line) || /^[\s-]+$/.test(line) || /^\s*\d+\s+\d+ files?\s*$/.test(line)) continue;
    const f = normalize(line);
    if (!f || f.endsWith('/') || /\.(meta|import)$/i.test(f)) continue;
    if (seen.has(f)) continue;
    seen.add(f);
    out.push(f);
  }
  return out;
}

export interface BuildMatch { matched: Asset[]; unknown: string[]; absent: Asset[] }

export function matchBuild(assets: Asset[], files: string[]): BuildMatch {
  const inBuild = new Set(files.map((f) => normalize(f).toLowerCase()));
  const known = new Set<string>();
  const matched: Asset[] = [];
  const absent: Asset[] = [];
  for (const a of assets) {
    if (!a.file) continue;
    const key = normalize(a.file).toLowerCase();
    known.add(key);
    (inBuild.has(key) ? matched : absent).push(a);
  }
  const unknown = files.map(normalize).filter((f) => !known.has(f.toLowerCase()));
  return { matched, unknown, absent };
}

/** A new build's list arrives. A file seen in an earlier build and gone now is marked removed in this build. */
export function reconcileBuild(record: GameRecord, build: Build): GameRecord {
  const before = new Set(record.builds.flatMap((b) => b.files.map((f) => normalize(f).toLowerCase())));
  const now = new Set(build.files.map((f) => normalize(f).toLowerCase()));
  const assets = record.assets.map((a) => {
    if (!a.file) return a;
    const key = normalize(a.file).toLowerCase();
    if (a.removedInBuild) {
      // it came back: it is in the build again
      if (now.has(key)) { const { removedInBuild: _gone, ...rest } = a; return rest; }
      return a;
    }
    return before.has(key) && !now.has(key) ? { ...a, removedInBuild: build.name } : a;
  });
  const builds = record.builds.filter((b) => b.name !== build.name).concat(build);
  return { ...record, assets, builds };
}

const ORIGIN_NAMES = ['handmade', 'bought', 'edited-ai', 'made-ai', 'algorithm'] as const;
export type OriginName = (typeof ORIGIN_NAMES)[number];
const isOriginName = (s: string): s is OriginName => (ORIGIN_NAMES as readonly string[]).includes(s);

/**
 * A list of files with an origin beside each: lines of "path, origin" (comma, tab or colon), a JSON object of path to origin,
 * or a JSON list of objects with a file or path and an origin. A line with an origin the app does not know keeps its path with
 * no origin and is named in `problems`. Folders and meta files are dropped and a path counts once, as in a build list.
 */
export function parseOriginList(text: string): { items: { file: string; origin?: OriginName }[]; problems: string[] } {
  const items: { file: string; origin?: OriginName }[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  const put = (rawFile: string, rawOrigin: string | undefined, line: number | null) => {
    const file = normalize(rawFile);
    if (!file || file.endsWith('/') || /\.(meta|import)$/i.test(file) || seen.has(file)) return;
    seen.add(file);
    const word = rawOrigin?.trim().toLowerCase();
    if (word && isOriginName(word)) items.push({ file, origin: word });
    else {
      items.push({ file });
      if (word) problems.push(`${line === null ? 'Entry' : `Line ${line}`}: "${rawOrigin!.trim()}" is not an origin. Use handmade, bought, edited-ai, made-ai or algorithm. The file was kept with no origin.`);
    }
  };
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const j = JSON.parse(t) as unknown;
      if (Array.isArray(j)) for (const x of j as Record<string, unknown>[]) put(String(x?.file ?? x?.path ?? x?.name ?? ''), x?.origin === undefined ? undefined : String(x.origin), null);
      else for (const [k, v] of Object.entries(j as Record<string, unknown>)) put(k, v === undefined || v === null ? undefined : String(v), null);
      return { items, problems };
    } catch { /* not JSON: read it as lines */ }
  }
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cut = /^(.*?)(?:\s*[,\t]\s*|\s*:\s+)([^,\t:]+)$/.exec(line);
    // a path alone has no separator; a Windows drive letter is not one (C:\x)
    if (cut && !/^[A-Za-z]$/.test(cut[1])) put(cut[1], cut[2], i + 1);
    else put(line, undefined, i + 1);
  });
  return { items, problems };
}

export type BuildDiff =
  | { ok: true; added: string[]; removed: string[]; newUnrecorded: string[]; newAi: Asset[]; newPlaceholders: Asset[] }
  | { ok: false; reason: string };

/**
 * What changed from one build's file list to another: the files that came in and went out, and of the new ones which the record
 * does not know, which are made or edited with AI and which are placeholders. Paths match the way the gate matches them.
 */
export function diffBuilds(record: GameRecord, fromName: string, toName: string): BuildDiff {
  const from = record.builds.find((b) => b.name === fromName);
  const to = record.builds.find((b) => b.name === toName);
  if (!from) return { ok: false, reason: `Build ${fromName} is not in the record.` };
  if (!to) return { ok: false, reason: `Build ${toName} is not in the record.` };
  const key = (f: string) => normalize(f).toLowerCase();
  const was = new Set(from.files.map(key));
  const now = new Set(to.files.map(key));
  const added = to.files.map(normalize).filter((f) => !was.has(key(f)));
  const removed = from.files.map(normalize).filter((f) => !now.has(key(f)));
  const byPath = new Map<string, Asset>();
  for (const a of record.assets) if (a.file) byPath.set(key(a.file), a);
  const newUnrecorded = added.filter((f) => !byPath.has(key(f)));
  const known = added.map((f) => byPath.get(key(f))).filter((a): a is Asset => !!a);
  return { ok: true, added, removed, newUnrecorded, newAi: known.filter((a) => countsAsAi(a)), newPlaceholders: known.filter((a) => isPlaceholder(a)) };
}

/** Where the unrecorded files sit: one row for each folder, with how many of its files in the build are unrecorded. The folder depth is the
 * first at which the unrecorded files fall in more than one folder (up to 4), so a game kept under one top folder still shows a spread. */
export function unrecordedByFolder(files: string[], unknown: string[]): { folder: string; unrecorded: number; total: number }[] {
  if (unknown.length === 0) return [];
  const at = (f: string, depth: number) => {
    const parts = normalizePath(f).split('/');
    return parts.slice(0, Math.min(depth, parts.length - 1)).join('/') || '(top folder)';
  };
  let depth = 1;
  while (depth < 4 && new Set(unknown.map((f) => at(f, depth))).size < 2) depth += 1;
  const rows = new Map<string, { folder: string; unrecorded: number; total: number }>();
  for (const f of unknown) {
    const folder = at(f, depth);
    const row = rows.get(folder) ?? { folder, unrecorded: 0, total: 0 };
    row.unrecorded += 1;
    rows.set(folder, row);
  }
  for (const f of files) { const row = rows.get(at(f, depth)); if (row) row.total += 1; }
  return [...rows.values()].sort((a, b) => b.unrecorded - a.unrecorded || a.folder.localeCompare(b.folder));
}
