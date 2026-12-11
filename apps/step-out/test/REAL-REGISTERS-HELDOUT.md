# Step Out's near names on bodies it was not tuned on

9 December 2026. The near name step (`looksLike`) was rewritten after reading pairs from five NHS bodies (REAL-REGISTERS.md), so its 82% there is measured on the pairs it was
fixed for. This is the same check on two other bodies. Nothing here names a person.

**Headline.** On Chelsea and Westminster, a body no rule was made from, the two steps together caught **14 of 22** same-firm names (**64%**, an upper bound), and every near
name they raised was worth asking (6 of 6). On The Christie the first read caught 7 of 12 (58%); a trading name rule was then added from that body's own misses, and it caught
8 of 12 (67%) on the same pairs, which is no longer a held-out number.

## The data

| | The Christie NHS Foundation Trust | Chelsea and Westminster Hospital |
| --- | --- | --- |
| Register (public, no sign in), read with `registers_read.py` | thechristieft.mydeclarations.co.uk, list pages 1 to 78 of 211: 375 interests opened, 131 name a firm | chelwest.mydeclarations.co.uk, list pages 1 to 43 of 65: 337 interests opened, 323 name a firm |
| Payments | The Christie's monthly "spend over £25,000" files from May 2024 on: 32 files, 4,090 rows, 280 supplier names | Monthly "expenditure" files January 2021 to April 2023 (the newest the body publishes): 28 files, 3,494 rows, 325 supplier names |
| Sources and SHA-256 of every file | [real-registers-heldout-sources.json](real-registers-heldout-sources.json) | the same file |

Both reads were stopped early because the register reader takes about 40 seconds a page. One person read the pairs, with no second reader.

## What it found

| | The Christie, first read | The Christie, after the trading name rule | Chelsea and Westminster |
| --- | --- | --- | --- |
| Exact: the same name as a supplier paid | 1 firm (3 declarations) | 1 firm | 8 names |
| Near names raised for the keeper | 6 firms | 7 firms | 6 names |
| Near names worth asking, read by hand | 6 of 6 | 7 of 7 | 6 of 6 |
| Same-firm names missed, read by hand from the pairs the proposer offered | 5 | 4 | 8 |
| Caught of all same-firm names found | 7 of 12 (58%) | 8 of 12 (67%) | 14 of 22 (64%) |

What the misses are, on Chelsea and Westminster: a hospital named under its owner's group ("HCA The Lister Hospital" for "HCA Healthcare UK", in four spellings), "St" for
"Saint" ("Guy's and Saint Thomas'" for "Guy'S And St Thomas"), a trading name ("Xyla" for "ICS Operations Ltd T/A Xyla Elective Care"), two firms in one line
("medica, 4ways" for "Medica Reporting Ltd (Medica Group)"), and a name with a word changed ("Liverpool University Hospital Foundation Trust" for "Liverpool University
Hospitals NHS FT"). On The Christie they were trading names that begin with another word ("HCA Christie"), a role before the firm and several firms in one line. The rule
added after The Christie read (every word of the shorter name is in the longer one, in another order, with at most three words more) caught "HCA Christie"; it did not catch
the Chelsea and Westminster misses. Two more rules were added after reading those misses: the next section gives both scores, and 14 of 22 is the held-out one.

## After two more rules (9 December, second read)

Two rules were added after reading the Chelsea and Westminster misses, so this is no longer a held-out number: a short form is one word ("St" is "Saint", "Univ" is "University", "Mt" is "Mount"), and two names that differ only in the kind-of-body words ("NHS", "Foundation Trust", "FT"), the spelling of a word or the order are asked about. A name with a word the other lacks is not ("The London Clinic" and "Schoen Clinic London" stay apart, as do "University of Liverpool" and "Liverpool University Hospitals").

| | Before | After |
| --- | --- | --- |
| Chelsea and Westminster, near names raised (declarations) | 12 | 14 |
| Same-firm names caught of 22 | 14 (64%) | 16 (73%) |
| New questions worth asking, read by hand | | 2 of 2 ("Liverpool University Hospital Foundation Trust", "Guy's and Saint Thomas' NHS Foundation Trust") |
| The Christie, near names raised (declarations) | 8 | 8 |

Still missed: a hospital under its owner's group ("HCA ..."), a trading name with no shared word ("Xyla"), two firms in one line ("medica, 4ways"). A third body, read after these rules were fixed, is still owed: it needs a register on the same reader and a published payment file with it.

## What this does not show

* Two bodies, 712 declarations, 34 same-firm names: 64% could be 45% or 80% on another body. We report 82% (five bodies, tuned), 58% to 67% (The Christie) and 64% (Chelsea and
  Westminster), and they do not agree.
* The proposer of missed pairs sees only names that share a word, so every figure is an upper bound, as in REAL-REGISTERS.md.
* "Same firm" was judged by one person. "HCA The Lister Hospital" for "HCA Healthcare UK" is a judgement (a hospital owned by the group).
* The payments are not from the same months as the registers (Chelsea and Westminster's are 2021 to 2023), so a firm paid then and declared now still counts as a pair.
* The payment files do not say who approved a payment, so no match is a conflict.

## Run it again

    python -I packages/engines/step-out/bench/registers_read.py <folder> thechristieft chelwest
    npx vite-node packages/engines/step-out/bench/heldout-spend-read.ts -- <spend folder>
    npx vite-node packages/engines/step-out/bench/registers-match.ts -- <spend folder> <register folder> list
    npx vite-node packages/engines/step-out/bench/registers-missed.ts -- <spend folder> <register folder>
