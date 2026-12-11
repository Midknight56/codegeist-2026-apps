// Run after every picture of Support Clock is made again (stills.mjs, gallery-shots.mjs, make-highlights-sw.mjs support-clock):
// it writes the check answers the code gives now, so a test can tell when the pictures are older than the code.
// Usage: npx vite-node apps/support-clock/tools/stamp-pictures.ts
import { writeFileSync } from 'node:fs';
import { checkAnswersForPictures } from '../test/helpers/picture-answers';

const answers = await checkAnswersForPictures();
writeFileSync(new URL('../../../docs/submission/support-clock/pictures-made-from.json', import.meta.url), `${JSON.stringify({ answers, note: 'The check answers the pictures were made from. The test pictures-match-the-code.test.ts fails when the code answers differently.' }, null, 1)}\n`);
console.log(answers);
