import { refusal, toolResult } from '@cg/kit';
import { computeRoll } from './credits';
import { checkOrigin, checkRole, checkStatementText } from './checks';
import { gate, headline } from './gate';
import { nextId } from './own';
import { normalizePath, parseFileList, reconcileBuild } from './buildlist';
import { awardStatement, itchStatement, kindCounts, shippedAi, storeStatement } from './statements';
import type { Asset, Build, GameRecord, Origin } from './types';

/** An agent proposes, a person accepts: nothing the agent proposes changes the record until it is accepted. */
export interface Proposal {
  id: string;
  kind: 'origin' | 'role';
  targetId: string;
  targetName: string;
  value: string;
  /** a role a person asked for themselves: the owner decides */
  askedBy?: 'self';
  /** the asset must be replaced before the game ships */
  placeholder?: boolean;
  by: string;
  at: string;
}

export type StatementKind = 'store' | 'itch' | 'award';
export type Statements = Partial<Record<StatementKind, string>>;

export interface ActionStore {
  record(): Promise<GameRecord | null>;
  saveRecord(r: GameRecord): Promise<void>;
  proposals(): Promise<Proposal[]>;
  saveProposals(p: Proposal[]): Promise<void>;
  statements(): Promise<Statements>;
  saveStatements(s: Statements): Promise<void>;
  /** keep a text the check turned down, with the answer it got */
  saveRefusal?(kind: StatementKind, r: { text: string; answer: string }): Promise<void>;
}

const NO_RECORD = 'There is no record yet. Load one or start with your project in the app first';
const SOURCE = [{ label: 'Made By record' }];
const KIND_LABEL: Record<StatementKind, string> = { store: 'store', itch: 'indie page', award: 'award' };
export const DEFAULT_SPAN = { from: '2000-01-01', to: '2100-12-31' };

export function findAsset(rec: GameRecord, ref: string): Asset | undefined {
  const k = ref.trim().toLowerCase();
  if (!k) return undefined;
  return rec.assets.find((a) => a.id.toLowerCase() === k || a.name.toLowerCase() === k || a.file?.toLowerCase() === k);
}

export function findPerson(rec: GameRecord, ref: string) {
  const k = ref.trim().toLowerCase();
  if (!k) return undefined;
  return rec.people.find((p) => p.id.toLowerCase() === k || p.name.toLowerCase() === k);
}

function pickBuild(rec: GameRecord, name?: string): { build?: Build; error?: string } {
  if (name && name.trim()) {
    const b = rec.builds.find((x) => x.name === name.trim());
    if (!b) return { error: `No build named "${name}" in the record. Builds: ${rec.builds.map((x) => x.name).join(', ') || 'none'}` };
    return { build: b };
  }
  return { build: rec.builds[rec.builds.length - 1] };
}

/** A switch as a tool may send it: true, or the word. */
const yes = (v: unknown) => v === true || ['true', 'yes'].includes(String(v ?? '').trim().toLowerCase());

export async function proposeOrigin(store: ActionStore, input: { asset: string; origin: string; placeholder?: boolean | string }, by: string, now = '1970-01-01'): Promise<string> {
  const rec = await store.record();
  if (!rec) return refusal([NO_RECORD]);
  const bad = checkOrigin(String(input.origin ?? ''));
  if (bad) return refusal([bad]);
  const a = findAsset(rec, String(input.asset ?? ''));
  if (!a) return refusal([`No asset named "${input.asset}" in the record`]);
  const list = await store.proposals();
  await store.saveProposals([...list.filter((p) => !(p.kind === 'origin' && p.targetId === a.id)), { id: `p-${a.id}-origin`, kind: 'origin', targetId: a.id, targetName: a.name, value: input.origin, ...(yes(input.placeholder) ? { placeholder: true } : {}), by, at: now }]);
  return `Proposed. A person accepts it on the Assets screen: ${a.name} as ${ORIGIN_WORDS[input.origin] ?? input.origin}${yes(input.placeholder) ? ', as a placeholder' : ''}.`;
}

export async function saveStatement(store: ActionStore, input: { kind: string; text: string; build?: string }): Promise<string> {
  const rec = await store.record();
  if (!rec) return refusal([NO_RECORD]);
  const asked = String(input.kind ?? '').toLowerCase();
  // "indie" is the plain word for the indie page; the old name is still taken
  const kind = (asked === 'indie' ? 'itch' : asked) as StatementKind;
  if (!['store', 'itch', 'award'].includes(kind)) return refusal([`"${input.kind}" is not a kind of statement. Use store, indie or award`]);
  const text = String(input.text ?? '').trim();
  if (!text) return refusal(['The statement has no text']);
  const build = pickBuild(rec, input.build);
  if (build.error) return refusal([build.error]);
  const r = checkStatementText(kind, text, rec, build.build?.name ?? '');
  if (!r.ok) {
    const answer = refusal(r.reasons);
    await store.saveRefusal?.(kind, { text, answer });
    return answer;
  }
  await store.saveStatements({ ...(await store.statements()), [kind]: text });
  return `Saved. The ${KIND_LABEL[kind]} statement is saved.`;
}

export async function proposeRole(store: ActionStore, input: { person: string; role: string }, by: string, now = '1970-01-01'): Promise<string> {
  const rec = await store.record();
  if (!rec) return refusal([NO_RECORD]);
  const p = findPerson(rec, String(input.person ?? ''));
  if (!p) return refusal([`No person named "${input.person}" in the record`]);
  const list = rec.roleList ?? [];
  if (list.length === 0) return refusal(['The studio has no role list yet. Add one in the settings']);
  const bad = checkRole(String(input.role ?? ''), list);
  if (bad) return refusal([bad]);
  const props = await store.proposals();
  await store.saveProposals([...props.filter((x) => !(x.kind === 'role' && x.targetId === p.id)), { id: `p-${p.id}-role`, kind: 'role', targetId: p.id, targetName: p.name, value: input.role.trim(), by, at: now }]);
  return `Proposed. ${p.name} accepts it on the My credit screen: ${input.role.trim()}.`;
}

/** What a person's acceptance does to the record. */
export function acceptProposal(rec: GameRecord, p: Proposal): GameRecord {
  if (p.kind === 'origin') {
    return {
      ...rec,
      assets: rec.assets.map((a) => {
        if (a.id !== p.targetId) return a;
        const origin = p.value as Origin;
        return {
          ...a, origin,
          history: a.origin && a.origin !== origin ? [...(a.history ?? []), a.origin] : a.history,
          placeholder: origin === 'placeholder' || p.placeholder ? true : a.placeholder,
        };
      }),
    };
  }
  return { ...rec, people: rec.people.map((x) => (x.id === p.targetId ? { ...x, wantedRole: p.value } : x)) };
}

export async function getGate(store: ActionStore, input: { build?: string }, today: string): Promise<string> {
  const rec = await store.record();
  if (!rec) return NO_RECORD + '.';
  const b = pickBuild(rec, input.build);
  if (b.error) return b.error + '.';
  const g = gate(rec, b.build, today, rec.span ?? DEFAULT_SPAN);
  // the counts and the statements the code writes, so a rewrite never has to guess a number
  const label = b.build?.name ?? '';
  return toolResult({
    build: b.build?.name ?? null, state: g.state, summary: g.summary, reasons: g.reasons.map((r) => r.text),
    ships: kindCounts(shippedAi(rec, { build: label })), storeStatement: storeStatement(rec, { build: label }).text, indieSentence: itchStatement(rec, { build: label }).sentence, awardLines: awardStatement(rec, label).lines,
  }, SOURCE);
}

export async function releaseGate(store: ActionStore, input: { build?: string }, today: string): Promise<string> {
  const rec = await store.record();
  if (!rec) return NO_RECORD + '.';
  const b = pickBuild(rec, input.build);
  if (b.error) return b.error + '.';
  const span = rec.span ?? DEFAULT_SPAN;
  const g = gate(rec, b.build, today, span);
  const h = headline(rec, b.build, span);
  return toolResult({ build: b.build?.name ?? null, state: g.state, summary: g.summary, reasons: g.reasons.map((r) => r.text), assets: h.assets, people: h.people }, SOURCE);
}

/** Credits cover the whole release, not one build, so nothing is asked beyond the game. */
export async function whoIsMissing(store: ActionStore, _input: object = {}): Promise<string> {
  const rec = await store.record();
  if (!rec) return NO_RECORD + '.';
  const span = rec.span ?? DEFAULT_SPAN;
  const roll = computeRoll(rec, span);
  return toolResult({
    missing: roll.missing.map((m) => ({ name: m.name, left: m.left, days: m.days })),
    left: roll.counts.missingLeft,
    counts: roll.counts,
    line: headline(rec, undefined, span).people,
  }, SOURCE);
}

function guessKind(ref: string): Asset['kind'] {
  if (/\.(wav|ogg|mp3|flac)$/i.test(ref)) return 'sound';
  if (/\.(json|txt|md)$/i.test(ref)) return 'narrative';
  return 'art';
}

/** An outside tool logs where an asset came from the moment it makes it, so the record fills itself. */
export async function logAssetOrigin(store: ActionStore, input: { asset: string; origin: string; tool: string; placeholder?: boolean | string }, today: string): Promise<string> {
  const rec = await store.record();
  if (!rec) return refusal([NO_RECORD]);
  const bad = checkOrigin(String(input.origin ?? ''));
  if (bad) return refusal([bad]);
  const ref = normalizePath(String(input.asset ?? ''));
  if (!ref) return refusal(['Name the asset']);
  const tool = String(input.tool ?? '').trim();
  if (!tool) return refusal(['Name the tool that made it']);
  const origin = input.origin as Origin;
  const existing = findAsset(rec, ref);
  let assets: Asset[];
  let id: string;
  let name: string;
  if (existing) {
    id = existing.id; name = existing.name;
    assets = rec.assets.map((a) => (a.id !== existing.id ? a : {
      ...a, origin, loggedBy: tool, loggedOn: today,
      history: a.origin && a.origin !== origin ? [...(a.history ?? []), a.origin] : a.history,
      placeholder: origin === 'placeholder' || yes(input.placeholder) ? true : a.placeholder,
    }));
  } else {
    id = nextId('A', rec.assets)();
    name = ref.split('/').pop()!.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ');
    name = name.charAt(0).toUpperCase() + name.slice(1);
    const looksLikePath = /[./]/.test(ref);
    assets = [...rec.assets, { id, name, file: looksLikePath ? ref : undefined, kind: guessKind(ref), origin, ships: 'ships', loggedBy: tool, loggedOn: today, placeholder: origin === 'placeholder' || yes(input.placeholder) ? true : undefined }];
  }
  await store.saveRecord({ ...rec, assets });
  return toolResult({ logged: true, created: !existing, id, asset: name, origin, tool }, SOURCE);
}

export async function assetOrigin(store: ActionStore, input: { asset: string }): Promise<string> {
  const rec = await store.record();
  if (!rec) return NO_RECORD + '.';
  const a = findAsset(rec, String(input.asset ?? ''));
  if (!a) return toolResult({ found: false, asset: input.asset }, SOURCE);
  return toolResult({ found: true, id: a.id, asset: a.name, file: a.file ?? null, origin: a.origin ?? null, ships: a.ships, placeholder: !!a.placeholder || a.origin === 'placeholder', removedInBuild: a.removedInBuild ?? null, loggedBy: a.loggedBy ?? null }, SOURCE);
}

/** What the viewer may see of the proposals: the owner sees all; a person sees only the role proposed for them. */
export function visibleProposals(list: Proposal[], v: { owner: boolean; linkedPersonId: string | null }): Proposal[] {
  if (v.owner) return list;
  // a person also sees the role they asked for, though only the owner can agree to it
  return list.filter((p) => canActOnProposal(p, v) || (p.kind === 'role' && p.targetId === v.linkedPersonId));
}

/** The owner acts on any proposal. A person accepts or rejects only the role proposed for them. */
export function canActOnProposal(p: Proposal, v: { owner: boolean; linkedPersonId: string | null }): boolean {
  if (v.owner) return true;
  return p.kind === 'role' && p.askedBy !== 'self' && !!v.linkedPersonId && p.targetId === v.linkedPersonId;
}

export const MAX_BUILD_FILES = 30_000;
export type Submitted = { ok: true; build: string; state: 'red' | 'amber' | 'green'; summary: string; reasons: string[]; files: number } | { ok: false; reason: string };

/** A build's file list sent by a pipeline or a tool: it goes into the record and the gate answers at once. */
export async function submitBuild(store: ActionStore, input: { build: string; files: string[] | string }, today: string): Promise<Submitted> {
  const rec = await store.record();
  if (!rec) return { ok: false, reason: NO_RECORD };
  const name = String(input.build ?? '').trim().slice(0, 60);
  if (!name) return { ok: false, reason: 'Name the build' };
  const raw = Array.isArray(input.files) ? input.files.map(String).join('\n') : String(input.files ?? '');
  const files = parseFileList(raw);
  if (!files.length) return { ok: false, reason: 'The file list is empty' };
  if (files.length > MAX_BUILD_FILES) return { ok: false, reason: `The file list is longer than ${MAX_BUILD_FILES} files` };
  const known = new Set(rec.assets.map((a) => (a.file ? normalizePath(a.file).toLowerCase() : '')));
  if (rec.assets.some((a) => a.file) && !files.some((f) => known.has(f.toLowerCase()))) return { ok: false, reason: 'This file list has no names the record knows' };
  const next = reconcileBuild(rec, { name, files });
  await store.saveRecord(next);
  const g = gate(next, next.builds.find((b) => b.name === name), today, next.span ?? DEFAULT_SPAN);
  return { ok: true, build: name, state: g.state, summary: g.summary, reasons: g.reasons.map((r) => r.text), files: files.length };
}

const ORIGIN_WORDS: Record<string, string> = { handmade: 'Handmade', bought: 'Bought', 'edited-ai': 'Edited with AI', 'made-ai': 'Made with AI', algorithm: 'Algorithm, no outside data set' };

/**
 * A pasted file list: the files the record does not know, grouped by their first two folders. A group gets a suggested
 * origin only when the record's own files in that folder (at least 5) have one origin in 8 of 10 cases. The suggestion
 * rests on the record, never on a file name, and it is never "no AI". Nothing is written: the agent proposes per file,
 * and only after a person says so.
 */
export async function suggestOrigins(store: ActionStore, input: { files?: string }): Promise<string> {
  const rec = await store.record();
  if (!rec) return NO_RECORD + '.';
  const files = parseFileList(String(input?.files ?? '')).slice(0, 30000);
  const known = new Set(rec.assets.map((a) => (a.file ? normalizePath(a.file).toLowerCase() : '')).filter(Boolean));
  const unknown = files.filter((f) => !known.has(f.toLowerCase()));
  const folder = (f: string) => { const p = f.split('/'); return p.length <= 1 ? '' : p.slice(0, Math.min(2, p.length - 1)).join('/'); };
  const groups = new Map<string, string[]>();
  for (const f of unknown) groups.set(folder(f), [...(groups.get(folder(f)) ?? []), f]);
  const all = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([dir, list]) => {
    const prefix = dir ? `${dir.toLowerCase()}/` : '';
    const near = rec.assets.filter((a) => a.file && a.origin && (prefix ? normalizePath(a.file).toLowerCase().startsWith(prefix) : !normalizePath(a.file).includes('/')));
    const neighbours: Record<string, number> = {};
    for (const a of near) neighbours[a.origin as string] = (neighbours[a.origin as string] ?? 0) + 1;
    const top = Object.entries(neighbours).sort((a, b) => b[1] - a[1])[0];
    const suggestion = top && near.length >= 5 && top[1] / near.length >= 0.8 && top[0] !== 'placeholder' ? top[0] : null;
    const why = !near.length ? 'No file of this folder is in the record.'
      : suggestion ? `${top![1]} of the ${near.length} files of this folder that the record holds are ${ORIGIN_WORDS[suggestion] ?? suggestion}.`
      : near.length < 5 ? `Only ${near.length} ${near.length === 1 ? 'file' : 'files'} of this folder ${near.length === 1 ? 'is' : 'are'} in the record. Too few to suggest.`
      : 'The recorded files of this folder do not agree on one origin.';
    return { pattern: `${dir ? `${dir}/` : ''}*`, files: list.length, example: list[0], kinds: [...new Set(list.map(guessKind))], neighbours, suggestion, why };
  });
  return toolResult({
    listed: files.length, unrecorded: unknown.length, groups: all.slice(0, 20), moreGroups: Math.max(0, all.length - 20),
    note: 'A suggestion rests on the files the record already holds in the same folder. It is not a claim about how a file was made. A person confirms each one, then the agent proposes it with propose-origin.',
  }, SOURCE);
}

