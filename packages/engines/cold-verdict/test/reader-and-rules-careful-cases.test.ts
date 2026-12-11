// Reader and rules careful cases.
import { describe, it, expect } from 'vitest';
import {
  analyse, checkNote, checkProfileProposal, fingerprintText, judge, judgeLot, peekTable, readLogger,
  type Band, type Judgement, type Profile, type ReadResult, type Reading,
} from '../src/index';
import { csvText, flat, sampleProfile, series } from './helpers';

const ok = (readings: Reading[]): ReadResult => {
  const r = readLogger(csvText(readings));
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const rows = (...lines: string[]) => ['Date,Time,Temperature (C)', ...lines].join('\n');

describe('review 1: a band with no hours is not allowed, with or without the flag', () => {
  const band = (over: Partial<Band>): Band => ({ id: 'x', name: 'above 8 and up to 15 degrees', lo: 8, loIncl: false, hi: 15, hiIncl: true, hours: null, ...over });
  it('hours null and no flag: time in it is Hold by rule 4', () => {
    const profile = sampleProfile({ bands: [band({})] });
    const v = judge({ read: ok(series([5, 11, 11, 5])), profile }).verdict;
    expect(v).toMatchObject({ verdict: 'hold', ruleNo: 4 });
  });
  it('hours 0 is not allowed either', () => {
    const profile = sampleProfile({ bands: [band({ hours: 0 })] });
    expect(judge({ read: ok(series([5, 11, 11, 5])), profile }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 4 });
  });
});

describe('review 2: readings with the same time, and a time column that cannot be read', () => {
  it('refuses two readings at the same time with different temperatures, so no discard reading is lost', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:00,-2.0', '2026-03-01,08:30,5.0'));
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('duplicate-times'); expect(r.reason).toMatch(/same time/); }
  });
  it('drops an exact repeat and says so', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.1'));
    expect(r.ok && r.readings).toHaveLength(2);
    expect(r.ok && r.notes.join(' ')).toMatch(/same time/);
  });
  it('needs 2 readings after the repeats are dropped', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:00,5.0'));
    expect(r.ok).toBe(false);
  });
  it('a single reading never gives Release, even at 30 degrees', () => {
    const r = readLogger(rows('2026-03-01,08:00,30.0'));
    expect(r.ok).toBe(false);
  });
  it('reads 12 hour times with AM and PM', () => {
    const r = readLogger(rows('2026-03-01,08:00 AM,5.0', '2026-03-01,12:30 PM,5.1', '2026-03-01,01:00 PM,5.2', '2026-03-02,12:00 AM,5.3'));
    expect(r.ok && r.readings.map((x) => new Date(x.t).toISOString().slice(0, 16))).toEqual(['2026-03-01T08:00', '2026-03-01T12:30', '2026-03-01T13:00', '2026-03-02T00:00']);
  });
  it('says there is no time column when readings repeat on a date with no time', () => {
    const r = readLogger(rows('2026-03-01,8h00,5.0', '2026-03-01,8h30,30.0', '2026-03-02,8h00,5.0'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/time/);
  });
});

describe('review 3: what a lot did before still counts on a later ticket', () => {
  const t1 = (temps: number[], step = 10) => ({ id: 'T1', fingerprint: 'a', read: ok(series(temps, step)) });
  const t2 = { id: 'T2', fingerprint: 'b', read: ok(series(flat(5, 6), 30, 24 * 60)) };
  it('time above 25 degrees on ticket 1 holds ticket 2', () => {
    const lot = judgeLot(sampleProfile(), [t1([5, 26, 26, 26, 5]), t2]);
    expect(lot.tickets[0].verdict).toMatchObject({ verdict: 'hold', ruleNo: 4 });
    expect(lot.tickets[1].verdict).toMatchObject({ verdict: 'hold', ruleNo: 4, words: '40 minutes above 25 degrees, which this product does not allow' });
  });
  it('a discard reading on ticket 1 rejects ticket 2', () => {
    const lot = judgeLot(sampleProfile(), [t1([5, -1.2, 5]), t2]);
    expect(lot.tickets[0].verdict.verdict).toBe('reject');
    expect(lot.tickets[1].verdict).toMatchObject({ verdict: 'reject', ruleNo: 3, words: 'An earlier record of this lot reached -1.2 degrees. The profile says discard' });
  });
  it('time where the profile has no band on ticket 1 holds ticket 2', () => {
    const lot = judgeLot(sampleProfile(), [t1([5, 1, 5], 60), t2]);
    expect(lot.tickets[1].verdict).toMatchObject({ verdict: 'hold', ruleNo: 4 });
  });
  it('a clean lot still releases', () => {
    const lot = judgeLot(sampleProfile(), [t1(flat(5, 5)), t2]);
    expect(lot.tickets.map((t) => t.verdict.verdict)).toEqual(['release', 'release']);
  });
});

describe('review 4: the careful rule leans to the stricter side', () => {
  it('an allowed band and a band with no allowance at the same distance: the stricter one counts', () => {
    // the record ends on the tie: 9 degrees (allowed band, 1 above the range) then 1 degree (no band, 1 below the range)
    const a = analyse(series([5, 9, 1]), sampleProfile());
    expect(a.uncoveredHours).toBeGreaterThan(0);
    expect(judge({ read: ok(series([5, 9, 1])), profile: sampleProfile() }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 4 });
  });
  it('a first reading with no allowance next to a reading far away in an allowed band', () => {
    expect(judge({ read: ok(series([1.5, 12, 12, 5])), profile: sampleProfile() }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 4 });
  });
  it('a not allowed reading next to a farther allowed band still counts', () => {
    const a = analyse(series([5, 26, 12, 5], 60), sampleProfile({ bands: sampleProfile().bands.map((b) => (b.id === 'b3' ? { ...b } : b)) }));
    expect(a.notAllowed.length).toBe(1);
  });
});

describe('review 5: a gap is counted in full', () => {
  it('a 35 minute gap on a 10 minute logger is 35 minutes and Hold', () => {
    const readings = [...series([5, 5, 5], 10), ...series([5, 5], 10, 20 + 35)];
    const a = analyse(readings, sampleProfile());
    expect(a.noData.minutes).toBe(35);
    expect(a.noData.gaps[0].minutes).toBe((a.noData.gaps[0].to - a.noData.gaps[0].from) / 60_000);
    expect(judge({ read: ok(readings), profile: sampleProfile() }).verdict).toMatchObject({ verdict: 'hold', ruleNo: 5 });
  });
});

describe('review 6: a profile must be complete before it can release', () => {
  const read = () => ok(series(flat(5, 5)));
  it('holds with no source, a blank acceptedBy, or bad hours', () => {
    for (const profile of [
      sampleProfile({ source: '' }), sampleProfile({ source: '   ' }), sampleProfile({ acceptedBy: '   ' }),
      sampleProfile({ bands: [{ ...sampleProfile().bands[0], hours: NaN }] }),
      sampleProfile({ bands: [{ ...sampleProfile().bands[0], hours: -5 }] }),
      sampleProfile({ bands: [{ ...sampleProfile().bands[0], hours: Infinity }] }),
    ]) {
      const v = judge({ read: read(), profile }).verdict;
      expect(v).toMatchObject({ verdict: 'hold', ruleNo: 2 });
    }
  });
  it('says which part is missing', () => {
    expect(judge({ read: read(), profile: sampleProfile({ source: '' }) }).verdict.words).toBe('The profile for this product has no source document');
    expect(judge({ read: read(), profile: sampleProfile({ bands: [{ ...sampleProfile().bands[0], hours: NaN }] }) }).verdict.words).toBe('A band of the profile for this product has no valid hours');
  });
});

describe('review 7: the unit comes from an explicit mark, or the person is asked', () => {
  const header = (h: string) => readLogger(['Date,Time,' + h, '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.1'].join('\n'));
  it('a probe letter in the header is not the unit', () => {
    const r = header('Probe F Temperature (°C)');
    expect(r.ok && r.unit).toBe('C');
  });
  it('both units in the header: ask', () => {
    const r = header('Temperature (°C / °F)');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.needs).toBe('unit');
  });
  it('a channel letter with no unit: ask', () => {
    const r = header('Channel C Temperature');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.needs).toBe('unit');
  });
  it('still reads the usual headers', () => {
    expect(header('Temperature (°F)')).toMatchObject({ ok: true, unit: 'F' });
    expect(header('Temp C')).toMatchObject({ ok: true, unit: 'C' });
    expect(header('Temperature Celsius')).toMatchObject({ ok: true, unit: 'C' });
  });
});

describe('review 8: a reading that cannot be read is not skipped', () => {
  it('refuses a file with an error code in the temperature column', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:30,ERR', '2026-03-01,09:00,5.1'));
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('bad-readings'); expect(r.reason).toMatch(/1 row/); }
  });
  it('refuses a blank temperature next to a good time', () => {
    expect(readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:30,', '2026-03-01,09:00,5.1')).ok).toBe(false);
  });
  it('reads a temperature that carries its unit', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0 °C', '2026-03-01,08:30,5.1°C'));
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5, 5.1]);
  });
  it('still skips a summary line after the table', () => {
    const r = readLogger(rows('2026-03-01,08:00,5.0', '2026-03-01,08:30,5.1', 'Max,5.1'));
    expect(r.ok && r.readings).toHaveLength(2);
  });
});

describe('review 9: the table is found by what is in it', () => {
  it('reads a headerless semicolon file with decimal commas', () => {
    const text = ['2026-03-09T08:00:00;5,1', '2026-03-09T08:30:00;5,2', '2026-03-09T09:00:00;5,0'].join('\n');
    const r = readLogger(text, { unit: 'C' });
    expect(r.ok && r.delimiter).toBe(';');
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5.1, 5.2, 5]);
  });
  it('prefers the table of readings to a long summary block', () => {
    const summary = Array.from({ length: 14 }, (_, i) => `Key ${i},Value ${i}`);
    const table = ['Timestamp,Temp C', ...Array.from({ length: 8 }, (_, i) => `2026-03-01T0${i}:00:00,5.${i}`)];
    const r = readLogger([...summary, '', ...table].join('\n'));
    expect(r.ok && r.readings).toHaveLength(8);
    expect(peekTable([...summary, '', ...table].join('\n')).columns).toEqual(['Timestamp', 'Temp C']);
  });
});

describe('review 10: time zones and mixed date orders', () => {
  it('uses the offset: a fall back hour does not read as times going back', () => {
    const text = ['Timestamp,Temp C', '2026-11-01T00:30:00-04:00,5.0', '2026-11-01T01:00:00-04:00,5.0', '2026-11-01T01:30:00-04:00,5.0', '2026-11-01T01:00:00-05:00,5.0', '2026-11-01T01:30:00-05:00,5.0'].join('\n');
    const r = readLogger(text);
    expect(r.ok && r.readings.map((x, i, a) => (i ? x.t - a[i - 1].t : 0)).slice(1)).toEqual([1_800_000, 1_800_000, 1_800_000, 1_800_000]);
  });
  it('uses the offset: a spring forward hour is not a gap', () => {
    const text = ['Timestamp,Temp C', '2026-03-08T00:30:00-05:00,5.0', '2026-03-08T01:00:00-05:00,5.0', '2026-03-08T01:30:00-05:00,5.0', '2026-03-08T03:00:00-04:00,5.0', '2026-03-08T03:30:00-04:00,5.0'].join('\n');
    const r = readLogger(text);
    expect(r.ok && analyse(r.readings, sampleProfile()).noData.minutes).toBe(0);
  });
  it('refuses a file that holds both day first and month first dates', () => {
    const r = readLogger(['Date,Time,Temperature (C)', '15/03/2026,08:00,5.0', '03/20/2026,08:30,5.1'].join('\n'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('mixed-dates');
  });
  it('refuses a date that is not on the calendar', () => {
    const r = readLogger(['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '31/02/2026,08:30,5.1', '2026-03-01,09:00,5.2'].join('\n'));
    expect(r.ok).toBe(false);
  });
});

describe('review 11: the note check reads inflected words and knows its own numbers', () => {
  const holdCase = (): { profile: Profile; j: Judgement } => {
    const profile = sampleProfile();
    return { profile, j: judge({ read: ok(series([5, ...flat(11, 51), 5])), profile, ledgerBefore: { b1: 50 } }) };
  };
  it('refuses "released", "releasing", "rejected" on a hold, and "held" on a release', () => {
    const { profile, j } = holdCase();
    for (const t of ['Lot is at 76 of 72 hours and can be released.', 'We are releasing the lot.', 'The lot was rejected.']) {
      expect(checkNote(t, j, profile).ok).toBe(false);
    }
    const rel = judge({ read: ok(series(flat(5, 5))), profile });
    expect(checkNote('The lot was held.', rel, profile).ok).toBe(false);
    expect(checkNote('The lot is held for quality.', j, profile).ok).toBe(true);
  });
  it('allows the numbers of its own rules: 30 minutes and 40 degrees', () => {
    const profile = sampleProfile();
    const j = judge({ read: ok([...series([5, 5, 5], 10), ...series([5, 5], 10, 77)]), profile });
    expect(checkNote('More than 30 minutes with no readings. No reading above 40 degrees. Hold.', j, profile).ok).toBe(true);
  });
  it('knows a one digit document number', () => {
    const profile = sampleProfile({ source: 'Maker letter SL-1' });
    const j = judge({ read: ok(series(flat(5, 5))), profile });
    expect(checkNote('Release, per SL-1.', j, profile).ok).toBe(true);
    expect(checkNote('Release, per SL-2.', j, profile).ok).toBe(false);
  });
});

describe('review 12: a profile proposal names a real kind, has bands and finite hours', () => {
  const base = { product: 'P', kind: 'fridge', labelRange: { min: 2, max: 8 }, source: 'Letter SL-1', bands: [{ name: 'above 8 and up to 15 degrees', lo: 8, hi: 15, hours: 72 }] };
  it('refuses a kind that is not on the list, and an empty band list, and infinite hours', () => {
    for (const bad of [{ ...base, kind: 'Fridge' }, { ...base, kind: 'refrigerated' }, { ...base, bands: [] }, { ...base, bands: [{ ...base.bands[0], hours: Infinity }] }]) {
      expect(checkProfileProposal(bad).ok).toBe(false);
    }
    expect(checkProfileProposal(base)).toEqual({ ok: true });
  });
  it('an unknown kind in a saved profile is greyed, never shown as a decision figure', () => {
    const a = analyse(series(flat(5, 5)), sampleProfile({ kind: 'Fridge' as never }));
    expect(a.heat.greyed).toBe(true);
    expect(a.heat.note).not.toBeNull();
  });
});

describe('review 13: rule order', () => {
  it('rule 1 comes before rule 2', () => {
    expect(judge({ read: readLogger('hello'), profile: null }).verdict.ruleNo).toBe(1);
  });
  it('rule 2 comes before rules 3 to 6', () => {
    const readings = [...series([5, 26, 26, 26, -1.2, 5], 10), ...series([5, 5], 10, 5 * 10 + 77)];
    const read = ok(readings);
    for (const profile of [null, sampleProfile({ bands: [] }), sampleProfile({ acceptedBy: undefined })]) {
      expect(judge({ read, profile, ledgerBefore: { b1: 80 } }).verdict.ruleNo).toBe(2);
    }
  });
});

describe('review 14: the fingerprint of a file', () => {
  it('is the same for the same text and differs for other text', async () => {
    const text = csvText(series(flat(5, 5)));
    const a = await fingerprintText(text);
    const b = await fingerprintText(text);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await fingerprintText(text + '\n')).not.toBe(a);
  });
  it('gives the same verdict for the same file, and the record keeps the fingerprint', async () => {
    const text = csvText(series([5, ...flat(11, 51), 5]));
    const fp = await fingerprintText(text);
    const read = readLogger(text);
    const lot = judgeLot(sampleProfile(), [{ id: 'A', fingerprint: fp, read }, { id: 'B', fingerprint: await fingerprintText(text), read: readLogger(text) }]);
    expect(lot.tickets[1].duplicateOf).toBe('A');
    expect(lot.tickets[0].fingerprint).toBe(fp);
  });
});

describe('review 15: readers without a summary block, in Fahrenheit and below zero', () => {
  const plain = (d: string, rowsText: string[]) => rowsText.join('\n').replace(/,/g, d);
  it('reads semicolon and tab files with no summary block', () => {
    for (const d of [';', '\t']) {
      const text = plain(d, ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.5']);
      expect(readLogger(text)).toMatchObject({ ok: true, delimiter: d });
    }
  });
  it('reads Fahrenheit freezing and below, and a unit from the summary block', () => {
    const r = readLogger(['Date,Time,Temperature', '2026-03-01,08:00,32.0', '2026-03-01,08:30,14.0'].join('\n'), { unit: 'F' });
    expect(r.ok && r.readings.map((x) => Math.round(x.temp * 100) / 100)).toEqual([0, -10]);
    const s = readLogger(['Unit,Fahrenheit', 'Serial,1', '', 'Date,Time,Temperature', '2026-03-01,08:00,41.0', '2026-03-01,08:30,41.0'].join('\n'));
    expect(s.ok && s.unit).toBe('F');
  });
  it('the careful rule on a record that crosses the range twice gives the hours', () => {
    const a = analyse(series([5, 11, 5, 5, 11, 5]), sampleProfile());
    expect(a.hoursByBand.b1).toBe(2);
    expect(a.excursions.map((e) => e.hours)).toEqual([1, 1]);
  });
});

describe('review 16: singular words', () => {
  it('says 1 minute, 1 hour and 1 hour left', () => {
    const profile = sampleProfile();
    const oneMin = judge({ read: ok(series([5, 26, 5], 0.5)), profile }).verdict.words;
    expect(oneMin).toBe('1 minute above 25 degrees, which this product does not allow');
    const left = judge({ read: ok(series([5, ...flat(11, 1), 5], 30)), profile, ledgerBefore: { b1: 70 } }).verdict;
    expect(left.words).toBe('71 of 72 allowed hours used. 1 hour left');
  });
});
