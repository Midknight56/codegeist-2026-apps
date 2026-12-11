# The PDF checks on 484 real public documents

Run on 9 December 2026. The app's own code (`testFile`, with pdf.js as it runs in a Forge function: no page renderer), nothing else.

**Headline.** In 484 real PDFs (12,789 pages) collected from public web sites, the checks passed 448 files (92.6%), refused 23 (4.8%) and said "cannot tell" for 13 (2.7%).
Every refusal was a blank page. A second program (PyMuPDF), run on the same files, agreed that 36 of the 55 refused pages hold nothing at all, and a sheet of 12 of the other 19
pages (the rest are in the same files) shows a page with only its page number, which the app calls blank by design. I found no wrong refusal. A file took a median 44 ms to check, 375 ms or less for 95 files in 100, and 2.6 seconds at most.

## The data

| | |
| --- | --- |
| Source | GovDocs1, a research set of about a million files taken from .gov web sites (Garfinkel, Farrell, Roussev and Dinolt, DFRWS 2009). https://digitalcorpora.org/corpora/file-corpora/files/ |
| Blocks used | `000.zip` (486,762,106 bytes, SHA-256 `7fb4673ac1905a3ed16a9c5780a70c729c3abc575b06c155b7042b91fa5946aa`) and `001.zip` (290,926,059 bytes, SHA-256 `bb3d9c7a68c00b5da108a5614efd2922b53604a6824324f6ab392282d786e384`), from https://digitalcorpora.s3.amazonaws.com/corpora/files/govdocs1/zipfiles/ |
| Files | all 484 PDFs in the two blocks, with no choosing |
| Pages | 12,789 |
| Kept | the files are not in this repository |

These are published documents, not the files customers send. They show how often real PDFs have a page that fails the checks, and that the checks are quick. They do not show what a customer desk will see.

## What the checks said

| | Files |
| --- | --- |
| Pass | 448 (92.6%) |
| Refused (a blank page, T4) | 23 (4.8%), 55 pages in all |
| Cannot tell | 13 (2.7%): 7 hold a picture the PDF reader could not decode, 3 have more pages than the limit, 3 have a page with only a little drawing |
| Locked, or would not open | 0 (public files are not locked) |
| Other refusals (too few pages, wrong kind) | 0 (no slot asked for them) |

The 55 refused pages, read two ways: **36** have no text, no picture and no drawing (PyMuPDF and the app agree); **19** hold only a page number such as "34" or "- 116 -" (the app's rule is that a page number is not content; a sheet of 12 of them shows nothing else on the page, and the other 7 are in the same files).

## What this found in the app, and what was done

The first run, with the old limit of 40 pages checked per file:

| | First run | After the fixes below |
| --- | --- | --- |
| Pass | 394 | 448 |
| Refused | 19 | 23 |
| Cannot tell | 71 | 13 |

* **A full page scan was called blank.** 3 pages of one file were refused as blank, and they hold a whole printed page. pdf.js drops a picture it cannot decode (here a CCITT fax scan) and leaves only "save, transform, restore". A page that moves something into place and then draws nothing is now "cannot tell: open and check this page by hand". A hand made PDF with the same fault is in `packages/engines/in-good-order/test/picture-pages.test.ts`.
* **79 of the 484 files (16%) had more pages than the limit of 40**, so the app could say only "cannot tell" for them. A page took 4.7 ms on average, so the limit is now 200 pages and 10 seconds, whichever comes first, and the file says how far it got. That left 13 files at "cannot tell" instead of 71, and 5 more files were refused for a blank page past page 40.

## What this does not show

* Public documents, not customer uploads. A customer's file is more often a phone photo or a scan, and the photo check has its own measure (REAL-PHOTOS.md).
* A page with only its page number is called blank. A person who sends a page of a signed form with a page number and nothing else would be asked about it.
* The 13 "cannot tell" files are the app saying so, not a pass.
* Time is on a desktop computer, not inside Forge.

## Run it again

    python -I unzip each block's PDFs into one new folder
    npx vite-node packages/engines/in-good-order/bench/real-pdfs.ts -- <that folder>
