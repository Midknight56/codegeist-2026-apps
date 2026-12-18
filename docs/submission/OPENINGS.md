# The true stories and outside checks in the films (18 Dec 2026)

On 18 Dec 2026 each film got a true story after its first shot and one line checked against answers somebody else
wrote, before its end card. Every story was
read on its live source page on 18 Dec 2026 (the quote found word for word, or the fact found on the page).

## The stories

| Film | Story on screen | Source, read 18 Dec 2026 |
| --- | --- | --- |
| Before Install | The maintainer of two of the most downloaded packages: "Hi, yep I got pwned. Sorry everyone, very embarrassing." Hijacked releases of both went out that day (chalk 5.6.1 and debug 4.4.2, listed malicious on 8 Sep 2025, MAL-2025-46969 and MAL-2025-46974). Both are in `before-install/incidents.json`, blocked. | https://news.ycombinator.com/item?id=45169794 (8 Sep 2025); https://api.osv.dev/v1/vulns/MAL-2025-46969 |
| Between Queues | A member of the XWiki team, on its own forum: "I noticed a bunch of them have no Component hence do not show up in several queries." 3 fixed bugs, one a Blocker, missing from the release lists for 75 days (PROOF.md). | https://forum.xwiki.org/t/issues-fixed-with-no-component-arent-counted-or-listed-in-release-dashboards/16442 (11 Feb 2025) |
| Cold Verdict | Two trays of a new vaccine reached California at minus 92 degrees. The general in charge of delivery: the vaccine "never left the truck"; "We returned them immediately ... and we sent immediate shipments to replace those two trays." | https://www.cnbc.com/2020/12/16/covid-vaccine-us-quarantines-pfizer-shipments-in-california-alabama-after-transit-anomaly.html (16 Dec 2020) |
| Fair Count | In the Flink tracker the count pointed at one release and the share at another; six of the eight tickets behind the share were one problem (PROOF.md, tickets listed there). A real case from public records, judged by us. | https://issues.apache.org/jira/browse/FLINK (read 8 Dec 2026) |
| First Pass | A developer posted what App Review wrote: the app "doesn't sufficiently explain the use of the camera in the purpose string" (Guideline 5.1.1). | https://developer.apple.com/forums/thread/671725 (Jan 2021; read in Chrome, the page blocks scripts) |
| In Good Order | A US audit of Defense Department borrowers (service members and civilian employees) who asked for Public Service Loan Forgiveness: 287 got it and 5,180 did not, over 9 in 10 denied; the most common reasons were too few qualifying payments and missing information on the form. | GAO-21-65 (22 April 2021), https://www.gao.gov/products/gao-21-65, as reported at https://nasfaa.org/news-item/25409/Promised_Student_Loan_Forgiveness_for_Military_Members_Denied_for_Over_90_of_Borrowers |
| Loan Home | Milan's museums lent a bronze to a museum in Belgium; a trolley hit its support and it fell; the €900,000 claim was rejected; among the reasons, "No condition report was available showing the condition of the sculpture when it left Milan or it arrived at the Belgian museum." | https://www.artatlaw.com/italian-story-bad-luck-lack-diligence/ (6 June 2017) |
| Made By | An award body gave a game two prizes in December 2025, then withdrew both over generative AI use (a patch note had called the AI textures a "placeholder texture"). | https://www.pcgamer.com/games/rpg/indie-game-awards-pulls-two-awards-from-clair-obscur-over-generative-ai-use-we-have-a-hard-stance-against-gen-ai-in-videogames (21 Dec 2025) |
| My Year | An engineer's own blog: "wait, what did I do in the last 6 months?" and "I forgot what cool stuff I actually did". | https://jvns.ca/blog/brag-documents/ |
| Out for Delivery | Unchanged: the film already opens with vitro-crate keeping its patch 40 days after the fix shipped (gallery/02-the-story.png). | SOURCES.md |
| Step Out | Statistics Canada's own audit: "one instance of an employee being involved in the bid evaluation process of a procurement that included a bidder with whom the employee had previously declared a conflict of interest", declared 11 months before; "no processes are currently in place to proactively check existing conflict of interest declarations". That bidder did not win. | https://www.statcan.gc.ca/en/about/audit/pn-80590-140 |
| Support Clock | TalkTalk, 2015: an attacker reached 156,959 customers' details; the database software was so old its maker no longer supported it; the regulator's fine was £400,000. | https://www.theregister.com/2016/10/05/ico_finally_delivers_record_400k_fine_to_talktalk_over_breach/ (5 Oct 2016) |

The films name no outside brand (the video rules): the story is told without names, and the links go in the video's
description and here.

## The outside checks

| Film | Number in the film | Who wrote the answers | Total, matched, refused, wrong | Results file |
| --- | --- | --- | --- | --- |
| Before Install | 8 of 8 well known hijacked releases blocked | the public advisory lists (OSV, GitHub Advisory Database) | 8, 8, 0, 0. The app asks the same lists, so this shows the lookup works, not an independent grading | `docs/submission/before-install/incidents.json` |
| Between Queues | the same tickets for 18 of 18 rules | Jira's own search on jira.xwiki.org (10 rules) and issues.apache.org (8 rules) | 18, 18, 0, 0 | `docs/submission/between-queues/raw/xwiki-jira-rules.json`, `raw/hadoop-week-jira-rules.json` |
| Cold Verdict | 91 of 91 verdicts match each label's own storage rule | 91 US drug labels (openFDA); the records near each limit are made by our script | 91, 91, 0, 0 | `docs/evidence/cold-verdict/label-run.json` |
| Fair Count | 44 of 44 tables match | scipy 1.18.1 (largest difference 3.4e-13) | 44, 44, 0, 0 | `docs/submission/fair-count/TEST-RUN.md` |
| First Pass | 1,035 of 1,050 facts from 150 real builds | F-Droid's own index | 1,050, 1,035, 0, 15 (14 the index lists an implied permission; 1 our fault, fixed) | `docs/submission/first-pass/real-builds.json` |
| In Good Order | caught 90 of 109 unreadable photos | SmartDoc-QA's own accuracy scores (Nayef et al., CBDAR 2015) | of 109 unreadable: 75 refused, 15 "cannot tell", 19 passed unseen; of 20 readable: 13 passed, 6 "cannot tell", 1 refused | `docs/submission/in-good-order/REAL-PHOTOS.md` |
| Loan Home | 2,784 of 2,784 records match | the Met's open access list as read by Python's own csv module | 2,784, 2,784, 0, 0 (new, 18 Dec) | `docs/evidence/loan-home/second-reader.json`, script `second-reader.ts` |
| Made By | 103 of 122 long time authors found | Wesnoth's own credits file (`data/core/about.cfg`) | 122 checked, 103 matched; of 19 flagged: 5 other spellings, 3 account numbers, 2 not settled, 9 rows no match | `docs/evidence/made-by/credits-run.json` |
| My Year | backed 79 of 152 true sentences | 61 Apache contributors' own words about their own work (every sentence is true) | 152, 79 backed, 63 "Needs a look", 10 refused (wrong) | `docs/submission/my-year/REAL-SENTENCES.md` |
| Out for Delivery | when it said wait, the fix shipped within 30 days 99 times in 124 | the projects' own release and registry dates, on 280 fixes held out from every rule | 280 judged: "wait" 124 (99 out within 30 days, 25 not), "not sure" 156 | `docs/submission/out-for-delivery/studies/S5-heldout-summary.txt` |
| Step Out | none | No list of right answers written by somebody else fits its job. Tried 18 Dec: the US ethics rule's 7 worked examples (5 CFR 2635.502) turn on "reasonable person" calls the app does not model, so they were not used | | |
| Support Clock | 89 of 107 end dates match the makers' own | Python's release team, Node.js's release team, distro-info-data (Ubuntu and Debian) | 107, 89, 3 (no date shown: Node 0.8, 0.10, 0.12), 15 (other dates: 5 within 2 days, 11 within a month, the other 4 are Debian 1.1 to 2.0 from the 1990s, 91 to 388 days off) | `docs/evidence/support-clock/vendor-dates.json`, script `packages/engines/support-clock/bench/vendor-dates.ts` |
