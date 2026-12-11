import { findXmpValue } from '@cg/kit';
import type { Origin } from './types';

export { findXmpValue };

const MAP: Record<string, Origin> = {
  digitalCreation: 'handmade',
  humanEdits: 'handmade',
  digitalCapture: 'handmade',
  compositeWithTrainedAlgorithmicMedia: 'edited-ai',
  compositeSynthetic: 'edited-ai',
  trainedAlgorithmicMedia: 'made-ai',
};

const PLAIN: Record<Origin, string> = { handmade: 'made by hand', bought: 'bought', 'edited-ai': 'edited with AI', 'made-ai': 'made with AI', placeholder: 'a placeholder', algorithm: 'made by an algorithm' };

export interface OriginMark { found: boolean; value: string | null; suggests: Origin | null; message: string }

/** Says "an origin mark was found" or "no origin mark in this file". Never "not AI": a mark can be stripped. */
export function readOriginMark(bytes: Uint8Array): OriginMark {
  const value = findXmpValue(bytes, 'Iptc4xmpExt:DigitalSourceType');
  if (!value) return { found: false, value: null, suggests: null, message: 'No origin mark in this file.' };
  const last = value.replace(/\/+$/, '').split('/').pop() ?? value;
  return { found: true, value: last, suggests: MAP[last] ?? null, message: `An origin mark was found: ${MAP[last] ? PLAIN[MAP[last]] : last}.` };
}
