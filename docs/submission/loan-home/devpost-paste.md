A tea bowl goes out on loan and comes back with a chip: was it there when it left, or did it happen on the way? One press on Loan Home loads a loan of 12 objects that has just come home, with 5 of its marks not yet accounted for, and it will not close until they are. It is for the registrar who lends objects.

In the gallery, picture 1: The refusal, beside the photograph it is about

In the gallery, picture 2: The journey of one object: four looks, three stretches, the scratch on the way back

In the gallery, picture 3: A slider between the departure and the return picture

## Try it

Install: [Install Loan Home][install]. You need to be an organization admin. The Marketplace listing is not live yet.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen calls Rovo. Confluence is only for "Read the linked papers".

1. Press "Load loan L-2026-014": 5 marks are not yet accounted for.
2. On "Loan file", press "Close the loan": it is refused.
3. On "Return check", object HM-007, press "Slider".
4. Press "Confirm the 2 old marks nobody has looked at are unchanged" (only when the photographs show them as before).
5. Choose "Happened on loan: borrower told" under "Decide the open marks as" and press "Decide the 2 open marks". On HM-003 give the scratch the same decision in its own list: it appeared on the way back, which is still part of the loan, and the packet keeps "Appeared on the way back".
6. Close the loan: it locks.

## Judging criteria at a glance

**Technological Implementation.** Plain rules code that the server holds, so no screen can skip a gate, and only a Jira admin can open a closed loan again, with a reason; an agent summary that moves damage or claims none is refused. On a real site a loan was refused, then closed and locked once its follow up work item was done ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/TEST-RUN.md)).

**Design.** One thing to do next on every screen, and two pictures side by side with a slider.

**Potential Impact.** Indemnity guidance names dated condition reports as the key to any claim, and in the Boccioni case below a court found no condition report from departure or arrival. The user is a registrar whose parent body gives them Jira; the paper condition sheet and the loan folder are what it replaces.

**Innovation/Idea.** When nobody looked between two points, the app says so: it names every stretch the mark could belong to and does not pick one. When somebody did look, it names the stretch, who looked and when. Articheck documents transit checks and a history "showing what is new and what has always been present"; Gallery Systems documents condition reports with marked damage on images. The pages we read do not say either one works out between which two checks a mark appeared, or says when no check was made ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/REAL-DATA.md); we tested neither product).

**Presentation.** In six steps a registrar sees whether any lent object came home changed, on which stretch it changed, and why the loan cannot close yet. The loan file is the record a claim or a borrower will ask for.

## Proof for judges

### A real case

* Milan's city museums lent a Boccioni bronze to the Museum of Ixelles. A museum employee knocked its support and it fell. Milan claimed €900,000 for the loss in value, according to Art at Law; in 2017, after more than 6 years, the Milan court of first instance rejected the claim.
* The judge found the lender "had failed to show the extent of the damage" and that "no condition report was available showing the condition of the sculpture when it left Milan or it arrived at the Belgian museum" (Pierre Valentin, Art at Law, 6 June 2017). The court also gave a second ground: under Italian law the work had no market value. Milan appealed, and Il Giornale reported on 31 January 2020 that the city was then to receive about €280,000. We use one lawyer's summary and one newspaper report, not the court papers.
* UK Government Indemnity Scheme guidelines (Arts Council England, January 2016, 2.28): "Agreed, timed and dated condition reports are a crucial factor in establishing the time, place, cause and extent of any loss or damage." The scheme saves museums and galleries around £15 million a year (GOV.UK).
* Leeds Museums and Galleries' published list "Museums loans" (Data Mill North, Open Government Licence v3.0) shows 805 objects out on short term loans in 2017, about 1,600 condition checks, and no column for condition ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/REAL-DATA.md), section 1).

### A worked case

Loan L-2026-014 is 12 objects from Harbour Museum to Northgate Gallery, with 37 marks when they left. At return 34 are as before, 1 changed and 2 are new. The chip on the bowl appeared while the borrower had it: their technician recorded it before it left them. The scratch on the painting appeared on the way back: the same technician looked and did not record it.

### What it does

* **The looks.** Up to four looks: before it left, on arrival, before leaving the borrower, at return (a second venue adds two). A mark appeared between the last look that did not record it and the first that did. A person of the site is picked by name; a look the same day, by the same person, at another place is flagged as advice.
* **The loan file.** From requested to closed, one step at a time, each gate listing what is missing by object. An admin can pass a gate with a written reason, which the packet prints. Closing can wait for follow up work items; one that is deleted or unreadable keeps the loan open.
* **Where the stretch shows.** A strip of each object's looks sets every new mark on its stretch, on the Return check; the same answer is on the board, the packet, the CSV and the follow up work item itself.
* **Marks and return.** A person places marks on each picture and decides each one at return; no program judges a picture.
* **Rovo and tools.** The agent writes the summary and the letter to the borrower; code checks its counts, mark numbers, dates and claims. 3 skills, and 4 read tools for outside agents. "Read the linked papers" needs Confluence read access, so the Marketplace version leaves it out.

### Seen on a real site (9 December 2026)

* Closing refused with "5 marks are not accounted for", then with "Work item MYS-18 is not done"; after the work item was moved to Done, the loan closed and locked.
* The return packet attached to a work item. The paper upload from a disk file is not yet seen on a real site. The chat agent was refused a summary that said there is no new damage (`stills/04-agent-refuses-on-a-real-site.png`).

### Who it is for, and what we have not measured

A registrar whose parent body already gives them Jira, such as a university museum or a city gallery. It does not replace the collections system: objects come in from its CSV export. A 2024 survey of 65 museums, called interim by its authors, gives a median of 15 minutes of loan paperwork for each object going out and 20 coming in. We have not measured what Loan Home does to those minutes, and have not run one loan beside a paper sheet. We found no published count of museums that use Jira.

Free to run: each site has 500 GB seconds of server time a month. Past it the saved loans still open, nothing is asked of Jira, and changes wait for next month.

## From the request to the closed file

A loan moves one step at a time, and a move that is not ready lists what is missing.

| To reach | The record must hold |
| --- | --- |
| Agreed | The reason for the loan, a fixed begin date and end date (words such as "next spring" do not pass), who approved it and when |
| Ready to send | At least one object, the agreement signed by lender and borrower, proof of insurance or indemnity, the facilities report when one was asked for, and a condition check with pictures for every object |
| Sent | A dispatch date and the travelling report |
| On loan | Any yearly condition and display check that has fallen due |
| Extended | The request and the written answer with their dates, a later end date, and the agreement checked as still current |
| Returned | The receipt of the objects, and a return check with its checker and date for every object |
| Closed | Every mark accounted for, none waiting for a conservator, the costs settled, and, while the setting for it is on, every follow up work item done |

A museum with its own sign off adds it as a need of its own on any step, and a Jira admin can switch a built in gate off.

## How a mark is placed on the journey

The answer comes only from who looked and when. The app takes the last look that did not record the mark and the first look that did. What lies between them is the answer, in these words:

| Looks on file for a mark found new | What the app says |
| --- | --- |
| Before it left, before leaving the borrower, and at return, where it is first recorded | On the way back |
| Before it left, on arrival, and before leaving the borrower, where it is first recorded | While the borrower had it |
| Before it left, and on arrival, where it is first recorded | On the way to the borrower |
| Before it left, on arrival, and at return, where it is first recorded | While the borrower had it or on the way back |
| Before it left and at return only | At any time on the loan: nobody recorded a look in between |
| No check before it left | At any time: no check before it left is on file |

A loan that moves on to a second venue gets the stretch between the two venues as well. A mark decided as missed before the object left is given no stretch at all.

## What it refuses, and why

* **A summary that is not the record.** A return summary written by the chat assistant is checked before it is saved. It is refused for a count that differs from the record, a number that does not say what it counts, a size in millimetres that no mark has, a mark or object that is not on the loan, a date that is not on the record, damage placed on a stretch the looks do not allow, and "no new damage" while new or changed marks are on record.
* **A signature a screen made up.** When a look is recorded under a Jira account, the server takes the name from the site, never from the screen. It refuses an account the site does not know, a date out of order and a closed loan (the test files are listed in [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/TEST-RUN.md)).
* **A letter that sends itself.** The letter to the borrower is a draft. The registrar reads it and sends it.
* **A field filled by a guess.** Loan fields proposed from a pasted request letter wait for a person to accept them, and an end date before the begin date is refused.
* **A quiet change to a closed record.** Only a Jira admin opens a closed loan again, with a reason that stays on the record, and a closed loan cannot be removed.

## What we ran

* On 10 December 2026, 397 of 397 tests passed in 50 files, and 17 of 17 browser walks. A walk runs the real screens and server code, with the answers of the Jira site stood in ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/TEST-RUN.md)).
* We gave the object import 2,784 real records from the start of the open access list of the Metropolitan Museum of Art (CC0). The first list was refused, because it calls its columns Object Number and Title. 255 of the records, 9.2%, also hold a line break inside a cell, which would have cut them in pieces. With both mended, all 2,784 went in, 200 at a time, with no problems. Sizes are not read from that list, because it writes them as free text, so a person types them ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/REAL-DATA.md), section 2).
* The Leeds lists show what a loan usually is. In 2017, 38 of 87 short term loans held a single object, the median was 2, and the largest held 214. At the survey's median minutes, their 805 objects come to about 470 hours of loan paperwork in that year. That is our arithmetic from the two sources, not a figure Leeds reports ([`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/REAL-DATA.md), section 1).

## What it keeps, and what it costs

* Loans, marks, names and photographs stay in Atlassian's app storage for your site. The app sends nothing to us or to an outside service; an outside AI client that your own people connect can read through a few tools, names included. Only Jira admins and the people an admin named see the borrower's contact and address, or change a loan. Each week the app asks Atlassian which stored accounts have closed ([`privacy.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/privacy.md)).
* Forge, Atlassian's app platform, gives each app 200,000 GB seconds of server time a month free and then asks $0.000025 for each. At 500 a site, 400 sites at their full limit cost nothing, and each full site after that costs about $0.0125 a month ([`COST.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/COST.md)).
* In the seven days to 10 December, our own testing used 28 GB seconds on the live copy. That is about 120 a month, or 24% of one site's limit ([`COST.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/COST.md)).

## Built with

Forge, Jira, Confluence, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Forge Custom UI, Forge storage, React, TypeScript, Node.js, SVG, Canvas, esbuild, Vitest, Playwright

## Category and bonus prizes

Category: Apps for Specialized Industries. Bonus prize: Best Marketplace published app. It also uses a Rovo agent, the Rovo MCP module and the Teamwork Graph. The listing copy is submitted for Marketplace review: https://ecosystem.atlassian.net/browse/ECOHELP-194718

## Sources and build notes

* Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
* "You must have Rovo activated": developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/ and build-a-hello-world-rovo-mcp/; "External MCP exposure is disabled by default": manifest-reference/modules/rovo-mcp/ (read 10 December 2026).
Sources, with the scale figures and how the real lists were read, are in [`REAL-DATA.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/REAL-DATA.md) in the submission folder. Tests are in [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/loan-home/TEST-RUN.md).

[install]: https://developer.atlassian.com/console/install/f39719a0-481d-4362-a09c-dd3b9453b7dc?signature=AYABeF8Mw0nZaVOD8RdQfAgaZcEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDEm5LfEmZFP2bVPLAgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOqEcJzt3zR7MBWjOIaYq8T%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIoqPPk3dPhEiQKk3ha5nSqUrvkeofhKAfHgs2oytPhVo1QWQiA9GLIJvNisTrQL8nZMQ7WeL4oyEFWHJjjbOdUjAs%3D&product=jira&product=confluence
