// One work item that makes two answers old is named once under a blocker.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { staleLines } from '../static/desk/src/model';
import { SAMPLE_BUILD_FILES } from '../static/desk/src/model';

describe('the line under a blocker', () => {
  const stale = (questionId: string, key: string, tag: string) => ({ questionId, because: { key, tag, resolvedAt: 'x' }, answeredAt: 'x' });
  it('names each work item once, with how many answers it made old', () => {
    expect(staleLines([stale('a', 'FP-57', 'ads'), stale('b', 'FP-70', 'tracking'), stale('c', 'FP-57', 'ads')]))
      .toMatchObject([{ key: 'FP-57', tag: 'ads', answers: 2 }, { key: 'FP-70', tag: 'tracking', answers: 1 }]);
  });
  it('knows every bundled build file by name', () => {
    const server = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'index.js'), 'utf8');
    for (const label of Object.keys(SAMPLE_BUILD_FILES)) expect(server, label).toContain(`'${label.split(' ')[0]}'`);
  });
});
