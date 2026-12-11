# Loan Home on real data

Read on 9 December 2026. Scripts and files are in `docs/evidence/loan-home/`.

## 1. How big a museum's loans are, from its own published lists

**Source.** "Museums loans", Leeds Museums and Galleries, on Data Mill North, Open Government Licence v3.0. Four files, kept here as published: short term and long term loans out, for 2016 and 2017 (`count-loans.py`).

| Loans out | Loans listed | Objects | Median objects per loan | Loans of one object | Largest loan |
| --- | --- | --- | --- | --- | --- |
| Short term, 2016 | 89 | 289 | 1 | 46 | 33 |
| Short term, 2017 | 87 | 805 | 2 | 38 | 214 |
| Long term, 2016 | 55 | 263 | 2 | 24 | 59 |
| Long term, 2017 | 33 | 190 | 1.5 | 16 | 59 |

Counts use the loans that give a number of objects (a few rows give none).

**What this says.**

* One museum service sent 805 objects out on short term loans in 2017. Going out and coming back, each object needs at least two condition checks: about 1,600 checks in a year.
* Using the published figures that the write-up already cites (a 2024 survey of 65 museums: a median of 15 minutes of loan paperwork per object going out and 20 coming in), that is about 470 hours of loan paperwork in the year for this one service. The minutes are the survey's, not Leeds' own. We have not measured Loan Home's effect on them.
* The median loan is 1 or 2 objects. Nearly half the loans are of one object. The 12 object loan in our sample is larger than a usual one, and a loan of one object works the same way.
* The largest loan, in 2017, is 214 items. A list import reads 200 at a time, so that loan goes in as two lists. The screen now says so.

**What the published lists do not hold.** Their columns are: loan number, borrowing institution, objects, number of items, visitor figures, whether there is a catalogue, and a date for each month. There is no column for the condition of an object, for who looked, or for what changed. That record lives elsewhere, on paper or in another system. It is the record Loan Home keeps.

## 2. A real collections list, as a real museum writes it

**Source.** The first 1,500,001 bytes of the Metropolitan Museum of Art open access list of objects, CC0, SHA-256 `b5e68d1f1299f25030c3479e10bb24a2499dcefddb48190da285c6dae2630e56` (`read-real-list.ts`, which holds the command to fetch it): 2,784 real records.

| | Before | After |
| --- | --- | --- |
| The first list of real rows | Refused: "The first line must name the columns Number and Description". The real list calls them Object Number and Title. | 200 of 200 read |
| Records that have a line break inside a cell | The old reader cut a row at every line break, so each of these would have been split in pieces | 255 of 2,784 (9.2%) read as one row each |
| All 2,784 records, in lists of 200 | 0 added: the first line is refused | 2,784 added, 0 problems |

Two faults came from the real file. A real list does not use our column names, and 9.2% of its rows have a cell that runs over several lines (the measures of a silver vase, for example). Both are mended and tested with real rows (`real-catalogue.test.ts`). The import now knows Object Number, Accession Number and similar for the number, and Title or Object Name for the description.

It does not read the dimensions: the real list holds them as text, such as "24 3/8 x 14 5/8 x 5 1/8 in. (61.9 x 37.1 x 13 cm)", in an order that differs between museums, and the app does not guess. A person types the size.

## Limits

* The Leeds lists are 2016 and 2017 and say nothing about damage. They size the work, not the harm.
* No real condition report or loan packet of a museum is public. Public condition photographs of loan damage were not found, so the pictures in the app remain the licensed public domain photographs of the museum above.
* The British Museum's Freedom of Information reply about items lost or damaged in transit could not be read by script (the site answers a script with HTTP 403), so it is not used.

## A published case about a missing condition report

Source: Pierre Valentin, "Italian story: bad luck, lack of diligence", Art at Law (artatlaw.com), published 6 June 2017. Read on 9 December 2026.

The page reports a Milan court's decision on a loan: Milan's city museums lent a bronze by Umberto Boccioni to the Museum of Ixelles in Belgium; during the exhibition an employee hit its support with a trolley and it fell; proceedings began in March 2011; Milan claimed €900,000 for the loss in value, according to Art at Law; "After legal proceedings lasting more than 6 years, the Milan Court rejected the claim." On the damage the page says: "the judge found that the Comune had failed to show the extent of the damage caused by the loss. No condition report was available showing the condition of the sculpture when it left Milan or it arrived at the Belgian museum. There was evidence that cracks and other defects had been developing on the surface of the sculpture before the incident at the Belgian museum." The court also held that the sculpture, owned by a public body, had no market value under Italian law, so a loss in value could not be set; that is a separate ground and is not about condition reports.

What it shows: a lender could not prove the extent of a damage on a loan because no condition report existed at departure or arrival. What it does not show: that a report would have changed the result (the court gave a second ground), or anything about a loan in a Jira site. It is one lawyer's summary of a judgment, not the judgment.

What came after: Chiara Campo, "Danni a opera di Boccioni, i soldi dopo 17 anni", Il Giornale, 31 January 2020, read on 9 December 2026 (https://www.ilgiornale.it/news/milano/danni-opera-boccioni-i-soldi-17-anni-1819374.html). The paper reports that the first court had rejected the claim in March 2017, that talks started again while the appeal was under way, and that the city was to receive nearly €280,000: €229,000 from the Belgian town of Ixelles and €50,000 on the Italian side. So the case did not end with the first judgment. A second source with a different fact pattern, a US sculpture lent to galleries and returned with fingerprint marks, turned on when the marks were first written down in a condition report; we did not read its court papers and do not rely on it.

## Sources and build notes

Arts Council England, Government Indemnity Scheme guidelines for national institutions, January 2016, 2.25 and 2.28. National Endowment for the Arts, Domestic Indemnity Instructions FY27, section 5d. UK government, Museums Partnership Report, 15 July 2021. CIDOC survey, 13 January 2024. A Forge app in React and TypeScript with a separate rules engine; no paid model calls. The sample photographs are public domain (CC0 1.0), listed in `apps/loan-home/ASSETS.md`; the return pictures are our copies with marks drawn on, and the loan, the museums and the damage are made up.

## What two condition report products document (read on 9 December 2026)

Public pages only. We tested neither product, and other pages of theirs may say more.

| Product | Pages read | What the pages say |
| --- | --- | --- |
| Articheck | 5 pages of articheck.com: digital condition reports, Transit Hub, questions and answers, shippers, museums | "Past reports and checks build a chronological condition history for each object", "showing what is new and what has always been present", and "Create a chronological record of an artwork's journey using Transit Checks." |
| Gallery Systems (TMS) | 4 pages of gallerysystems.com: conservation documentation, Conservation Studio, the product suite, TMS Collections | Condition reports linked to objects and loans; conservators can "highlight areas of damage" on images |

On those pages we found no statement that the product works out between which two checks a new mark appeared, and none that it says when
no check was made in between. That is the one thing Loan Home adds to a record of checks: from the looks on file it names the stretch,
and where nobody looked it names every stretch the mark could belong to.
