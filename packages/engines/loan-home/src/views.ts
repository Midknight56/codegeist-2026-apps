// More than one side of an object: each view has its own pair of pictures. And a list of objects read in at once.
import { SHAPES } from './drawings';
import { editObject } from './edit';
import { addObject } from './newloan';
import type { Loan, LoanObject, Picture } from './types';

export const viewOf = (p: Picture): string => p.view ?? 'Front';

export function viewsOf(o: LoanObject): string[] {
  const all = [...new Set(o.pictures.map(viewOf))];
  return all.sort((a, b) => (a === 'Front' ? -1 : b === 'Front' ? 1 : 0));
}

/** Adds a view, such as Back or Base, with an empty picture for each end of the trip. */
export function addView(loan: Loan, number: string, name: string): Loan {
  const view = name.trim().slice(0, 30);
  const o = loan.objects.find((x) => x.number === number);
  if (!view || !o || viewsOf(o).some((v) => v.toLowerCase() === view.toLowerCase())) return loan;
  const tidy = view.charAt(0).toUpperCase() + view.slice(1);
  const n = viewsOf(o).length + 1;
  const picture = (role: Picture['role']): Picture => ({ id: `${number}-v${n}-${role[0]}`, role, view: tidy, label: `${tidy}, ${role === 'departure' ? 'before it left' : 'on return'}`, rightsAllow: true, width: 800, height: 600 });
  return { ...loan, objects: loan.objects.map((x) => (x === o ? { ...x, pictures: [...x.pictures, picture('departure'), picture('return')] } : x)) };
}

/** One line of a comma separated list, with quotes. */
function cells(line: string): string[] {
  const out: string[] = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else quoted = !quoted; }
    else if ((c === ',' || c === ';' || c === '\t') && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim());
}

/** The rows of a list. A line break inside quotes belongs to its cell: real exports have them. */
function rowsOf(text: string): string[] {
  const rows: string[] = [];
  let row = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      if (row.trim()) rows.push(row);
      row = '';
    } else row += c;
  }
  if (row.trim()) rows.push(row);
  return rows;
}

/** The names a collections system gives to the two columns every list needs, in the order they are preferred. */
const NUMBER_NAMES = ['number', 'object number', 'object no', 'object no.', 'accession number', 'accession no', 'accession no.', 'inventory number', 'catalogue number', 'id number'];
const DESCRIPTION_NAMES = ['description', 'title', 'object name', 'name', 'short description'];

export const IMPORT_COLUMNS = 'Number (or Object Number), Description (or Title, Object Name), Height, Width, Depth, Crate, Value, Currency, Display, Environment, Handling';
const MOST = 200;

/** Three letters, such as GBP. Anything else is no currency. */
export const currencyCode = (text: string): string | undefined => (/^[A-Za-z]{3}$/.test(text.trim()) ? text.trim().toUpperCase() : undefined);

/** Reads a list of objects, such as an export of a collections system. The first line names the columns. */
export function importObjects(loan: Loan, text: string): { loan: Loan; added: number; problems: string[] } {
  const lines = rowsOf(text.replace(/^\uFEFF/, ''));
  const head = cells(lines[0] ?? '').map((h) => h.toLowerCase());
  const at = (name: string) => head.indexOf(name);
  const numberAt = NUMBER_NAMES.map(at).find((i) => i >= 0) ?? -1;
  const describeAt = DESCRIPTION_NAMES.map(at).filter((i) => i >= 0);
  if (numberAt < 0 || describeAt.length === 0) return { loan, added: 0, problems: ['The first line must name the columns Number and Description'] };
  let out = loan;
  let added = 0;
  const problems: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (added >= MOST) { problems.push(`Only the first ${MOST} objects of a list are read. Add the rest as a second list`); break; }
    const row = cells(lines[i]);
    const get = (name: string) => (name === 'number' ? row[numberAt] ?? '' : at(name) < 0 ? '' : row[at(name)] ?? '');
    const description = describeAt.map((i) => row[i] ?? '').find((x) => x.trim()) ?? '';
    const shape = SHAPES.find((s) => description.toLowerCase().includes(s)) ?? 'box';
    const r = addObject(out, { number: get('number'), description, shape });
    if (!r.ok) { problems.push(`Line ${i + 1}: ${r.problem}`); continue; }
    const num = (name: string) => (get(name) ? Number(get(name)) : undefined);
    out = editObject(r.loan, get('number').trim(), { h: num('height'), w: num('width'), d: num('depth'), crate: get('crate'), display: get('display'), environment: get('environment'), handling: get('handling') });
    const value = num('value');
    const currency = currencyCode(get('currency'));
    if (value !== undefined && Number.isFinite(value)) out = { ...out, objects: out.objects.map((o) => (o.number === get('number').trim() ? { ...o, value, ...(currency ? { currency } : {}) } : o)) };
    added++;
  }
  return { loan: out, added, problems };
}

/** The two clicked points of a view. The front keeps its old place. */
export const alignOf = (o: LoanObject, view: string): LoanObject['align'] => (view === 'Front' ? o.align : o.alignViews?.[view]);

export function withAlign(o: LoanObject, view: string, value: LoanObject['align']): LoanObject {
  if (view === 'Front') return { ...o, align: value };
  const { [view]: _old, ...rest } = o.alignViews ?? {};
  return { ...o, alignViews: value ? { ...rest, [view]: value } : rest };
}
