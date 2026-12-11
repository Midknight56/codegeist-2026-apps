# Fair Count: where each number on the page comes from

Plan = the written plan made before the build. It is not part of this repository; the facts it holds are named here with their own sources where they have one.

| Number | Source |
| --- | --- |
| 3, 2, 4, 2001, Evans Waller Davis | Plan 02 section 4, fact 133 |
| European regulator advice | Plan 02 section 4, fact 140 |
| 44 tables against scipy | `packages/engines/fair-count/test/reference.json` |
| 19 of 64, 26 of 360, 4.11, 2.42 to 6.97, 26.59, 0.80, 20 of 45 | `packages/engines/fair-count/test/engine.test.ts`; `docs/reports/fair-count/PHASE-A.md` |
| 424 tickets, 8 steps, 3 versions, 50 keys, 20,000 cap | `apps/fair-count/server/index.ts`; self check run 7 Dec |
| 316 tests | `npx vitest run apps/fair-count packages/engines/fair-count`, 10 Dec (UTC) |
| 43,069 bugs; 80 and 33; per project counts | `apache-trackers.test.ts` over the engine fixtures `apache-tables.json`; read by `apps/fair-count/tools/real-data-check.ts` from the public Jira of the Apache Software Foundation, 8 Dec |
| 3.4.1 fixed 7 of 18 connect bugs of 3.4.0; 3.6.1 fixed 2 of 20 of 3.6.0 | issues.apache.org, `project = KAFKA AND issuetype = Bug AND affectedVersion = "3.4.0" AND component = "connect" AND created >= "2022-12-08" AND created < "2026-12-08"`, with and without `AND fixVersion = "3.4.1"`; the same for 3.6.0 and 3.6.1. Read 8 Dec |
| 56 projects, 43,069 bugs, 139 and 39 (28%), 216 and 76 (35%), 117 and 24 (21%), 30 followed: 12, 13, 5; 18% and 18% | `apps/fair-count/tools/trackers-fetch.mjs` and `trackers.ts`, issues.apache.org, 8 Dec; TRACKERS.md and trackers.json |
| Kafka connect 7 of 18 and 2 of 20; 33 cases of three trackers on the Public trackers tab: 24 followed, 10, 8, 6 | `apps/fair-count/tools/follow-ups.ts`, `docs/reports/fair-count/follow-ups.json`, 9 Dec (UTC), the readOn date in `apache-followups.json` |
| The trend line of the public cells: the ratio at eight counts, five months apart | `apps/fair-count/tools/trackers-history.ts` from the filing dates of the bugs read on 8 Dec; `packages/engines/fair-count/src/fixtures/apache-history.json` |
| eazyBI builds percentage charts by fix version | https://docs.eazybi.com/eazybi/learn-more/learn-eazybi-through-sample-reports/samples-jira-issues/version-progress, read 9 Dec; the product itself was not used |
| Kafka connect: 3.6.0 has 20, 3.4.0 has 18 of its 63; next patch fixed 7 of 18 and 2 of 20 | TRACKERS.md, row KAFKA connect |
| Jira two dimensional filter statistics gadget, version report | https://www.atlassian.com/blog/2013/01/managers-meet-your-new-favorite-gadget/amp (a 2013 post) and https://confluence.atlassian.com/jirasoftwareserver0817/version-report-1072472771.html (a Server page), read 9 Dec; the products were not run |

## The closest usual ways (moved out of the write-up)

| The usual way | What it does | What is missing |
| --- | --- | --- |
| A chart gadget of tickets by version | Quick, and already on the dashboard | It points at the biggest release every time |
| Jira's two dimensional filter statistics gadget ([described by Atlassian](https://www.atlassian.com/blog/2013/01/managers-meet-your-new-favorite-gadget/amp)) | A table of issue counts across two fields | Counts, so the biggest release tops every row |
| A reporting app such as [eazyBI](https://docs.eazybi.com/eazybi/learn-more/learn-eazybi-through-sample-reports/samples-jira-issues/version-progress) | Builds tables and percentage charts by fix version | You build the table and the comparison yourself, and nothing tests whether a gap is chance |

## Outside sources and their terms (read 10 December 2026)

- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
- Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
