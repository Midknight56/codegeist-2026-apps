// The checks on real phone photos that did not set any limit: a fixed sample of SmartDoc-QA (Nayef et al., CBDAR 2015, CC BY 4.0,
// https://zenodo.org/records/5293201). Run: npx vite-node packages/engines/in-good-order/bench/real-photos.ts <folder with the sample and labels.json>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, testRequest } from '../src/index';
import { decodeImage } from '../src/decode';

const dir = process.argv[process.argv.length - 1];
const labels: { file: string; phone: string; kind: 'none' | 'motion' | 'focus'; finereader: number }[] = JSON.parse(readFileSync(join(dir, 'labels.json'), 'utf8'));

async function main() {
  const rows: { kind: string; read: number; blurred: boolean; look: boolean; score: number; failed: string[]; ms: number }[] = [];
  for (const l of labels) {
    const bytes = new Uint8Array(readFileSync(join(dir, l.file)));
    const t = Date.now();
    const report = await testRequest([{ name: l.file, bytes }], [], { pdfjs: null, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage } as any);
    const f = report.files[0];
    const sharp = f.results.find((r) => r.id === 'T5');
    rows.push({ kind: l.kind, read: l.finereader, blurred: sharp?.status === 'fail', look: sharp?.status === 'cannot', score: Number(sharp?.data?.variance ?? -1), failed: f.failures.map((x) => x.id), ms: Date.now() - t });
    if (rows.length % 25 === 0) console.log(`... ${rows.length}`);
  }
  const of = (list: typeof rows) => `${list.filter((r) => r.blurred).length} of ${list.length}`;
  const readable = rows.filter((r) => r.read >= 90);
  const unread = rows.filter((r) => r.read < 50);
  const mid = rows.filter((r) => r.read >= 50 && r.read < 90);
  console.log(`photos ${rows.length}; refused as blurred: readable ${of(readable)}, half readable ${of(mid)}, unreadable ${of(unread)}`);
  const looked = (list: typeof rows) => `${list.filter((r) => r.look).length} of ${list.length}`;
  console.log(`marked "cannot tell" (close to the limit, a person looks): readable ${looked(readable)}, half readable ${looked(mid)}, unreadable ${looked(unread)}`);
  console.log(`passed with no look: readable ${readable.filter((r) => !r.blurred && !r.look).length} of ${readable.length}, half readable ${mid.filter((r) => !r.blurred && !r.look).length} of ${mid.length}, unreadable ${unread.filter((r) => !r.blurred && !r.look).length} of ${unread.length}`);
  for (const k of ['none', 'motion', 'focus']) console.log(`${k}: refused as blurred ${of(rows.filter((r) => r.kind === k))}; of the unreadable ${of(unread.filter((r) => r.kind === k))}; of the readable ${of(readable.filter((r) => r.kind === k))}`);
  console.log('other failures', JSON.stringify(rows.flatMap((r) => r.failed).reduce((a, id) => ({ ...a, [id]: (a[id] ?? 0) + 1 }), {} as Record<string, number>)));
  const s = (list: typeof rows) => list.map((r) => Math.round(r.score)).sort((a, b) => a - b).join(' ');
  console.log('scores readable', s(readable));
  console.log('scores unreadable', s(unread));
  console.log('slowest ms', Math.max(...rows.map((r) => r.ms)));
}
main();
