import type { Slot } from './types';

/** The four documents of a second sample request, "Report a car accident": other documents, other limits, other ways to fail. */
export const CLAIM_SLOTS: Slot[] = [
  { id: 'claim-form', name: 'Claim form', required: true, kinds: ['pdf'], minPages: 2, keywords: ['claim form', 'claim'] },
  { id: 'damage-photo', name: 'Photo of the damage', required: true, kinds: ['image'], keywords: ['damage', 'dent', 'crash'] },
  { id: 'repair-estimate', name: 'Repair estimate', required: true, kinds: ['pdf', 'image'], keywords: ['estimate', 'repair', 'quote'] },
  { id: 'police-report', name: 'Police report', required: false, kinds: ['pdf'], keywords: ['police', 'collision report'] },
];

/** The six documents of the sample request "Open a business account" at Harlow Mutual. */
export const HARLOW_SLOTS: Slot[] = [
  { id: 'id-front', name: 'Photo ID, front', required: true, kinds: ['image', 'pdf'], keywords: ['id front', 'front of id', 'identity card', 'passport', 'licence', 'license'] },
  { id: 'id-back', name: 'Photo ID, back', required: true, kinds: ['image', 'pdf'], keywords: ['id back', 'back of id'] },
  { id: 'address-proof', name: 'Proof of address', required: true, kinds: ['pdf', 'image'], keywords: ['address', 'utility bill', 'utility'] },
  { id: 'bank-letter', name: 'Bank letter', required: true, kinds: ['pdf', 'image'], keywords: ['bank letter', 'bank reference', 'bank statement', 'bank'] },
  { id: 'registration', name: 'Business registration', required: true, kinds: ['pdf', 'image'], keywords: ['registration', 'incorporation', 'certificate'] },
  { id: 'contract', name: 'Signed contract', required: true, kinds: ['pdf'], keywords: ['contract', 'agreement'] },
];
