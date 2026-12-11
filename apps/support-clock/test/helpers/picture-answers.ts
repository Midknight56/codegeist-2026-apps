// The answers of the check for the two lines of the pictures, on the starter data and the saved public list, as the code gives them.
import { DEFAULT_SETTINGS, type Component } from '../../../../packages/engines/support-clock/src';
import { SAMPLE_AS_OF, SAVED_INDEX, sampleComponents, savedProduct } from '../../../../packages/engines/support-clock/src/fixtures';
import { checkAFile, type Deps } from '../../server/rovo';

export async function checkAnswersForPictures(): Promise<string[]> {
  const components: Component[] = sampleComponents().map((c) => (c.name === 'Node.js 20 on the billing service'
    ? { ...c, decision: { kind: 'exception', reason: 'The vendor ships the fix in March', approver: 'Dana Okafor', decidedAt: '2026-12-10', until: '2027-03-15' } as any }
    : c));
  const deps: Deps = {
    components: async () => components, saveComponents: async () => {}, settings: async () => DEFAULT_SETTINGS, index: async () => SAVED_INDEX,
    product: async (slug) => savedProduct(slug) ?? undefined, today: () => SAMPLE_AS_OF, newId: () => 'x', who: async () => ({ name: 'n', id: 'i', at: 'a' }),
  } as unknown as Deps;
  const out = JSON.parse(await checkAFile(deps, { file: 'Dockerfile', text: 'FROM node:20-alpine\nFROM postgres:13\n' }));
  return (out.found ?? []).map((f: { answer: string }) => f.answer);
}
