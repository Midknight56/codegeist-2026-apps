/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { buildStepCommand, buildSample, gate, leaks, readOriginMark, SAMPLE_SPAN, strings, type GameRecord } from '../src';

describe('buttons say the same words in both views', () => {
  it('the first button names the game it loads', () => {
    for (const p of [false, true]) {
      expect(strings(p).loadSample).toBe('Load Lanternfall');
      expect(strings(p).firstRunNote.startsWith('Lanternfall is')).toBe(true);
      expect(strings(p).nextBuild('0.42')).toBe('Use the file list of build 0.42');
    }
    expect(leaks(strings(true).loadSample)).toEqual([]);
  });
});

describe('the review rule says what to do and when it ends', () => {
  const s = buildSample();
  const reason = (reviewStartedOn: string | undefined) => gate({ ...s.record, reviewStartedOn } as GameRecord, s.builds[0], '2026-12-08', SAMPLE_SPAN).reasons.find((r) => r.code === 'review')?.text;
  it('before a date is written', () => {
    expect(reason(undefined)).toBe('The 14 day review of the credits has not started. Show the team the roll, then write that day on The roll.');
  });
  it('while it runs', () => {
    expect(reason('2026-12-05')).toBe('The 14 day review of the credits ends on 2026-12-19.');
  });
  it('is gone after it ends', () => {
    expect(reason('2026-11-01')).toBeUndefined();
  });
});

describe('an origin mark is read from any file that carries it as text', () => {
  const packet = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></x:xmpmeta>';
  it('from a sound file', () => {
    const wav = new TextEncoder().encode(`RIFF\0\0\0\0WAVE_PMX\0\0\0\0${packet}`);
    expect(readOriginMark(wav)).toMatchObject({ found: true, suggests: 'made-ai' });
  });
});

describe('the command for a build system', () => {
  it('makes the file list itself and sends it', () => {
    const c = buildStepCommand('Lanternfall', '0.42');
    expect(c.split('\n')[0]).toBe('git ls-files > files.txt');
    expect(c).toContain('--arg game \'Lanternfall\' --arg build \'0.42\'');
    expect(c).toContain('--fail-with-body');
  });
  it('keeps a name with a quote inside its quotes', () => {
    const c = buildStepCommand("Rock 'n' Roll; rm -rf x", '1.0');
    expect(c).toContain("--arg game 'Rock '\\''n'\\'' Roll; rm -rf x'");
    expect(c).not.toContain("'{game: \"");
  });
});
