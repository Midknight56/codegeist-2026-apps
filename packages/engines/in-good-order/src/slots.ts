import type { Slot } from './types';

export const DEFAULT_SLOTS: Slot[] = [
  { id: 'photo-id', name: 'Photo ID', required: true, kinds: ['image', 'pdf'], keywords: ['id', 'passport', 'licence', 'license', 'identity'] },
  { id: 'proof-of-address', name: 'Proof of address', required: true, kinds: ['pdf', 'image'], keywords: ['address', 'utility', 'bill'] },
  { id: 'signed-form', name: 'Signed form', required: true, kinds: ['pdf'], keywords: ['form', 'signed', 'application'] },
];

function norm(s: string): string {
  return ' ' + s.toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
}

/**
 * The slot a file probably belongs to, from words in its name and in the PDF's own text.
 * A word in the name counts 3, a word in the text counts 1. The best slot must beat the next one.
 * One Attachment field holds every file of a request, so code proposes; an agent can move the file.
 */
export function proposeSlot(fileName: string, text: string, slots: Slot[]): { slotId: string; score: number; from: 'name' | 'text' } | null {
  const n = norm(fileName);
  const t = norm(text);
  const scored = slots.map((s) => {
    const keys = s.keywords.map((k) => ' ' + k.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ');
    // A keyword that sits inside a longer keyword of the same slot ("utility" inside "utility bill") is one clue, not two.
    const distinct = keys.filter((k, i) => !keys.some((o, j) => j !== i && o.length > k.length && o.includes(k)) && keys.indexOf(k) === i);
    let name = 0;
    let body = 0;
    for (const key of distinct) {
      if (n.includes(key)) name += 3;
      else if (t.includes(key)) body += 1;
    }
    return { id: s.id, score: name + body, from: (name > 0 ? 'name' : 'text') as 'name' | 'text' };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  // One clue is enough when it is the only one that leads ("passport" alone points to the ID slot). A tie stays unsorted.
  if (!best || best.score < 1) return null;
  if (scored[1] && scored[1].score === best.score) return null;
  return { slotId: best.id, score: best.score, from: best.from };
}

export type SlotProposal = { ok: true; slots: Slot[] } | { ok: false; reasons: string[] };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Checks a slot list that the agent proposes from a policy page. An admin must accept it. */
export function parseSlotProposal(json: string): SlotProposal {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, reasons: ['The list is not readable'] };
  }
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, reasons: ['The list is empty'] };
  const reasons: string[] = [];
  const slots: Slot[] = [];
  const ids = new Set<string>();
  raw.slice(0, 30).forEach((r: any, i: number) => {
    const name = typeof r?.name === 'string' ? r.name.trim() : '';
    if (!name || name.length > 80) {
      reasons.push(`Slot ${i + 1} has no name`);
      return;
    }
    const kinds: unknown = r.kinds ?? ['pdf', 'image'];
    if (!Array.isArray(kinds) || kinds.length === 0 || !kinds.every((k) => k === 'pdf' || k === 'image')) {
      reasons.push(`Slot '${name}' has an unknown kind. Use pdf or image`);
      return;
    }
    const minPages = r.minPages === undefined ? undefined : Number(r.minPages);
    if (minPages !== undefined && (!Number.isInteger(minPages) || minPages < 1 || minPages > 50)) {
      reasons.push(`Slot '${name}' has a page count that is not from 1 to 50`);
      return;
    }
    let id = slug(name) || `slot-${i + 1}`;
    while (ids.has(id)) id += '-2';
    ids.add(id);
    const keywords = Array.isArray(r.keywords) ? r.keywords.filter((k: unknown) => typeof k === 'string') : [name.toLowerCase()];
    slots.push({ id, name, required: r.required !== false, kinds: kinds as Slot['kinds'], ...(minPages ? { minPages } : {}), keywords });
  });
  return reasons.length ? { ok: false, reasons } : { ok: true, slots };
}
