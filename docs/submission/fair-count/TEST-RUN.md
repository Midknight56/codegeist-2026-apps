# Test run

Run on 2026-12-10 (UTC) with `npx vitest run apps/fair-count packages/engines/fair-count`: 316 passed, 0 not passed, in 36 files.

| Folder | Files | Passed | Not passed |
| --- | --- | --- | --- |
| apps/fair-count | 30 | 235 | 0 |
| packages/engines/fair-count | 6 | 81 | 0 |

| File | Passed |
| --- | --- |
| apps/fair-count/test/cell-page.test.ts | 17 |
| apps/fair-count/test/doc-counts.test.ts | 5 |
| apps/fair-count/test/earliest-setting.test.ts | 2 |
| apps/fair-count/test/fair-use-cap.test.ts | 3 |
| apps/fair-count/test/fair-use-gate.test.ts | 6 |
| apps/fair-count/test/followed-and-next.test.ts | 3 |
| apps/fair-count/test/forget.test.ts | 1 |
| apps/fair-count/test/heat-legend.test.ts | 3 |
| apps/fair-count/test/history-and-known.test.ts | 9 |
| apps/fair-count/test/may-be-chance.test.ts | 3 |
| apps/fair-count/test/more-menu.test.ts | 3 |
| apps/fair-count/test/next-step-per-cell.test.ts | 5 |
| apps/fair-count/test/no-film-tools.test.ts | 1 |
| apps/fair-count/test/notes-and-fields.test.ts | 16 |
| apps/fair-count/test/open.test.ts | 2 |
| apps/fair-count/test/presentation-names.test.ts | 3 |
| apps/fair-count/test/public-cases-ahead.test.ts | 5 |
| apps/fair-count/test/public-example.test.ts | 3 |
| apps/fair-count/test/real-cell-and-trend.test.ts | 11 |
| apps/fair-count/test/recheck.test.ts | 5 |
| apps/fair-count/test/rovo.test.ts | 25 |
| apps/fair-count/test/scopes.test.ts | 6 |
| apps/fair-count/test/screen.test.ts | 6 |
| apps/fair-count/test/seen-and-tickets.test.ts | 11 |
| apps/fair-count/test/server.test.ts | 55 |
| apps/fair-count/test/shown-not-told.test.ts | 8 |
| apps/fair-count/test/stricter.test.ts | 5 |
| apps/fair-count/test/styles.test.ts | 1 |
| apps/fair-count/test/text.test.ts | 4 |
| apps/fair-count/test/unknown-project-key.test.ts | 8 |
| packages/engines/fair-count/test/apache-trackers.test.ts | 1 |
| packages/engines/fair-count/test/blame-needs-a-share.test.ts | 7 |
| packages/engines/fair-count/test/earliest-release.test.ts | 4 |
| packages/engines/fair-count/test/engine.test.ts | 38 |
| packages/engines/fair-count/test/note-numbers.test.ts | 24 |
| packages/engines/fair-count/test/trend.test.ts | 7 |

## What ran where

Every test above runs in Node with Vitest, against a fake Jira and a fake Forge: they are mocks. The "Real run" section below is not: the statistics are compared with the output of the scipy library on 44 tables. The counts of the 56 public Apache trackers are saved real data, and PIVOT-VS-SHARE.txt reads them. No test here ran on a real Jira site. The starter project was loaded by hand on a real Jira site.

## Real run: The engine against scipy on 44 tables (reference.json)

Command: `npx vite-node apps/fair-count/tools/scipy-agreement.ts`, run on 2026-12-10.

```text
Tables: 44. Largest difference from scipy 1.18.1: ratio 0.0e+0, range low 1.4e-14, range high 3.4e-13, chi squared 1.1e-13.

| a | b | c | d | ratio (scipy) | ratio (engine) | chi squared (scipy) | chi squared (engine) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 19 | 26 | 45 | 334 | 4.1106 | 4.1106 | 26.5886 | 26.5886 |
| 20 | 25 | 192 | 187 | 0.8000 | 0.8000 | 0.3978 | 0.3978 |
| 6 | 39 | 142 | 237 | 0.2869 | 0.2869 | 9.2760 | 9.2760 |
| 83 | 1489 | 1273 | 52300 | 2.2111 | 2.2111 | 52.4815 | 52.4815 |
| 39 | 97 | 36 | 282 | 2.0318 | 2.0318 | 19.5674 | 19.5674 |
| 42 | 70 | 163 | 833 | 2.6429 | 2.6429 | 28.4385 | 28.4385 |
(first 6 of 44 tables)
```

## A real run on a real Jira site

Done by hand on a free developer site. A record names its picture where there is one.

### The record live-run-2026-12-09-rovo.txt

```text
Fair Count, the agent in the Rovo chat on a real Jira Cloud site (production install), 9 Dec 2026 about 21:33 to 21:37 UTC, asked by hand once after Fair Count was opened in project FCDEMO.
Question: "Is release 5.2 really the worst for login loop problems?" (no project named)
Reply: "No project was named. This is from FCDEMO, the project Fair Count last opened. 19 of 64 tickets in 5.2 are login loop. In the other releases, 26 of 360. Ratio 4.1 (range 2.4 to 7.0). It is 4.1 times its share. Above its fair share."
```
