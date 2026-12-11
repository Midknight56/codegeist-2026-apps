// a new project is led to a clear gate, a sound file's origin mark is read, any text can be put
// to the statement check, and the build command makes its own file list.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { harness } from './harness.mjs';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const h = await harness(app);
const has = async (words) => { await h.f.getByText(words, { exact: false }).first().waitFor({ timeout: 8000 }); console.log(`  ok  ${words}`); };
const shot = async (name) => { if (process.env.SHOTS) await h.page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
let failed = false;
try {
  console.log('1. a new project sees what a clear gate needs');
  await h.press('Start with my project');
  await h.tab('The gate');
  await has('What a clear gate needs');
  await has('Assets are on the record');
  await has('The credits review is done');
  await h.f.getByText('Where do I get this list?').click();
  await has('git ls-files');
  const [download] = await Promise.all([h.page.waitForEvent('download'), h.press('Download an example list')]);
  assert.equal(download.suggestedFilename(), 'example-build-files.txt');
  console.log('  ok  the example list downloads');
  await shot('new-gate');

  console.log('2. a sound file carries its origin mark');
  await h.tab('Assets');
  const packet = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></x:xmpmeta>';
  // the mark stands after five megabytes of sound, as it may in a long file
  const wav = Buffer.concat([Buffer.from('RIFF0000WAVE'), Buffer.alloc(5 * 1024 * 1024), Buffer.from(packet)]);
  await h.f.locator('input[type=file]').last().setInputFiles({ name: 'theme.wav', mimeType: 'audio/wav', buffer: wav });
  await has('An origin mark was found: made with AI.');
  await h.press('Add these to the record');
  await h.settle();
  const one = (await h.invoke('getState')).record.assets.find((a) => a.file === 'theme.wav');
  assert.equal(one.origin, 'made-ai');
  console.log('  ok  added as made with AI');

  console.log('3. any text can be put to the statement check, and nothing is kept');
  await h.tab('Outputs');
  await h.press('Try: no generative AI was used');
  await h.press('Check the text');
  await has('The check turns this text down');
  await has('The text says there is no AI, but the record holds AI content');
  assert.deepEqual((await h.invoke('getState')).statements ?? {}, {});
  await shot('check-text');

  console.log('4. the build command makes its own file list');
  await h.tab('Settings');
  await h.unfold();
  await h.press('Turn on and make a key');
  await has('git ls-files > files.txt');
  assert.deepEqual(h.errors, [], 'no errors on the page');
  console.log('ROUND 7 WALK: all pass');
} catch (e) {
  failed = true;
  console.log(e.message);
  await h.page.screenshot({ path: 'round7-fail.png', fullPage: true }).catch(() => undefined);
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
