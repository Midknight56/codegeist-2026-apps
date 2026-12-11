// The pull request check: the same check-a-file answer a coding assistant gets, run on the files of a pull request.
// A line past its end of support with no signature on the register fails. A line with a current signature passes.
// The register is the CSV the app copies ("Copy the register (CSV)"). Nothing here reaches Jira.
import { DEFAULT_SETTINGS, type Component, type Product } from '../../../packages/engines/support-clock/src';
import { checkAFile, type Deps } from '../server/rovo';

/** One line of CSV text into cells. A cell in quotes may hold commas, quotes (doubled) and new lines. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((c) => c !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

const EXCEPTION = /^exception (\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2}) by (.+?): ([\s\S]*)$/;

/** The components of an exported register. Only the last decision of a row counts, and only an exception is read as a signature. */
export function componentsFromRegister(csv: string): Component[] {
  const [head, ...rows] = csvRows(csv);
  if (!head || head[0] !== 'Component' || !head.includes('Decisions')) throw new Error('This is not a register copied from Support Clock. The first line should start with "Component" and hold a "Decisions" column.');
  const at = (name: string) => head.indexOf(name);
  return rows.map((r, n) => {
    const last = (r[at('Decisions')] ?? '').split(' | ').filter(Boolean).pop() ?? '';
    const m = EXCEPTION.exec(last);
    return {
      id: `r${n + 1}`, name: r[at('Component')], product: r[at('Product')], version: r[at('Version')], matters: 'normal',
      ...(m ? { decision: { kind: 'exception', decidedAt: m[1], until: m[2], approver: m[3], reason: m[4] } as Component['decision'] } : {}),
    } as Component;
  });
}

export interface Failure { file: string; where: string; answer: string }
export interface PullRequestResult { ok: boolean; read: number; past: number; signed: number; failures: Failure[]; unread: { file: string; where: string; why: string }[]; lines: string[] }

export async function checkPullRequest(o: { files: { name: string; text: string }[]; registerCsv: string; today: string; product: (slug: string) => Promise<Product | undefined> }): Promise<PullRequestResult> {
  const components = componentsFromRegister(o.registerCsv);
  const deps = {
    components: async () => components, saveComponents: async () => {}, settings: async () => DEFAULT_SETTINGS, index: async () => [],
    product: o.product, today: () => o.today, newId: () => 'x', who: async () => ({ name: 'pull request check', id: 'x', at: o.today }),
  } as unknown as Deps;
  const failures: Failure[] = [];
  const unread: PullRequestResult['unread'] = [];
  const lines: string[] = [];
  let read = 0; let past = 0; let signed = 0;
  for (const f of o.files) {
    const out = await checkAFile(deps, { file: f.name, text: f.text });
    let j: { found?: any[]; unread?: any[] };
    try { j = JSON.parse(out); } catch { lines.push(`${f.name}: ${out}`); continue; }
    for (const x of j.found ?? []) {
      read++;
      if (x.past) {
        past++;
        if (x.exceptionUntil) { signed++; lines.push(`pass  ${f.name} ${x.where}: ${x.answer}`); }
        else { failures.push({ file: f.name, where: x.where, answer: x.answer }); lines.push(`FAIL  ${f.name} ${x.where}: ${x.answer}`); }
      } else lines.push(`pass  ${f.name} ${x.where}: ${x.answer}`);
    }
    for (const u of j.unread ?? []) { unread.push({ file: f.name, where: u.where, why: u.why }); lines.push(`ask   ${f.name} ${u.where}: ${u.why}`); }
  }
  return { ok: failures.length === 0, read, past, signed, failures, unread, lines };
}
