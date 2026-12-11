# Before Install: where each number on the page comes from

Plan = the written plan made before the build. It is not part of this repository; the facts it holds are named here with their own sources where they have one.

| Number | Source |
| --- | --- |
| over 500 packages, 23 September 2025 | Plan 04 section 4, fact 211 (CISA alert) |
| 454,648 in 2025 | Plan 04 section 4 (Sonatype via Infosecurity Magazine) |
| install scripts run by themselves | Plan 04 section 4, fact 195 |
| 16 rules | `packages/engines/before-install/src/analyse.ts` |
| 20 MB limit; 200,000 character header | `packages/engines/before-install/src/tar.ts`, `test/hostile-archives.test.ts` |
| 6 found, 5 new, 4 work items and 2 checks | `packages/engines/before-install/test/engine.test.ts`; `docs/reports/before-install/PHASE-A.md` |
| 5 actions, 3 skills | `apps/before-install/manifest.yml` |
| pnpm's allowBuilds map takes exact versions as keys | https://pnpm.io/settings/build, read 8 Dec 2026 |
| Eight hijacked releases blocked, years listed | `npx vite-node apps/before-install/tools/incidents-check.ts docs/submission/before-install/incidents.json <name@version ...>`; years are the `published` day of each OSV entry, 8 Dec |
| What npm approve-scripts, Socket, Snyk and GuardDog describe | the pages linked in the write up, read 8 Dec |
| What the build script prints | `npx vite-node apps/before-install/tools/closed-loop.ts docs/submission/before-install/closed-loop.json`, 8 Dec |
| 505, 219, 111 packages; 167 and 326 by year; 15,890 packages with only some releases listed | `apps/before-install/tools/hijacks.py` over the OSV npm list (https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip, SHA-256 in REAL-DATA.md) and the registry download counts, 8 to 9 Dec; REAL-DATA.md, real-data.json |
| 41 of 47 title only advisories passed before, 0 now | `apps/before-install/tools/title-only-check.ts` on the same list |
| 772 updates of 100 packages: 1,857 findings, 210 new, 655 with nothing new, 763 with three or fewer | `apps/before-install/tools/updates-top.ts`, the 100 most downloaded packages from https://packages.ecosyste.ms read 9 Dec; REAL-DATA.md |
| 98 of 100 findings true of their line | 100 new findings drawn with seed 20261208 and read by line; real-data.json "sample" |
| 486 tests | `npx vitest run apps/before-install packages/engines/before-install`, 10 Dec (UTC); TEST-RUN.md |
| The workflow rule is a function of the app, not a Jira expression. Atlassian: "The validator requires either the `function` or the `expression` in your Forge app." The function answers with `result`, "a Boolean value indicating whether the transition is allowed"; when it is false "the work item does not progress to the destination status of the transition" | developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/ (read 10 Dec 2026); `apps/before-install/server/index.ts`, `approvedValidator` |
| What Jira does when a validator function throws or times out is not said on that page, so the function itself answers no on any error | the same page; `apps/before-install/test/workflow-validator.test.ts` |

## Which tools read the lines Before Install writes

- npm: `allowScripts` is a field of package.json, managed by `npm approve-scripts`. The npm page says that "in the current release, this field is advisory: install scripts still run by default". It does not say from which npm version the field is read. https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts
- pnpm: `allowBuilds` is a map of package matchers to true or false, kept in pnpm-workspace.yaml (pnpm does not read settings from the `pnpm` field of package.json). The pnpm page says the settings onlyBuiltDependencies, neverBuiltDependencies and others were removed in v11 and replaced by allowBuilds. It does not say in which version allowBuilds began. https://pnpm.io/settings/build and https://pnpm.io/package_json
- Read on 9 December 2026. We found no page that names the introduction version of either setting, so we name none.

## Outside sources and their terms (read 10 December 2026)

- The npm Public Registry (registry.npmjs.org): package records and package files, read through its public API when a person runs a check. npm Open Source Terms (docs.npmjs.com/policies/open-source-terms, last updated 10 March 2022): "You may replicate data from the Public Registry using the Public APIs per this Agreement." Its Acceptable Use also says: "You will not copy or share any personally identifiable information of any other person without their specific permission." What we do: the app shows the publisher and maintainer account names the registry returns, live, to the person who runs the check, the same data `npm view <package> maintainers` prints. Public pictures hide personal npm account names, and the film cut hides them too. We do not use npm's own security data (audit reports).
- OSV, the public advisory list: each source keeps its own licence (google.github.io/osv.dev/data/), among them the GitHub Advisory Database, CC BY 4.0, and OpenSSF Malicious Packages, Apache 2.0.
- packages.ecosyste.ms (download counts in `REAL-DATA.md`): "Data: CC BY-SA 4.0".
- The packages themselves stay under their own licences. The app shows a reviewer the changed lines of a package.
- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
- Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
