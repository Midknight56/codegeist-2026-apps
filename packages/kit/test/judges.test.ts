import { describe, expect, it } from 'vitest';
import { noDashes } from '../src/format';
import { judgesMarkdown } from '../src/judges';

describe('judgesMarkdown', () => {
  it('builds markdown with install, sample, admin, and remove sections and no dashes', () => {
    const md = judgesMarkdown({
      app: 'First Pass',
      install: ['Open the install link.', 'Approve the requested scopes.'],
      sample: [
        { step: 'Click Load sample.', expect: '31 work items appear in the board.' },
        { step: 'Open the summary tab.', expect: 'Totals match the sample ledger.' },
      ],
      admin: ['Open app settings.', 'Check the monthly fair use counter.'],
      remove: 'Click Remove the sample in settings to delete every marked item.',
    });

    expect(md).toContain('# First Pass');
    expect(md).toContain('## Install');
    expect(md).toContain('1. Open the install link.');
    expect(md).toContain('2. Approve the requested scopes.');
    expect(md).toContain('## Try the sample');
    expect(md).toContain('Click Load sample.');
    expect(md).toContain('31 work items appear in the board.');
    expect(md).toContain('## Admin');
    expect(md).toContain('1. Open app settings.');
    expect(md).toContain('## Remove the sample');
    expect(md).toContain('Click Remove the sample in settings');
    expect(noDashes(md)).toEqual([]);
  });

  it('omits the admin section when admin steps are absent or empty', () => {
    const md = judgesMarkdown({
      app: 'Made By',
      install: ['Install from link.'],
      sample: [{ step: 'Upload sample ZIP.', expect: 'Origin badge appears.' }],
      remove: 'Click Remove the sample.',
    });

    expect(md).not.toContain('## Admin');
    expect(noDashes(md)).toEqual([]);
  });
});
