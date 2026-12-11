import saved from '../../../packages/engines/support-clock/src/fixtures/eol-2026-12-06.json';
/** the labels the public list gives for the sample's products */
export function savedProductLabels(slugs: string[]): string[] {
  const text = JSON.stringify(saved);
  const out = new Set<string>();
  for (const slug of new Set(slugs)) {
    const m = new RegExp(`"name":\s*"${slug}"[^{}]*?"label":\s*"([^"]+)"`).exec(text);
    if (m) out.add(m[1]);
  }
  return [...out];
}
