# Cold Verdict on real data

Read on 8 December 2026. Every number below comes from a script in `docs/evidence/cold-verdict/`. Sources are open data; two are public records of research, one is a federal regulation.

## 1. What real labels ask for

**Source.** openFDA drug labels (public domain, CC0), fetched 8 December 2026 by `fetch-labels.py`: all 1,381 US labels that name a refrigerator in their storage text.

| Step | Count |
| --- | --- |
| Labels read | 1,381 |
| Distinct products kept at 2 to 8 degrees (openFDA changes daily; these are the labels of that day) | 623 |
| Of these, a sentence that gives time out of the fridge for the product itself | 326 |
| Drawn with a fixed seed and read by hand | 120 |
| Of these, about the stored product (not a diluted or opened one) | 104 |
| Distinct products among those | 91 |

The sort of each of the 120 is in `label-sort.json`, with the sentence it rests on. The counts come from `count-labels.py`. The sort is by hand; the counts of "one time", "not back" and "days" after it come from rules in the script. The error is that of a sample of 91, and a different seed would move each percentage by a few points.

| What the label asks for | Products | Share |
| --- | --- | --- |
| Hours at a temperature, nothing else | 39 | 43% |
| One period out only ("single period of up to 30 days") | 28 | 31% |
| Not back in the fridge once out | 34 | 37% |
| Days counted from the day it was taken out | 8 | 9% |
| A total over several periods ("a total of 21 days") | 8 | 9% |
| Also capped by the expiry date, whichever is first | 9 | 10% |
| May go back to the fridge once, within 24 hours (one label) | 1 | 1% |

The shares overlap. 52 of 91 (57%) ask for a handling rule besides hours.

**Each label run through the engine.** `run-labels.ts` takes the sentence of each of the 91 products and types its allowance as the agent would: bands as text, handling rules as text. It sends that through `proposeProfile` (the agent's own action), accepts it, then judges 3 to 5 made logger records per product (336 in all, from six kinds): just inside the label's hours (Release), just over (Hold, rule 6a), 2 hours hotter than the label allows (Hold), and where the label says so a second time out, a return to the fridge, or a record that runs past the days (each Hold). The records are made by the script. The labels are real. Result in `label-run.json`:

| | Products |
| --- | --- |
| The engine took the allowance | 91 of 91 |
| Every made record got the verdict the label asks for | 91 of 91 |
| The whole rule held, with nothing for a person to add | 81 of 91 (89%) |
| Taken, with one part a person holds (the printed expiry date, or Curosurf's one return) | 10 |
| The label gives no temperature number, so 25 degrees was taken and a person confirms it | 14 |

The hand count above and the engine run agree: 81 of 91 can be written into a profile in full.

**Two faults the run found in the first count.** "Discard if frozen more than once" (5 products) had been counted as "one time out only". It is about freezing. Curosurf's "do not warm and return it more than once" had been counted as "not back". It lets the product go back once, which the engine cannot hold, so a person holds that part. The shares above are after both fixes. Before them the page said 64% asked for a handling rule and 33 of 91 were held by hours alone. The figures are now 57% and 39 of 91. The CUVITRU row was also read by hand: its first long sentence gave the 36 months in the fridge, and the time out is 24 months at room temperature.

**What changed in the app because of this.** Before, a profile held hours per band, a longest stretch and bands not allowed. That fully holds the whole rule of 38 of the 91 (42%). A profile now also holds three handling rules, carried over every record of a lot: one time out only, not back in the fridge once out, and a number of days from the first time out. With them, the whole rule of 81 of 91 (89%) can be written into a profile.

**What no logger alarm does.** A logger alarms on a limit it was given for one trip. "Do not put it back" and "one time only" are facts about the life of a lot over every trip and every file. They need the lot, not the trip.

## 2. A hospital plasma freezer, as published

**Source.** "MHUTEMP, Plasma freezer dataset", Zenodo, DOI 10.5281/zenodo.22980654, CC BY 4.0. File `ULT26_001_Group1_clean.csv`, 3,780,662 bytes, SHA-256 `51887e2d5a26c688f7a52a5f90509ab8353b585a61a0c62660175cce54f350eb`. One reading a minute, 21 August to 8 September 2026.

**Rule.** United States 21 CFR 640.34: fresh frozen plasma is "stored at −18 °C or colder". It is inspected for thawing when it is issued, and its containers need not be stored in a way that shows thawing "if records of continuous monitoring of the storage temperature establish that the temperature remained at −18 °C or colder".

| | |
| --- | --- |
| Readings in the file | 26,073 rows |
| First try, nothing chosen | "Cannot judge: the file does not say Celsius or Fahrenheit. Choose one." The reader does not guess a unit. |
| Two rows with a time and an empty temperature | The whole file was turned down. This was a fault found by the real file: the safe rule was right, but a person had no way to say "leave these out". They now do, on the column screen, and the record says how many rows were left out. |
| After a person chose Celsius and to leave those 2 rows out | 26,071 readings, warmest −28.2, coldest −32.1 degrees. Verdict: Release, rule 7. No time outside the range. |
| Time with no readings | 2 minutes, in 1 gap |

The columns were read from the file's own headers (`datetime`, `dsTemperature`). The headers name no unit, so a person chose Celsius.

## 3. 31 household fridges, as published

**Source.** "IoT fridge 1-32 temps FULL.xlsx", University of Lincoln and partners, figshare DOI 10.6084/m9.figshare.4135554.v1, 10,176,856 bytes, SHA-256 `140eecdbac144069898d59a9ecb0df974ffd589ed6013908c32e72e237fa83ad`. The record names no licence, so the file is not kept in this repository: the converter (`fridges-to-csv.py`) and the link are. Three sensors in each of 31 fridges, one reading every 2 minutes for about 8 days: 93 logger files. They are home fridges, not pharmacy stock, and are used here only as real refrigerator behaviour.

**Rule.** A refrigerated antibody's US label (openFDA): 2 to 8 degrees, 7 days in all up to 30 degrees, do not freeze.

| Fridges (31) | Count |
| --- | --- |
| Where some sensor reached 0 degrees or below | 19 |
| Where some sensor read under 2 degrees | 24 |
| Where some sensor read over 8 degrees | 28 |
| That stayed inside 2 to 8 at every sensor | 0 |

| Logger files (93) | Count |
| --- | --- |
| With any reading outside 2 to 8 (what a plain alarm flags) | 84 |
| Of those, inside the label's own allowance, so Release | 43 |
| Hold, rule 4 (time frozen, or at a temperature the label gives no allowance for) | 41 |
| Release, rule 7 | 52 |

A plain alarm would send 84 files to somebody. The label's own rule says 43 of those are inside what the maker allows, and 41 are held for a real reason.

## 4. The same lot, as three tools answer it (a constructed test)

This is a constructed test, not a rate seen in practice: three real household fridge logs are joined end to end as if they were shipments of one lot, and their dates are moved. It shows the arithmetic of a lot limit on real temperature curves. No real pharmacy lot is measured here.

`run-lots.ts`, on the 93 real fridge logs of section 3. A log that is inside the label's allowance when judged alone (52 of 93) is a shipment that passes by itself. Three of them, from three different fridges, are laid end to end as one lot of three shipments (the dates are moved on, no reading is changed). That makes 17 lots. The rule is the label of section 3: 2 to 8 degrees, 7 days (168 hours) in all up to 30 degrees, no freezing.

| Of 17 lots of three shipments | Count |
| --- | --- |
| A plain logger alarm: at least 2 of the 3 raised an alarm | 17 of 17 |
| Each shipment judged alone against the label: all three Release | 17 of 17 |
| The lot, in Cold Verdict: Hold, rule 6a (more than 168 hours added) | 10 of 17 |
| The lot, in Cold Verdict: Release | 7 of 17 |

So in 10 lots every shipment is fine by itself, every logger raised an alarm or passed its own check, and the lot is over what the maker allows. The hours added in those ten run from 168.3 to 440. A spreadsheet that adds the three columns gets the same number only if a person types each file's hours in the right band and does not count a file twice. We did not time a person at that.

## 5. One lot, counted by hand against a spreadsheet and a vendor's report

The lot is L-2291 of the example (three shipments, 192, 240 and 240 readings every 30 minutes; the maker's limit is 72 hours above 8 and up to 15 degrees). The example is written by us. What the vendors show comes from their public guides.

| | Sensitech TempTale GEO (monitor guide T83006738, October 2026) | Controlant shipments, temperature (support site) | A spreadsheet | Cold Verdict |
| --- | --- | --- | --- | --- |
| What it shows for a trip | The trip summary cycles through "Average temperature", "Minimum", "Maximum", "Total time above high limit" and "Total time below low limit" | "Number of shipments with excursions", the excursion type ("Above limits", "Below limits", "Above and below") and the time to the first excursion | Whatever somebody types: 192, 240 and 240 rows to read, 147 of them above 8 | Hours in each band for each file: 26, 31 and 19 |
| Adds the trips of one lot | Not stated in the guide, which describes one monitor | Not stated on the page; its figures count shipments | By hand: 73.5 hours (147 rows times half an hour) | 76 of 72 allowed hours, Hold, rule 6a |
| Steps a person does | Read 3 monitors, add 3 numbers, compare with the letter | Open each shipment, add by hand | Open 3 files, filter, count, add, compare: about 11 steps | Press "Load lot L-2291" and read the stamp (to judge a new file: choose it, name the lot) |

Two things show in the counts. First, rows times the interval gives 73.5 hours; the app's rule counts the time between a reading in range and one out of range as outside, which gives 76. Both are over 72 here, but they are not the same number, and a lot near its limit can fall on either side. Second, a count of rows above 8 cannot tell the band above 15 (12 hours allowed) from the band above 8, unless the person splits them.

**What exists in none of the three.** The handling rules of a label carried over every record of the lot (one time out only, not back in the fridge, days from the first time out), a discard reading that stays with the lot, the same file counted once, the look ahead ("what would 5 more hours at 10 degrees do to this lot": 81 of 72), and a note from an agent that is refused when a number is not in the result of the code.

The vendor guides are summarised here for their trip screens and shipment pages only. Other products of the same vendors, and other report types, may do more. We read only the two pages and have not tested any vendor software.

Sources: Carrier, ["TempTale GEO X, XE, XP, XEP user guide"](https://www.shareddocs.com/hvac/docs/2000/Public/08/t83006738-temptale-geo-x-xe-xp-xep-user-guide.pdf), T83006738, October 2026; Controlant support, ["Shipments 3 Temperature"](https://support.controlant.com/en/20956-25876-shipments---3---temperature.html).

## 6. An audit figure we do not use in the write-up

US Department of Health and Human Services, Office of Inspector General, "Vaccines for Children Program: Vulnerabilities in Vaccine
Management", OEI-04-10-00430, June 2012. Read on 9 December 2026 at https://oig.hhs.gov/oei/reports/oei-04-10-00430.asp, under "WHAT WE
FOUND":

> Although the majority of storage temperatures we independently measured during a 2 week period were within the required ranges, VFC
> vaccines stored by 76 percent of the 45 selected providers were exposed to inappropriate temperatures for at least 5 cumulative hours
> during that period.

It is about storage at providers in 2012, not about shipments, and it says nothing about any lot. That limit is why the write-up does not
rest on it.

## 7. What vendors document about adding up time out of the fridge (read on 9 December 2026)

Their own pages and manuals. We tested no vendor software, and other pages of theirs may say more.

| Source | What it says |
| --- | --- |
| [ELPRO, elproVIEWER operation manual](https://shop.elpro.com/daten/img/Documents/Operation%20Manuals/Software/OM_elproVIEWER_EN_web.pdf), page 12 | "A joint assessment re-combines the stability budget distributed across several transit periods. In this way, the stability budget remaining unused from previous transits is credited to a transit that failed to maintain the alarm conditions." |
| [ELPRO, article on an elproVIEWER release](https://www.elpro.com/en/learn/new-elproviewer-release-smarter-faster-data-analysis) | "Users can also combine data from up to 16 reports to calculate batch stability or mean kinetic temperature (MKT)" |
| [TrueCold, time out of refrigeration page](https://www.truecold.io/landing/time-out-refrigeration-monitoring) (a marketing page, not a manual) | "Automated TOR calculations for every batch" |

So a total across shipments exists elsewhere, and Cold Verdict does not claim to be the first to add one. On the pages read we found
none that applies a drug label's handling rules (one time out only, not back in the fridge, days from first removal) across records, and
none that checks text written by an AI against the computed result.

## 8. A logger maker's own sample report (read on 9 December 2026)

Tempnote Pvt. Ltd., "T32 Sample Report", a 4 page PDF linked from the maker's product page:
https://www.tempnote.com/wp-content/uploads/2025/03/T32-Sample-Report.pdf (18,847 bytes, SHA-256
`281d661a2bbe92ca3ac54d42eb7e6d983b9d3d74a40f1c41e7ebcbab3577e596`). The file is not copied here: we saw no permission to pass it on.

* **The first try failed.** The app said "No table of readings was found in this PDF". The report writes a comma between date and time
  and a different degree sign. The reader was fixed, with a test made for that layout (`pdf-comma-and-ring.test.ts`).
* **After the fix:** 1,161 readings read out of the 1,161 the report says it holds, in Celsius. The app asked whether the dates are day
  first or month first (the report says day first).
* Judged against the fridge example of the AJOVY label: Hold by rule 4, with 2.2 hours below 0 degrees.

This is a maker's sample file, not a shipment of a medicine, and it was run through the engine on a computer, not on a Jira site.

## 9. What Health Canada says about excursions

"Guidelines for environmental control of drugs during storage and transportation" (GUI-0069), issued 24 August 2020, read at
https://publications.gc.ca/collections/collection_2020/sc-hc/H139-8-2020-eng.pdf (the site labels it archived).

* Section 5.1, item 7 (storage): "All excursions must be investigated and any decision to retain or dispose of affected stock must be
  based on evidence such as stability data, with technical justification."
* Section 5.4, item 4 (receiving): "Excursions or damaged shipments must be investigated and communicated to the person (usually the
  MAH) having sufficient information to make a decision to accept or reject affected stock. Such decisions must be based on evidence."

We found no guide that says in so many words that hours must be added up across the shipments of one lot, and we do not claim one does.

## Limits

* The label sort is a sample of 120 by hand. The three handling rules were added after it, because of it. The 81 of 91 comes from running each label through the engine (section 1); the records that test it are made by the script, and the time and temperature of each label are read from its sentence by a script and checked by reading all 91 lines.
* Fridges 1 to 22 of the workbook give a weekday and a time and no date. Their dates are counted from a Tuesday, 5 January 2016. Fridges 23 to 32 carry their own dates.
* The workbook is titled 1 to 32 and holds 31 fridges: one number has no data sheet.
* No logger report from a real medicine shipment is in this folder. The one maker's file read (section 8) is the maker's own sample. The plasma log is from a hospital project's own sensor.

## Run it again

`fetch-labels.py`, `count-labels.py`, `fridges-to-csv.py`, `run-logs.ts`, `run-labels.ts` and `run-lots.ts` each carry their commands at the top. `label-run.json` and `lot-run.json` are the saved results of the last two.
