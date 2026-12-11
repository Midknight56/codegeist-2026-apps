# Step Out on real public lists: declared interests against payments to suppliers

Read on 8 and 9 December 2026. Nothing here names a person or a firm.

**Headline.** Five English NHS bodies publish two lists on their own web sites: the firms their staff declared an interest in, and the
suppliers they paid. Step Out's own name matching, run on both lists, found **138 declarations (65 firms) where a declared firm is a supplier
the same body paid**, and **133 more (103 firms) where the names are close and the keeper would be asked**. Counting the near names the
earlier code missed, the two steps together now catch about 82% of the same-firm pairs, up from about 58%. A match is not wrongdoing: NHS
bodies manage declared interests in the open, and the files do not say who approved a payment. It is the case Step Out exists for: a person's
declared firm is the vendor on an approval.

## The sources

| Body | Register of declarations (public, no sign in; robots.txt allows reading) | Payments page |
| --- | --- | --- |
| NHS West Yorkshire ICB | wyicb.mydeclarations.co.uk | westyorkshire.icb.nhs.uk, "what we spend" |
| Warrington and Halton Teaching Hospitals | whhft.mydeclarations.co.uk | northcheshireandmersey.nhs.uk, "spend by supplier" |
| Wirral University Teaching Hospital | wuth.mydeclarations.co.uk | wuth.nhs.uk, "what we spend" |
| Calderdale and Huddersfield | cht.mydeclarations.co.uk | cht.nhs.uk, "spend over 25k" |
| Cambridge University Hospitals | cuh.mydeclarations.co.uk | cuh.nhs.uk, "spending reports" |

[real-registers-sources.json](real-registers-sources.json) holds each payments file's address, size and SHA-256, so the same bytes can be checked: 96 files,
April 2024 to late 2026, 176,982 payment rows, 4,328 distinct supplier names. The registers change every day, so their date of reading is the
record. The registers list 9,996 records in all (all years, with gifts and hospitality). Only interests were opened, 2,183 of them; nil
declarations, gifts, hospitality and sponsored events were counted and left shut, because Step Out matches interests, not presents.
The reader never keeps the person's name (it drops the field before writing anything), and the files it made are not in this repository.

## The scripts

    python -I packages/engines/step-out/bench/registers_read.py <folder> wyicb wuth cuh whhft cht
    npx vite-node packages/engines/step-out/bench/spend-read.ts -- <folder>
    npx vite-node packages/engines/step-out/bench/registers-match.ts -- <spend folder> <register folder>
    npx vite-node packages/engines/step-out/bench/registers-missed.ts -- <spend folder> <register folder>

The match runs the app's own `sameName` (exact, after case, punctuation and legal endings are set aside) and `looksLike` (the near names that
only raise a question). No fuzzy match decides anything.

## What it found

| | Declarations |
| --- | --- |
| Opened (interests only) | 2,183 |
| Name a firm in the form's own field ("Outside employer", "Private practice name", "Interest with", "Company name that shares are with") | 2,127 |
| Hold a relationship or a role instead ("Father", "Self", "Secondary private employment") | 17 |
| Have no firm field filled | 39 |
| **Exact: the declared firm is a supplier paid by the same body** | **138**, from 65 firms: 67 of them a public body or NHS organisation, 71 a company, practice or charity |
| **Near: the keeper would be asked** | **133**, from 103 firms |

By body, exact and near: West Yorkshire ICB 59 and 54, Warrington and Halton 15 and 9, Wirral 34 and 25, Calderdale and Huddersfield 22 and 23, Cambridge 8 and 22.
By kind of declaration the firm field is filled for outside employment (685), private practice (587), loyalty interests (316), shareholdings (148),
and the ICB's general form (379).

## How good is the matching, measured on these names

An exact match is exact by definition. The near step was read by hand. A pair is "worth asking" when the two names could be one firm or one group.

| | First version of `looksLike` | Now |
| --- | --- | --- |
| Pairs where the keeper would be asked | 55 firms | 103 firms |
| Read by hand, worth asking | 42 of 48 (87%) | 87 of 101 (86%) |
| Same-firm pairs it missed, from a fixed random sample of 120 proposed pairs read by hand | 29 of 120 (336 firms had a candidate; about 81 missed) | 14 of 120 (287 firms had a candidate; about 34 missed) |
| Same-firm pairs caught, of all found | about 58% | about 82% |

The first version caught only a name with words added on the end. The real names differ in other ways, so the near step now also handles: a plural and
an added "NHS" ("Northfield Teaching Hospital Trust", "Northfield Teaching Hospitals NHS Trust"), words dropped from the middle, a long form and its
initials ("Primary Care Network", "PCN"), two firms written as one ("Acme and Zenith"), "trading as", an apostrophe closed up, a typing slip
in a long word, and the same words in another order. Names that share only kind-of-body words ("NHS Foundation Trust") are not alike.
Tests: `packages/engines/step-out/test/near-names-real.test.ts` (names changed from the real shapes), and the old tests all still pass.

What the near step still misses, from the same sample: a role written before the firm ("Chair of Zenith"), a trading name with a different
first word, a hospital under its merged name, and words in a different order with another word added ("Oakfield Lea Riverton", "Oakfield Riverton Lea Hospital"). All the names in these two paragraphs are made up, in the shapes the real ones had.

## What this does not show

* The proposer of missed pairs only sees names that share a word. An abbreviation or a trading name with no word in common is not in the count, so
  the 82% is an upper bound.
* "Worth asking" and "same firm" were judged by one person, with no second reader.
* The files do not say who approved a payment, so no hit is a conflict. Step Out would keep a declarer off the approval of a firm they declared.
* A declaration with no firm in its firm field (39) cannot match. Step Out has its own field for the firm, so it asks for a name.
* The first version's figures came from a read where one body's supplier cells carried a repeated word; it was fixed before the second.
