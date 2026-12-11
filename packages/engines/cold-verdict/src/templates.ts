// The shape of an allowance, to start from. A template names the bands and nothing else: the hours and the source are
// the maker's, so it cannot be accepted until a person has typed both.
import { normalizeBand } from './actions';
import type { Band, Handling, Profile } from './types';

const range = { min: 2, max: 8 };
const band = (id: string, lo: number | null, hi: number | null, notAllowed = false): Band =>
  normalizeBand({ id, name: lo === null ? `below ${hi} degrees` : hi === null ? `above ${lo} degrees` : `above ${lo} and up to ${hi} degrees`, lo, loIncl: false, hi, hiIncl: false, hours: null, ...(notAllowed ? { notAllowed: true } : {}) }, range);

export const PROFILE_TEMPLATES: { name: string; bands: () => Band[] }[] = [
  { name: 'Fridge product', bands: () => [band('b1', 8, 15), band('b2', 15, 25), band('b3', 25, null, true)] },
  { name: 'Vaccine with a cold side allowance', bands: () => [band('b1', 8, 25), band('b2', 0, 2), band('b3', 25, null, true)] },
];

export function profileFromTemplate(name: string, taken: string[]): Profile {
  const t = PROFILE_TEMPLATES.find((x) => x.name === name) ?? PROFILE_TEMPLATES[0];
  let product = t.name;
  for (let n = 2; taken.includes(product); n++) product = `${t.name} ${n}`;
  return { product, kind: 'fridge', labelRange: { ...range }, bands: t.bands(), discard: { below: 0 }, source: '', version: 1 };
}

/**
 * Real published labels as starting points. The hours and rules are the label's own and the label is named in the
 * source. A label example is not accepted: a person reads it against the document of their own product, then accepts.
 */
interface PublishedLabel {
  name: string;
  product: string;
  source: string;
  totalHours?: number;
  handling?: Handling;
  bands: () => Band[];
}
const labelBand = (id: string, lo: number | null, hi: number | null, hours: number | null): Band =>
  normalizeBand({ id, name: lo === null ? `below ${hi} degrees` : hi === null ? `above ${lo} degrees` : `above ${lo} and up to ${hi} degrees`, lo, loIncl: false, hi, hiIncl: false, hours, ...(hours === null ? { notAllowed: true } : {}) }, range);

export const PUBLISHED_LABELS: PublishedLabel[] = [
  {
    name: 'Label example: 7 days in all, may go back',
    product: 'Hemophilia A antibody vial',
    source: 'US prescribing information of HEMLIBRA, Storage and Handling, openFDA set id 2483adba-fab6-4d1b-96c5-c195577ed071, effective 11 July 2025: out of the fridge for 7 days in all, at most 30 degrees, may be returned to the fridge, do not freeze.',
    bands: () => [labelBand('b1', 8, 30, 168), labelBand('b2', 30, null, null), labelBand('b3', null, 0, null)],
  },
  {
    name: 'Label example: 7 days, not back in the fridge',
    product: 'Migraine antibody pen',
    source: 'US prescribing information of AJOVY, Storage and Handling, openFDA set id 98e344ea-5916-4947-b6f2-4a76ccc04b6b, effective 5 June 2026: out of the fridge for at most 7 days at up to 30 degrees, then use or discard, do not put it back, do not freeze.',
    handling: { noReturn: true, useWithinHours: 168 },
    bands: () => [labelBand('b1', 8, 30, 168), labelBand('b2', 30, null, null), labelBand('b3', null, 0, null)],
  },
];

export function profileFromLabel(name: string, taken: string[]): Profile {
  const l = PUBLISHED_LABELS.find((x) => x.name === name) ?? PUBLISHED_LABELS[0];
  let product = l.product;
  for (let n = 2; taken.includes(product); n++) product = `${l.product} ${n}`;
  return { product, kind: 'biologic', labelRange: { ...range }, bands: l.bands(), discard: null, source: l.source, version: 1, ...(l.handling ? { handling: { ...l.handling } } : {}) };
}
