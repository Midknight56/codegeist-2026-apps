import { looksLike, plainName, sameName } from './names';
import { isOpen } from './rules';
import type { Declaration } from './types';
import type { Rules } from './rules';

export const MAX_SUPPLIERS = 5000;
const MAX_NAME = 200;
const HEADER = /^(supplier( name)?|vendor( name)?|payee|supplier\/vendor|name)$/i;

/** One line of a table, split at commas, tabs or semicolons, with quotes honoured. */
function cells(line: string, sep: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (line[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { out.push(cell); cell = ''; } else cell += c;
  }
  out.push(cell);
  return out;
}

/** The supplier names in pasted text: one a line, or the supplier column of a table with a header. Blanks and repeats are dropped. */
export function supplierNames(text: string): { names: string[]; cut: boolean } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = [',', '\t', ';'].find((s) => lines[0]?.includes(s) && cells(lines[0], s).some((c) => HEADER.test(c.trim())));
  const column = sep ? cells(lines[0], sep).findIndex((c) => HEADER.test(c.trim())) : -1;
  const raw = sep ? lines.slice(1).map((l) => cells(l, sep)[column] ?? '') : lines;
  const seen = new Set<string>();
  const names: string[] = [];
  let cut = false;
  for (const r of raw) {
    const name = r.trim();
    if (!name || name.length > MAX_NAME || seen.has(name.toLowerCase())) continue;
    if (names.length >= MAX_SUPPLIERS) { cut = true; break; }
    seen.add(name.toLowerCase());
    names.push(name);
  }
  return { names, cut };
}

export interface SupplierHit { declarationId: string; supplier: string }
export interface SupplierListResult {
  suppliersRead: number;
  /** The declared firm is on the list by the same name. Only a person can say it is a conflict. */
  exact: SupplierHit[];
  /** A close name, so a question for the keeper and the person. It decides nothing. */
  near: SupplierHit[];
  exactFirms: number;
  exactPeople: number;
  nearFirms: number;
  nearPeople: number;
}

/**
 * Which open declarations name a firm on a list of suppliers. The same name rules as an approval: exact decides, close only asks.
 * A declaration that matches exactly is not listed again as close.
 */
export function checkSupplierList(suppliers: string[], decls: Declaration[], day: string, rules: Rules): SupplierListResult {
  const exact: SupplierHit[] = [];
  const near: SupplierHit[] = [];
  const byId = new Map(decls.map((d) => [d.id, d]));
  for (const d of decls.filter((x) => isOpen(x, day, rules))) {
    const hit = suppliers.find((s) => sameName(s, d.counterparty, d.otherNames));
    if (hit) { exact.push({ declarationId: d.id, supplier: hit }); continue; }
    const close = suppliers.find((s) => looksLike(s, d.counterparty));
    if (close) near.push({ declarationId: d.id, supplier: close });
  }
  const firms = (hits: SupplierHit[]) => new Set(hits.map((h) => plainName(byId.get(h.declarationId)!.counterparty))).size;
  const people = (hits: SupplierHit[]) => new Set(hits.map((h) => byId.get(h.declarationId)!.person)).size;
  return { suppliersRead: suppliers.length, exact, near, exactFirms: firms(exact), exactPeople: people(exact), nearFirms: firms(near), nearPeople: people(near) };
}
