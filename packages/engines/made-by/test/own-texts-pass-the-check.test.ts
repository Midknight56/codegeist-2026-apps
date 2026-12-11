// The check must never refuse the words the app writes itself: 300 mixed records, the award statement and the store form of each.
import { describe, expect, it } from 'vitest';
import { awardStatement, checkStatementText, steamText } from '../src';
import { buildSample } from '../src/sample';

describe('the texts code builds pass the "no AI" rules', () => {
  it('on 300 records with mixed origins', () => {
    const { record, builds } = buildSample();
    const origins = ['handmade', 'bought', 'edited-ai', 'made-ai', 'algorithm', undefined] as const;
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const bad: string[] = [];
    for (let t = 0; t < 300; t++) {
      const pick = [origins[rnd(6)], origins[rnd(6)], origins[0]];
      const r = { ...record, assets: record.assets.map((a) => ({ ...a, origin: pick[rnd(3)] as any, placeholder: rnd(40) === 0 })) };
      for (const [kind, text] of [['award', awardStatement(r, builds[0].name).text], ['store', steamText(r, builds[0].name)]] as const) {
        const res = checkStatementText(kind, text, r, builds[0].name, {});
        if (!res.ok && res.reasons.some((x) => /says there is no AI|made by hand/.test(x))) bad.push(`${kind}: ${text}`);
      }
    }
    expect(bad.slice(0, 3)).toEqual([]);
  });
});

describe('a false "none" under the store heading is still refused', () => {
  it('when art and sound ship with AI', () => {
    const { record, builds } = buildSample();
    expect(checkStatementText('store', 'Pre-generated AI content: none.\nLive-generated AI content: none.', record, builds[0].name, {}).ok).toBe(false);
  });
});
