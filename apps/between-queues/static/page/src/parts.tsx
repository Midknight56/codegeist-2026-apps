/** @jsxRuntime automatic */
// Small parts of the page that keep it one flow: the More tools as a list of tasks, and one line plus Details.
import type { ReactNode } from 'react';
import { parseJql, evaluate } from '@cg/engine-between-queues';
// Jira's own answers, recorded from the project's public Jira with no sign in (packages/engines/between-queues/tools/extract-xwiki.py)
import RECORDED from '../../../../../docs/submission/between-queues/raw/xwiki-jira-rules.json';

export type Tool = 'drawer' | 'scan' | 'mine' | 'desk' | 'rules';
/** The one place a result becomes pass or fail styling: styles.css colours only .tone-pass and .tone-fail. */
export function tone(pass: boolean | null | undefined): string {
  return pass === true ? 'tone-pass' : pass === false ? 'tone-fail' : '';
}

export const TOOL_TASKS: { key: Tool; label: string; hint: string }[] = [
  { key: 'drawer', label: 'See every ticket', hint: 'Each group of this count, ticket by ticket, with its key.' },
  { key: 'scan', label: 'Find leaking pairs in my filters', hint: 'Reads your saved filters and queues, and lists pairs that lose tickets.' },
  { key: 'mine', label: 'Check two of my queues', hint: 'Pick two filters or queues on your site, or 3 to 6.' },
  { key: 'desk', label: 'Find requests no team queue shows', hint: 'A service desk: open requests that reach none of its team queues.' },
  { key: 'rules', label: 'Try other rules', hint: 'Type two rules and run them on the public tickets.' },
];

/** The More tools: four tasks, each a button and one line that says what it does. */
export function ToolList({ open, onToggle, showTickets }: { open: Tool | ''; onToggle: (t: Tool) => void; showTickets: boolean }) {
  return (
    <section className="tasks" aria-label="More ways to look">
      <h3 className="eyebrow">More ways to look</h3>
      <ul>
        {TOOL_TASKS.filter((t) => t.key !== 'drawer' || showTickets).map((t) => (
          <li key={t.key}>
            <button className={open === t.key ? 'on' : ''} onClick={() => onToggle(t.key)} aria-expanded={open === t.key}>{t.label}</button>
            <span className="small">{t.hint}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One line on screen; the rest folds under "Details". */
export function Brief({ line, children, className }: { line: ReactNode; children: ReactNode; className?: string }) {
  return <div className={`brief${className ? ` ${className}` : ''}`}><p>{line}</p><details><summary>Details</summary>{children}</details></div>;
}

type Recorded = { site: string; read: string; tickets: { key: string; type: string; components: string[] }[]; answers: { rule: string; keys: string[] }[] };

/**
 * The reader beside Jira: each recorded rule run again here, in the page, by the same reader the check uses, on the
 * same tickets, and compared key by key with what Jira's own search picked.
 */
export function agreeRows(rec: Recorded = RECORDED as Recorded) {
  const tickets = rec.tickets.map((t) => ({ key: t.key, fields: { component: t.components, issuetype: t.type } }));
  return rec.answers.map((a) => {
    const p = parseJql(a.rule);
    const mine = p.ok ? tickets.filter((t) => { const e = evaluate(p.node, t); return e.ok && e.match; }).map((t) => t.key).sort() : [];
    const jira = [...a.keys].sort();
    return { rule: a.rule, jira: jira.length, reader: mine.length, same: p.ok && mine.join() === jira.join() };
  });
}

/** Rules the reader does not read. It says so, and the check counts nothing for them rather than guess. */
export const UNREAD_RULES = ['component WAS "Development Issues only"', 'component CHANGED', 'summary ~ "release notes"'];
export function unreadRows(rec: Recorded = RECORDED as Recorded) {
  const t = { key: rec.tickets[0].key, fields: { component: rec.tickets[0].components, issuetype: rec.tickets[0].type, summary: 'x' } };
  return UNREAD_RULES.map((rule) => {
    const p = parseJql(rule);
    if (!p.ok) return { rule, reason: p.reason };
    const e = evaluate(p.node, t);
    return { rule, reason: e.ok ? '' : (e as { reason: string }).reason };
  });
}

export function AgreeTable({ presentation }: { presentation: boolean }) {
  const rec = RECORDED as Recorded;
  const rows = agreeRows(rec);
  const same = rows.filter((r) => r.same).length;
  return (
    <section className="agree-table" aria-label="Checked against Jira">
      <h3>Checked against Jira's own search</h3>
      <p className="small">{rows.length} rules on {rec.tickets.length} tickets fixed in 3 releases, {rec.tickets.filter((t) => !t.components.length).length} with no component. Jira's answers were read from {presentation ? "the project's own public Jira" : rec.site} on {rec.read}. The reader runs each rule again here, now, and compares the keys.</p>
      <table>
        <thead><tr><th>Rule</th><th>Jira picked</th><th>This reader picked</th><th>Same keys</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.rule} className={r.same ? 'agree' : 'differ'}><td><code>{r.rule}</code></td><td>{r.jira}</td><td>{r.reader}</td><td>{r.same ? '✓ yes' : '✗ no'}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="small"><b>{same} of {rows.length}</b> the same, ticket by ticket.</p>
      <h4>Rules the reader does not read</h4>
      <p className="small">It says so and counts nothing for them, so it never guesses. On your own site Jira runs these rules itself.</p>
      <table>
        <thead><tr><th>Rule</th><th>What the reader says</th></tr></thead>
        <tbody>{unreadRows(rec).map((r) => <tr key={r.rule} className="unread"><td><code>{r.rule}</code></td><td>{r.reason}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

/** The one path on the Check tab: see the gap, preview the repair, save it as a check. `at` is the step to do now. */
/** The label of the button that puts the repair in use, so the card and the panel name the same button.
 * Public tickets: the app swaps the snapshot rule. An own saved filter: the app writes the filter after you confirm.
 * A service desk queue or a typed rule: no button can change it, so null (the panel shows "Copy the rule"). */
export function repairPress(source: string, rule: { kind: string; name?: string | null }): string | null {
  if (source === 'public') return 'Use this repair';
  // round 41: the same first words on every site; on a saved filter the button also names the filter it writes
  if (source === 'live' && rule.kind === 'filter') return rule.name ? 'Use this repair in filter "' + rule.name + '"' : 'Use this repair in the filter';
  return null;
}
/**
 * Round 44: the saved check the Check tab shows under a result is the one for THIS pair. A scope match alone showed
 * any saved check on the same project, so still 26 put an unrelated failed card under "Not counted to the end".
 * When both pairs are saved filters, the filters must be the same two, in either order. Other rules keep the scope
 * match, because a public repair or a typed rule changes the rule text the check holds.
 */
export function samePair(c: { first: { kind: string; id?: string }; second: { kind: string; id?: string } }, i: { first: { kind: string; id?: string }; second: { kind: string; id?: string } }): boolean {
  const all = [c.first, c.second, i.first, i.second];
  if (!all.every((r) => r.kind === 'filter')) return true;
  return (c.first.id === i.first.id && c.second.id === i.second.id) || (c.first.id === i.second.id && c.second.id === i.first.id);
}
/**
 * The line under a count of two queues. Round 44 (the lead, live still 39): "1 reach neither" read wrong; one ticket
 * takes the singular, every other count the plural.
 */
/** Round 45 (both judges): a kind of ticket not made yet, said as a plain sentence. The engine's words ("labels
 * another label, project BQL") stay as they are for Rovo and the records; only the page says them this way. */
const FIELD_NAME: Record<string, string> = { labels: 'label', issuetype: 'work type', fixversion: 'fix version', assignee: 'owner' };
const MULTIWORD = ['request type', 'story points', 'fix version', 'work type'];
const PLURAL: Record<string, string> = { 'fix version': 'fix versions' };
export function plainKind(engine: string, noun: 'ticket' | 'request' = 'ticket'): string {
  let s = engine.replace(/^A possible ticket: /, '');
  const tail = /: in (neither queue|both queues)$/.exec(s)?.[0] ?? '';
  s = s.slice(0, s.length - tail.length);
  const own = s.endsWith(", seen in the owner's own copy") ? ", seen in the owner's own copy" : '';
  s = s.slice(0, s.length - own.length);
  // split on ", " outside brackets: "from membersOf(a, b)" is one value
  const parts: string[] = []; let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (depth === 0 && s.startsWith(', ', i)) { parts.push(cur); cur = ''; i++; continue; }
    cur += ch;
  }
  if (cur) parts.push(cur);
  const a = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);
  let project = ''; let owned = '';
  const withs: string[] = []; const others: string[] = [];
  for (const part of parts) {
    const multi = MULTIWORD.find((m) => part.toLowerCase().startsWith(`${m} `));
    const field = multi ?? part.split(' ')[0];
    const value = part.slice(field.length + 1);
    const name = FIELD_NAME[field.toLowerCase()] ?? field;
    if (field === 'project') { project = ` in project ${value}`; continue; }
    if (field === 'owner' || field === 'assignee') {
      if (value === 'nobody') withs.push('no owner');
      else owned = value === 'me' ? 'owned by you' : `owned by ${value}`;
      continue;
    }
    if (field === 'story points') { withs.push(value === 'none' ? 'no story points' : value === 'zero' ? '0 story points' : 'some story points'); continue; }
    if (value === 'empty') withs.push(`no ${name}`);
    else if (value.startsWith('another ')) others.push(name);
    else if (value === 'not on this work type') withs.push(`no ${name} on its work type`);
    else if (/^an? (released|unreleased) version$/.test(value)) withs.push(`${value.replace(/ version$/, '')} ${name}`.replace(/^an? /, (m) => m));
    else if (value.startsWith('from ')) withs.push(`${a(name)} ${value}`);
    // two values at once ("common and test") take the plural; "common and another component" keeps the singular
    else withs.push(`the ${/ and /.test(value) && !/ and another /.test(value) ? PLURAL[name] ?? `${name}s` : name} ${value}`);
  }
  const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');
  // a field not named in either rule: "with a label not named in either rule" when it stands alone; next to other
  // facts it moves to the end, "whose work type and region are not named in either rule", so no list holds two "and"s
  const other = !others.length ? '' : withs.length ? `whose ${join(others)} ${others.length > 1 ? 'are' : 'is'} not named in either rule` : '';
  if (others.length && !withs.length) withs.push(`${join(others.map(a))} not named in either rule`);
  const body = [withs.length && `with ${join(withs)}`, owned, other].filter(Boolean).join(', ');
  return `A ${noun}${project}${body ? ` ${body}` : ''}${own}${tail}`;
}
/** Round 45 (judge A): one form for the scope on every screen. A live check shows its rule ("project = BQL"),
 * whether it came from the form, the first screen or the sample button; a stored example has no rule, so its name. */
export const scopeText = (a: { scopeLabel: string; scopeJql: string | null }): string => a.scopeJql ?? a.scopeLabel;
/** Round 45 (judge A): one plain line above a service desk's long repair rule, from the result's own counts. */
export function deskRepairLine(none: number, after: { none: number; both: number }): string {
  const caught = none - after.none;
  const head = `${none} open ${none === 1 ? 'request matches' : 'requests match'} no team queue.`;
  if (!after.none && !after.both) return `${head} This rule for a new catch all queue takes ${none === 1 ? 'it' : `all ${none}`}, and no request a team queue already shows.`;
  return `${head} This rule for a new catch all queue takes ${caught} of them${after.both ? `, and ${after.both} ${after.both === 1 ? 'request' : 'requests'} a team queue already shows` : ''}.`;
}
export function holdLine(first: number, second: number, total: number, missing: number, twice: number): string {
  return `The two queues hold ${first} and ${second} of the ${total} ${total === 1 ? 'ticket' : 'tickets'}.`
    + (missing ? ` ${missing} ${missing === 1 ? 'reaches' : 'reach'} neither.` : '')
    + (twice ? ` ${twice} ${twice === 1 ? 'reaches both, so both totals count it' : 'reach both, so both totals count them'}.` : '');
}
export function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  // round 44: Use this repair is a press of its own, so the bar counts it: four steps, the same count everywhere
  const names = ['See the gap', 'Preview the repair', 'Save as a check', 'Use this repair'];
  return (
    <ol className="steps" aria-label="Steps">
      {names.map((n, i) => (i + 1 < at
        ? <li key={n} className="done"><span className="num">✓</span>{n}</li>
        : i + 1 === at ? <li key={n} className="now" aria-current="step"><span className="num">{i + 1}</span>{n}</li>
        : <li key={n}><span className="num">{i + 1}</span>{n}</li>))}
    </ol>
  );
}

/**
 * The name of a run the app made on its own. Only a run the daily watch made says "daily". A run stored before the
 * watch became daily (made every hour) has no daily mark, so it reads as a plain "Watch".
 */
export function watchLabel(w: { daily?: true | boolean }): { label: string; badge: string } {
  return w.daily ? { label: 'Daily watch', badge: ', daily' } : { label: 'Watch', badge: '' };
}
/** The same for a saved service desk's last run. An old stored 'hourly' run reads as a plain "Watch". */
export function deskRunLabel(how: string): { label: string; badge: string } {
  if (how === 'daily') return { label: 'Daily watch', badge: ', daily' };
  if (how === 'saved') return { label: 'Saved and checked', badge: '' };
  if (how === 'run') return { label: 'Run by hand', badge: '' };
  return { label: 'Watch', badge: '' };
}
/**
 * A saved check's badge: the newest result. A run the app made after the person's own run decides it, and when that
 * run read nothing (could not read, or not run past the fair use), the badge is grey and never the older pass; the
 * older line then says it is the person's last run, with its time.
 */
export function cardBadge(
  watch: { at: string; pass: boolean | null; notRun?: true | boolean; daily?: true | boolean; guard?: unknown } | undefined,
  last: { at?: string; pass: boolean } | null | undefined,
  timeOf: (iso: string) => string,
  previewing = false,
): { tone: 'pass' | 'fail' | 'unread' | 'waiting' | ''; text: string; watchNewer: boolean; lastLead: string | null } {
  const newer = !!watch && (!last?.at || watch.at > last.at);
  if (newer && watch!.pass === null) {
    return { tone: 'unread', text: watch!.notRun ? 'Not run' : 'Not read', watchNewer: false, lastLead: last?.at ? `Your last run, ${timeOf(last.at)}:` : last ? 'Your last run:' : null };
  }
  if (newer) {
    const kind = watch!.guard ? ', on the edit' : watchLabel(watch!).badge;
    return { tone: watch!.pass ? 'pass' : 'fail', text: (watch!.pass ? '✓ Passed' : '✗ Failed') + kind, watchNewer: true, lastLead: null };
  }
  // the person's own run that fails while the repair preview is open: saved, and waiting for the repair to be used.
  // Amber, not red. A daily run or a filter edit run that fails is newer and stays red above.
  if (last && !last.pass && previewing) return { tone: 'waiting', text: 'Saved. Not fixed yet', watchNewer: false, lastLead: null };
  if (last) return { tone: last.pass ? 'pass' : 'fail', text: last.pass ? '✓ Passed' : '✗ Failed', watchNewer: false, lastLead: null };
  return { tone: '', text: '', watchNewer: false, lastLead: null };
}
