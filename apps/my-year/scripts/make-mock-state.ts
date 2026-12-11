// Builds the states the mock screens show, from the real engine. Run: npx vite-node apps/my-year/scripts/make-mock-state.ts
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEMPLATE, buildLedger, draftMarks, forgottenWork, headline, parseChangelog, parsePages, parseSearch, sampleYear } from '../../../packages/engines/my-year/src/index';
import { changelogAnswer, cqlAnswer, searchAnswer } from '../../../packages/engines/my-year/test/recorded';

const here = dirname(fileURLToPath(import.meta.url));
const s = sampleYear();
const sample = { ...s, headline: headline(s.ledger, s.draft, s.template, 'year'), forgotten: forgottenWork(s.ledger, draftMarks(s.draft, s.template, s.ledger)) };

// The recorded work is dated early in the year; the mock screen shows the last 30 days, so its three items finish inside them.
const issues = parseSearch(searchAnswer).map((i, k) => ({ ...i, resolved: ['2026-11-12', '2026-11-20', '2026-12-02'][k] ?? i.resolved, status: 'Done' }));
const period = { start: '2026-11-06', end: '2026-12-06' };
const ledger = buildLedger({
  person: 'acc-sam', period, inProgressStatuses: ['In Progress', 'Review'],
  finished: issues.slice(0, 3), given: issues.slice(0, 3), reported: [issues[1]], touched: issues, histories: parseChangelog(changelogAnswer),
  commentDates: {}, worklogs: {}, pagesWritten: parsePages(cqlAnswer, 'created'), pagesImproved: [], graph: undefined,
});
ledger.couldNotRead.push({ source: 'Confluence pages', reason: 'no Confluence on this site, counted Jira only' });
const draft = { sections: {} };
const mine = { ledger, ms: 3226, runsToday: 1, headline: headline(ledger, draft, DEFAULT_TEMPLATE, '30d'), forgotten: forgottenWork(ledger, new Set()) };
const empty = { ...mine, ledger: { ...ledger, items: [], counts: { ...ledger.counts, finished: 0 }, couldNotRead: [] }, forgotten: forgottenWork({ ...ledger, items: [] }, new Set()), headline: 'You finished 0 things in the last 30 days.' };

writeFileSync(join(here, '../static/ui/src/mock-state.json'), JSON.stringify({ sample, mine, empty }));
console.log(sample.headline);
console.log(mine.headline);
