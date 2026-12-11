// A template gives the shape of an allowance and never a limit.
import { describe, expect, it } from 'vitest';
import { checkProfileProposal, PROFILE_TEMPLATES, profileFromTemplate } from '../src';

const asProposal = (p: ReturnType<typeof profileFromTemplate>) => ({
  product: p.product, kind: p.kind, labelRange: p.labelRange, source: p.source,
  bands: p.bands.map((b) => ({ name: b.name, lo: b.lo, hi: b.hi, hours: b.hours, notAllowed: b.notAllowed })),
});

describe('starter templates', () => {
  it('there are two, a fridge product and a vaccine with a cold side', () => {
    expect(PROFILE_TEMPLATES.map((t) => t.name)).toEqual(['Fridge product', 'Vaccine with a cold side allowance']);
  });
  for (const t of PROFILE_TEMPLATES) {
    const p = profileFromTemplate(t.name, []);
    it(`${t.name}: holds no hours and no source, so it cannot be accepted as it is`, () => {
      expect(p.bands.filter((b) => !b.notAllowed).every((b) => b.hours === null)).toBe(true);
      expect(p.source).toBe('');
      expect(p.acceptedBy).toBeUndefined();
      const r = checkProfileProposal(asProposal(p));
      expect(!r.ok && r.reasons.some((x) => /has no hours/.test(x))).toBe(true);
      expect(!r.ok && r.reasons.some((x) => /no source/.test(x))).toBe(true);
    });
    it(`${t.name}: is accepted once the hours and the maker's document are typed`, () => {
      const filled = { ...p, source: 'Maker letter 4', bands: p.bands.map((b) => (b.notAllowed ? b : { ...b, hours: 24 })) };
      expect(checkProfileProposal(asProposal(filled))).toEqual({ ok: true });
    });
  }
  it('takes a free product name', () => {
    expect(profileFromTemplate('Fridge product', ['Fridge product']).product).toBe('Fridge product 2');
  });
});
