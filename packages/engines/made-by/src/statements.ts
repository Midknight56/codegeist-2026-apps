import { countsAsAi, everAi, isPlaceholder, noAiClaimAllowed, unknownOrigin } from './origins';
import type { Asset, AssetKind, GameRecord } from './types';

type StoreKind = 'art' | 'sound' | 'narrative' | 'localization' | 'other';
export type KindCounts = Record<StoreKind, number>;
const KINDS: StoreKind[] = ['art', 'sound', 'narrative', 'localization', 'other'];

export const NO_SHIP_SENTENCE = 'No content made with AI ships in this game.';

export interface StatementOptions { respectShipsSwitch?: boolean; /** speak about this build only */ build?: string }

/**
 * Is this asset part of the release being spoken about? With a build named: a file some build list has named counts when
 * this build names it. A file no list ever named still counts, so a statement never says less AI than there may be.
 */
export function releaseScope(record: GameRecord, build?: string): (a: Asset) => boolean {
  const b = record.builds.find((x) => x.name === build);
  if (!b) return (a) => !a.removedInBuild;
  const low = (f: string) => f.replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();
  const here = new Set(b.files.map(low));
  const ever = new Set(record.builds.flatMap((x) => x.files).map(low));
  return (a) => (a.file && ever.has(low(a.file)) ? here.has(low(a.file)) : !a.removedInBuild);
}

function storeKind(k: AssetKind): StoreKind | null {
  if (k === 'code') return null;
  return k;
}

/** AI content that ships: counts as AI, the "ships" switch is on, and it is part of the release. */
export function shippedAi(record: GameRecord, opts: StatementOptions = {}): Asset[] {
  const respect = opts.respectShipsSwitch !== false;
  const inIt = releaseScope(record, opts.build);
  return record.assets.filter((a) => countsAsAi(a) && inIt(a) && (!respect || a.ships === 'ships'));
}

export function kindCounts(assets: Asset[]): KindCounts {
  const c: KindCounts = { art: 0, sound: 0, narrative: 0, localization: 0, other: 0 };
  for (const a of assets) { const k = storeKind(a.kind); if (k) c[k]++; }
  return c;
}

function kindList(c: KindCounts, code = 0): string {
  const parts = KINDS.filter((k) => c[k] > 0).map((k) => `${c[k]} ${k}`);
  if (code > 0) parts.push(`${code} code`);
  return parts.join(', ');
}

export interface StoreStatement { text: string; counts: KindCounts; needs: string[]; notes: string[] }

export function storeStatement(record: GameRecord, opts: StatementOptions = {}): StoreStatement {
  const ai = shippedAi(record, opts);
  const counts = kindCounts(ai);
  const notes: string[] = [];
  const code = ai.filter((a) => a.kind === 'code').length;
  if (code) notes.push(`Code made with AI is not part of this statement (${code} asset${code === 1 ? '' : 's'}).`);
  let text = KINDS.some((k) => counts[k] > 0)
    ? `AI content that ships in this game: ${kindList(counts)}.`
    : NO_SHIP_SENTENCE;
  const needs: string[] = [];
  const inIt = releaseScope(record, opts.build);
  const noOrigin = record.assets.filter((a) => a.ships === 'ships' && inIt(a) && unknownOrigin(a)).length;
  if (noOrigin) needs.push(`an origin for ${noOrigin} ${noOrigin === 1 ? 'asset' : 'assets'} that ${noOrigin === 1 ? 'ships' : 'ship'}`);
  if (record.generatesAtRuntime) {
    if (record.guardrailText && record.guardrailText.trim()) text += ' ' + record.guardrailText.trim();
    else needs.push('guardrail text');
  }
  return { text, counts, needs, notes };
}

export function itchStatement(record: GameRecord, opts: StatementOptions = {}): { tag: boolean; sentence: string } {
  const counts = kindCounts(shippedAi(record, opts));
  if (KINDS.some((k) => counts[k] > 0)) return { tag: true, sentence: `Made with AI: ${kindList(counts)}.` };
  return { tag: false, sentence: noAiClaimAllowed(record) ? 'No generative AI was used in this game.' : NO_SHIP_SENTENCE };
}

export interface AwardStatement { text: string; lines: string[]; noAi: boolean }

function n(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

export function awardStatement(record: GameRecord, build: string): AwardStatement {
  if (noAiClaimAllowed(record)) {
    return { text: 'No generative AI was used in this game.', lines: ['No generative AI was used in this game.'], noAi: true };
  }
  const lines: string[] = [];
  const inIt = releaseScope(record, build);
  const shipped = shippedAi(record, { build });
  if (shipped.length) {
    const c = shipped.length;
    const code = shipped.filter((a) => a.kind === 'code').length;
    lines.push(`${c} ${n(c, 'asset that ships in the game was', 'assets that ship in the game were')} made or edited with AI: ${kindList(kindCounts(shipped), code)}.`);
  }
  const behind = record.assets.filter((a) => countsAsAi(a) && inIt(a) && a.ships === 'behind');
  if (behind.length) {
    const c = behind.length;
    lines.push(`${c} ${n(c, 'asset used behind the scenes was', 'assets used behind the scenes were')} made or edited with AI.`);
  }
  const removed = record.assets.filter((a) => isPlaceholder(a) && everAi(a) && a.removedInBuild && !inIt(a));
  const byBuild = new Map<string, number>();
  for (const a of removed) byBuild.set(a.removedInBuild!, (byBuild.get(a.removedInBuild!) ?? 0) + 1);
  for (const [b, c] of byBuild) {
    lines.push(`${c} AI ${n(c, 'placeholder was', 'placeholders were')} used in development and removed in build ${b}.`);
  }
  const dropped = new Map<string, number>();
  for (const a of record.assets) if (!isPlaceholder(a) && countsAsAi(a) && a.removedInBuild && !inIt(a)) dropped.set(a.removedInBuild, (dropped.get(a.removedInBuild) ?? 0) + 1);
  for (const [b, c] of dropped) lines.push(`${c} ${n(c, 'asset made or edited with AI was', 'assets made or edited with AI were')} removed in build ${b}.`);
  const present = record.assets.filter((a) => isPlaceholder(a) && everAi(a) && inIt(a));
  if (present.length) {
    const c = present.length;
    lines.push(`${c} AI ${n(c, 'placeholder is', 'placeholders are')} still in build ${build}.`);
  }
  const replaced = record.assets.filter((a) => !isPlaceholder(a) && !countsAsAi(a) && (a.history ?? []).some((o) => o === 'made-ai' || o === 'edited-ai'));
  if (replaced.length) {
    const c = replaced.length;
    lines.push(`${c} ${n(c, 'asset began with AI content and was later changed to another origin.', 'assets began with AI content and were later changed to another origin.')}`);
  }
  const unknown = record.assets.filter((a) => unknownOrigin(a)).length;
  if (unknown) {
    lines.push(`${unknown} ${n(unknown, 'asset has', 'assets have')} no recorded origin, so a statement that no AI was used cannot be written.`);
  }
  return { text: lines.join(' '), lines, noAi: false };
}

/** The two answers a store's AI form asks for: what was made before release, and what is made while the game runs. */
export function steamText(record: GameRecord, build?: string): string {
  const c = kindCounts(shippedAi(record, { build }));
  const parts = KINDS.filter((k) => c[k] > 0).map((k) => `${c[k]} ${k}`);
  const pre = parts.length ? `${parts.join(', ')} ${parts.length === 1 && c[KINDS.find((k) => c[k] > 0)!] === 1 ? 'asset' : 'assets'} made or edited with AI during development ship in the game.` : 'none.';
  const live = record.generatesAtRuntime ? `the game makes content while it runs. ${record.guardrailText?.trim() || 'Guardrails: not written yet.'}` : 'none.';
  return `Pre-generated AI content: ${pre}\nLive-generated AI content: ${live}`;
}
