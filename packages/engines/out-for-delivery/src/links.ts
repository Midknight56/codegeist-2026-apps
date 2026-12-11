// Finds what a work item waits for: public links, and the words beside them that say "we wait for this".
import type { Target } from './types';

const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const VERSION = /^\d+(\.\d+){1,3}([-.+][0-9A-Za-z.-]{1,40})?$/;
const NPM_NAME = /^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]{0,213}$/;
const PYPI_NAME = /^[A-Za-z0-9]([A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/;

/** One link, read into what it points at. Anything else is null: never a guess. */
export function parseLink(raw: string): Target | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;

  let m = /^npm:((?:@[^/@\s]+\/)?[^@\s]+)@([^\s]+)$/i.exec(s);
  if (m) return NPM_NAME.test(m[1]) && VERSION.test(m[2]) ? { host: 'npm', name: m[1], atLeast: m[2] } : null;
  m = /^pypi:([^@\s]+)@([^\s]+)$/i.exec(s);
  if (m) return PYPI_NAME.test(m[1]) && VERSION.test(m[2]) ? { host: 'pypi', name: m[1], atLeast: m[2] } : null;

  m = /^(?:https?:\/\/)?(?:www\.)?osv\.dev\/vulnerability\/([A-Za-z0-9-]{6,60})\/?$/.exec(s) ?? /^((?:GHSA(?:-[a-z0-9]{4}){3})|(?:CVE-\d{4}-\d{4,7})|(?:PYSEC-\d{4}-\d{1,7}))$/i.exec(s);
  if (m) return { host: 'osv', id: m[1].replace(/^ghsa/i, 'GHSA').replace(/^cve/i, 'CVE').replace(/^pysec/i, 'PYSEC') };

  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p));

  if (host === 'github.com') {
    // a security advisory page: github.com/advisories/GHSA-... or github.com/<owner>/<repo>/security/advisories/GHSA-...
    const ghsa = (parts[0] === 'advisories' && parts.length === 2 ? parts[1] : parts[2] === 'security' && parts[3] === 'advisories' && parts.length === 5 ? parts[4] : null);
    if (ghsa !== null) return /^GHSA(?:-[a-z0-9]{4}){3}$/i.test(ghsa) ? { host: 'osv', id: ghsa.replace(/^ghsa/i, 'GHSA') } : null;
    if (parts.length < 4 || !['issues', 'pull', 'pulls'].includes(parts[2])) return null;
    if (!NAME.test(parts[0]) || !NAME.test(parts[1]) || !/^\d{1,9}$/.test(parts[3])) return null;
    return { host: 'github', owner: parts[0], repo: parts[1].replace(/\.git$/, ''), number: Number(parts[3]) };
  }
  if (host === 'gitlab.com') {
    // gitlab.com/<group>/<subgroups>/<project>/-/issues/12, /-/work_items/12 (GitLab's newer name for an issue) or
    // /-/merge_requests/34; the older form has no "-"
    const at = parts.findIndex((p, i) => i >= 2 && (p === 'issues' || p === 'work_items' || p === 'merge_requests'));
    if (at < 0 || !/^\d{1,9}$/.test(parts[at + 1] ?? '')) return null;
    const path = parts.slice(0, parts[at - 1] === '-' ? at - 1 : at);
    if (path.length < 2 || path.length > 20 || !path.every((p) => NAME.test(p) && p !== '-')) return null;
    return { host: 'gitlab', project: path.join('/').replace(/\.git$/, ''), number: Number(parts[at + 1]), mr: parts[at] === 'merge_requests' };
  }
  if (host === 'npmjs.com') {
    if (parts[0] !== 'package') return null;
    const scoped = parts[1]?.startsWith('@');
    const name = scoped ? `${parts[1]}/${parts[2] ?? ''}` : parts[1];
    const rest = parts.slice(scoped ? 3 : 2);
    if (!name || !NPM_NAME.test(name) || rest[0] !== 'v' || !rest[1] || !VERSION.test(rest[1])) return null;
    return { host: 'npm', name, atLeast: rest[1] };
  }
  if (host === 'pypi.org') {
    if (parts[0] !== 'project' || !parts[1] || !PYPI_NAME.test(parts[1]) || !parts[2] || !VERSION.test(parts[2])) return null;
    return { host: 'pypi', name: parts[1], atLeast: parts[2] };
  }
  return null;
}

/** One key per upstream item, whatever the form of the link. GitHub names are not case sensitive. */
export function targetKey(t: Target): string {
  if (t.host === 'github') return `github:${t.owner.toLowerCase()}/${t.repo.toLowerCase()}#${t.number}`;
  if (t.host === 'gitlab') return `gitlab:${t.project.toLowerCase()}${t.mr ? '!' : '#'}${t.number}`;
  if (t.host === 'osv') return `osv:${t.id.toUpperCase()}`;
  return `${t.host}:${t.name.toLowerCase()}@${t.atLeast}`;
}

/** The link a person would open for it. */
export function targetUrl(t: Target): string {
  if (t.host === 'github') return `https://github.com/${t.owner}/${t.repo}/issues/${t.number}`;
  if (t.host === 'gitlab') return `https://gitlab.com/${t.project}/-/${t.mr ? 'merge_requests' : 'issues'}/${t.number}`;
  if (t.host === 'osv') return `https://osv.dev/vulnerability/${t.id}`;
  if (t.host === 'npm') return `https://www.npmjs.com/package/${t.name}/v/${t.atLeast}`;
  return `https://pypi.org/project/${t.name}/${t.atLeast}/`;
}

// Words that say "this work item waits for that". Read on the same line, before the link, or "is fixed" after it.
/** The most links one work item tracks, by any way in: found in its text, added in the panel, or started by Rovo. */
export const MAX_LINKS_PER_ITEM = 5;

const WAKE_BEFORE = /\b(blocked\s+(by|on)|waiting\s+(for|on)|wait\s+(for|on)|until|once|depends\s+on|dependent\s+on|needs\s+the\s+fix|upstream\s+fix|after\s+the\s+fix)\b/gi;
const WAKE_AFTER = /^\W{0,3}\s*(is|gets|has\s+been)\s+(fixed|released|merged|shipped|out)\b/i;
const NOT_WAKE = /\b(see\s+also|related(\s+to)?|similar\s+to|for\s+history|for\s+reference|duplicate\s+of|compare\s+with)\b/gi;
/** where the last match of a pattern starts in a text, or -1 */
const lastAt = (re: RegExp, s: string) => { let at = -1; for (const m of s.matchAll(re)) at = m.index ?? at; return at; };
const LINK = /(?:https?:\/\/)?(?:www\.)?(?:github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull|pulls)\/\d+|gitlab\.com\/(?:[A-Za-z0-9_.-]+\/){2,20}(?:-\/)?(?:issues|work_items|merge_requests)\/\d+|npmjs\.com\/package\/(?:@[^/\s]+\/)?[^/\s]+\/v\/[^\s/)\]]+|pypi\.org\/project\/[^/\s]+\/[^/\s)\]]+\/?|osv\.dev\/vulnerability\/[A-Za-z0-9-]+)[^\s)\]>"']*/g;

export interface Found { target: Target; key: string; url: string; wake: boolean }

/** Plain text of a Jira rich text value (ADF), with link cards turned into their address. Lines stay lines. */
export function adfText(node: unknown): string {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfText).join('');
  const n = node as { type?: string; text?: string; attrs?: { url?: string; href?: string }; content?: unknown[]; marks?: { type: string; attrs?: { href?: string } }[] };
  if (n.type === 'text') {
    const href = n.marks?.find((m) => m.type === 'link')?.attrs?.href;
    return href && href !== n.text ? `${n.text ?? ''} ${href}` : n.text ?? '';
  }
  if (n.type === 'inlineCard' || n.type === 'blockCard' || n.type === 'embedCard') return ` ${n.attrs?.url ?? ''} `;
  if (n.type === 'hardBreak') return '\n';
  const inner = adfText(n.content ?? []);
  return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'].includes(String(n.type)) ? `${inner}\n` : inner;
}

/** Every public link in a text or a Jira rich text value, one per upstream item, with whether it should wake. */
export function findLinks(text: unknown): Found[] {
  const s = typeof text === 'string' ? text : adfText(text);
  const out = new Map<string, Found>();
  for (const m of s.matchAll(LINK)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    const target = parseLink(url);
    if (!target) continue;
    const at = m.index ?? 0;
    const lineStart = s.lastIndexOf('\n', at - 1) + 1;
    const before = s.slice(Math.max(lineStart, at - 100), at);
    const after = s.slice(at + m[0].length, at + m[0].length + 40);
    // the nearest phrase before the link decides; "is fixed" right after it also wakes
    const yes = lastAt(WAKE_BEFORE, before);
    const no = lastAt(NOT_WAKE, before);
    const wake = (yes >= 0 && yes > no) || (no < 0 && WAKE_AFTER.test(after));
    const key = targetKey(target);
    const old = out.get(key);
    out.set(key, { target, key, url: old?.url ?? (url.startsWith('http') ? url : `https://${url}`), wake: wake || !!old?.wake });
  }
  return [...out.values()];
}

const SHORT_GITHUB = /(?<![\w./-])([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})(?:\s*#|\s+(issue|pull request|pull|pr)\s*#?)\s*(\d{1,9})\b/i;

/** True when a chat replaced the address with a mark (Rovo gave the action "<redacted URL>", production 10 Dec 2026). */
export const linkHidden = (raw: unknown): boolean => /<?redacted[ _-]?url>?/i.test(String(raw ?? ''));

// GitHub's page titles, as a link card shows them: "<title> · Issue #13993 · pydantic/pydantic"
const GITHUB_TITLE = /·\s*(Issue|Pull Request)\s+#(\d{1,9})\s*·\s*([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})/;

/**
 * The one link in what a person or Rovo passed as a link, as the address to read: the value itself when it is a link,
 * else the first link inside it (a whole message, a markdown link, a smart link "<url|smart-link>", a link card as rich
 * text, an address with a "?" after it), else the issue or pull request a GitHub card title names. Null when none.
 * Production, 10 Dec 2026: a starter's link became a card, and the agent passed it in a form parseLink refused.
 */
export function linkIn(raw: unknown): string | null {
  // a chat may wrap the link in code marks, and the mark after it may come encoded (production, 11 Dec 2026:
  // ".../issues/24322%60"): they are taken off the ends
  const s = String(raw ?? '').trim().slice(0, 2000).replace(/^(?:`|%60)+/i, '').replace(/(?:`|%60)+$/i, '').trim();
  if (!s) return null;
  // an id (npm:name@1.2.3, GHSA-..., CVE-...) is passed on as it is; an address keeps its path, with https and with no
  // punctuation after it
  const address = (u: string) => { const v = u.replace(/[?.,;:!)\]>]+$/, ''); return /^https?:\/\//i.test(v) ? v : `https://${v}`; };
  const isAddress = (u: string) => /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.[a-z]+\//i.test(u);
  if (parseLink(s)) return isAddress(s) ? address(s) : s;
  if (isAddress(s) && !/\s/.test(s) && parseLink(address(s))) return address(s);
  let text = s;
  if (/^[[{]/.test(s)) { try { text = adfText(JSON.parse(s)); } catch { /* not rich text */ } }
  // a smart link's mark and a card's parts are cut at "|"
  const found = findLinks(text.replace(/\|/g, ' '));
  if (found.length) return address(found[0].url);
  // a link with no address (a chat may hide an address, production 10 Dec 2026): "owner/repo issue 13993",
  // "owner/repo#13993", "owner/repo pull request 58875", "owner/repo PR 58875"
  const short = SHORT_GITHUB.exec(text);
  if (short) {
    const url = `https://github.com/${short[1]}/${short[2]}/${/^(pull|pr)/i.test(short[3] ?? '') ? 'pull' : 'issues'}/${short[4]}`;
    if (parseLink(url)) return url;
  }
  const m = GITHUB_TITLE.exec(text);
  if (m) {
    const url = `https://github.com/${m[3]}/${m[4]}/${m[1] === 'Issue' ? 'issues' : 'pull'}/${m[2]}`;
    if (parseLink(url)) return url;
  }
  return null;
}
