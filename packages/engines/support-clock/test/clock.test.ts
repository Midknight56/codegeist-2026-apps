import { describe, expect, it } from 'vitest';
import {
  supportEnd, evaluate, summarize, byLane, matchRelease, matchProduct, parseTyped, makeException, confirmUpgrade, applyUpgrade, planWorkItems,
  workItemText, laneOf, daysBetween, addDays, DEFAULT_SETTINGS, type Component, type Release,
} from '../src';
import { SAVED_INDEX, savedProduct, sampleComponents, SAMPLE_AS_OF, SAMPLE_LINE } from '../src/fixtures';

const node = savedProduct('nodejs')!;
const comp = (o: Partial<Component> = {}): Component => ({ id: 'x1', name: 'Billing', product: 'nodejs', version: '20.11.1', matters: 'normal', ...o });
const rel = (o: Partial<Release>): Release => ({ name: '1', codename: null, label: '1', releaseDate: null, isLts: null, isEoas: null, eoasFrom: null, isEol: null, eolFrom: null, isEoes: null, eoesFrom: null, isMaintained: null, ...o });

describe('the date rule: eolFrom, never isMaintained', () => {
  it('Node.js 20 is maintained in the list, but its end date has passed: it reads "past"', () => {
    const r20 = node.releases.find((r) => r.name === '20')!;
    expect(r20.isMaintained).toBe(true); // the trap, in the saved list
    expect(r20.eolFrom).toBe('2026-04-30');
    const item = evaluate(comp(), node, '2026-12-15');
    expect(item.lane).toBe('past');
    expect(item.display).toBe('red');
    expect(item.label).toBe('Support ended on 30 Apr 2026');
  });
  it('the same release reads fine before its end date', () => {
    expect(evaluate(comp(), node, '2026-01-10').lane).toBe('d180');
    expect(evaluate(comp(), node, '2025-06-01').lane).toBe('later');
  });
  it('a null end date reads "no date published", never "fine"', () => {
    const e = supportEnd(rel({ eolFrom: null, isEol: false }));
    expect(e).toMatchObject({ date: null, kind: 'none', endedUndated: false });
    const react = savedProduct('react')!;
    const item = evaluate(comp({ product: 'react', version: '19' }), react, '2026-12-15');
    expect(item.lane).toBe('none');
    expect(item.label).toBe('No date published');
    expect(item.display).toBe('grey');
  });
  it('a release the list calls over, with no date, counts as past', () => {
    const e = supportEnd(rel({ eolFrom: null, isEol: true }));
    expect(e.endedUndated).toBe(true);
    expect(laneOf(null, e.endedUndated)).toBe('past');
  });
  it('paid extended support: the extended date counts only when the team marks it', () => {
    const win = savedProduct('windows')!;
    const r = win.releases.find((x) => x.name === '10-22h2')!;
    expect(supportEnd(r).date).toBe('2025-10-14');
    expect(supportEnd(r, { paidExtended: true })).toMatchObject({ date: '2028-10-10', kind: 'eoes' });
    const plain = evaluate(comp({ product: 'windows', version: '10-22h2' }), win, '2026-12-15');
    const paid = evaluate(comp({ product: 'windows', version: '10-22h2', paidExtended: true }), win, '2026-12-15');
    expect(plain.lane).toBe('past');
    expect(paid.lane).toBe('later');
  });
  it('a typed date with a source counts for a product with no public date, and says so', () => {
    const item = evaluate(comp({ product: 'react', version: '19', typedDate: { date: '2027-06-30', source: 'https://example.invalid/policy' } }), savedProduct('react'), '2026-12-15');
    expect(item.end.kind).toBe('typed');
    expect(item.end.note).toContain('typed by a person');
    expect(item.lane).toBe('later');
  });
  it('the day of the end date is already past', () => {
    expect(laneOf(daysBetween('2026-04-30', '2026-04-30'), false)).toBe('past');
    expect(laneOf(1, false)).toBe('d30');
    expect(laneOf(31, false)).toBe('d90');
    expect(laneOf(91, false)).toBe('d180');
    expect(laneOf(181, false)).toBe('later');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('version matching', () => {
  it('"20.11.1" matches release "20"', () => expect(matchRelease(node, '20.11.1').release?.name).toBe('20'));
  it('"22.04.3" matches release "22.04"', () => expect(matchRelease(savedProduct('ubuntu')!, '22.04.3').release?.name).toBe('22.04'));
  it('"3.9.18" matches "3.9", not "3"', () => expect(matchRelease(savedProduct('python')!, '3.9.18').release?.name).toBe('3.9'));
  it('"v20" and a leading v work', () => expect(matchRelease(node, 'v20').release?.name).toBe('20'));
  it('an exact name wins', () => expect(matchRelease(savedProduct('windows')!, '10-22h2')).toMatchObject({ how: 'exact' }));
  it('an unknown version gives candidates to pick from', () => {
    const m = matchRelease(node, '99.1');
    expect(m.release).toBeUndefined();
    expect(m.candidates.length).toBeGreaterThan(0);
  });
  it('3.1 is not 3.10', () => expect(matchRelease(savedProduct('python')!, '3.10.4').release?.name).toBe('3.10'));
});

describe('matching the product', () => {
  it('finds by slug, alias and label', () => {
    expect(matchProduct(SAVED_INDEX, 'nodejs').product?.name).toBe('nodejs');
    expect(matchProduct(SAVED_INDEX, 'node').product?.name).toBe('nodejs');
    expect(matchProduct(SAVED_INDEX, 'postgres').product?.name).toBe('postgresql');
    expect(matchProduct(SAVED_INDEX, 'pg').product?.name).toBe('postgresql');
    expect(matchProduct(SAVED_INDEX, 'k8s').product?.name).toBe('kubernetes');
    expect(matchProduct(SAVED_INDEX, 'Node.js').product?.name).toBe('nodejs');
  });
  it('"Nod" gives "Did you mean Node.js?"', () => {
    const m = matchProduct(SAVED_INDEX, 'Nod');
    expect(m.product).toBeUndefined();
    expect(m.suggestions.map((s) => s.label)).toContain('Node.js');
  });
  it('a thing that is not software matches nothing', () => expect(matchProduct(SAVED_INDEX, 'quarterly bonus plan').product).toBeUndefined());
  it('there is no product "java": Java is split by vendor', () => expect(matchProduct(SAVED_INDEX, 'java').product).toBeUndefined());
  it('parseTyped splits name and version', () => {
    expect(parseTyped('postgres 13')).toEqual({ name: 'postgres', version: '13' });
    expect(parseTyped('Node.js 20.11.1')).toEqual({ name: 'Node.js', version: '20.11.1' });
    expect(parseTyped('Ubuntu 22.04')).toEqual({ name: 'Ubuntu', version: '22.04' });
    expect(parseTyped('redis')).toEqual({ name: 'redis', version: '' });
  });
});

describe('held to an end', () => {
  const asOf = '2026-12-15';
  it('an exception makes the card amber, and it goes red again when its date passes', () => {
    const made = makeException({ reason: 'Vendor patch due in Q1', approver: 'Dana Okafor', decidedAt: asOf, until: '2027-03-31' });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    const c = comp({ decision: made.decision });
    const during = evaluate(c, node, asOf);
    expect(during).toMatchObject({ display: 'held', held: 'exception', label: 'Exception until 31 Mar 2027, approved by Dana Okafor' });
    expect(evaluate(c, node, '2027-03-31').held).toBe('exception'); // the last day still holds
    const after = evaluate(c, node, '2027-04-01');
    expect(after).toMatchObject({ display: 'red', held: null, exceptionEnded: true });
    expect(after.label).toContain('The exception ended on 31 Mar 2027');
  });
  it('an exception is refused with the reason: no reason, no approver, too long, in the past', () => {
    const base = { reason: 'ok', approver: 'Dana', decidedAt: asOf, until: '2027-02-01' };
    expect(makeException({ ...base, reason: ' ' })).toMatchObject({ ok: false, reasons: ['A reason is needed'] });
    expect(makeException({ ...base, approver: '' })).toMatchObject({ ok: false });
    const long = makeException({ ...base, until: '2027-12-31' });
    expect(long).toMatchObject({ ok: false });
    expect(long.ok === false && long.refusal).toMatch(/^Not saved\. .*at most 180 days/);
    expect(makeException({ ...base, until: '2026-12-01' })).toMatchObject({ ok: false });
    expect(makeException({ ...base, until: '2027-06-13' }).ok).toBe(true); // 180 days exactly
    expect(makeException({ ...base, until: '2027-06-14' }).ok).toBe(false); // 181
  });
  it('a held component gets no work item', () => {
    const made = makeException({ reason: 'x', approver: 'y', decidedAt: asOf, until: '2027-01-31' });
    if (!made.ok) throw new Error('exception');
    expect(evaluate(comp({ decision: made.decision }), node, asOf).needsWorkItem).toBe(false);
    expect(evaluate(comp(), node, asOf).needsWorkItem).toBe(true);
  });
  it('retired takes the component off the count', () => {
    const items = [evaluate(comp({ id: 'a' }), node, asOf), evaluate(comp({ id: 'b', decision: { kind: 'retired', date: asOf } }), node, asOf)];
    expect(summarize(items).total).toBe(1);
    expect(items[1].label).toBe('Retired on 15 Dec 2026');
  });
  it('"upgraded" is accepted only when the new release is in support', () => {
    const ok = confirmUpgrade(node, '24', asOf);
    expect(ok).toMatchObject({ ok: true });
    const past = confirmUpgrade(node, '22', '2027-05-01');
    expect(past).toMatchObject({ ok: false });
    expect(!past.ok && past.reason).toContain('also past support');
    expect(confirmUpgrade(node, '99', asOf)).toMatchObject({ ok: false });
    expect(confirmUpgrade(savedProduct('react')!, '19', asOf)).toMatchObject({ ok: false }); // no date published
  });
  it('an accepted upgrade moves the component to the new release', () => {
    const r = confirmUpgrade(node, '24', asOf);
    if (!r.ok) throw new Error('upgrade');
    const c = applyUpgrade(comp(), r.release, asOf, 'Dana');
    expect(c).toMatchObject({ version: '24', release: '24', decision: { kind: 'upgraded', toRelease: '24' } });
    expect(evaluate(c, node, asOf).lane).toBe('later');
  });
});

describe('work items: one per component, never two', () => {
  const asOf = '2026-12-15';
  it('plans one, then none once it exists', () => {
    const items = [evaluate(comp({ id: 'a' }), node, asOf), evaluate(comp({ id: 'a' }), node, asOf), evaluate(comp({ id: 'b', version: '24' }), node, asOf)];
    const first = planWorkItems(items, {});
    expect(first.map((i) => i.component.id)).toEqual(['a']);
    expect(planWorkItems(items, { a: 'SC-1' })).toEqual([]);
  });
  it('lead time depends on how much it matters', () => {
    // Node 22 ends 2027-04-30: 136 days from 2026-12-15
    const n22 = (matters: Component['matters']) => evaluate(comp({ version: '22', matters }), node, asOf, DEFAULT_SETTINGS);
    expect(n22('high').needsWorkItem).toBe(true); // 180
    expect(n22('normal').needsWorkItem).toBe(false); // 90
    expect(n22('low').needsWorkItem).toBe(false); // 30
  });
  it('the text of the work item comes from code', () => {
    const t = workItemText(evaluate(comp(), node, asOf), node);
    expect(t.summary).toBe('Move Billing off Node.js 20');
    expect(t.description).toContain('Support end date: 30 Apr 2026');
  });
});

describe('Harbour Freight Co. on the film day', () => {
  const items = sampleComponents().map((c) => evaluate(c, savedProduct(c.product), SAMPLE_AS_OF));
  it(`says: ${SAMPLE_LINE}`, () => {
    expect(summarize(items).line).toBe('61 components. 14 are past end of support. 9 more end within 90 days.');
  });
  it('3 components have no public date, and none of them reads as fine', () => {
    const s = summarize(items);
    expect(s.noDate).toBe(3);
    expect(items.filter((i) => i.lane === 'none').every((i) => i.display === 'grey')).toBe(true);
  });
  it('every sample component finds its release', () => {
    expect(items.filter((i) => !i.release).map((i) => i.component.name)).toEqual([]);
  });
  it('the red card is Node.js 20 on the billing service, ended 30 Apr 2026', () => {
    const c = items.find((i) => i.component.name === 'Node.js 20 on the billing service')!;
    expect(c.label).toBe('Support ended on 30 Apr 2026');
  });
  it('23 components are inside their lead time, so the sample opens 23 work items, once each', () => {
    const plan = planWorkItems(items, {});
    expect(plan).toHaveLength(23);
    expect(planWorkItems(items, Object.fromEntries(plan.map((i) => [i.component.id, 'SC-1'])))).toHaveLength(0);
  });
  it('the lanes hold every live component once', () => {
    const l = byLane(items);
    expect(Object.values(l).flat()).toHaveLength(61);
    expect(l.past).toHaveLength(14);
  });
  it('the numbers move with the "as of" day, because the board is a function of that day', () => {
    const later = sampleComponents().map((c) => evaluate(c, savedProduct(c.product), '2027-04-01'));
    expect(summarize(later).past).toBeGreaterThan(14);
  });
});

describe('with the rule off the numbers are wrong', () => {
  it('judging by isMaintained would call Node.js 20 supported (the trap)', () => {
    const r20 = node.releases.find((r) => r.name === '20')!;
    expect(!r20.isMaintained ? 'past' : 'supported').toBe('supported'); // the wrong rule
    expect(evaluate(comp(), node, '2026-12-15').lane).toBe('past'); // our rule
  });
  it('judging by isMaintained over the sample would not find 14 past', () => {
    const wrong = sampleComponents().filter((c) => {
      const r = matchRelease(savedProduct(c.product)!, c.version).release;
      return r && r.isMaintained === false;
    }).length;
    expect(wrong).not.toBe(14);
  });
});
