// How the Apple rules of the app line up with the guideline sections Apple publishes rejection counts for.
// Usage: npx vite-node tools/apple-coverage.ts
import { RULES } from '../../../packages/engines/first-pass/src';

const SECTION: Record<string, string> = { '1': 'Safety', '2': 'Performance', '3': 'Business', '4': 'Design', '5': 'Legal' };
const out: Record<string, { rules: string[]; cites: string[] }> = {};
for (const r of RULES.filter((x) => x.store === 'apple')) {
  for (const c of r.cites ?? []) {
    const s = SECTION[c[0]] ?? 'Other';
    const e = (out[s] ??= { rules: [], cites: [] });
    if (!e.rules.includes(r.id)) e.rules.push(r.id);
    if (!e.cites.includes(c)) e.cites.push(c);
  }
}
const apple = RULES.filter((x) => x.store === 'apple');
console.log(JSON.stringify({ appleRules: apple.length, withoutCite: apple.filter((r) => !(r.cites ?? []).length).map((r) => r.id), bySection: out }));
