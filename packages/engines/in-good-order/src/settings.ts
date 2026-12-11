import type { Settings } from './types';

/** Defaults. They are settings an admin can change. The bench (npm run bench) prints the wrong calls for each. */
export const DEFAULT_SETTINGS: Settings = {
  blurMinVariance: 20,
  blurLookBelow: 40,
  minLongSide: 800,
  minShortSide: 600,
  blankInkShare: 0.002,
  nearCopyMaxBits: 20,
  maxServerBytes: 25 * 1024 * 1024,
  savedAgainMinDays: 1,
};
