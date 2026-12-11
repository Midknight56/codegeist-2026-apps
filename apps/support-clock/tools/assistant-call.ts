// What a coding assistant gets when it calls the check-a-file tool before it writes a Dockerfile, with the app's own code,
// the saved copy of the public list and the starter data counted from 15 Dec 2026. One exception is signed first.
// Writes docs/submission/support-clock/assistant-call.json for the picture. Usage: npx vite-node apps/support-clock/tools/assistant-call.ts
import { writeFileSync } from 'node:fs';
import { DEFAULT_SETTINGS, type Component } from '../../../packages/engines/support-clock/src';
import { SAMPLE_AS_OF, SAVED_INDEX, sampleComponents, savedProduct } from '../../../packages/engines/support-clock/src/fixtures';
import { checkAFile, type Deps } from '../server/rovo';

const components: Component[] = sampleComponents().map((c) => (c.name === 'Node.js 20 on the billing service'
  ? { ...c, decision: { kind: 'exception', reason: 'The vendor ships the fix in March', approver: 'Dana Okafor', decidedAt: '2026-12-10', until: '2027-03-15' } as any }
  : c));
const deps: Deps = {
  components: async () => components, saveComponents: async () => {}, settings: async () => DEFAULT_SETTINGS, index: async () => SAVED_INDEX,
  product: async (slug) => savedProduct(slug) ?? undefined, today: () => SAMPLE_AS_OF, newId: () => 'x', who: async () => ({ name: 'n', id: 'i', at: 'a' }),
} as unknown as Deps;
const text = 'FROM node:20-alpine\nFROM postgres:13\n';
const out = JSON.parse(await checkAFile(deps, { file: 'Dockerfile', text }));
const result = { tool: 'check-a-file', arguments: { file: 'Dockerfile', text: text.trim() }, asOf: SAMPLE_AS_OF, answers: (out.found ?? []).map((f: any) => ({ line: f.where ?? f.line, answer: f.answer })) };
console.log(JSON.stringify(out, null, 1).slice(0, 1800));
writeFileSync(new URL('../../../docs/submission/support-clock/assistant-call.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`);
