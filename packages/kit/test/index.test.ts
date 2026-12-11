import { describe, expect, it } from 'vitest';
import * as kit from '../src/index';

describe('index re-exports', () => {
  it('re-exports every contracted runtime symbol', () => {
    const expected = [
      'monthKey',
      'createMeter',
      'gbSeconds',
      'SAMPLE_LABEL',
      'SAMPLE_PROPERTY',
      'summarizeRemoval',
      'runChecks',
      'refusal',
      'numbersIn',
      'unknownNumbers',
      'CouldNotRead',
      'graphOrFallback',
      'zipEntries',
      'zipEntry',
      'sniffCsv',
      'findXmpValue',
      'sha256Hex',
      'toolResult',
      'rovoOff',
      'judgesMarkdown',
      'plural',
      'countList',
      'noDashes',
    ];

    for (const name of expected) {
      expect(kit).toHaveProperty(name);
    }
  });
});
