// Writes the public cases the screen reads, so no device works them out. Run after a change of the engine or the saved
// public tables: npx vite-node apps/fair-count/tools/make-public-cases.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computePublicCases } from '../static/desk/src/public-compute';

const cases = computePublicCases();
writeFileSync(fileURLToPath(new URL('../static/desk/src/public-cases.json', import.meta.url)), `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`public-cases.json: ${cases.length} cases`);
