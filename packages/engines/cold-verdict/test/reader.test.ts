import { describe, it, expect } from 'vitest';
import { readLogger, layoutOf } from '../src/index';
import { csvText, series, flat, at } from './helpers';

const rows = series([5.1, 5.2, 5.0, 4.9]);

describe('logger reader', () => {
  it('reads a comma file with a summary block', () => {
    const r = readLogger(csvText(rows));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.readings).toHaveLength(4);
    expect(r.readings[0]).toEqual({ t: at(0), temp: 5.1 });
    expect(r.unit).toBe('C');
    expect(r.delimiter).toBe(',');
  });
  it('reads a semicolon file with decimal commas', () => {
    const r = readLogger(csvText(rows, { delim: ';', decimalComma: true }));
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5.1, 5.2, 5, 4.9]);
    expect(r.ok && r.delimiter).toBe(';');
  });
  it('reads a tab file', () => {
    const r = readLogger(csvText(rows, { delim: '\t' }));
    expect(r.ok && r.readings).toHaveLength(4);
    expect(r.ok && r.delimiter).toBe('\t');
  });
  it('converts Fahrenheit to Celsius', () => {
    const r = readLogger(csvText(series([5, 5, 5]), { unit: 'F' }));
    expect(r.ok && r.unit).toBe('F');
    expect(r.ok && r.readings.map((x) => Math.round(x.temp * 10) / 10)).toEqual([5, 5, 5]);
  });
  it('asks for the unit when the file does not say', () => {
    const r = readLogger(csvText(rows, { header: 'Date,Time,Temperature' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.needs).toBe('unit');
    const r2 = readLogger(csvText(rows, { header: 'Date,Time,Temperature' }), { unit: 'C' });
    expect(r2.ok).toBe(true);
  });
  it('reads a combined date and time column', () => {
    const text = ['Logger,B', '', 'Timestamp,Temp C', '2026-03-01T08:00:00,5.0', '2026-03-01T08:30:00,5.5', '2026-03-01T09:00:00,6.0'].join('\n');
    const r = readLogger(text);
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5, 5.5, 6]);
    expect(r.ok && r.readings[1].t).toBe(at(30));
  });
  it('reads day first dates when a day is above 12', () => {
    const text = ['Date,Time,Temperature (C)', '03/04/2026,08:00,5.0', '15/04/2026,08:00,5.1'].join('\n');
    const r = readLogger(text);
    expect(r.ok && r.readings[0].t).toBe(Date.UTC(2026, 3, 3, 8, 0, 0));
  });
  it('says when there is no table', () => {
    const r = readLogger('hello world\nnothing here');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/^Cannot judge: /);
  });
  it('says when there is no temperature column', () => {
    const r = readLogger(['Date,Time,Note', '2026-03-01,08:00,ok', '2026-03-01,08:30,fine'].join('\n'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('Cannot judge: no temperature column found.');
  });
  it('refuses dates written in more than one form', () => {
    const text = ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '02/03/2026,08:30,5.1', '2026-03-01,09:00,5.2'].join('\n');
    const r = readLogger(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/more than one form/);
  });
  it('turns a file with falling times around and refuses times that jump back', () => {
    const down = ['Date,Time,Temperature (C)', '2026-03-01,09:00,5.2', '2026-03-01,08:30,5.1', '2026-03-01,08:00,5.0'].join('\n');
    const r = readLogger(down);
    expect(r.ok && r.readings.map((x) => x.temp)).toEqual([5, 5.1, 5.2]);
    const jumble = ['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,09:00,5.2', '2026-03-01,08:30,5.1'].join('\n');
    const j = readLogger(jumble);
    expect(j.ok).toBe(false);
    if (!j.ok) expect(j.reason).toMatch(/times do not rise/);
  });
  it('refuses temperatures that cannot be real', () => {
    const r = readLogger(['Date,Time,Temperature (C)', '2026-03-01,08:00,5.0', '2026-03-01,08:30,500.0'].join('\n'));
    expect(r.ok).toBe(false);
  });
  it('uses a saved mapping and unit', () => {
    const text = ['A,B,C', '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.5'].join('\n');
    const r = readLogger(text, { mapping: { date: 0, time: 1, temperature: 2 }, unit: 'C' });
    expect(r.ok && r.readings).toHaveLength(2);
    const first = readLogger(csvText(rows));
    expect(first.ok && layoutOf(first)).toMatchObject({ mapping: { date: 0, time: 1, temperature: 2 }, unit: 'C', delimiter: ',' });
  });
  it('reads a 200,000 line file quickly', () => {
    const big = series(flat(5, 200_000), 1);
    const text = csvText(big);
    const t0 = Date.now();
    const r = readLogger(text);
    expect(r.ok && r.readings.length).toBe(200_000);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});
