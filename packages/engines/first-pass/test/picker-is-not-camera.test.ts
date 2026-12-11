// The system's picture picker chooses from the library and needs no camera text, so its name alone is not camera use.
// Found by reading a public iPhone build that has the picker and no camera. The same build showed a key's code name on screen.
import { describe, expect, it } from 'vitest';
import { RULE_BY_ID, runRule } from '../src';
import { textSignals } from '../src/readers/signals';
import { goodContext } from './helpers';

describe('what counts as using the camera', () => {
  it('the picture picker alone does not', () => {
    expect(textSignals('UIImagePickerController').permissionApis).toEqual([]);
  });
  it('the capture classes do', () => {
    expect(textSignals('AVCaptureSession').permissionApis).toContain('NSCameraUsageDescription');
    expect(textSignals('AVCaptureDevice').permissionApis).toContain('NSCameraUsageDescription');
  });
});

describe('a permission is named in words', () => {
  it('the local network', async () => {
    const c = await goodContext();
    c.ios!.usageStrings = { NSLocalNetworkUsageDescription: 'Finds a server nearby.' };
    const message = runRule(RULE_BY_ID.A5, c).map((r) => r.message).join(' ');
    expect(message).toContain('local network text');
    expect(message).not.toContain('UsageDescription');
  });
});
