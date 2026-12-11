// Found by reading 150 real builds: a version name written as a reference to a string in the app's resources
// ("@0x7f0a0024") was shown as if it were the version.
import { describe, expect, it } from 'vitest';
import { readApk } from '../src';
import { makeApk } from '../src/fixtures';

describe('a version name that is a reference', () => {
  it('is not shown as a version, and the screen is told why', async () => {
    const a = await readApk(makeApk({ packageName: 'a.b', versionCode: 7, versionName: '@0x7f0a0024' }));
    expect(a.versionName).toBeUndefined();
    expect(a.versionCode).toBe(7);
    expect(a.notRead).toContain('version name (it points to a string in the app\'s resources, which this reader does not open)');
  });
  it('a written version name is read as before', async () => {
    expect((await readApk(makeApk({ packageName: 'a.b', versionCode: 7, versionName: '2.4.0' }))).versionName).toBe('2.4.0');
  });
});
