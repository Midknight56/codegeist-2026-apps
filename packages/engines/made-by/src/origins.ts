import type { Asset, Origin } from './types';

const AI_ORIGINS: Origin[] = ['made-ai', 'edited-ai'];

export function isPlaceholder(a: Asset): boolean {
  return a.placeholder === true || a.origin === 'placeholder';
}

/** The origin that decides AI use: a placeholder counts through what it is made with. */
export function effectiveOrigin(a: Asset): Origin | undefined {
  return a.origin === 'placeholder' ? a.underlying ?? 'placeholder' : a.origin;
}

/** Counts as AI for a store form (the asset as it is now). */
export function countsAsAi(a: Asset): boolean {
  const o = effectiveOrigin(a);
  if (o && AI_ORIGINS.includes(o)) return true;
  if (o === 'bought' && a.sellerStatesAi) return true;
  return false;
}

/** Had an AI origin at any time. */
export function everAi(a: Asset): boolean {
  if (countsAsAi(a)) return true;
  return (a.history ?? []).some((o) => AI_ORIGINS.includes(o));
}

/** The origin is not known, so no claim about AI can rest on it. */
export function unknownOrigin(a: Asset): boolean {
  return a.origin === undefined || (a.origin === 'placeholder' && !a.underlying);
}

/** "No generative AI" may be written only when no asset ever had an AI origin, placeholders included. */
export function noAiClaimAllowed(assets: { assets: Asset[] }): boolean {
  return !assets.assets.some((a) => everAi(a) || unknownOrigin(a));
}

/** The filter chips of the Assets screen. The origins and "none" add up to all; "placeholder" is a mark beside them. */
export function matchesChip(a: Asset, chip: Origin | 'none' | 'all'): boolean {
  if (chip === 'all') return true;
  if (chip === 'placeholder') return isPlaceholder(a) && !a.removedInBuild;
  if (chip === 'none') return unknownOrigin(a);
  return !unknownOrigin(a) && effectiveOrigin(a) === chip;
}
