// A 48 megapixel photo ran the server out of memory (Forge, 1,024 MB, 10 Dec 2026): it is not opened, a person looks.
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, MAX_DECODE_PIXELS, testFile } from '../src/index';

/** The start of a JPEG that says its own size: enough for the size to be read, with no pixels behind it. */
const jpegOf = (width: number, height: number) =>
  new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
const picture = { width: 1600, height: 1200, data: new Uint8ClampedArray(1600 * 1200 * 4) };
const check = async (width: number, height: number) => {
  const decode = vi.fn(async () => picture);
  const report = await testFile({ name: 'scan.jpg', bytes: jpegOf(width, height) }, { pdfjs: {} as any, settings: DEFAULT_SETTINGS, seen: [], decode });
  return { decode, report, of: (id: string) => report.results.find((r) => r.id === id) };
};

describe('a very large photo', () => {
  it('is not opened: its size is checked and a person looks at the rest', async () => {
    const { decode, report, of } = await check(8064, 6048);
    expect(decode).not.toHaveBeenCalled();
    expect(of('T6')?.status).toBe('pass');
    expect(of('T5')).toMatchObject({ status: 'cannot', reason: 'Too large to check automatically: open and check this file by hand' });
    expect(report.verdict).toBe('cannot');
  });
  it('the 24 megapixel photo of a current phone is still measured', async () => {
    expect(MAX_DECODE_PIXELS).toBe(25_000_000);
    const { decode } = await check(5712, 4284);
    expect(decode).toHaveBeenCalled();
  });
});
