**Cold Verdict is a Jira app for whoever must release or hold a medicine lot after warm trips that each looked fine. A wrong release can give a patient spoiled medicine, and a wrong rejection throws good medicine away.**

In the gallery, picture 2: Lot L-2291 held at 76 of 72 allowed hours

## Try it

Install: [Install Cold Verdict][install]. You need to be an organization admin. The Marketplace listing is not live yet.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen calls Rovo.

1. Press "Load lot L-2291": the first thing on the screen is the held record NWD-103, at 76 of 72 hours, with what the lot can still take.
2. Open the record: the rule that decided, and the temperature line.
3. Try the note "the lot may be released": it is turned down.
4. On "Lots", plan 5 more hours at 10 degrees.
5. On "Holds", choose "Reject" and write a reason. If you like, open "Send it to a project" below and press "Find my team" first. Then press "Record the decision".
6. Your own file: clear the loaded lot in "Settings". The first form on "Records" asks for the hours of your maker's letter and the letter's name: press "Accept as (your name)", then choose the file. The first answer is a verdict. The app proposes no number.

The full allowance, with more bands and handling rules, is on "Product".

Words used here: an *allowance* is the hours the maker's letter lets a lot spend out of the fridge. A *band* is one temperature range of it, such as above 8 and up to 15 degrees. An *excursion* is a stretch of readings outside the label's range. A *handling rule* is what the label asks besides hours, such as one time out only. *Rule 6a* means the lot's hours in one band are over the allowance.

## What it does

Lot L-2291 made three trips that were warm for 26, 31 and 19 hours. Each looks fine alone. Together they are 76 hours where the maker's letter allows 72, so the app holds the lot. It also carries the rules on a drug's label, such as not putting it back in the fridge once out, across every record of the lot.

A logger file attached to a work item in a watched project is listed and noted on that work item. On a service project the note is internal, and the list names a file only to a person who can see it in Jira.

## Judging criteria at a glance

**Technological Implementation.** Plain code reads the logger files, adds the hours of a lot and decides by 7 rules in order, and a note from an agent that disagrees with the code is refused.

**Design.** One press shows the held record and the rule that held it. A record screen has one main button, such as "Decide this hold"; copy, correct and remove sit under "More".

**Potential Impact.** Health Canada's guide for moving drugs says "Excursions or damaged shipments must be investigated" and that decisions to accept or reject the stock "must be based on evidence" (GUI-0069, section 5.4). Cold Verdict puts the lot's earlier trips and its label's rules into that evidence.

**Innovation/Idea.** A label's handling rule (one time out only, not back in the fridge, days from first removal) is carried over every record of a lot, so a lot its hours would release is held; adding hours alone is done elsewhere. A note an agent writes is refused when a number or the verdict word differs from the result (a pattern check, so a loose paraphrase can pass).

**Presentation.** It is for the quality or logistics lead who must release or hold a medicine lot that got warm. To try it, install it on a Jira site you administer and press "Load lot L-2291": the held record and its rule are the first thing on the screen.

## What each way of checking catches

| | Single-trip alarm | Spreadsheet running total | Joining logger reports (ELPRO's manual and release article) | Cold Verdict |
| --- | --- | --- | --- | --- |
| A trip over the limit | Yes | If someone types it in | Yes | Yes, in the temperature range it fell in |
| Calm trips that add up to too much | No | Only if kept by hand | Yes, when a person joins up to 16 reports | Yes, by itself, for every record of the lot |
| A label rule such as one time out only | No | No | Not described | Yes, carried over every record |
| A note that does not match the result | Not its job | Not its job | Not described | A pattern check refuses numbers, verdict words and rules that differ |

Adding up the trips of a lot is not new. ELPRO's elproVIEWER manual says "a joint assessment re-combines the stability budget distributed across several transit periods", and TrueCold says it makes "automated TOR calculations for every batch" (TOR: time out of refrigeration). On the five vendor pages and manuals named in [`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), we found none that describes applying a drug label's handling rules, or checking text an AI wrote against the computed result. We tested no vendor software ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), section 7).

## What is real

| | What |
| --- | --- |
| Seen on a real Jira site (9 December 2026) | Three logger files attached to one work item were judged as one lot: Release, Release, then Hold at 76 of 72 hours. A person rejected it and the decision was written on a work item. A PDF report was read (80 readings). A published label held a one trip file by rule 6d. A first file, lot CSV-7, was judged as record NWD-104, a fourth record made there beside the three of lot L-2291. The assistant saved a note naming rule 6a. |
| Run in the app, with Jira stood in | Pictures whose title does not say a real site, and the browser walks. Names and keys in them, such as Dana Lee and QA-14, belong to them. |
| Made by us | Lot L-2291, the shipment that goes out and back, and 17 lots, each made by joining three household fridge logs end to end with dates moved. |
| Public data | 91 US drug labels, one hospital plasma freezer log, 93 household fridge logs, and a logger maker's own sample report: all 1,161 readings of it read, after a fix it forced ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), section 8). |
| Not seen | The outside agent tools through Atlassian's own connection (they were called at the function boundary, [`MCP-TRANSCRIPT.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/MCP-TRANSCRIPT.txt)). |

## One real file, step by step

A hospital's plasma freezer logged one reading a minute from 21 August to 8 September 2026, and the log is public ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), section 2). We ran it through the app's own reader and rules on a computer ([`docs/evidence/cold-verdict/run-logs.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/evidence/cold-verdict/run-logs.ts)), against the US rule for fresh frozen plasma: stored at -18 degrees or colder (21 CFR 640.34).

1. The file has 26,073 rows. The first answer was "Cannot judge: the file does not say Celsius or Fahrenheit. Choose one." The reader does not guess a unit.
2. With Celsius chosen, the whole file was turned down, because two rows had a time and an empty temperature.
3. That was a fault the real file found. Stopping was safe, but a person had no way to say "leave these rows out". The screen where you choose the columns now has that box, and the record says how many rows were left out.
4. After both choices: 26,071 readings, the warmest -28.2 and the coldest -32.1 degrees. Release, rule 7, with no time outside the range. One gap of 2 minutes had no readings.

The columns came from the file's own headers, `datetime` and `dsTemperature`.

## What the saved runs show

Three runs are in the repository, each with the script that made it.

* **91 real labels** ([`label-run.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/evidence/cold-verdict/label-run.json)): each label's sentence was typed in as the agent would, then judged on 3 to 5 logger records made for it, 336 in all, from just inside its hours to a second time out where the label forbids one. The engine took all 91 allowances, and every record got the verdict its label asks for. 14 labels give no temperature number, so 25 degrees was taken and a person confirms it.
* **93 real fridge logs** ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), section 3): a plain alarm on 2 to 8 degrees would flag 84. Against a refrigerated antibody's label, 43 of those 84 are inside what the maker allows and release. The other 41 are held by rule 4, for time frozen or at a temperature the label gives no allowance for.
* **17 lots built from those logs** ([`lot-run.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/evidence/cold-verdict/lot-run.json)), each of three logs laid end to end: every shipment releases when judged alone. In 10 of the 17 the lot is held by rule 6a, with 168.3 to 440 hours added where the label allows 168. This is arithmetic on real temperature curves, not a rate seen in real shipments.

## Why the lot reads 76 hours, not 73.5

Lot L-2291 has 147 readings above 8 degrees, taken every half hour. Rows times the interval make 73.5 hours, and the app reads 76 ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/REAL-DATA.md), section 5). The app counts the half hour between a reading inside the range and one outside it as outside: the careful rule in [`packages/engines/cold-verdict/src/analysis.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/cold-verdict/src/analysis.ts), also written on "Method". Both numbers are over 72 here, but a lot near its limit can fall on either side, so the "Lots" screen prints both for the lot on screen. A count of rows above 8 also cannot split the band above 15 degrees, with its 12 allowed hours, from the band above 8.

## What it will not guess

When a file can be read two ways, the reader stops and asks ([`packages/engines/cold-verdict/src/reader.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/cold-verdict/src/reader.ts)).

* A file that does not name its unit: "the file does not say Celsius or Fahrenheit. Choose one."
* Dates such as 03/04: "the dates could be day first or month first. Say which." A file that writes dates both ways is turned down.
* Two readings at the same time with different temperatures are turned down. The same reading written twice is dropped, and the record says how many.
* Rows with a time and no temperature are left out only when a person ticks the box.
* The same file on two records of one lot counts once, matched by a fingerprint of its text ([`packages/engines/cold-verdict/src/verdict.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/packages/engines/cold-verdict/src/verdict.ts)).

## What it costs to run

Each call is counted, and changes on a site stop at 500 GB seconds a month (memory used, times the seconds the code runs). The app runs at 256 MB, so that is 2,000 seconds of server work a month for one site. Atlassian gives each app 200,000 GB seconds a month free and then charges $0.000025 for each (Forge pricing page). So 400 sites at the full 500 cost nothing (400 x 500 = 200,000), and each full site after those costs about 500 x $0.000025 = $0.0125 a month. The cap and these sums are in [`apps/cold-verdict/server/index.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/cold-verdict/server/index.ts). A refused call still runs for a moment, and there is no count over all sites.

## More

Tests: 414 ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/cold-verdict/TEST-RUN.md)).

* **Free to run:** each site has 500 GB seconds of server time a month. Past it the saved records still open, nothing is asked of Jira, and changes wait for next month.
* **Labels:** 52 of 91 real US drug labels ask for a handling rule besides hours, which a trip alarm cannot hold (one person's hand sort of a random sample of 120 labels, 91 different products; 81 of the 91 could be written into an allowance in full).
* **Rules:** 7 rules in order (6a to 6d). Rule 6 has four parts, so the table on "Method" has 11 lines. A band not allowed, too long with no readings (30 minutes unless the product names a number), or a limit of the lot broken holds; a discard reading rejects; else release.
* **People decide:** only a Jira admin, or a person an admin named, decides a hold, with a written reason and their own name. A hold opens a work item when a person presses "Open a work item" on it: records are read in the person's own window, so the app has no moment of its own to open one.
* **Agent and tools:** one Rovo agent with 11 actions and 3 skills writes the note; 7 outside tools, among them `simulate-excursion`. It runs on Forge in the Apps for Specialized Industries category.
* **Limits:** a decision aid, not a validated quality system; it reads no sensors and holds no moving window or expiry date.

## Built with

Forge, Jira, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Teamwork Graph API, Forge Custom UI, Forge storage, PDF.js, React, TypeScript, Node.js, SVG, esbuild, Vitest, Playwright

## Category and bonus prizes

Category: Apps for Specialized Industries. Bonus prize: Best Agents. It also uses the Rovo MCP module and the Teamwork Graph.

## Sources

* Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
* "You must have Rovo activated": developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/ and build-a-hello-world-rovo-mcp/; "External MCP exposure is disabled by default": manifest-reference/modules/rovo-mcp/ (read 10 December 2026).
[Health Canada, GUI-0069](https://publications.gc.ca/collections/collection_2020/sc-hc/H139-8-2020-eng.pdf), section 5.4. [ELPRO, elproVIEWER manual](https://shop.elpro.com/daten/img/Documents/Operation%20Manuals/Software/OM_elproVIEWER_EN_web.pdf), page 12, and its [release article](https://www.elpro.com/en/learn/new-elproviewer-release-smarter-faster-data-analysis). [TrueCold](https://www.truecold.io/landing/time-out-refrigeration-monitoring). [Forge pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/), read 9 December 2026. Drug labels from openFDA. Counts about the app come from its code and tests.

[install]: https://developer.atlassian.com/console/install/e972de71-31ee-46ae-abbb-14c5100c9be4?signature=AYABeKASi8CxGGDCKA1sxcVKrUgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDEm5LfEmZFP2bVPLAgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOZpPiUWyxZNfWGXaLuQL4z%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKqiCWfDhL%2FVHAXa%2FCccp3ykMTBN1jNwgI%2BtssfMY8nHk%2FWy3NbJOi0zI0pi1DlX8uP4apaGbQyIVjDuU4Xgk7Nz5E%3D&product=jira
