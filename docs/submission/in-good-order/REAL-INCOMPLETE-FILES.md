# How often a real file is closed because it is incomplete

Source: the public US mortgage application data (HMDA) for 2024, read through the CFPB data browser
(`https://ffiec.cfpb.gov/v2/data-browser-api/view/nationwide/aggregations?years=2024&actions_taken=<code>`).
The meaning of each code is the data field list, `action_taken`: "5 - File closed for incompleteness"
(`https://ffiec.cfpb.gov/documentation/publications/loan-level-datasets/lar-data-fields`). Read on 9 Dec 2026.
Script: `packages/engines/in-good-order/bench/hmda-incomplete.mjs 2024`.

| Code | What happened to the application | Applications | Share |
| --- | --- | ---: | ---: |
| 1 | Loan originated | 6,197,085 | 57.48% |
| 2 | Approved, not accepted | 361,232 | 3.35% |
| 3 | Denied | 2,103,462 | 19.51% |
| 4 | Withdrawn by the applicant | 1,538,273 | 14.27% |
| 5 | File closed for incompleteness | 581,940 | 5.40% |
| | All applications (codes 1 to 5) | 10,781,992 | |

What it shows: in 2024, 581,940 of 10,781,992 US mortgage applications (5.4%) ended because the lender could not get the
documents it needed. Each is a case where a person asked for more and did not get a usable answer.

What it does not show: it does not say how many files were unreadable (a blank page, a locked file, a blurred photo) and
how many were never sent. It is mortgages, not claims or onboarding. Purchased loans (code 6) are not applications and are left out.
The length of one chase is measured on a public tracker, not on a document desk: MongoDB's Jira (jira.mongodb.org), every stay in the status "Waiting For User Input" or "Waiting for Reporter" from 16 December 2024 to 15 December 2025. 312 stays on 222 work items: median 2.3 days, mean 8.4, a quarter 13.8 or more, 130 under one day. Script: `packages/engines/in-good-order/bench/chase-days.py`; numbers: `real-chase-days.json`. The cost of one contact is a published range for a 10-minute service desk ticket ($10 to $25, Rumburg, HDI, 2017, thinkhdi.com/library/supportworld/2017/metric-of-month-service-desk-cost-per-ticket). Counting one chase as one contact is our assumption. The 4.8% of public PDFs with a blank page is the rate for published documents, not for a desk. On 150 real phone photos the blur check passes 19 of the 109 that text recognition could not read (REAL-PHOTOS.md).
