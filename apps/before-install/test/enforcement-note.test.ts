// The Approved tab says where a yes is enforced: by the build script, not by Jira.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Approved } from '../static/desk/src/App';

const one = { name: 'garden-seed-index', version: '1.0.1', state: 'approved', approver: 'Dana Okafor', at: '2026-12-09T10:00:00Z', fingerprint: 'sha512-abc', installScript: 'node build.js', reasons: {} };

describe('where a yes is enforced', () => {
  // "in an npm project": the newer pnpm and yarn lock files do not say which packages have a script
  const note = 'Jira does not stop a build. The build script below does: in an npm project it fails any install script nobody approved here.';
  it('is said above the list of decisions', () => {
    const out = renderToStaticMarkup(React.createElement(Approved, { state: { approvals: [one], requests: [] } as any }));
    expect(out).toContain(note);
    expect(out.indexOf(note)).toBeLessThan(out.indexOf('<table'));
  });
  it('is said on an empty list too', () => {
    const out = renderToStaticMarkup(React.createElement(Approved, { state: { approvals: [], requests: [] } as any }));
    expect(out).toContain(note);
  });
});
