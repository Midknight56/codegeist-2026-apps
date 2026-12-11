// Of the advisories that say "malware" only in their title (no tag), how many would the app have let through before it
// read titles, and how many does it block now? Run on the records hijacks.py wrote. Usage: npx vite-node tools/title-only-check.ts <hijacks.json>
import { readFileSync } from 'node:fs';
import { saysMalware } from '../../../packages/engines/before-install/src';

interface Adv { id: string; summary: string; database_specific: { cwe_ids: string[] } }
const j = JSON.parse(readFileSync(process.argv[2], 'utf8')) as { titleOnly: { package: string; id: string; advisories: Adv[] }[] };
const before = (a: Adv) => a.id.startsWith('MAL-') || a.database_specific.cwe_ids.includes('CWE-506');
const rows = j.titleOnly.map((r) => ({ package: r.package, id: r.id, letThroughBefore: !r.advisories.some(before), blockedNow: r.advisories.some(saysMalware) }));
const out = { records: rows.length, letThroughBefore: rows.filter((r) => r.letThroughBefore).length, stillLetThrough: rows.filter((r) => !r.blockedNow).length, rows };
console.log(JSON.stringify({ ...out, rows: undefined }));
console.log(JSON.stringify(out));
