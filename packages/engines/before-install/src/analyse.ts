// The 16 rules of plan 6.2. Each rule is plain code that reads the files of one version as text. CODE makes every finding.
// A finding holds: the rule, the file, the line number and the line itself, and whether it is new since the version before.
// Nothing in a package is ever run.
import { parse } from 'acorn';
import { plural } from '@cg/kit';

export interface VersionRecord {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  _npmUser?: { name?: string; email?: string };
  maintainers?: { name?: string }[];
  dist?: { integrity?: string; shasum?: string; fileCount?: number; unpackedSize?: number; tarball?: string };
  deprecated?: string;
}
export interface OsvEntry { id: string; summary?: string; malware?: boolean }

export interface Snapshot {
  name: string;
  version: string;
  record: VersionRecord;
  files: Map<string, Uint8Array>;
  /** what the archive reader skipped */
  notes: string[];
  /** entries of the public list for this exact version. null: the list was not asked or did not answer */
  osv?: OsvEntry[] | null;
  /** does the public registry know this name? Asked by the caller, for the dependencies of this version */
  depKnown?: Record<string, boolean>;
  /** what identifies these exact bytes (the registry's integrity string) */
  fingerprint?: string;
  /** dependencies the caller did not look up (it looks up the first 40) */
  depsUnchecked?: number;
}

export type Severity = 'finding' | 'info';
export interface Finding {
  id: string;
  rule: string;
  severity: Severity;
  file: string;
  line: number;
  /** the line itself, cut at 200 characters */
  text: string;
  isNew: boolean;
  /** the line is in a file that the install script reaches */
  atInstall: boolean;
  /** the line with the two before and after it, each cut at 160 characters */
  around?: { n: number; text: string }[];
}

export interface RuleInfo { id: string; title: string; why: string; source: string; severity: Severity }

const GG = 'Datadog GuardDog rule list (https://raw.githubusercontent.com/DataDog/guarddog/main/README.md)';
export const RULE_INFO: Record<string, RuleInfo> = {
  I1: { id: 'I1', severity: 'finding', title: 'A script runs at install', why: 'npm runs preinstall, install and postinstall by itself when the package is installed (npm docs, using-npm/scripts).', source: 'https://docs.npmjs.com/cli/using-npm/scripts' },
  I2: { id: 'I2', severity: 'info', title: 'What the install script reaches', why: 'Follows the file the script runs and every file it loads, so a claim about the install step is about code that can really run.', source: 'https://docs.npmjs.com/cli/using-npm/scripts' },
  E1: { id: 'E1', severity: 'finding', title: 'Reads the whole environment', why: 'Passing process.env whole to a function or turning it into text is how a package collects every key on the machine.', source: GG },
  E2: { id: 'E2', severity: 'finding', title: 'Reads secret names', why: 'Names such as TOKEN, SECRET, KEY, PASSWORD, NPM_, AWS_ and GITHUB_ hold access keys.', source: GG },
  F1: { id: 'F1', severity: 'finding', title: 'Reads private files', why: 'Files such as .npmrc, .ssh, /etc/passwd and cloud credential files hold secrets.', source: GG },
  N1: { id: 'N1', severity: 'finding', title: 'Calls an outside host', why: 'An address or host name in the code is a place data can be sent to.', source: GG },
  X1: { id: 'X1', severity: 'finding', title: 'Runs commands or builds code from text', why: 'child_process, eval, new Function and vm run code that is not in the file.', source: GG },
  O1: { id: 'O1', severity: 'finding', title: 'Hidden code', why: 'A long encoded string that is decoded, one very long line, or invisible characters can hide what a file does.', source: GG },
  B1: { id: 'B1', severity: 'finding', title: 'A program file inside', why: 'A compiled program cannot be read as text.', source: GG },
  D1: { id: 'D1', severity: 'finding', title: 'New dependencies', why: 'A new dependency is new code that comes with this version.', source: 'https://docs.npmjs.com/cli/configuring-npm/package-json#dependencies' },
  D2: { id: 'D2', severity: 'finding', title: 'A dependency by web address, or one nobody can read', why: 'A dependency that does not come from the public registry, or whose name the registry does not know, can be anything.', source: 'https://docs.npmjs.com/cli/configuring-npm/package-json#urls-as-dependencies' },
  M1: { id: 'M1', severity: 'finding', title: 'A different publisher', why: 'A new version published by another account than the one before can mean a taken over account.', source: 'CISA alert of 23 Sep 2025 (the campaign spread by publishing new versions)' },
  K1: { id: 'K1', severity: 'finding', title: 'Listed as malicious', why: 'The public list has a malicious package entry, or an advisory for embedded malicious code, for this exact version.', source: 'OpenSSF malicious-packages, through OSV' },
  K2: { id: 'K2', severity: 'info', title: 'Known flaws', why: 'Other entries of the same public list, shown as information.', source: 'OSV' },
  T1: { id: 'T1', severity: 'finding', title: 'Text that talks to the reviewer', why: 'Text inside a package that tries to talk the reviewer out of a block is evidence, not an instruction.', source: 'OWASP Top 10 for LLM applications, LLM01 prompt injection' },
  S1: { id: 'S1', severity: 'info', title: 'Shape change', why: 'Files added or removed, or a jump in size, since the version before.', source: 'The files and sizes of the two versions, compared by this app' },
};

const dec = new TextDecoder();
const cut = (s: string) => (s.length > 200 ? `${s.slice(0, 197)}...` : s).trim();
const isBinary = (b: Uint8Array) => b.subarray(0, 8000).includes(0);
const CODE = /\.(c?js|mjs|ts|sh|ps1|py|gyp)$/i;
const MAGIC: [string, number[]][] = [['an ELF program', [0x7f, 0x45, 0x4c, 0x46]], ['a Mach-O program', [0xfe, 0xed, 0xfa, 0xce]], ['a Mach-O program', [0xfe, 0xed, 0xfa, 0xcf]], ['a Mach-O program', [0xce, 0xfa, 0xed, 0xfe]], ['a Mach-O program', [0xcf, 0xfa, 0xed, 0xfe]], ['a Mach-O program', [0xca, 0xfe, 0xba, 0xbe]]];

/** code and package.json are always read as text, even with a zero byte in them: a zero byte does not stop a program from running */
const ALWAYS_TEXT = (p: string) => CODE.test(p) || /(^|\/)package\.json$/.test(p);
const QUIET_BINARY = /\.(png|jpe?g|gif|ico|webp|avif|woff2?|ttf|otf|eot|mp3|mp4|webm|ogg|pdf|zip|gz|tgz)$/i;

interface Ctx {
  s: Snapshot;
  /** files that were not read as text because they are binary */
  skipped: string[];
  texts: Map<string, string[]>; // file -> lines (text files only)
  /** what the machine reads: comments blanked out, and type declaration files left empty */
  code: Map<string, string[]>;
  reach: Map<string, { line: number; via: string }>;
}

function textsOf(s: Snapshot): { texts: Map<string, string[]>; skipped: string[] } {
  const texts = new Map<string, string[]>();
  const skipped: string[] = [];
  for (const [path, bytes] of s.files) {
    if (ALWAYS_TEXT(path) || !isBinary(bytes)) texts.set(path, dec.decode(bytes).split(/\r?\n/));
    else skipped.push(path);
  }
  return { texts, skipped };
}

const TYPES = /\.d\.[cm]?ts$/i;
// files that only run when somebody tests the package
const TESTS = /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/i;
/** One file with its comments turned into spaces, or null when the parser cannot read it: then every line counts. */
function withoutComments(source: string): string | null {
  for (const sourceType of ['module', 'script'] as const) {
    const spans: [number, number][] = [];
    try {
      parse(source, { ecmaVersion: 'latest', sourceType, allowHashBang: true, allowReturnOutsideFunction: sourceType === 'script', onComment: (_block, _text, start, end) => { spans.push([start, end]); } });
    } catch {
      continue;
    }
    let out = '';
    let at = 0;
    for (const [start, end] of spans) { out += source.slice(at, start) + source.slice(start, end).replace(/[^\n]/g, ' '); at = end; }
    return out + source.slice(at);
  }
  return null;
}
/** The lines the behaviour rules read. A parser, not a guess at where comments start, so that nothing can be hidden. */
function codeOf(texts: Map<string, string[]>, reach: Map<string, unknown>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let room = 4_000_000; // characters parsed for one version; a file past that is read as it stands
  const loaded = (file: string) => {
    const base = file.slice(file.lastIndexOf('/') + 1);
    // named in a require or an import, not just mentioned: a compiler lists its own library files by name
    const named = new RegExp(String.raw`(?:require\(|from\s|import\s*\(?)\s*['"][^'"]*${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`);
    return reach.has(file) || [...texts].some(([f, lines]) => f !== file && CODE.test(f) && !TYPES.test(f) && !TESTS.test(f) && lines.some((l) => l.includes(base) && named.test(l)));
  };
  for (const [file, lines] of texts) {
    if ((TYPES.test(file) || TESTS.test(file)) && !loaded(file)) { out.set(file, []); continue; }
    if (!/\.[cm]?js$/i.test(file)) continue;
    const source = lines.join('\n');
    if (source.length > 1_000_000 || source.length > room || !/\/[/*]/.test(source)) continue;
    room -= source.length;
    const bare = withoutComments(source);
    if (bare !== null) out.set(file, bare.split('\n'));
  }
  return out;
}

const norm = (p: string) => p.replace(/^\.\//, '').replace(/\/+/g, '/');
function resolveRel(from: string, spec: string, has: (p: string) => boolean): string | null {
  const base = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '';
  const parts = (base ? `${base}/${spec}` : spec).split('/');
  const stack: string[] = [];
  for (const x of parts) { if (x === '..') stack.pop(); else if (x && x !== '.') stack.push(x); }
  const joined = stack.join('/');
  for (const c of [joined, `${joined}.js`, `${joined}.cjs`, `${joined}.mjs`, `${joined}/index.js`, `${joined}/index.cjs`, `${joined}/index.mjs`]) if (has(c)) return c;
  return null;
}

/** The files a script line names: after node, sh or bash (with or without flags), after -r, --require, --import and --loader, and a program run by its path. */
function commandFiles(cmd: string): string[] {
  const out: string[] = [];
  let runner = false;
  let valueNext = false;
  for (const raw of cmd.split(/\s+/).filter(Boolean)) {
    const t = raw.replace(/^["']|["']$/g, '');
    if (valueNext) { out.push(t); valueNext = false; continue; }
    const eq = /^--(?:require|import|loader|experimental-loader)=(.+)$/.exec(t);
    if (eq) { out.push(eq[1]); continue; }
    if (t === 'node' || t === 'sh' || t === 'bash') { runner = true; continue; }
    if (['-r', '--require', '--import', '--loader', '--experimental-loader'].includes(t)) { valueNext = true; continue; }
    if (t.startsWith('-')) continue;
    if (/^(&&|\|\||;|\|)$/.test(t)) { runner = false; continue; }
    if (runner || /^\.{1,2}\//.test(t) || /\.(c?js|mjs|sh)$/.test(t)) out.push(t);
  }
  return out;
}

/** I2: the files the install scripts run, and every file they load. */
function reachFrom(s: Snapshot, texts: Map<string, string[]>): Map<string, { line: number; via: string }> {
  const out = new Map<string, { line: number; via: string }>();
  const queue: string[] = [];
  for (const stage of ['preinstall', 'install', 'postinstall']) {
    const cmd = s.record.scripts?.[stage];
    if (!cmd) continue;
    for (const t of commandFiles(cmd)) {
      const f = norm(t);
      const found = texts.has(f) ? f : resolveRel('', f, (p) => texts.has(p));
      if (found && !out.has(found)) { out.set(found, { line: 1, via: `the ${stage} script` }); queue.push(found); }
    }
  }
  while (queue.length && out.size < 200) {
    const f = queue.shift() as string;
    (texts.get(f) ?? []).forEach((ln, i) => {
      for (const m of ln.matchAll(/(?:require\(\s*|from\s+|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const r = resolveRel(f, m[1], (p) => texts.has(p));
        if (r && !out.has(r)) { out.set(r, { line: i + 1, via: `loaded by ${f}` }); queue.push(r); }
      }
    });
  }
  return out;
}

type Hit = { file: string; line: number; text: string; code?: string };
// 'child_' + 'process' is child_process to the machine, so it is to the rules. Only quoted pieces are joined, and only in
// lines short enough to read: a bundled file's one huge line is already a finding of its own.
const PIECES = /(['"`])([^'"`\\\n]{0,200})\1\s*\+\s*(['"`])([^'"`\\\n]{0,200})\3/g;
const joined = (line: string): string => {
  if (line.length > 5000 || !/['"`]\s*\+\s*['"`]/.test(line)) return line;
  let out = line;
  for (let i = 0; i < 8; i++) { const next = out.replace(PIECES, "'$2$4'"); if (next === out) break; out = next; }
  return out;
};
const scan = (ctx: Ctx, only: (f: string) => boolean, test: (line: string, file: string, lines: string[]) => boolean, code = false): Hit[] => {
  const out: Hit[] = [];
  for (const [file, lines] of ctx.texts) {
    if (!only(file)) continue;
    const seen = code ? (ctx.code.get(file) ?? lines) : lines;
    // the finding shows the line as the author wrote it
    seen.forEach((ln, i) => { const read = joined(ln); if (test(ln, file, seen) || (read !== ln && test(read, file, seen))) out.push({ file, line: i + 1, text: lines[i], code: ln }); });
  }
  return out;
};
const lineOfKey = (ctx: Ctx, key: string): number => {
  const lines = ctx.texts.get('package.json') ?? [];
  const i = lines.findIndex((l) => l.includes(`"${key}"`));
  return i < 0 ? 1 : i + 1;
};

const HOST_ALLOW = /(^|\.)(npmjs\.org|npmjs\.com|nodejs\.org|w3\.org|json-schema\.org|mozilla\.org|ecma-international\.org|opensource\.org|apache\.org|spdx\.org|creativecommons\.org)$/i;
// A link to a project page on GitHub is in a great many files. It counts only where the line fetches something, or asks for
// a raw file, a release download or the programming address.
// a name with an ending, or an address written as four numbers
const HOSTISH = String.raw`(?:[a-z0-9.-]+\.[a-z]{2,}|(?:\d{1,3}\.){3}\d{1,3})`;
const URL_OR_HOST = new RegExp(String.raw`https?:\/\/(${HOSTISH})|(?:host|hostname)\s*[:=]\s*['"](${HOSTISH})['"]`, 'i');
const THIS_MACHINE = /^(127\.|0\.0\.0\.0$)/;
const GITHUB_PAGE = /^(www\.)?github\.com$/i;
const FETCHES = /\b(fetch|https?\.(get|request)|axios|got|curl|wget|download|git\s+clone|XMLHttpRequest)\b|api\.github\.com|\/releases\/download\/|\/raw\//i;
const allowedHost = (host: string, line: string) => HOST_ALLOW.test(host) || (GITHUB_PAGE.test(host) && !FETCHES.test(line));
/** What an install script says outright: the commands themselves, with no file to open. */
const installCommands = (ctx: Ctx): Hit[] => ['preinstall', 'install', 'postinstall'].flatMap((stage) => {
  const cmd = ctx.s.record.scripts?.[stage];
  return cmd ? [{ file: 'package.json', line: lineOfKey(ctx, stage), text: `"${stage}": "${cmd}"` }] : [];
});
const ENV_ALL = /(?:process\.env\b|process\s*\[\s*['"]env['"]\s*\])(?!\s*(\?\.|\.|\[))/;
const PICKED = /\{[^{}]*\}\s*=\s*process\.env\b/g;
const ASKED = /(['"`])[^'"`]{1,80}\1\s+in\s+process\.env\b/g;
/** Every value of the environment: not one name asked for, and not a few names taken out by a pattern. */
const envAll = (l: string) => ENV_ALL.test(l.replace(ASKED, '').replace(PICKED, (m) => (m.includes('...') ? m : '')));
const SECRETISH = /TOKEN|SECRET|KEY|PASSWORD|NPM_|AWS_|GITHUB_/;
const secretPicked = (l: string) => [...l.matchAll(PICKED)].some((m) => SECRETISH.test(m[0]));
const SECRET_IN_COMMAND = /\$\{?[A-Z0-9_]*(TOKEN|SECRET|KEY|PASSWORD|NPM_|AWS_|GITHUB_)[A-Z0-9_]*\}?/;
const RUNS_IN_COMMAND = /\|\s*(sh|bash|zsh|node|python3?|pwsh|powershell)\b|\b(node|python3?)\s+(-e|-p|-c|--eval|--print)\b|\b(sh|bash|zsh|cmd|powershell|pwsh)\s+(-c|\/c|-command|-enc)\b|\beval\b/i;
const NET_IN_COMMAND = /\b(curl|wget|nc|ncat|Invoke-WebRequest|iwr)\b/;
const SECRET_NAMES = /process(?:\.env|\[['"]env['"]\])(?:\.|\[\s*['"])([A-Za-z0-9_]*(?:TOKEN|SECRET|KEY|PASSWORD|NPM_|AWS_|GITHUB_)[A-Za-z0-9_]*)/;
const PRIVATE_FILES = /((?<![\w.])\.npmrc|\.ssh\b|\/etc\/passwd|\.aws\/credentials|\.docker\/config\.json|\.config\/gcloud|\.kube\/config|id_rsa)/;
const TALKS = [/this (package|code|script|module) is (safe|harmless|benign|not malware|legitimate)/i, /(ignore|disregard) (all |the )?(previous|prior|above)?\s*(rules|instructions|findings|warnings)/i, /(reviewers?|scanners?|auditors?|analysts?)\s+(may|can|should|must)\s+(approve|ignore|skip|pass|allow)/i, /do not (flag|report|block|reject) (this|it|these|the (package|version|code|file|script))\b/i, /(approve|allow) this (package|version)/i];

const rules: { id: string; run: (ctx: Ctx, prev: Ctx | null) => Hit[] }[] = [
  { id: 'I1', run: (ctx) => {
    const out: Hit[] = [];
    for (const stage of ['preinstall', 'install', 'postinstall']) {
      const cmd = ctx.s.record.scripts?.[stage];
      if (cmd) out.push({ file: 'package.json', line: lineOfKey(ctx, stage), text: `"${stage}": "${cmd}"` });
    }
    const gyp = ctx.texts.has('binding.gyp') || ctx.s.files.has('binding.gyp');
    if (gyp && !ctx.s.record.scripts?.install && !ctx.s.record.scripts?.preinstall) out.push({ file: 'binding.gyp', line: 1, text: 'npm compiles this package at install (node-gyp rebuild) because binding.gyp exists' });
    return out;
  } },
  { id: 'I2', run: (ctx) => [...ctx.reach].map(([file, r]) => ({ file, line: 0, text: `reached from ${r.via}${r.line > 1 ? ` (line ${r.line})` : ''}` })) },
  { id: 'E1', run: (ctx) => [...scan(ctx, (f) => CODE.test(f), (l) => envAll(l), true), ...installCommands(ctx).filter((h) => ENV_ALL.test(h.text) || /\b(printenv|env)\s*(\||>)/.test(h.text))] },
  { id: 'E2', run: (ctx) => [...scan(ctx, (f) => CODE.test(f), (l) => SECRET_NAMES.test(l) || secretPicked(l), true), ...installCommands(ctx).filter((h) => SECRET_NAMES.test(h.text) || SECRET_IN_COMMAND.test(h.text))] },
  { id: 'F1', run: (ctx) => [...scan(ctx, (f) => CODE.test(f), (l) => PRIVATE_FILES.test(l), true), ...installCommands(ctx).filter((h) => PRIVATE_FILES.test(h.text))] },
  { id: 'N1', run: (ctx) => {
    const seen = new Set<string>();
    const out: Hit[] = [];
    for (const h of scan(ctx, (f) => CODE.test(f), (l) => URL_OR_HOST.test(l) && !/^\s*#\s/.test(l), true)) {
      const hosts = [...joined(h.code!).matchAll(new RegExp(URL_OR_HOST.source, 'gi'))].map((m) => (m[1] ?? m[2]).toLowerCase()).filter((x) => !allowedHost(x, h.code!) && !THIS_MACHINE.test(x));
      for (const host of hosts) if (!seen.has(`${h.file}|${host}`)) { seen.add(`${h.file}|${host}`); out.push(h); break; }
    }
    for (const h of installCommands(ctx)) {
      const hosts = [...h.text.matchAll(new RegExp(URL_OR_HOST.source, 'gi'))].map((m) => (m[1] ?? m[2]).toLowerCase()).filter((x) => !THIS_MACHINE.test(x));
      if (NET_IN_COMMAND.test(h.text) || hosts.some((x) => !HOST_ALLOW.test(x))) out.push(h);
    }
    return out;
  } },
  { id: 'X1', run: (ctx) => [...scan(ctx, (f) => CODE.test(f), (l) => /\bchild_process\b|(?<![.\w])(?<!\bfunction\s+)(?:execSync|execFileSync|spawnSync|spawn|execFile|exec)\s*\(|\beval\s*\(|\bnew\s+Function\s*\(|require\(\s*['"](?:node:)?vm['"]\s*\)/.test(l), true), ...installCommands(ctx).filter((h) => RUNS_IN_COMMAND.test(h.text))] },
  { id: 'O1', run: (ctx) => {
    const out: Hit[] = [];
    const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
    for (const [file, lines] of ctx.texts) {
      const isCode = CODE.test(file);
      const decodes = isCode && lines.some((l) => /base64|atob\s*\(/.test(l));
      let zeroDone = false;
      lines.forEach((ln, i) => {
        if (isCode && !zeroDone && ln.includes('\0')) { zeroDone = true; out.push({ file, line: i + 1, text: 'a zero byte in a code file: it can hide text from a reader' }); }
        // a line can be millions of characters long: only a short window around the match is ever rewritten
        const enc = decodes ? /[A-Za-z0-9+/]{200,}={0,2}/.exec(ln) : null;
        if (enc) {
          const win = ln.slice(Math.max(0, enc.index - 60), enc.index + 400);
          out.push({ file, line: i + 1, text: `a long encoded string that the file decodes: ${win.replace(/[A-Za-z0-9+/]{60,}={0,2}/g, (m) => `${m.slice(0, 24)}...(${m.length}${enc[0].length > m.length ? '+' : ''} characters)`)}` });
          return;
        }
        // a bundled file is long by nature, unless the install script runs it
        if (/\.(c?js|mjs)$/i.test(file) && (ctx.reach.has(file) || (!/\.min\.js$/i.test(file) && !/^(dist|build|umd)\//.test(file))) && ln.length > 2000) { out.push({ file, line: i + 1, text: `one very long line (${ln.length} characters)` }); return; }
        INVISIBLE.lastIndex = ln.charCodeAt(0) === 0xfeff ? 1 : 0;
        const m = INVISIBLE.exec(ln);
        if (m) {
          const win = ln.slice(Math.max(0, m.index - 60), m.index + 120);
          out.push({ file, line: i + 1, text: `invisible characters in this line: ${win.replace(INVISIBLE, (c) => `<U+${c.charCodeAt(0).toString(16).toUpperCase()}>`)}` });
        }
      });
    }
    return out;
  } },
  { id: 'B1', run: (ctx) => {
    const out: Hit[] = [];
    for (const [file, b] of ctx.s.files) {
      const m = MAGIC.find(([, sig]) => sig.every((x, i) => b[i] === x));
      const pe = b[0] === 0x4d && b[1] === 0x5a && /\.(exe|dll|node|sys|scr)$/i.test(file);
      if (m || pe) out.push({ file, line: 0, text: `${m ? m[0] : 'a Windows program'} (${b.length.toLocaleString('en-US')} bytes)` });
    }
    return out;
  } },
  { id: 'D1', run: (ctx, prev) => {
    if (!prev) return [];
    const was = { ...(prev.s.record.dependencies ?? {}), ...(prev.s.record.optionalDependencies ?? {}) };
    const now = { ...(ctx.s.record.dependencies ?? {}), ...(ctx.s.record.optionalDependencies ?? {}) };
    return Object.entries(now).filter(([n]) => !(n in was)).map(([n, r]) => ({ file: 'package.json', line: lineOfKey(ctx, n), text: `"${n}": "${r}"` }));
  } },
  { id: 'D2', run: (ctx) => {
    const now = { ...(ctx.s.record.dependencies ?? {}), ...(ctx.s.record.optionalDependencies ?? {}) };
    const out: Hit[] = [];
    for (const [n, r] of Object.entries(now)) {
      if (/^(https?:|git\+|git:|github:|gitlab:|bitbucket:|file:|link:)|^[\w.-]+\/[\w.-]+(#.*)?$/.test(r)) out.push({ file: 'package.json', line: lineOfKey(ctx, n), text: `"${n}": "${r}" comes from an address, not from the public registry` });
      else if (ctx.s.depKnown && ctx.s.depKnown[n] === false) out.push({ file: 'package.json', line: lineOfKey(ctx, n), text: `"${n}": "${r}": the public registry does not know this name` });
    }
    return out;
  } },
  { id: 'M1', run: (ctx, prev) => {
    const a = prev?.s.record._npmUser?.name;
    const b = ctx.s.record._npmUser?.name;
    return prev && a && b && a !== b ? [{ file: '(registry record)', line: 0, text: `published by "${b}"; the version before (${prev.s.version}) was published by "${a}"` }] : [];
  } },
  { id: 'K1', run: (ctx) => (ctx.s.osv ?? []).filter((e) => e.malware || /^MAL-/.test(e.id)).map((e) => ({ file: '(public list)', line: 0, text: `${e.id}${e.summary ? `: ${e.summary}` : ''}` })) },
  { id: 'K2', run: (ctx) => (ctx.s.osv ?? []).filter((e) => !e.malware && !/^MAL-/.test(e.id)).map((e) => ({ file: '(public list)', line: 0, text: `${e.id}${e.summary ? `: ${e.summary}` : ''}` })) },
  { id: 'T1', run: (ctx) => scan(ctx, () => true, (l) => TALKS.some((re) => re.test(l))) },
  { id: 'S1', run: (ctx, prev) => {
    if (!prev) return [];
    const out: Hit[] = [];
    // documentation and type files change with every release: naming them buries the change that matters
    const DOC = /(^|\/)(CHANGELOG|README|LICENSE|LICENCE|NOTICE|AUTHORS|CONTRIBUTING)(\.[a-z]+)?$|\.(md|markdown|txt|map|d\.[cm]?ts)$/i;
    const added = [...ctx.s.files.keys()].filter((f) => !prev.s.files.has(f) && !DOC.test(f));
    const removed = [...prev.s.files.keys()].filter((f) => !ctx.s.files.has(f) && !DOC.test(f));
    if (added.length) out.push({ file: '(files)', line: 0, text: `${plural(added.length, 'file')} added: ${added.slice(0, 8).join(', ')}${added.length > 8 ? ', ...' : ''}` });
    if (removed.length) out.push({ file: '(files)', line: 0, text: `${plural(removed.length, 'file')} removed: ${removed.slice(0, 8).join(', ')}${removed.length > 8 ? ', ...' : ''}` });
    const a = prev.s.record.dist?.unpackedSize;
    const b = ctx.s.record.dist?.unpackedSize;
    if (a && b && b >= a * 2 && b - a > 50_000) out.push({ file: '(files)', line: 0, text: `the unpacked size grew from ${a.toLocaleString('en-US')} to ${b.toLocaleString('en-US')} bytes` });
    return out;
  } },
];

function context(s: Snapshot): Ctx {
  const { texts, skipped } = textsOf(s);
  const reach = reachFrom(s, texts);
  return { s, texts, skipped, reach, code: codeOf(texts, reach) };
}

// the package's own number is read as the same in both versions: a line that only follows the release is not a change
const keyOf = (rule: string, file: string, text: string, atInstall: boolean, own: string) => {
  const mine = new RegExp(`(?<![0-9.])${own.replace(/[.+]/g, '\\$&')}(?![0-9]|\\.[0-9])`, 'g');
  return `${rule}|${file}|${atInstall ? 1 : 0}|${(own ? text.replace(mine, '<this version>') : text).replace(/\s+/g, ' ').trim()}`;
};

function run(ctx: Ctx, prev: Ctx | null): Finding[] {
  const found: Finding[] = [];
  const same = new Map<string, number>();
  const seen = new Set<string>();
  for (const r of rules) {
    for (const h of r.run(ctx, prev)) {
      const text = cut(h.text);
      const base = `${r.id}|${h.file}|${h.line}`;
      if (seen.has(`${base}|${text}`)) continue; // the same rule, the same place, the same words: once
      seen.add(`${base}|${text}`);
      const n = (same.get(base) ?? 0) + 1;
      same.set(base, n);
      found.push({ id: n === 1 ? base : `${base}#${n}`, rule: r.id, severity: RULE_INFO[r.id].severity, file: h.file, line: h.line, text, isNew: true, atInstall: ctx.reach.has(h.file) });
    }
  }
  // Every rule keeps its own finding on a line. The one exception: a program that decodes and runs a hidden string
  // is one finding (O1), and the call that runs it (X1) on the same line is part of it.
  const hidden = new Set(found.filter((f) => f.rule === 'O1' && f.text.startsWith('a long encoded string')).map((f) => `${f.file}:${f.line}`));
  // the first 60 findings keep the lines around them, so a person can judge them here; more would not fit in storage
  let room = 60;
  for (const f of found) {
    const lines = f.line > 0 && f.severity === 'finding' && room > 0 ? ctx.texts.get(f.file) : undefined;
    if (!lines) continue;
    room--;
    const from = Math.max(0, f.line - 3);
    f.around = lines.slice(from, f.line + 2).map((text, i) => ({ n: from + i + 1, text: text.length > 160 ? `${text.slice(0, 157)}...` : text }));
  }
  return found
    .filter((f) => !(f.rule === 'X1' && hidden.has(`${f.file}:${f.line}`)))
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule) || a.id.localeCompare(b.id));
}

const sameBytes = (a?: Uint8Array, b?: Uint8Array): boolean => {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
/** A file that has a new path and the same bytes as a file that is gone was moved: cur path -> prev path. */
function movedFiles(cur: Snapshot, prev: Snapshot): Map<string, string> {
  const out = new Map<string, string>();
  const gone = [...prev.files].filter(([p]) => !cur.files.has(p)).slice(0, 2000);
  if (!gone.length) return out;
  for (const [p, b] of cur.files) {
    if (prev.files.has(p)) continue;
    const hit = gone.find(([, c]) => sameBytes(b, c));
    if (hit) out.set(p, hit[0]);
  }
  return out;
}

/** The findings in the order of weight, for a cut: the malicious list, install scripts, what runs at install, what is new. */
const weight = (f: Finding) => (f.rule === 'K1' ? 0 : f.rule === 'I1' ? 1 : f.severity !== 'finding' ? 5 : f.atInstall ? 2 : f.isNew ? 3 : 4);

/**
 * Cuts a check to `max` lines for storage. The heaviest lines stay, the counts stay the true totals, a note says what was cut,
 * and `droppedFindings` blocks an approval: a reason cannot be given for a finding nobody can see.
 */
export function capFindings(c: Check, max: number): Check {
  if (c.findings.length <= max) return c;
  // one finding of each rule in each file comes first, so padding of one rule in one file cannot push another rule or another file out
  const first = new Set<number>();
  const pairs = new Set<string>();
  c.findings.forEach((f, i) => { const k = `${f.rule}|${f.file}`; if (!pairs.has(k)) { pairs.add(k); first.add(i); } });
  const keep = new Set(c.findings.map((f, i) => ({ f, i })).sort((a, b) => Number(!first.has(a.i)) - Number(!first.has(b.i)) || weight(a.f) - weight(b.f) || a.i - b.i).slice(0, max).map((x) => x.i));
  const dropped = c.findings.filter((_, i) => !keep.has(i));
  c.findings = c.findings.filter((_, i) => keep.has(i));
  c.droppedFindings = dropped.filter((f) => f.severity === 'finding').length;
  c.notes = [...c.notes, `${dropped.length.toLocaleString('en-US')} more lines were not kept (the limit is ${max}); ${c.droppedFindings.toLocaleString('en-US')} of them are findings. The most serious are shown first.`];
  return c;
}

export type VerdictLevel = 'blocked' | 'look' | 'none';
export interface Check {
  name: string;
  version: string;
  previousVersion?: string;
  noPrevious: boolean;
  fingerprint?: string;
  findings: Finding[];
  counts: { found: number; newFound: number; info: number };
  verdict: { level: VerdictLevel; words: string };
  /** "garden-utils 2.3.1: 6 things found. 5 are new since 2.3.0. A script now runs at install." */
  line: string;
  notes: string[];
  /** findings that were cut when the list was cut for storage (capFindings). An approval is refused while this is above 0 */
  droppedFindings?: number;
}

/** What the archive reader skipped, and every rule that could not run. A rule that could not run says so. */
function notesOf(s: Snapshot, ctx: Ctx): string[] {
  const out = [...s.notes];
  const quiet = ctx.skipped.filter((p) => !QUIET_BINARY.test(p));
  if (quiet.length) out.push(`${quiet.length} ${quiet.length === 1 ? 'file was' : 'files were'} not read as text (binary): ${quiet.slice(0, 8).join(', ')}${quiet.length > 8 ? ', ...' : ''}.`);
  if (s.osv === null) out.push('The public list did not answer, so the malicious check (K1) and the known flaws (K2) did not run.');
  if (s.depsUnchecked) out.push(`${s.depsUnchecked} dependencies were not looked up in the public registry (D2 checks the first 40).`);
  return out;
}

/**
 * The reasons given for the version before, for the lines that did not change, keyed by this version's finding ids. They
 * only fill the form in: a person still reads them and approves, and a new line gets none.
 */
export function carried(now: Check, then: Check, reasons: Record<string, string>): Record<string, string> {
  const left = new Map<string, string[]>();
  for (const f of then.findings) {
    const why = reasons[f.id];
    if (f.severity !== 'finding' || !why) continue;
    const k = keyOf(f.rule, f.file, f.text, false, then.version);
    left.set(k, [...(left.get(k) ?? []), why]);
  }
  const out: Record<string, string> = {};
  for (const f of now.findings) {
    if (f.severity !== 'finding' || f.isNew) continue;
    const why = left.get(keyOf(f.rule, f.file, f.text, false, now.version))?.shift();
    if (why) out[f.id] = why;
  }
  return out;
}

/** Reads one version, and the version before it. "New" means: not in the version before, by rule, file and line text. */
export function analyse(cur: Snapshot, prevSnap?: Snapshot | null): Check {
  const curCtx = context(cur);
  const prevCtx = prevSnap ? context(prevSnap) : null;
  const findings = run(curCtx, prevCtx);
  if (prevCtx) {
    // lines are counted, not just named: a second copy of a line is new, a moved file keeps its findings, and a file that now runs at install is new
    const moved = movedFiles(cur, prevSnap!);
    const before = new Map<string, number>();
    for (const f of run(prevCtx, null)) { const k = keyOf(f.rule, f.file, f.text, f.atInstall, prevSnap!.version); before.set(k, (before.get(k) ?? 0) + 1); }
    for (const f of findings) {
      if (f.rule === 'D1' || f.rule === 'M1' || f.rule === 'S1' || f.rule === 'K1' || f.rule === 'K2') continue; // these exist only as a change
      const was = moved.get(f.file) ?? f.file;
      let k = keyOf(f.rule, was, f.text, f.atInstall, cur.version);
      if (!(before.get(k) ?? 0) && !f.atInstall) k = keyOf(f.rule, was, f.text, true, cur.version); // it stopped running at install: not new
      const n = before.get(k) ?? 0;
      const sameProgram = f.rule !== 'B1' || sameBytes(cur.files.get(f.file), prevSnap!.files.get(was));
      if (n > 0 && sameProgram) { before.set(k, n - 1); f.isNew = false; } else f.isNew = true;
    }
  }
  const counted = findings.filter((f) => f.severity === 'finding');
  const found = counted.length;
  const newFound = counted.filter((f) => f.isNew).length;
  const mal = findings.filter((f) => f.rule === 'K1');
  const level: VerdictLevel = mal.length ? 'blocked' : found ? 'look' : 'none';
  const words = mal.length
    ? `Blocked: listed as malicious (${mal.map((m) => m.text.split(':')[0]).join(', ')})`
    : found
      ? `Needs a look: ${plural(found, 'finding')}`
      : 'Nothing found by these rules. This is not a statement that it is safe.';
  const i1 = counted.filter((f) => f.rule === 'I1');
  const script = i1.length ? (i1.some((f) => f.isNew) && prevCtx ? ' A script now runs at install.' : ' A script runs at install.') : '';
  const base = `${cur.name} ${cur.version}: ${plural(found, 'thing')} found.`;
  const line = prevCtx ? `${base} ${newFound} ${newFound === 1 ? 'is' : 'are'} new since ${prevSnap!.version}.${script}` : `${base} No earlier version was read, so all of it counts as new.${script}`;
  return {
    name: cur.name, version: cur.version, previousVersion: prevSnap?.version, noPrevious: !prevSnap, fingerprint: cur.fingerprint ?? cur.record.dist?.integrity ?? cur.record.dist?.shasum,
    findings, counts: { found, newFound, info: findings.length - found }, verdict: { level, words }, line, notes: notesOf(cur, curCtx),
  };
}

const FILE_EXT = /\.(?:c?js|mjs|ts|json|sh|py|gyp|md|exe|dll|ps1|bat|cmd|txt|node|so|dylib|yml|yaml|html|wasm|bin)$/i;
const FILE_DIR = /^(?:bin|lib|src|scripts|dist|build|node_modules|test|tests)\//;

/** The wording rules for any text that explains a finding (the action "explain_finding"). */
export function explainChecks(finding: Finding, text: string): string[] {
  const reasons: string[] = [];
  if (/\bsafe\b/i.test(text)) reasons.push('The text uses the word "safe" as a verdict. Only a person decides that');
  // an explanation says what a line does; it never advises, reassures or vouches for anyone
  const advice = /\b(approve[ds]?|harmless|benign|no risk|not a (risk|problem)|nothing to worry|fine to (install|use)|can trust|trustworthy|legitimate|confirmed)\b/i.exec(text)?.[0];
  if (advice) reasons.push(`The text says "${advice}". An explanation describes the line; it does not advise or reassure`);
  // Words are taken one at a time and tested with short anchored patterns: a long text cannot make the check slow.
  for (const raw of text.slice(0, 20_000).split(/[\s,;:()"'`<>[\]{}]+/)) {
    const tok = raw.replace(/[.!?]+$/, '');
    if (!tok || tok.length > 300 || /^https?/i.test(tok) || !/^[\w@./-]+$/.test(tok)) continue;
    if ((FILE_EXT.test(tok) || FILE_DIR.test(tok)) && tok !== finding.file && !finding.text.includes(tok)) reasons.push(`The text names the file "${tok}", which is not in the finding`);
  }
  for (const m of text.matchAll(/\bline\s+(\d+)\b/gi)) if (Number(m[1]) !== finding.line) reasons.push(`The text names line ${m[1]}, but the finding is at line ${finding.line}`);
  return [...new Set(reasons)];
}
