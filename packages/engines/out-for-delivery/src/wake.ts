// The wake: one comment with the dates, the flag off, a move only if an admin set one. One fix wakes a work item once.
import { STOPS, type Route, type Tracker } from './types';
import { fmtDay, fmtTime, installLine, namesOf, scrub, changeWord } from './words';
import { adfText } from './links';

/** Rule 43: the lines of a work item that name a workaround (its summary, description and comments), at most three.
 *  The app's own comments are left out. The text is the work item's own; it stays in Jira. */
const WORKAROUND = /\b(work ?arounds?|worked around|working around|temporary fix|pinned|pin it|monkey ?patch(?:ed)?)\b/i;
const OWN_WORDS = /^(The upstream item this work item waits for|The fix this work item waits for|Out for Delivery|Now you can undo)/;
export function workaroundLines(text: unknown, max = 3): string[] {
  let parts: unknown[] = [text];
  if (typeof text === 'string' && text.startsWith('[')) { try { parts = JSON.parse(text); } catch { parts = [text]; } }
  const lines = parts.flatMap((p) => adfText(p).split('\n')).map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const out: string[] = [];
  for (const l of lines) {
    if (out.length >= max) break;
    if (!WORKAROUND.test(l) || OWN_WORDS.test(l)) continue;
    const line = l.length > 200 ? `${l.slice(0, 197)}...` : l;
    if (!out.includes(line)) out.push(line);
  }
  return out;
}

export type Wake =
  | { act: false; why: string }
  | { act: true; comment: string; removeFlag: boolean; moveTo: string | null; fixId: string };

const fixIdOf = (r: Route): string => (r.end === 'wontfix' ? 'wontfix' : r.fixed?.commit ?? r.fixed?.at ?? r.registry?.version ?? 'arrived');

/** Has the route reached the stop this tracker waits for. A project with no package arrives at Released. */
export function reachedWake(t: Pick<Tracker, 'wakeAt'>, r: Route): boolean {
  if (r.end) return false;
  if (STOPS.indexOf(r.stop) >= STOPS.indexOf(t.wakeAt)) return true;
  return t.wakeAt === 'registry' && r.stop === 'released' && !!r.registryNote;
}

export function notYet(r: Route): string {
  if (r.couldNotRead) return 'The last read failed, so nothing wakes until a read works.';
  if (r.end === 'pulled') return 'The release was withdrawn, so it does not wake anything.';
  if (r.end === 'untraced') return 'No change that fixed it was found, so no release can be named.';
  if (r.stop === 'fixed' && r.notes.some((n) => /checked so far/.test(n))) return 'The fix is merged. No release checked so far holds it; the next check reads more.';
  if (r.stop === 'fixed') return 'The fix is merged but not in a release yet.';
  if (r.stop === 'released') return 'It is released but not on the registry yet.';
  return 'It is not fixed yet.';
}

/** A line of a wake comment that starts with this is one item of the list of stops. */
export const BULLET = '\u2022 ';
export function wakeComment(r: Route, presentation = false, workarounds: string[] = []): string {
  const say = (s: string) => (presentation ? scrub(s, namesOf(r)) : s);
  if (r.end === 'wontfix') {
    return say([
      'The upstream item this work item waits for will not be fixed. Stop waiting and plan a workaround.',
      r.notes[0] ?? '',
      `From: ${presentation ? 'the outside project' : r.url}`,
      `Out for Delivery read this on ${fmtDay(r.readAt)}.`,
    ].filter(Boolean).join('\n'));
  }
  // one short line per stop; a line that starts with the bullet becomes a list item in the Jira comment
  const dates = [
    r.reportedAt ? `Reported ${fmtDay(r.reportedAt)}` : '',
    r.fixed && r.fixed.how !== 'version' ? `Fixed ${fmtDay(r.fixed.at)}${r.fixed.pull ? ` (${changeWord(r)} ${r.fixed.pull})` : ''}` : '',
    r.released ? `Released ${r.released.tag} on ${fmtDay(r.released.at)}` : '',
    r.registry ? `On the registry as ${r.registry.version}${r.registry.at ? ` since ${fmtTime(r.registry.at)}` : ''}` : '',
  ].filter(Boolean).map((x) => `${BULLET}${x}`).join('\n');
  // rule 78: a fix that shipped only as a copy on another release line is said in the comment, as on the card
  const copied = r.released?.how === 'notes' ? `The fix was merged on another branch and copied into ${r.released.tag}.` : '';
  const install = installLine(r);
  // the team's own workaround lines are quoted as written, after the scrub, so Presentation view does not change them
  const undo = workarounds.length ? ['Now you can undo the workaround noted on this work item:', ...workarounds.map((w) => `${BULLET}${w}`)].join('\n') : '';
  return [say([
    r.registry ? 'The fix this work item waits for can be installed now.' : 'The fix this work item waits for is in a release now.',
    dates,
    copied,
    install ? `Install: ${install}` : r.released ? `Release: ${r.released.url}` : '',
    `From: ${presentation ? 'the outside project' : r.url}`,
  ].filter(Boolean).join('\n')), undo, `Out for Delivery read this on ${fmtDay(r.readAt)}.`].filter(Boolean).join('\n');
}

export function decideWake(t: Tracker, r: Route, item: { done: boolean }, settings: { moveTo?: string | null; presentation?: boolean; workarounds?: string[] } = {}): Wake {
  if (!t.wake) return { act: false, why: 'This work item only shows the route. Press "Track" to wake it.' };
  if (r.couldNotRead) return { act: false, why: notYet(r) };
  const fixId = fixIdOf(r);
  if (r.end === 'wontfix') {
    if (t.wokenFix === 'wontfix') return { act: false, why: 'Already told: it will not be fixed.' };
    return { act: true, comment: wakeComment(r, settings.presentation), removeFlag: true, moveTo: item.done ? null : settings.moveTo ?? null, fixId };
  }
  if (!reachedWake(t, r)) return { act: false, why: notYet(r) };
  if (t.wokenFix === fixId) return { act: false, why: 'Already woken for this fix.' };
  return { act: true, comment: wakeComment(r, settings.presentation, settings.workarounds ?? []), removeFlag: true, moveTo: item.done ? null : settings.moveTo ?? null, fixId };
}

export function markWoken(t: Tracker, r: Route, now: Date): Tracker {
  return { ...t, wokenFix: fixIdOf(r), wokenAt: now.toISOString() };
}
