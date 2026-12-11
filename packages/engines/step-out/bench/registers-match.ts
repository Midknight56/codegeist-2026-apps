/**
 * Step Out's own name matching, on two real public lists from the same body: the firms its staff declared an interest in, and the firms
 * it paid (April 2024 on). Counts only. No person, firm or free text is printed or kept.
 *
 * Run: npx vite-node packages/engines/step-out/bench/registers-match.ts -- <folder with spend.json> <folder with the register files> [list]
 * "list" also writes pairs.json (firm names, for reading by eye) next to the register files. That file is not kept in the repository.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { looksLike, plainName, sameName } from '../src/names';

const args = process.argv.slice(2).filter((a) => a !== '--');
const [spendFolder, registerFolder] = args;
const list = args.includes('list');
const spend: { register: string; name: string; suppliers: Record<string, number> }[] = JSON.parse(readFileSync(join(spendFolder, 'spend.json'), 'utf8'));

/** The fields of a declaration that name the organisation the interest is with. */
const NAMING = /^(interest with|outside employer|private practice name|body\/organisation\/individual name|company name that shares are with|name of individual sponsor or organisation)$/i;
const PUBLIC_BODY = /\b(nhs|trust|council|university|hospital|hospice|icb|ics|ccg|foundation|borough|authority|college|school|partnership|health board|department|government|ministry|police|fire)\b/i;
/** Not a firm: a relationship, a role, or a words like "self". */
const NOT_A_NAME = /^(self|myself|n\/?a|none|nil|me|my (father|mother|husband|wife|partner|spouse|son|daughter|brother|sister)|father|mother|husband|wife|partner|spouse|son|daughter|brother|sister|secondary private employment|private practice|other)$/i;

const rows: { body: string; type: string; firm: string }[] = [];
let declarationsRead = 0;
for (const file of readdirSync(registerFolder).filter((f) => spend.some((b) => f === `${b.register}.json`))) {
  const register = JSON.parse(readFileSync(join(registerFolder, file), 'utf8'));
  for (const d of register.declarations as { type: string; fields: Record<string, string> }[]) {
    declarationsRead++;
    const key = Object.keys(d.fields).find((k) => NAMING.test(k));
    rows.push({ body: register.host, type: /^(declaration of interest)$/i.test(d.type) ? `Declaration of Interest (${d.fields['Interest Category'] ?? 'no category'})` : d.type.replace(/\s*-\s*£.*$/, ''), firm: key ? d.fields[key].trim() : '' });
  }
}

const count = <T>(xs: T[], by: (x: T) => string) => Object.fromEntries(Object.entries(xs.reduce((a, x) => ({ ...a, [by(x)]: (a[by(x)] ?? 0) + 1 }), {} as Record<string, number>)).sort((a, b) => b[1] - a[1]));

const per: Record<string, unknown> = {};
const pairs: { body: string; declared: string; paid: string; how: string }[] = [];
const total = { declarations: declarationsRead, withAFirmName: 0, notAFirm: 0, plainName: 0, exact: 0, exactPublicBody: 0, exactOther: 0, nearOnly: 0, exactDistinctFirms: 0, nearDistinctFirms: 0 };
for (const body of spend) {
  const mine = rows.filter((r) => r.body === body.register);
  const named = mine.filter((r) => r.firm && !NOT_A_NAME.test(r.firm));
  const paid = Object.keys(body.suppliers);
  const paidPlain = new Map<string, string>();
  for (const s of paid) paidPlain.set(plainName(s), s);
  const exact: typeof named = [];
  const near: typeof named = [];
  const exactFirms = new Set<string>();
  const nearFirms = new Set<string>();
  for (const r of named) {
    if (!plainName(r.firm)) continue;
    const hit = paid.find((s) => sameName(s, r.firm));
    if (hit) { exact.push(r); exactFirms.add(plainName(r.firm)); pairs.push({ body: body.register, declared: r.firm, paid: hit, how: 'exact' }); continue; }
    const close = paid.find((s) => looksLike(s, r.firm));
    if (close) { near.push(r); nearFirms.add(plainName(r.firm)); pairs.push({ body: body.register, declared: r.firm, paid: close, how: 'near' }); }
  }
  per[body.register] = {
    suppliersPaid: paid.length,
    declarationsOpened: mine.length,
    withAFirmName: named.length,
    exact: exact.length, exactPublicBody: exact.filter((r) => PUBLIC_BODY.test(r.firm)).length, exactOther: exact.filter((r) => !PUBLIC_BODY.test(r.firm)).length,
    exactFirms: exactFirms.size, nearOnly: near.length, nearFirms: nearFirms.size,
  };
  total.withAFirmName += named.length;
  total.notAFirm += mine.filter((r) => r.firm && NOT_A_NAME.test(r.firm)).length;
  total.plainName += mine.filter((r) => !r.firm).length;
  total.exact += exact.length;
  total.exactPublicBody += exact.filter((r) => PUBLIC_BODY.test(r.firm)).length;
  total.exactOther += exact.filter((r) => !PUBLIC_BODY.test(r.firm)).length;
  total.nearOnly += near.length;
  total.exactDistinctFirms += exactFirms.size;
  total.nearDistinctFirms += nearFirms.size;
}
console.log(JSON.stringify({
  bodies: spend.map((s) => s.register),
  paidRows: undefined,
  total: { ...total, noFirmFieldFilled: total.plainName },
  byDeclarationKind: count(rows, (r) => r.type),
  byBody: per,
}, null, 1));
if (list) writeFileSync(join(registerFolder, 'pairs.json'), JSON.stringify(pairs, null, 1));
