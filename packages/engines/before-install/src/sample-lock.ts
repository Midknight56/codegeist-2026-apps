// The built in lockfile: made up names only, so the report can be seen with one click and nothing is asked about them.
import type { Approval } from './approval';

export const SAMPLE_LOCK_NAME = 'package-lock.json';

/** The made up packages inside the app. Their names are never asked of the public registry. */
export const EXAMPLES: Record<string, string[]> = { 'garden-utils': ['2.3.0', '2.3.1'], 'garden-seed-index': ['1.0.0', '1.0.1'] };
export const isExample = (name: string): boolean => Object.prototype.hasOwnProperty.call(EXAMPLES, name);

/** A version of an example that was approved takes the fingerprint of its approval, so it reads as approved. */
export function sampleLockfile(approvals: Approval[]): string {
  const approvedAs = (version: string, name = 'garden-utils') => {
    const a = approvals.find((x) => x.state === 'approved' && x.name === name && x.version === version);
    return a?.fingerprint ? { integrity: a.fingerprint } : {};
  };
  const entry = (version: string, extra: object = {}) => ({ version, integrity: `sha512-${'A'.repeat(86)}==`, ...extra });
  return JSON.stringify({
    name: 'garden-shop',
    lockfileVersion: 3,
    packages: {
      '': { name: 'garden-shop', version: '1.0.0' },
      'node_modules/garden-utils': entry('2.3.1', { hasInstallScript: true, ...approvedAs('2.3.1') }),
      'node_modules/garden-tools': entry('4.1.0'),
      'node_modules/garden-tools/node_modules/garden-utils': entry('2.3.0', approvedAs('2.3.0')),
      'node_modules/garden-seed-index': entry('1.0.1', { hasInstallScript: true, ...approvedAs('1.0.1', 'garden-seed-index') }),
      'node_modules/garden-dates': entry('1.3.0'),
      'node_modules/garden-paths': entry('0.9.2'),
    },
  }, null, 2);
}
