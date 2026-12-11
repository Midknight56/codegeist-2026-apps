// The documents a judge reads, shared by the label check and the number check.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');
// every .md a judge gets (devpost, help, every other submission .md but FILM*, PAGE-CHECK* and
// *.answers.md, and the .md files in the evidence folders), plus the judges' guide and the gallery captions
const SUB = 'docs/submission/between-queues';
const subWalk = (d: string): string[] => fs.readdirSync(path.join(ROOT, d)).flatMap((n) => {
  const f = `${d}/${n}`;
  if (fs.statSync(path.join(ROOT, f)).isDirectory()) return d === SUB && /^(gallery|stills|listing|film.*|marketplace)$/.test(n) ? [] : subWalk(f);
  return n.endsWith('.md') && !(d === SUB && /^(FILM|PAGE-CHECK)/.test(n)) && !n.endsWith('.answers.md') ? [f] : [];
});
export const DOCS = [...subWalk(SUB), 'apps/between-queues/JUDGES.md', `${SUB}/gallery/CAPTIONS.md`];
