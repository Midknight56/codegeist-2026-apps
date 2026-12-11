# Support Clock: where each number on the page comes from

Plan = the written plan made before the build. It is not part of this repository; the facts it holds are named here with their own sources where they have one.

| Number | Source |
| --- | --- |
| 10% of services on an end of life language or runtime; 50% against 37% with an exploitable flaw | Datadog, State of DevSecOps, updated February 2026, https://www.datadoghq.com/state-of-devsecops/ read 8 Dec |
| Federal agencies ordered to remove end of support edge devices | CISA BOD 26-02, 5 February 2026, https://www.cisa.gov/news-events/directives/bod-26-02-mitigating-risk-end-support-edge-devices read 8 Dec |
| End of life runtimes rule | Plan 03 section 4 (Atlassian Marketplace security rule 10) |
| 30 April 2026, "still maintained" flag, 6 December | Plan 03 section 4; `docs/reports/support-clock/PHASE-A.md` (live call) |
| 61, 14, 9, 23, 15 December 2026 | `packages/engines/support-clock/test/clock.test.ts`; `PHASE-A.md` |
| 180 day exception limit | `packages/engines/support-clock/src` DEFAULT_SETTINGS |
| 425 tests | `npx vitest run apps/support-clock packages/engines/support-clock`; TEST-RUN.md gives the day of the run (UTC) |
| 1,000 projects, 1,274 files, 260 and 61 (23.5%), 27, 49 (18.8%), 385 and 140, 448 to 652, 39 to 61 | `apps/support-clock/tools/public-repos-fetch.mjs` and `public-repos.ts`, run 8 Dec; PUBLIC-REPOS.md and public-repos.json |
| 100 of 100 readings | 100 judged lines drawn with a fixed seed (20261208) and read against their lines on 8 Dec |
| 9 actions, 4 skills, 5 tools | `apps/support-clock/manifest.yml` |
| TalkTalk 2015: 156,959 customers, £400,000 fine, database software no longer supported | The Register, 5 Oct 2016, https://www.theregister.com/2016/10/05/ico_finally_delivers_record_400k_fine_to_talktalk_over_breach/ read 8 Dec (the regulator's own page refused the fetch) |
| What endoflife.date and Renovate say they do | https://endoflife.date/ and https://docs.renovatebot.com/ read 8 Dec |
| NIST SP 800-53 Revision 5, control SA-22 Unsupported System Components: replace components that are no longer supported; the assessment examples name "documented approvals (including justification) for the continued use of unsupported system components" | NIST's own OSCAL catalog of the standard, https://github.com/usnistgov/oscal-content (nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json), read 9 Dec 2026 |
| "Use 22 (long-term support, supported until 2027-04-30)" in the assistant answer | the oldest release newer than the one asked about whose end date is still ahead, a long-term support one when the list has them; `apps/support-clock/server/rovo.ts`, the lines that set `next` and `use` |
| The assistant call in picture 19 | `assistant-call.json`, made by `apps/support-clock/tools/assistant-call.ts` with the app's own check, the saved public list and the starter data from 15 Dec 2026 |

## The closest usual ways (moved out of the write-up)

| The usual way | What it does well | What is missing for this job |
| --- | --- | --- |
| [endoflife.date](https://endoflife.date/) itself | Publishes the dates. Support Clock reads it | It does not know what you run, or who agreed to stay |
| A dependency update bot such as [Renovate](https://docs.renovatebot.com/) | Opens pull requests that move dependencies up | It does not record that a team is staying, under whose name and until when |
| A spreadsheet with an end date column | Anyone can add a line | A person has to notice a changed date, and nobody choosing a runtime reads it |
| [Snyk ignores with an expiry date](https://docs.snyk.io/snyk-cli/commands/ignore) (`snyk ignore --expiry --reason`, read 9 Dec 2026) | Records that a finding is accepted, with a reason and a date | It does not hand the name and the date to the coding assistant, and does not fail a pull request on a runtime past support with no signature |
| [Dependency-Track policy compliance, with suppression](https://docs.dependencytrack.org/usage/policy-compliance/) (read 9 Dec 2026) | Raises a policy violation on a component and lets a person suppress it | It is about components in a bill of materials, not the runtime a Dockerfile starts on, and its answer is not given to a coding assistant |
| [Port scorecards](https://docs.port.io/scorecards/overview) (read 9 Dec 2026) | Measure services against standards and levels | A scorecard shows a level. It does not carry a signed exception with a name and an end date into a pull request check |
| The agent's answer in the Rovo chat on a real site, 9 Dec 2026 | asked once by hand | `records/live-run-2026-12-09-rovo.txt` and `stills/20-rovo-chat.png`; the signer's name is not written |

## Outside sources and their terms (read 10 December 2026)

- endoflife.date, the list the app asks: "Licensed under the MIT License" (github.com/endoflife-date/endoflife.date).
- GitHub (the version files of public projects, read for `PUBLIC-REPOS.md`): GitHub's API Terms. Each project keeps its own licence. We keep project names, file paths and version numbers.
- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
- Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
