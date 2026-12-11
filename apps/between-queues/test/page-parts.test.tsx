/** @jsxRuntime automatic */
// The page reads as one flow: the More tools are a labelled list of 4 tasks, and a long explanation is one line with
// its detail folded under "Details".
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToolList, TOOL_TASKS, Brief, AgreeTable, unreadRows, repairPress } from '../static/page/src/parts';

const app = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/App.tsx'), 'utf8');

describe('the More tools', () => {
  it('are a labelled list of 5 tasks, each a button with one line saying what it does', () => {
    const html = renderToStaticMarkup(<ToolList open="" onToggle={() => {}} showTickets />);
    expect(html).toMatch(/<h3[^>]*>More ways to look<\/h3>/);
    expect(html.match(/<li/g)?.length).toBe(5);
    expect(TOOL_TASKS.map((t) => t.label)).toEqual(['See every ticket', 'Find leaking pairs in my filters', 'Check two of my queues', 'Find requests no team queue shows', 'Try other rules']);
    for (const t of TOOL_TASKS) {
      expect(html).toContain(`>${t.label}</button>`);
      expect(html).toContain(t.hint);
      expect(t.hint.split(' ').length).toBeLessThanOrEqual(14);
    }
  });
  it('the page uses the list, not a row of buttons', () => {
    expect(app).toMatch(/<ToolList /);
    expect(app).not.toMatch(/className="tools" role="group"/);
  });
});

describe('long explanations are one line plus Details', () => {
  it('Brief shows one line and folds the rest', () => {
    const html = renderToStaticMarkup(<Brief line="One line.">The long part.</Brief>);
    expect(html).toMatch(/<p>One line\.<\/p><details><summary>Details<\/summary>The long part\.<\/details>/);
  });
  it('the saved checks intro, the card and the repair preview carry no paragraph longer than one line', () => {
    // each of these long texts now sits inside a Brief's folded part
    const at = app.indexOf('That run works as the app, because nobody is signed in then');
    expect(app.lastIndexOf('<Brief', at) > app.lastIndexOf('</Brief>', at)).toBe(true);
    // the repair preview's long parts sit in its one "More about this repair" fold
    for (const long of ['never match a ticket whose field is empty', 'so you see the repair pass, and the old rule fail on the same tickets']) {
      const i = app.indexOf(long);
      expect(i, long).toBeGreaterThan(0);
      const open = app.lastIndexOf('<details className="more-repair">', i), close = app.lastIndexOf('</details>', i);
      expect(open > 0 && open > app.lastIndexOf('function RepairPanel', i) && (close < open || app.slice(open, i).split('<details').length - 1 > app.slice(open, i).split('</details>').length - 1), `${long}: inside More about this repair`).toBe(true);
    }
    expect(app).not.toContain('Its rules are read from Jira on every run. Write the repair from the preview');
  });
});

describe("the reader is checked against Jira's own search, on screen", () => {
  it('shows 10 rules on 166 real tickets, Jira\'s count beside the reader\'s, every one the same', () => {
    const html = renderToStaticMarkup(<AgreeTable presentation={false} />);
    expect(html).toContain('166 tickets');
    expect(html.match(/<tr class="agree"/g)?.length).toBe(10);
    expect(html).not.toContain('class="differ"');
    expect(html).toContain('jira.xwiki.org');
    for (const n of ['37', '125', '129', '4', '162']) expect(html).toContain(`<td>${n}</td><td>${n}</td>`);
  });
  it('names no outside site in Presentation view', () => {
    expect(renderToStaticMarkup(<AgreeTable presentation />)).not.toMatch(/xwiki/i);
  });
  it('the Help tab shows it', () => {
    expect(app).toMatch(/<AgreeTable presentation=\{presentation\} \/>/);
  });
});

describe('one guided path on Check, everything else on Explore', () => {
  // round 44: 4 steps, Use this repair the last
  it('Steps shows the 4 steps in order and marks the one to do now', async () => {
    const { Steps } = await import('../static/page/src/parts');
    const html = renderToStaticMarkup(<Steps at={2} />);
    expect(html.match(/<li/g)?.length).toBe(4);
    expect(html).toMatch(/See the gap[\s\S]*Preview the repair[\s\S]*Save as a check[\s\S]*Use this repair/);
    expect(html).toMatch(/<li class="now" aria-current="step">[^]*?Preview the repair/);
    expect(html).toMatch(/<li class="done">[^]*?See the gap/);
  });
  it('the top shows only Check, Saved checks and Settings; Help is a small link; the tools and traps sit behind one Try an example', () => {
    expect(app).toMatch(/<Steps at=/);
    expect(app).not.toMatch(/more-toggle/);
    expect(app).toMatch(/\(\['check', 'saved', 'settings'\] as const\)\.map/);
    expect(app).toMatch(/className="link help-link"[\s\S]{0,200}?>Help<\/button>/);
    const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
    expect(check.match(/>Try an example<\/button>/g)?.length).toBe(1);
    expect(app).not.toMatch(/More ways to look are on/);
    expect(app).toMatch(/<h2>Examples and other checks<\/h2>/);
    expect(app).toMatch(/onClick=\{\(\) => setTab\('check'\)\}>Back to Check<\/button>/);
    const explore = app.slice(app.indexOf("{tab === 'explore' && ("));
    expect(app.indexOf("{tab === 'explore' && (")).toBeGreaterThan(0);
    expect(explore.slice(0, 2500)).toMatch(/<ToolList[\s\S]*<Traps/);
  });
});

describe('the first screen says why the ticket keys differ', () => {
  it('one short line: the release covers 3 projects, so keys start with XCOMMONS, XRENDERING or XWIKI', () => {
    const at = app.indexOf('These are the {answer.total} tickets fixed in the release.');
    expect(at).toBeGreaterThan(0);
    const line = app.slice(at, app.indexOf('\n', at));
    expect(line).toMatch(/covers 3 projects, so keys start with XCOMMONS, XRENDERING or XWIKI/);
    expect(line.replace(/<[^>]+>/g, '').length).toBeLessThan(360);
  });
});

describe("first open leads with the person's own site", () => {
  it('says what it read even when nothing leaks, and when the site has no saved filters yet', () => {
    // round 39: the first open moved to start.ts, so the page can count the snapshot itself past the fair use cap
    const body = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/start.ts'), 'utf8');
    expect(body).toMatch(/Opened on your own saved filters/);
    expect(body).toMatch(/Read \$\{o\.read\} saved filters and queues on this site: none of the pairs loses a ticket\./);
    expect(body).toMatch(/This site has no saved filters or queues to check yet\./);
    expect(body).toMatch(/real team's leak/);
  });
});

describe('the service desk task', () => {
  it('opens its own panel, which asks the server for the coverage and shows the line, each team queue and the requests in none', () => {
    expect(app).toMatch(/\{desk && <DeskCoverage /);
    const at = app.indexOf('function DeskCoverage(');
    expect(at).toBeGreaterThan(0);
    const body = app.slice(at, at + 9000);
    expect(body).toMatch(/call<\{ coverage: Coverage \}>\('deskCoverage'/);
    expect(body).toMatch(/c\.line/);
    expect(body).toMatch(/c\.queues\.map/);
    expect(body).toMatch(/c\.none/);
    expect(body).toMatch(/c\.skipped/);
  });
});

describe('Remove the sample', () => {
  it('closes only when the sample is really gone, and its line stays on screen after it closes', () => {
    expect(app).toMatch(/if \(r\.ok && r\.gone\) onGone\(r\.line\)/);
    expect(app).toMatch(/sampleGoneLine && <p role="status"/);
  });
});

describe('Let go of the sample', () => {
  it('appears only after Jira refused a delete, and asks the server to release the sample', () => {
    const at = app.indexOf('function SampleAdmin(');
    const body = app.slice(at, at + 3000);
    expect(body).toMatch(/canRelease && <button[^>]*onClick=\{[^}]*call<\{ line: string \}>\('releaseSample'\)/);
    expect(body).toMatch(/Let go of the sample, keep its tickets/);
  });
});

describe('round 23: the Check page', () => {
  const panel = () => { const a = app.indexOf('function RepairPanel('); return app.slice(a, app.indexOf('\nfunction ', a + 30)); };
  const result = () => { const a = app.indexOf('function Result('); return app.slice(a, app.indexOf('\nconst CHIP_CAP', a)); };
  it('puts Preview the repair inside the gap, right under the missing keys, and nowhere else on Check', () => {
    expect(result()).toMatch(/className=\{`between \$\{tone\(!answer\.missing\.length\)\}`\}>[\s\S]*?\{action\}[\s\S]*?<\/div>/);
    expect(app).toMatch(/<Result [^>]*action=\{[^}]*previewRepair\(\)/);
    const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
    expect(check).not.toMatch(/<div className="next">/);
  });
  it('folds each queue box to its count and rule, with Show tickets', () => {
    expect(result().match(/<details className="show-tickets"><summary>Show tickets<\/summary><Chips/g)?.length).toBe(2);
  });
  it('says what a queue, a rule and "neither queue" mean on first use', () => {
    expect(app).toContain('A queue is a list a team works from, such as a saved filter. Its rule is the search behind it. A ticket in neither queue is on no list, so nobody sees it.');
  });
  it('gathers the repair panel\'s extras in one More fold: no Details links, tickets not made yet inside it', () => {
    expect(panel()).not.toMatch(/<Brief/);
    expect(panel().match(/<details className="more-repair"><summary>More about this repair<\/summary>/g)?.length).toBe(1);
    expect(panel()).toMatch(/more-repair[\s\S]*<PossibleTable possible=\{f\.possible\} flat \/>/);
  });
  it('offers Run on my site when the first screen falls back to the public release', () => {
    expect(app).toContain("{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}");
  });
});

describe('Help: the reader fails safe', () => {
  it('marks WAS, CHANGED and text search unevaluated, counts nothing for them, and shows the rows under the Jira table', () => {
    const rows = unreadRows();
    expect(rows.map((r) => r.rule)).toEqual(['component WAS "Development Issues only"', 'component CHANGED', 'summary ~ "release notes"']);
    for (const r of rows) expect(r.reason).toMatch(/could not read this rule/);
    const html = renderToStaticMarkup(<AgreeTable presentation={false} />);
    expect(html).toContain('Rules the reader does not read');
    expect(html.match(/class="unread"/g)?.length).toBe(3);
  });
});

describe('round 24: the saved check card leads with its verdict and the rule change', () => {
  const card = () => { const a = app.indexOf('function CheckCard('); return app.slice(a, app.indexOf('\nfunction ', a + 30)); };
  it('shows the verdict line, then the rule diff, then the buttons; rules, scope and ticket tables are folded', () => {
    const c = card();
    const verdict = c.indexOf('<Verdict '), diff = c.indexOf('<RuleChange '), own = c.indexOf('<RuleChange change={own}'), actions = c.indexOf('<div className="actions">'), fold = c.indexOf('<details className="card-more">');
    for (const [n, i] of Object.entries({ verdict, diff, own, actions, fold })) expect(i, n).toBeGreaterThan(0);
    expect(verdict).toBeLessThan(diff);
    expect(own).toBeLessThan(actions);
    expect(actions).toBeLessThan(fold);
    const folded = c.slice(fold);
    expect(folded).toMatch(/<RunResult /);
    expect(folded).toMatch(/First: <code>/);
    expect(folded).toMatch(/remembered tickets/);
  });
  it("says one verdict: the daily or edit run when it is newer, the person's own run folded with its note", () => {
    const c = card();
    expect(c).toMatch(/\{!watchNewer && last && <Verdict /);
    const fold = c.slice(c.indexOf('<details className="card-more">'));
    expect(fold).toMatch(/watchNewer && <><p className="small">\{ownRunNote\(/);
    expect(c.slice(0, c.indexOf('<details className="card-more">'))).not.toMatch(/ownRunNote/);
  });
  it('names the failing keys in the verdict line itself, so folding the table hides no key', () => {
    expect(app).toMatch(/function Verdict\([\s\S]*?remembered tickets are in the wrong place: \{run\.failing\.map\(\(f\) => f\.key\)\.join\(', '\)\}/);
  });
  it('round 38: never says "again" on a run, and says why it fails while the repair is only previewed', () => {
    const v = app.slice(app.indexOf('function Verdict('), app.indexOf('function RunResult('));
    expect(v).not.toMatch(/again/);
    // round 41: under the preview it says saved, not fixed yet (amber), never a red failure
    expect(v).toContain('Saved. Not fixed yet');
    expect(app).toMatch(/!watchNewer && last && <Verdict run=\{last\} total=\{c\.cases\.length\} previewing=\{previewing\} lead=\{badge\.lastLead\} \/>/);
  });
  it('round 38: the scope line never says the person chose rules they did not choose', () => {
    expect(app).not.toContain('the ones you chose');
    expect(app).toContain('The same release notes filter, with the repair in use, and its plain opposite.');
  });
});

describe('round 24: Help calls the bundled view a saved snapshot', () => {
  it('says saved snapshot, not real release, in the app and in help.md', () => {
    const help = fs.readFileSync(path.join(__dirname, '../../../docs/submission/between-queues/help.md'), 'utf8');
    expect(help).not.toMatch(/opens on a real release/);
    expect(help).toMatch(/saved snapshot/);
    expect(app).toMatch(/saved snapshot of a real release/);
  });
});

describe('round 25: the first screen and the failed card', () => {
  const card = () => { const a = app.indexOf('function CheckCard('); return app.slice(a, app.indexOf('\nfunction ', a + 30)); };
  it('marks no step done before the person presses anything: step 1 is the step now until the repair is previewed', () => {
    expect(app).toMatch(/<Steps at=\{repair \? \(current \? 4 : 2\) : 1\} \/>/);
    // a saved check that still fails does not tick every step while the gap is on screen
    expect(app).not.toMatch(/<Steps at=\{current \? 4/);
  });
  it('a failed card says what to do next: Preview the repair opens the check on Check with the repair tested', () => {
    const c = card();
    expect(c).toMatch(/passNow === false && onOpen && <button className=\{lead \? 'primary' : ''\} disabled=\{!!busy\} onClick=\{\(\) => onOpen\(c\)\}>Preview the repair<\/button>/);
    expect(app).toMatch(/<SavedChecks [^>]*onOpen=\{openCheck\}/);
    expect(app).toMatch(/const openCheck = async \(c: Saved\) => \{[\s\S]{0,300}await run\(next\);[\s\S]{0,120}await previewRepair\(undefined, next\)/);
  });
  it('a card whose daily or edit run failed never also says Not run yet', () => {
    expect(card()).toMatch(/!last && !c\.watch && <p className="small">Not run yet/);
  });
  it('offers Make a sample and check it live once on the first screen: below the result, not again on the fallback line', () => {
    expect(app).toContain("<button className=\"link\" onClick={runMine}>{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}</button>");
    // the film: in Presentation view the same link reads "Add tickets to a project and check it live" (film-presses.test.ts)
    expect(app.match(/'Make a sample and check it live'/g)?.length).toBe(1);
    expect(app).toMatch(/const makeSample = \(\) => \{ setScan\(false\); setMine\(true\); setTab\('explore'\); \};/);
  });
  it('says so when the monthly fair use is reached, and what still works', () => {
    expect(app).toMatch(/fairUse && !fairUse\.ok && <p className="note" role="status">This site used its monthly fair use\. Live counts resume on the 1st of next month\. The saved snapshot still works: this page counts it itself, with no server run\.<\/p>/);
  });
});

describe('round 27: one plain line, and your own site in plain view', () => {
  it('says what the app is for in one plain line under the name', () => {
    expect(app).toMatch(/<p className="sub">Find the tickets that fall between two team queues, and fix the rule that drops them\.<\/p>/);
  });
  it('shows the own site tasks on Check (round 37: the sample moved under Try an example)', () => {
    const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
    expect(check).toMatch(/className="own-site/);
    expect(check).toContain("{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}</button>");
    expect(check).toContain('>Find requests no team queue shows</button>');
    expect(app).toMatch(/const openDesk = \(\) => \{ setScan\(false\); setMine\(false\); setDesk\(true\); setTab\('explore'\); \};/);
  });
  it('keeps one main action: the own site tasks are plain buttons, not primary', () => {
    const own = app.slice(app.indexOf('className="own-site'), app.indexOf('</section>', app.indexOf('className="own-site')));
    expect(own).not.toMatch(/primary/);
  });
});

describe('round 27: one press shows the repair', () => {
  it('puts the repair preview above a saved check card for the same pair, so Preview the repair shows it on the first screen', () => {
    const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
    expect(check.indexOf('<RepairPanel')).toBeGreaterThan(0);
    expect(check.indexOf('<RepairPanel')).toBeLessThan(check.indexOf('<CheckCard c={current}'));
  });
});

describe('round 28: one main button after the preview', () => {
  const panel = app.slice(app.indexOf('function RepairPanel'), app.indexOf('function', app.indexOf('function RepairPanel') + 20));
  it('shows Save as a check as the only button before saving; the other actions sit under More about this repair', () => {
    const more = panel.slice(panel.indexOf('<details className="more-repair">'));
    // the use button prints {press} (repairPress) since round 39
    for (const name of ['{press}', 'Copy the rule']) {
      expect(more).toContain(name);
      expect(panel.slice(0, panel.indexOf('<details className="more-repair">'))).not.toMatch(new RegExp(`!saved[^\\n]*${name}`));
    }
    expect(panel).toMatch(/\{saved && <div className="actions">/);
  });
  it('hides the own site tasks and Try an example while a repair is open', () => {
    expect(app).toMatch(/\{!repair && <section className="own-site/);
  });
});

describe('round 28: a pair that passes says so before its safer rule', () => {
  it('labels the rule of a clean pair as a rule for later, not a repair', () => {
    expect(app).toMatch(/a && !bad \? <>Nothing missing today\. A rule that also takes an empty value: <\/> : <>Repair for /);
  });
});

describe('round 28: the saved card steps back while the repair panel is open', () => {
  it('passes quiet to the card on Check while a repair is open; a quiet card has no main button and no second Use the repair', () => {
    expect(app).toMatch(/<CheckCard c=\{current\} centre previewing=\{repair \? \{ press: [^}]*\} : undefined\} quiet=\{!!repair \|\| answer\.state === 'faulty'\}/);
    // round 42: Run again is never filled (one-filled-button.test.ts)
    expect(app).toMatch(/<button disabled=\{!!busy\} onClick=\{\(\) => runNow\(\)\}>Run again<\/button>/);
    expect(app).toMatch(/\{!quiet && [^\n]*\n\s*<button disabled=\{!!busy\} onClick=\{async \(\) => \{\n\s*const r = await call<\{ fix: Fix \}>\('repair'/);
  });
});

describe('round 29: one filled button on Check, and a next step on every error', () => {
  const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
  const own = app.slice(app.indexOf('className="own-site'), app.indexOf('</section>', app.indexOf('className="own-site')));
  it('folds the own site tasks and Try an example into one quiet row of links', () => {
    expect(own).toContain('>Try an example</button>');
    const buttons = own.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBe(3);
    for (const b of buttons) expect(b).toMatch(/className="link"/);
    expect(check).not.toMatch(/try-example/);
  });
  it('gives a not counted result one button: Try again, or Pick two other queues when a filter is gone (round 37: a read again cannot bring a gone filter back)', () => {
    const result = app.slice(app.indexOf('function Result('), app.indexOf('const clean = answer.state'));
    expect(result).toContain('const gone = / is gone/.test(answer.line);');
    expect(result).toContain('{gone && onRepick ? <button className="primary" onClick={onRepick}>Pick two other queues</button> : <button className="primary" onClick={onRetry}>Try again</button>}');
    expect(result.match(/<button /g)?.length).toBe(2);
    expect(check).toMatch(/onRetry=\{\(\) => void run\(input\)\}/);
  });
  it('keeps the saved card quiet under a gap, so Preview the repair is the one filled button (seen live on the development site)', () => {
    expect(check).toContain("quiet={!!repair || answer.state === 'faulty'}");
  });
  it('uses one name for the repair button: Use this repair', () => {
    expect(app).not.toContain('>Use the repair<');
  });
});

describe('round 30: a pair that is clean today still shows the tickets not made yet that would fall between', () => {
  const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
  const result = app.slice(app.indexOf('function Result('), app.indexOf('/** A queue\'s own tickets'));
  it('asks where tickets not made yet would land whenever the result is clean', () => {
    expect(app).toMatch(/if \(answer\?\.state !== 'clean'\) return;[\s\S]{0,200}call<\{ possible: Possible \}>\('possible', \{ first: answer\.rules\.first, second: answer\.rules\.second, scope: answer\.scopeJql \}\)/);
  });
  it('says a count of today says 0, lists each kind that would fall between, and offers Preview the repair as the one filled button', () => {
    expect(result).toContain('A count of today\'s tickets says 0. A ticket not made yet can still fall between them:');
    expect(result).toMatch(/r\.group === 'neither' \|\| r\.group === 'both'/);
    expect(check).toMatch(/ahead=\{ahead\}/);
    expect(check).toMatch(/!repair && \(answer\.state === 'faulty' \|\| leaksAhead\)/);
  });
});

describe('round 30: the first line says why another team\'s tickets show', () => {
  it('puts the opened line (for example, this site has nothing to check yet) above the scope row', () => {
    const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
    expect(check.indexOf('{opened && <p className="opened"')).toBeGreaterThan(0);
    expect(check.indexOf('{opened && <p className="opened"')).toBeLessThan(check.indexOf('<ScopeBar'));
  });
});

describe('round 32: one filled button on the first screen, the rest in one quiet More row', () => {
  const check = app.slice(app.indexOf("{tab === 'check' && ("), app.indexOf("{tab === 'explore' && ("));
  const own = app.slice(app.indexOf('className="own-site'), app.indexOf('</section>', app.indexOf('className="own-site')));
  const bar = app.slice(app.indexOf('function ScopeBar'), app.indexOf('function PublicPick'));
  it('keeps the public tickets list and Back to the public tickets out of the scope row', () => {
    expect(bar).not.toContain('<select');
    expect(bar).not.toContain('Back to the public tickets');
    expect(own).not.toContain('<PublicPick');
    expect(app.slice(app.indexOf("{tab === 'explore' && ("))).toContain('>Back to the public tickets</button>');
  });
  it('puts Run on my site in the More row, not in the first line', () => {
    const line = check.slice(check.indexOf('{opened && <p className="opened"'), check.indexOf('\n', check.indexOf('{opened && <p className="opened"')));
    expect(line).not.toContain('<button');
    expect(own).toContain("{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}");
  });
  it('labels the row More, once', () => {
    expect(own.match(/>More:</g)?.length).toBe(1);
    expect(own).not.toContain('On your own site:');
  });
  it('names what the repair is for on a pair with 0 missing today', () => {
    expect(check).toContain("answer.state === 'clean' ? 'Preview the repair for new tickets' : 'Preview the repair'");
  });
});

describe('round 32: a service desk gets the repair, tickets not made yet, and the daily guard', () => {
  const desk = app.slice(app.indexOf('function DeskCoverage'));
  it('shows the new queue, its test on the same requests, and the kinds of request no team queue takes', () => {
    expect(desk).toContain('c.repair?.ok');
    expect(desk).toContain('<pre className="rule big">{c.repair.queue}</pre>');
    expect(desk).toContain('{c.repair.line}');
    expect(desk).toContain('Requests not made yet that no team queue takes:');
  });
  it('saves the desk as a check with one filled button, and lists saved desks on Saved checks', () => {
    expect(desk).toMatch(/<button className="primary"[^>]*onClick=\{save\}>Save as a check<\/button>/);
    expect(app).toMatch(/<DeskCard key=\{d\.id\}/);
    expect(app).toContain("call<{ desk: DeskRec; coverage: Coverage }>('runDesk'");
    expect(app).toContain("call<{ desks: DeskRec[] }>('deleteDesk'");
  });
});

describe('round 35: a passed or repaired state looks like a pass, from one style source', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/styles.css'), 'utf8');
  const rule = (sel: string) => { const i = css.indexOf(`\n${sel} {`); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
  const desk = app.slice(app.indexOf('function DeskCoverage'));
  const card = app.slice(app.indexOf('function CheckCard'), app.indexOf('function DeskCard'));
  const deskCard = app.slice(app.indexOf('function DeskCard'), app.indexOf('function RuleChange'));
  it('tone() is the one place that turns a result into pass or fail styling', async () => {
    const { tone } = await import('../static/page/src/parts');
    expect([tone(true), tone(false), tone(null), tone(undefined)]).toEqual(['tone-pass', 'tone-fail', '', '']);
    expect(rule('.tone-pass')).toContain('var(--good)');
    expect(rule('.tone-fail')).toContain('var(--bad)');
  });
  it('no box takes the global red text class: the desk result and its repair use tone()', () => {
    expect(desk).not.toMatch(/desk-result \$\{[^}]*'bad'/);
    expect(desk).toMatch(/desk-repair \$\{tone\(/);
  });
  it('the empty gap box is not drawn as a failure', () => {
    expect(app).toMatch(/className=\{`between \$\{tone\(!answer\.missing\.length\)\}`\}/);
    expect(rule('.between')).not.toContain('var(--bad)');
  });
  it('What changed takes the card tone: green on a passed card, red on a failed one', () => {
    expect(app).toMatch(/function RuleChange\(\{ change, title, tone: t \}/);
    expect(rule('.change')).not.toContain('var(--bad)');
    expect(card).toContain('tone={tone(passNow)}');
    expect(deskCard).toContain('tone={tone(!bad)}');
  });
  it('a passed card has no filled button, and Put the old rule back is a link', () => {
    expect(card).toMatch(/<button disabled=\{!!busy\} onClick=\{\(\) => runNow\(\)\}>Run again<\/button>/);
    expect(card).toMatch(/<button className="link"[^>]*>Put the old rule back<\/button>|className="link" disabled=\{!!busy\} onClick=\{async \(\) => \{ const r = await call<\{ check: Saved \}>\('setCheckRules', \{ id: c\.id, restore: true \}\)/);
  });
});

describe('round 35: a typed rule may carry its queue name, so a replayed real pair is labelled like the Check screen', () => {
  it('names the lanes and the repair table from the name when one is given', () => {
    expect(app).toContain("type RuleSource = { kind: 'typed'; jql: string; name?: string }");
    expect(app).toContain('const nameOf = (r: RuleSource, d: string) => (r.name ? r.name : d);');
  });
  it('the Red Hat replay names both lists', () => {
    const mock = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/mock.ts'), 'utf8');
    expect(mock).toContain("first: { kind: 'typed', jql: RH.first, name: 'Our opposite: documentation and testing' }");
    expect(mock).toContain("second: { kind: 'typed', jql: RH.second, name: 'Red Hat: 7.14.0 Fixed Issues' }");
  });
});

describe('round 35: a passing block inside a failing box keeps its own colour', () => {
  it('the tone line takes the colour of its own block, not of an outer one', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'static/page/src/styles.css'), 'utf8');
    expect(css).toContain('.tone-pass > .tone-line {');
    expect(css).toContain('.tone-fail > .tone-line {');
    expect(css).not.toMatch(/\.tone-(pass|fail) \.tone-line/);
  });
});

describe('round 36: the live desk card reads like a filter card', () => {
  const desk = app.slice(app.indexOf('function DeskCoverage'));
  const deskCard = app.slice(app.indexOf('function DeskCard'), app.indexOf('function RuleChange'));
  it('shows the queue text to paste, with no project clause', () => {
    expect(desk).toContain('<pre className="rule big">{c.repair.queue}</pre>');
  });
  it('says the time and what ran it on every run, and when it last passed', () => {
    expect(deskCard).toContain('<b>{deskRunLabel(l.how).label}, {timeOf(l.at)}: </b>');
    expect(deskCard).toContain('since it passed, ${timeOf(l.since)}');
  });
  it('reads the saved checks again each time the tab opens, so a daily run since the page opened shows', () => {
    expect(app).toContain("onClick={() => { setTab(t); if (t === 'saved') void loadState(); }}");
  });
  it('the Saved checks line says a service desk queue edit waits for the daily run', () => {
    expect(app).toContain('line="Yours only. They run once a day, in turn, and each runs at once when a saved filter it reads is edited. A service desk queue edit is caught on the daily run or when you press Run again."');
  });
});

describe('round 36: the desk What changed title reads the run\'s own baseline time', () => {
  it('uses l.since, so a passing run does not name its own time', () => {
    const deskCard = app.slice(app.indexOf('function DeskCard'), app.indexOf('function RuleChange'));
    expect(deskCard).toContain('since it passed, ${timeOf(l.since)}');
    expect(deskCard).not.toContain('timeOf(d.passedAt)');
  });
});

describe('round 37: no screen says "unevaluated"; it says the app could not read this rule', () => {
  const src = (p: string) => fs.readFileSync(path.resolve(__dirname, p), 'utf8');
  const shown = (s: string) => (s.match(/(['"`])(?:(?!\1).)*\1/g) ?? []).filter((q) => /unevaluated/i.test(q) && !/^['"`]unevaluated['"`]$/.test(q));
  it('the engine messages and the page text never show the word', () => {
    for (const p of ['../../../packages/engines/between-queues/src/jql.ts', '../../../packages/engines/between-queues/src/possible.ts', '../../../packages/engines/between-queues/src/split.ts']) expect(shown(src(p))).toEqual([]);
    expect(app).not.toMatch(/marked unevaluated/);
  });
});

describe('round 37: the More row under a result holds at most 3 links; the rest sit under Try an example', () => {
  const row = app.slice(app.indexOf('aria-label="More"'), app.indexOf('</section>}', app.indexOf('aria-label="More"')));
  const explore = app.slice(app.indexOf("{tab === 'explore' && ("), app.indexOf("{tab === 'saved' &&"));
  it('the row has 3 links: your own site, a service desk, and Try an example', () => {
    expect(row.match(/<button className="link"/g)?.length).toBe(3);
    expect(row).toContain("{fallback ? 'Run on my site' : 'Find leaking pairs in my filters'}");
    expect(row).toContain('Find requests no team queue shows');
    expect(row).toContain('Try an example');
    expect(row).not.toContain('PublicPick');
  });
  it('the sample, the other public tickets and the way back to them open under Try an example', () => {
    expect(explore).toContain('Make a sample and check it live');
    expect(explore).toContain('<PublicPick');
    expect(explore).toContain('Back to the public tickets');
  });
});

describe('round 39: the card names the button that is on the screen', () => {
  it('repairPress gives the button label for each kind of scope', () => {
    expect(repairPress('public', { kind: 'typed' })).toBe('Use this repair');
    // round 41: the filled button starts with the same words on every site; on a saved filter it also names the filter
    expect(repairPress('live', { kind: 'filter', name: 'BQ every other component' })).toBe('Use this repair in filter "BQ every other component"');
    expect(repairPress('live', { kind: 'filter' })).toBe('Use this repair in the filter');
    expect(repairPress('live', { kind: 'queue', name: 'Everything else' })).toBeNull();
    expect(repairPress('live', { kind: 'typed' })).toBeNull();
  });
  it('the verdict takes the label from repairPress, never a fixed "Press Use this repair"', () => {
    const v = app.slice(app.indexOf('function Verdict('), app.indexOf('function RunResult('));
    expect(v).not.toContain('Press Use this repair');
    expect(v).toMatch(/press \$\{previewing\.press\}\./);
    expect(app).toMatch(/<CheckCard c=\{current\} centre previewing=\{repair \? \{ press: repairPress\(input\.scope\.source, \(repair\.fix\.changed \?\? 'second'\) === 'first' \? input\.first : input\.second\) \} : undefined\}/);
  });
  it('the repair panel buttons print the same label', () => {
    const panel = app.slice(app.indexOf('function RepairPanel('), app.indexOf('function RepairPanel(') + 9000);
    expect(panel).toContain('const press = repairPress(input.scope.source, source);');
    expect(panel).not.toMatch(/>Use this repair</);
    expect(panel).not.toMatch(/Write it into \{filter\.name/);
    expect((panel.match(/>\{press\}<\/button>/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe('round 39: the Help screen names every function the reader accepts', () => {
  const help = app.slice(app.indexOf('<h3>Observed tickets and possible tickets</h3>'), app.indexOf('<h3>Limits</h3>'));
  it('names currentUser(), the two version functions, and set functions such as iqlFunction()', () => {
    for (const f of ['currentUser()', 'releasedVersions()', 'unreleasedVersions()', 'iqlFunction()']) expect(help).toContain(`<code>${f}</code>`);
    expect(help).toContain('a set of values');
  });
  it('never says every other function is unreadable (a set function is read on possible tickets)', () => {
    expect(help).not.toMatch(/functions other than <code>currentUser\(\)<\/code>, <code>releasedVersions\(\)<\/code> and <code>unreleasedVersions\(\)<\/code> are marked/);
  });
});

describe('round 39: the Help screen names the public tickets list by its real label', () => {
  it('says "Other public tickets" under "Try an example", never a "Public tickets" list', () => {
    const help = app.slice(app.indexOf('<h3>The public tickets</h3>'), app.indexOf('<h3>Rovo and MCP</h3>'));
    expect(help).not.toContain('under "Public tickets"');
    expect(help).toContain('"Try an example", in the "Other public tickets" list');
    expect(app).toContain('<label className="small">Other public tickets');
  });
});

describe('round 39: a run the old hourly watch made is never shown as daily', () => {
  it('a saved check: "Daily watch" and ", daily" only for a run the daily watch made', async () => {
    const { watchLabel } = await import('../static/page/src/parts');
    expect(watchLabel({ daily: true })).toEqual({ label: 'Daily watch', badge: ', daily' });
    expect(watchLabel({})).toEqual({ label: 'Watch', badge: '' });
    // a record in the 7.24.0 shape (the hourly watch production runs until the end deploy), stored after the deploy
    // that made the development site's watch daily: no daily mark, so it reads "Watch", whatever its time
    const hourly724 = { at: '2026-12-10T09:41:10.000Z', pass: false, failed: 4, line: 'Failed. 4 of 4 remembered tickets are in the wrong place: BQL-5, BQL-3, BQL-2, BQL-1.' };
    expect(watchLabel(hourly724)).toEqual({ label: 'Watch', badge: '' });
    expect(watchLabel({ at: '2026-12-10T00:56:21.601Z' })).toEqual({ label: 'Watch', badge: '' });
    // a filter edit run stored after that deploy never reads daily
    expect(watchLabel({ ...hourly724, guard: { filter: 'BQL every other label', by: null } } as any)).toEqual({ label: 'Watch', badge: '' });
  });
  it('a service desk: how "daily" reads as the daily watch, an old stored "hourly" as a plain watch', async () => {
    const { deskRunLabel } = await import('../static/page/src/parts');
    expect(deskRunLabel('daily')).toEqual({ label: 'Daily watch', badge: ', daily' });
    expect(deskRunLabel('hourly')).toEqual({ label: 'Watch', badge: '' });
    expect(deskRunLabel('saved')).toEqual({ label: 'Saved and checked', badge: '' });
    expect(deskRunLabel('run')).toEqual({ label: 'Run by hand', badge: '' });
  });
  it('the cards use them', () => {
    // the saved card's badge comes from cardBadge in parts.tsx, which uses watchLabel (unread-card.test.ts)
    expect(app).toContain('cardBadge(c.watch, last, timeOf, !!previewing)');
    expect(fs.readFileSync(path.join(__dirname, '../static/page/src/parts.tsx'), 'utf8')).toContain('watchLabel(watch!).badge');
    expect(app).toContain('watchLabel(c.watch).label');
    expect(app).toContain('deskRunLabel(l.how).badge');
    expect(app).toContain('deskRunLabel(l.how).label');
  });
});
