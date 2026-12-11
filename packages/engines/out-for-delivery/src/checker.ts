// The check on any text an agent wants to post: every version, date and stop it names must be in the record (rule 15).
import { STOPS, type Route, type Stop } from './types';
import { tagToVersion } from './tags';
import { fmtDay } from './words';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const VERSION_RE = /(?<![\w.])v?(\d+\.\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.]+)?)(?![\w])/g;
const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const DMY_RE = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?\b/gi;
const MDY_RE = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi;
const NEG = /\b(not|no|isn't|is not|hasn't|has not|never|before|until|once|when|if)\b[^.]{0,20}$/i;
const CLAIMS: [RegExp, Stop][] = [
  [/\b(on the registry|published|installable|can be installed|ready to install|available to install|arrived|has shipped|shipped)\b/gi, 'registry'],
  [/\b(released|in a release|in release)\b/gi, 'released'],
  [/\b(fixed|merged|resolved)\b/gi, 'fixed'],
];

export type NoteCheck = { ok: true } | { ok: false; reasons: string[]; text: string };

function recordDays(r: Route): string[] {
  return [r.reportedAt, r.fixed?.at, r.released?.at, r.registry?.at].filter(Boolean).map((s) => String(s).slice(0, 10));
}
const near = (day: string, days: string[]) => days.some((d) => Math.abs(Date.parse(day) - Date.parse(d)) <= 864e5);

function claimedStop(text: string): Stop | null {
  let best: Stop | null = null;
  for (const [re, stop] of CLAIMS) {
    for (const m of text.matchAll(re)) {
      if (NEG.test(text.slice(Math.max(0, (m.index ?? 0) - 30), m.index))) continue;
      if (!best || STOPS.indexOf(stop) > STOPS.indexOf(best)) best = stop;
    }
  }
  return best;
}

export function checkNote(text: string, r: Route): NoteCheck {
  const reasons: string[] = [];
  const t = String(text ?? '');
  const year = (r.registry?.at ?? r.released?.at ?? r.fixed?.at ?? r.reportedAt ?? r.readAt).slice(0, 4);

  // versions
  const allowed = new Set<string>();
  if (r.released) { allowed.add(r.released.tag.replace(/^v/, '')); const v = tagToVersion(r.released.tag, r.registry?.name ?? ''); if (v) allowed.add(v); const m = /(\d+\.\d+(?:\.\d+)*)/.exec(r.released.tag); if (m) allowed.add(m[1]); }
  if (r.registry) allowed.add(r.registry.version);
  if (r.target.host === 'npm' || r.target.host === 'pypi') allowed.add(r.target.atLeast);
  const truth = r.registry?.version ?? (r.released ? r.released.tag : null);
  for (const m of t.matchAll(VERSION_RE)) {
    const v = m[1];
    if (allowed.has(v)) continue;
    reasons.push(`${v} is not in the record. ${truth ? `The fix is in ${truth}.` : 'No release holds the fix yet.'}`);
    break;
  }

  // dates
  const days = recordDays(r);
  const named: { day: string; said: string }[] = [];
  for (const m of t.matchAll(ISO_RE)) named.push({ day: `${m[1]}-${m[2]}-${m[3]}`, said: m[0] });
  for (const m of t.matchAll(DMY_RE)) named.push({ day: `${m[3] ?? year}-${String(MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`, said: m[0] });
  for (const m of t.matchAll(MDY_RE)) named.push({ day: `${m[3] ?? year}-${String(MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`, said: m[0] });
  for (const n of named) {
    if (Number.isNaN(Date.parse(n.day)) || near(n.day, days)) continue;
    reasons.push(`${fmtDay(`${n.day}T12:00:00Z`) || n.said} is not in the record.`);
    break;
  }

  // stops
  const claim = claimedStop(t);
  if (claim) {
    if (r.end === 'wontfix') reasons.push('It was closed as will not be fixed.');
    else if (r.end === 'pulled' && STOPS.indexOf(claim) >= STOPS.indexOf('registry')) reasons.push('The release was withdrawn from the registry.');
    else if (r.end === 'untraced' && claim !== 'fixed') reasons.push('No change that fixed it was found, so no release can be named.');
    else if (r.end === 'untraced') reasons.push('It was closed, but no change that fixed it was found.');
    else if (STOPS.indexOf(claim) > STOPS.indexOf(r.stop) && !(claim === 'registry' && r.stop === 'released' && r.registryNote)) {
      reasons.push(r.stop === 'reported' ? 'It is not fixed yet.' : r.stop === 'fixed' ? 'The fix is merged but not in a release yet.' : 'It is released but not on the registry yet.');
    }
  }
  if (!reasons.length) return { ok: true };
  return { ok: false, reasons, text: `Not posted. ${reasons.join(' ')}` };
}
