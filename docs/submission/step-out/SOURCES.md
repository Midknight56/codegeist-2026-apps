# Step Out: where each number on the page comes from


| Number | Source |
| --- | --- |
| 5%, 2,402 cases, 143 countries, 45%, USD 150,000, USD 300,000 | ACFE, Occupational Fraud 2026; plan `plans/06-step-out.md` section 4 (facts B22 to B28) |
| UC Irvine 10%, 2 years; Minnesota policy 21 02 version 3.0 | Plan section 3 (facts B1 to B21) |
| "Dana must step out ... 3 Mar 2026", "41 approvals ... 3", "2 of 3" | `packages/engines/step-out/src/sample.ts`; `docs/reports/step-out/CLEAN-INSTALL.md` |
| Tests | `TEST-RUN.md` in this folder (a fresh run) |
| About 0.65 GB seconds for one automatic check of a new work item | `check-cost-metrics.json` (Forge metrics, production, week to 10 Dec 2026 UTC) |
| 21 of 21 steps inside Forge | `docs/reports/step-out/selftest-in-forge.json` (run 9 Dec); TEST-RUN.md |
| 8 or 800 people | A turn of phrase for firm size; 8 is the firm that ships inside the app |
| 6 kinds, 10 characters, 0 to 100 | `packages/engines/step-out/src/types.ts`, `apps/step-out/src/resolvers.ts` |
| 500 requests a day | `apps/step-out/src/lookback.ts` |
| 7 actions, 3 skills, 4 tools | `apps/step-out/manifest.yml` |
| 4 ways found by review | `docs/reviews/review-11-my-year-step-out-agents.md` (4 high rows) |

## Outside sources and their terms (read 10 December 2026)

- Registers of declared interests (the mydeclarations.co.uk sites of the bodies named in `REAL-REGISTERS.md`): public, no sign in. We found no terms of reuse there. We keep counts, never a person's name.
- Payment files of Calderdale and Huddersfield (cht.nhs.uk/disclaimer): "Unless it is specifically stated that particular material is available for general use then it should not be copied or re-used without the explicit permission of the website maintainer or of other copyright holders where material is used under licence."
- Payment files read for Warrington and Halton (northcheshireandmersey.nhs.uk/terms-and-conditions): "You may not copy, reproduce, or distribute any part of the site without our express permission."
- For those two we found no copy on data.gov.uk (searched 10 December 2026). We copy neither file: we keep our own counts and each file's address with its SHA-256. No firm name of either body is in the examples; the example names are made up.
- The Christie: its payment data is on data.gov.uk under the UK Open Government Licence. Chelsea and Westminster: its documents "may be reproduced free of charge in any format or medium provided it is reproduced accurately". Cambridge, West Yorkshire and Wirral: we found no statement.
- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
