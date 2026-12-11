// One chain, from the words of a work item to an answer that goes stale, with the app's own code at each step:
// the agent action that reads a change for store impact, the action that tags the work item, and the check that
// finds the answers the tag touches. Writes docs/submission/first-pass/stale-chain.json for the picture.
// Usage: npx vite-node apps/first-pass/tools/stale-chain.ts
import { writeFileSync } from 'node:fs';
import { QUESTIONS, plainText, staleAnswers } from '../../../packages/engines/first-pass/src';
import { sampleAnswers, SAMPLE_ITEMS } from '../../../packages/engines/first-pass/src/fixtures';
import * as A from '../server/rovo';

const KEY = 'FPDEMO-24';
const summary = 'Backup to the cloud';
const description = `${summary}: add sign in with a third party login so people can keep their garden on a new phone. The app uses Firebase Auth and shows a button for the login.`;
const labels = new Map<string, string[]>([[KEY, ['feature']]]);
const deps = { labelsOf: async (k: string) => labels.get(k) ?? null, addLabels: async (k: string, add: string[]) => { labels.set(k, [...(labels.get(k) ?? []), ...add]); } } as unknown as A.Deps;

const read = JSON.parse(await A.storeImpactForChange(deps, { text: description }));
const tagsFound: string[] = read.structuredContent?.tags ?? read.tags ?? JSON.parse(read.content?.[0]?.text ?? '{}').tags ?? [];
const saved = await A.proposeStoreImpact(deps, { issueKey: KEY, tags: tagsFound.join(', ') });
const tags = (labels.get(KEY) ?? []).filter((l) => l.startsWith('si-')).map((l) => l.slice(3));

const answers = sampleAnswers();
const before = staleAnswers(answers, SAMPLE_ITEMS).map((s) => s.questionId);
const item = { key: KEY, summary, version: '2.4.0', done: true, resolvedAt: '2026-12-14T10:00:00Z', tags };
const after = staleAnswers(answers, [...SAMPLE_ITEMS, item]);
const newOnes = after.filter((s) => !before.includes(s.questionId));
const result = {
  key: KEY, description, tagsFound, saved, labels: labels.get(KEY),
  newlyStale: newOnes.map((s) => ({ question: plainText(QUESTIONS.find((q) => q.id === s.questionId)?.text ?? s.questionId), because: `${s.because.key} (${s.because.tag.replace(/-/g, ' ')})` })),
  staleBefore: before.length, staleAfter: after.length,
};
console.log(JSON.stringify(result, null, 1));
writeFileSync(new URL('../../../docs/submission/first-pass/stale-chain.json', import.meta.url), `${JSON.stringify(result, null, 1)}\n`);
