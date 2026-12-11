import { matchBuild } from './buildlist';
import { addDays } from './format';
import { auditDue, computeRoll, reviewDone, type Span } from './credits';
import { plural } from './format';
import { countsAsAi, isPlaceholder } from './origins';
import type { Asset, Build, GameRecord } from './types';

export type GateState = 'red' | 'amber' | 'green';
export interface GateReason { level: 'red' | 'amber'; code: string; text: string; ids?: string[] }
export interface GateResult { state: GateState; reasons: GateReason[]; summary: string; error?: string; unknownFiles: string[] }

function inBuildAssets(record: GameRecord, build?: Build): { assets: Asset[]; unknown: string[]; error?: string } {
  if (!build) return { assets: record.assets.filter((a) => !a.removedInBuild), unknown: [] };
  const m = matchBuild(record.assets, build.files);
  const withFile = record.assets.some((a) => a.file);
  if (build.files.length > 0 && withFile && m.matched.length === 0) {
    return { assets: [], unknown: m.unknown, error: 'This file list has no names we know.' };
  }
  return { assets: m.matched, unknown: m.unknown };
}

const lines = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function gate(record: GameRecord, build: Build | undefined, today: string, span: Span): GateResult {
  const inb = inBuildAssets(record, build);
  if (inb.error) return { state: 'red', reasons: [], summary: inb.error, error: inb.error, unknownFiles: inb.unknown };

  const roll = computeRoll(record, span);
  const reasons: GateReason[] = [];

  const placeholders = inb.assets.filter((a) => isPlaceholder(a));
  if (placeholders.length) {
    reasons.push({ level: 'red', code: 'placeholder', ids: placeholders.map((a) => a.id),
      text: lines(placeholders.length, '1 placeholder is still in this build.', `${placeholders.length} placeholders are still in this build.`) });
  }
  if (roll.missing.length) {
    reasons.push({ level: 'red', code: 'missing-people',
      text: lines(roll.missing.length, '1 person is missing from the credits.', `${roll.missing.length} people are missing from the credits.`) });
  }
  if (!reviewDone(record, today)) {
    const { days } = record.rules.review;
    const text = record.reviewStartedOn
      ? `The ${days} day review of the credits ends on ${addDays(record.reviewStartedOn, days)}.`
      : `The ${days} day review of the credits has not started. Show the team the roll, then write that day on The roll.`;
    const warn = record.rules.review.warnOnly;
    reasons.push({ level: warn ? 'amber' : 'red', code: 'review', text: warn ? `${text} It does not stop a build yet; the credit rules in Settings can make it.` : text });
  }

  const due = auditDue(record);
  if (due && today >= due && !(record.auditedOn && record.auditedOn >= due)) {
    reasons.push({ level: 'amber', code: 'audit', text: `The check of the roll before launch has been due since ${due}.` });
  }

  const noOrigin = inb.assets.filter((a) => a.origin === undefined && a.ships === 'ships');
  if (noOrigin.length) {
    reasons.push({ level: 'amber', code: 'no-origin', ids: noOrigin.map((a) => a.id),
      text: lines(noOrigin.length, '1 asset in this build has no origin.', `${noOrigin.length} assets in this build have no origin.`) });
  }
  const noLicence = inb.assets.filter((a) => a.origin === 'bought' && (!a.licence?.text || (a.licence.requiresCredit && !a.licence.creditLine)));
  if (noLicence.length) {
    reasons.push({ level: 'amber', code: 'licence', ids: noLicence.map((a) => a.id),
      text: lines(noLicence.length, '1 bought asset has no licence line.', `${noLicence.length} bought assets have no licence line.`) });
  }
  if (roll.namesWithoutWork.length) {
    const n = roll.namesWithoutWork.length;
    reasons.push({ level: 'amber', code: 'name-without-work', ids: roll.namesWithoutWork.map((x) => x.id),
      text: lines(n, '1 name on the credits has no work found and is not confirmed.', `${n} names on the credits have no work found and are not confirmed.`) });
  }

  // a file nobody recorded could be anything, a leftover placeholder included
  if (inb.unknown.length) {
    reasons.push({ level: 'amber', code: 'untracked',
      text: lines(inb.unknown.length, '1 file in this build is not in the record.', `${inb.unknown.length} files in this build are not in the record.`) });
  }

  const red = reasons.filter((r) => r.level === 'red');
  // In a CHECK list the files come first: a file nobody recorded is the least known thing, then a file with no origin. The credit reasons follow.
  const first = ['untracked', 'no-origin', 'licence'];
  const rank = (r: GateReason) => (first.includes(r.code) ? first.indexOf(r.code) : first.length);
  const amber = reasons.filter((r) => r.level === 'amber').sort((a, b) => rank(a) - rank(b));
  const state: GateState = red.length ? 'red' : amber.length ? 'amber' : 'green';
  const shown = state === 'red' ? red : state === 'amber' ? amber : [];
  const summary = state === 'green' ? 'Nothing stops this build.' : shown.map((r) => r.text).join(' ');
  return { state, reasons: [...red, ...amber], summary, unknownFiles: inb.unknown };
}

/** The two number lines of the main screen. */
export function headline(record: GameRecord, build: Build | undefined, span: Span): { assets: string; people: string } {
  const inb = inBuildAssets(record, build);
  const roll = computeRoll(record, span);
  const stillIn = inb.assets.filter((a) => isPlaceholder(a)).length;
  const named = build?.name ?? record.builds[record.builds.length - 1]?.name;
  const buildName = named ?? 'now';
  const withAi = record.assets.filter((a) => countsAsAi(a)).length;
  // With origins missing, "0 with AI" and "no placeholders" would be true only because nobody said. Say what is not known.
  const unsaid = record.assets.filter((a) => a.origin === undefined).length;
  const ph = stillIn === 0
    ? (!named ? 'No placeholders are marked.' : unsaid > 0 ? `No asset is marked as a placeholder in build ${buildName}.` : `No placeholders are in build ${buildName}.`)
    : `${plural(stillIn, 'placeholder is', 'placeholders are')} still in build ${buildName}.`;
  const c = roll.counts;
  // a rule of more than a day is said beside the number, or "480 worked, 246 listed, 19 missing" cannot be read
  const min = record.rules.whoIsCredited.on ? record.rules.whoIsCredited.minDays : 1;
  const missing = c.missing === 0 ? 'None are missing.' : `${c.missing}${min > 1 ? ` with ${min} days of work or more` : ''} ${c.missing === 1 ? 'is' : 'are'} missing.`;
  const left = c.missingLeft > 0 ? ` ${c.missingLeft} of them left the studio.` : '';
  return {
    assets: record.assets.length === 0 ? 'No assets are on the record yet.' : `${plural(record.assets.length, 'asset')}. ${unsaid === 0 ? `${withAi} made or edited with AI.` : unsaid === record.assets.length ? 'None has an origin recorded, so nothing is said about AI.' : `${withAi} made or edited with AI, ${unsaid} with no origin recorded.`} ${ph}`,
    people: record.people.length === 0 && c.worked === 0
      ? 'People have not been read yet: no one is on the roll, so nothing is said about the credits. Press "Read the work" with a project key.'
      : `${plural(c.worked, 'person', 'people')} worked on it. The credits list ${c.listed}. ${missing}${left}`,
  };
}
