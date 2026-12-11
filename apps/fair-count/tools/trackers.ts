// Fair Count's own rules over the bugs of many Apache projects (read by trackers-fetch.mjs), and what happened next.
// Rows are the versions a bug affects (50 bugs or more), columns are components. For every component where the release
// with the most bugs is not the release with more than its share, both releases are followed to their very next patch.
// Usage: npx vite-node tools/trackers.ts <cache folder> [out folder]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { analyse, blame, buildTable, EVANS_2001, type Ticket } from '@cg/engine-fair-count';

const [cache, out] = process.argv.slice(2);
interface Issue { key: string; affects: string[]; components: string[]; fixed: string[] }
interface Project { project: string; readAt: string; total: number; released: string[]; issues: Issue[] }
const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
const nextPatch = (v: string) => { const m = /^(.*?)(\d+)\.(\d+)\.(\d+)$/.exec(v); return m ? `${m[1]}${m[2]}.${m[3]}.${Number(m[4]) + 1}` : null; };

interface Side { version: string; patch: string; bugs: number; fixed: number; otherBugs: number; otherFixed: number }
interface Case { project: string; component: string; most: { version: string; of: number; all: number }; share: { version: string; of: number; all: number }; followShare: Side | null; followMost: Side | null }

function run(once: boolean, MIN: number) {
  const cases: Case[] = [];
  const projects: { project: string; bugs: number; releases: number; flagged: number; differ: number; sha256: string }[] = [];
  let bugs = 0;
  for (const file of readdirSync(cache).filter((f) => f.endsWith('.json')).sort()) {
    const text = readFileSync(join(cache, file), 'utf8');
    const p: Project = JSON.parse(text);
    bugs += p.issues.length;
    const issues = p.issues.filter((i) => i.affects.length && i.components.length);
    const tickets: Ticket[] = issues.map((i) => ({ key: i.key, rows: once ? [...i.affects].sort(byNumber).slice(0, 1) : i.affects, cols: i.components }));
    const all = buildTable(tickets);
    const rows = all.rows.filter((r) => Object.values(all.counts[r]).reduce((a, b) => a + b, 0) >= MIN);
    const table = buildTable(tickets.map((t) => ({ ...t, rows: t.rows.filter((r) => rows.includes(r)) })));
    const flagged = rows.length < 2 ? [] : [...new Set(analyse(table, EVANS_2001).filter((c) => c.state === 'hot' || c.state === 'only_here').map((c) => c.col))];
    let differ = 0;
    for (const component of flagged) {
      const b = blame(table, component, EVANS_2001);
      if (!b.byCount || !b.byShare || b.byCount.row === b.byShare.row) continue;
      differ++;
      const released = new Set(p.released);
      const follow = (version: string): Side | null => {
        const patch = nextPatch(version);
        if (!patch || !released.has(patch)) return null;
        const inIt = issues.filter((i) => i.affects.includes(version));
        const mine = inIt.filter((i) => i.components.includes(component));
        const other = inIt.filter((i) => !i.components.includes(component));
        const fixed = (list: Issue[]) => list.filter((i) => i.fixed.includes(patch)).length;
        return mine.length ? { version, patch, bugs: mine.length, fixed: fixed(mine), otherBugs: other.length, otherFixed: fixed(other) } : null;
      };
      cases.push({ project: p.project, component, most: { version: b.byCount.row, of: b.byCount.a, all: b.byCount.rowTotal }, share: { version: b.byShare.row, of: b.byShare.a, all: b.byShare.rowTotal }, followShare: follow(b.byShare.row), followMost: follow(b.byCount.row) });
    }
    projects.push({ project: p.project, bugs: p.issues.length, releases: rows.length, flagged: flagged.length, differ, sha256: createHash('sha256').update(text).digest('hex') });
  }
  const followed = cases.filter((c) => c.followShare && c.followMost);
  const part = (s: Side) => s.fixed / s.bugs;
  const toShare = followed.filter((c) => part(c.followShare!) > part(c.followMost!)).length;
  const toMost = followed.filter((c) => part(c.followShare!) < part(c.followMost!)).length;
  const sum = (k: 'followShare' | 'followMost', f: 'bugs' | 'fixed' | 'otherBugs' | 'otherFixed') => followed.reduce((n, c) => n + c[k]![f], 0);
  const side = (k: 'followShare' | 'followMost') => ({ bugs: sum(k, 'bugs'), fixed: sum(k, 'fixed'), otherBugs: sum(k, 'otherBugs'), otherFixed: sum(k, 'otherFixed') });
  // two sided sign test: how often would chance alone split the untied cases at least this unevenly
  const n = toShare + toMost;
  let term = Math.pow(0.5, n);
  let tail = 0;
  for (let k = 0; k <= Math.min(toShare, toMost); k++) { tail += term; term *= (n - k) / (k + 1); }
  return {
    summary: {
      projects: projects.length, bugs, projectsWithTwoReleases: projects.filter((p) => p.releases >= 2).length, flagged: projects.reduce((a, p) => a + p.flagged, 0), differ: cases.length,
      followed: followed.length, towardShare: toShare, towardCount: toMost, same: followed.length - n, signTestP: n ? Math.min(1, 2 * tail) : 1, shareSide: side('followShare'), countSide: side('followMost'),
    },
    projects, cases,
  };
}

const all = run(false, 50);
const low = run(false, 20);
const once = run(true, 50);
console.log('floor 50', all.summary, '\nfloor 20', low.summary, '\nfloor 50, earliest version only', once.summary);

if (out) {
  writeFileSync(join(out, 'trackers.json'), `${JSON.stringify({ floor50: all, floor20: low.summary, floor50EarliestVersionOnly: once.summary })}\n`);
  const pct = (a: number, b: number) => `${b ? Math.round((100 * a) / b) : 0}%`;
  const n = (x: number) => x.toLocaleString('en-US');
  const row = (label: string, f: (s: typeof all.summary) => string) => `| ${label} | ${f(all.summary)} | ${f(low.summary)} | ${f(once.summary)} |`;
  const side = (k: 'shareSide' | 'countSide') => (s: typeof all.summary) => `${s[k].fixed} of ${s[k].bugs} (${pct(s[k].fixed, s[k].bugs)}) against ${pct(s[k].otherFixed, s[k].otherBugs)} of its other bugs`;
  const follow = (c: Case) => (c.followShare && c.followMost ? `share ${c.followShare.fixed} of ${c.followShare.bugs}, count ${c.followMost.fixed} of ${c.followMost.bugs}` : 'no released next patch on both sides');
  writeFileSync(join(out, 'TRACKERS.md'), `# How often the count and the share name different releases

${n(all.summary.bugs)} bugs filed from 8 December 2022 to 7 December 2026 on ${all.summary.projects} projects of the Apache Software Foundation, read from its public Jira on 8 December 2026. Only the key, the versions a bug affects, its components and the versions that fixed it were read. Fair Count's own rule was run on each project: rows are affected versions, kinds are components.

| | 50 bugs or more a release | 20 or more | 50 or more, each bug in its earliest version only |
| --- | --- | --- | --- |
${row('Projects with two releases to compare', (s) => String(s.projectsWithTwoReleases))}
${row('Components where a release has more than its share', (s) => String(s.flagged))}
${row('Of those, the release with the most bugs is another one', (s) => `**${s.differ} (${pct(s.differ, s.flagged)})**`)}
${row('Followed to the next patch of both releases', (s) => String(s.followed))}
${row('The patch fixed a larger part on the share side', (s) => String(s.towardShare))}
${row('A larger part on the count side', (s) => String(s.towardCount))}
${row('Tied', (s) => String(s.same))}
${row('Chance of a split this uneven by luck alone (sign test)', (s) => s.signTestP.toFixed(2))}
${row('Share side: the component, against the same patch on everything else', side('shareSide'))}
${row('Count side: the same', side('countSide'))}

## What this says, and what it does not

- The two methods often name different releases: between one in four and one in three of the components where anything stands out.
- The next patch does not settle which is right. Case by case the split is what luck would give.
- Inside the release the share named, the crowded component was fixed at about the same rate as everything else. The share says where a kind is crowded. It does not predict what a team will fix.
- A bug that names several versions counts in each. The last column counts it once: the two still differ in about one case in five, and the follow up is still a toss up.

## The ${all.cases.length} cases at 50 bugs or more

| Project | Component | Most bugs | More than its share | Next patch fixed |
| --- | --- | --- | --- | --- |
${all.cases.map((c) => `| ${c.project} | ${c.component.replace(/\|/g, '/')} | ${c.most.version}: ${c.most.of} | ${c.share.version}: ${c.share.of} of its ${c.share.all} | ${follow(c)} |`).join('\n')}

## Every project read

| Project | Bugs | Releases compared | Components above their fair share | Another release by count |
| --- | --- | --- | --- | --- |
${all.projects.map((p) => `| [${p.project}](https://issues.apache.org/jira/browse/${p.project}) | ${n(p.bugs)} | ${p.releases} | ${p.flagged} | ${p.differ} |`).join('\n')}

The scripts are in the app's source: tools/trackers-fetch.mjs reads, tools/trackers.ts counts.
`);
}
