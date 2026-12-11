# Cold Verdict: a guide for the judge

**Install:** [Install Cold Verdict](https://developer.atlassian.com/console/install/e972de71-31ee-46ae-abbb-14c5100c9be4?signature=AYABeKASi8CxGGDCKA1sxcVKrUgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDEm5LfEmZFP2bVPLAgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOZpPiUWyxZNfWGXaLuQL4z%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKqiCWfDhL%2FVHAXa%2FCccp3ykMTBN1jNwgI%2BtssfMY8nHk%2FWy3NbJOi0zI0pi1DlX8uP4apaGbQyIVjDuU4Xgk7Nz5E%3D&product=jira) (you need to be an organization admin, because of its Teamwork Graph permissions; Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The Marketplace listing is not live yet. The Forge docs ("Distribute your apps", "Restrict installation links") say a link stops working only when the app's owner generates a new one or stops sharing; they give no time limit. The same link is in `docs/submission/cold-verdict/INSTALL.md`.

"Presentation view" (Settings) is for sharing a screen: it shows plain words in place of outside names and hides the data banners. Numbers and behaviour do not change, and you can leave it off.

## Install

Use the installation link. The Atlassian Marketplace listing is not live yet.

1. Open the install link above, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site and Jira. Accept the permissions.
3. Open the Apps menu in the top bar and pick Cold Verdict. If the site asks, press "Allow access". No project and no outside account is needed.

## The main path, 6 steps

1. Press "Load lot L-2291". It loads one product, one lot and three temperature records.
   Expect: on top, "Held: NWD-103" with its rule and "What this lot can still survive". Below it: NWD-101 "1 excursion. 26 of 72 allowed hours used. 46 hours left. Release.", NWD-102 "1 excursion. 57 of 72 allowed hours used. 15 hours left. Release.", NWD-103 "3 excursions. 76 of 72 allowed hours used. Hold for quality."
2. Open NWD-103.
   Expect: "Rule 6a. The lot's total in the band above 8 and up to 15 degrees is over its allowance." Below it, the temperature line with 3 stretches outside the range.
3. On the same screen, open "More" at the foot of the record. Under "Check a note", press "Try: the lot may be released", then "Check the note".
   Expect: it is turned down, because the code says hold. This is the same check that every note from the agent must pass.
4. Open "Lots". Under "Plan the next trip" give 5 hours at 10 degrees.
   Expect: "81 of 72 allowed hours used. Hold for quality."
5. Open "Holds". Choose "Reject" and write a reason. Below the form you may open "Send it to a project" and press "Find my team" first (it names your team from the Teamwork Graph; with no team on record it says so, and lists the groups people made for you, if any). Then press "Record the decision".
   Expect: the hold under "Decided" with your name and "The code said: Hold for quality, rule 6a".
6. Your own file. In "Settings", clear the loaded lot (one button), then open "Records". The first form asks for the hours your maker's letter allows above 8 degrees (for the try, 48) and the letter's name: type them and press "Accept as (your name)". Give a lot number and choose any logger file (CSV, text or a PDF with a table of readings).
   Expect: the first answer is a verdict, with the hours used and left. The app proposes no number of its own. If you choose the file first, the record shows rule 2 (no allowance on file) and asks for the same hours there.

That is the product. Everything below is optional.

## If you have time (about 10 minutes more)

None of this is needed to judge the main path.

### A published vaccine label

On "Product" press "Add another product". Label range 2 to 8. Add three bands: above 8 up to 25 with 72 hours; above 0 up to 2 with 72 hours; above 25 ticked "Not allowed". Discard below 0. Source: "GARDASIL 9 prescribing information, section 16". Save and accept. These are the label's own limits; "Longest one stretch" stays empty because the label gives none. Delete the allowance afterwards.

### A file that is not tidy, and a reject

With the lot loaded, open "Records" and press "Judge a file". Give lot L-2291, save these lines as `untidy.csv` and choose it. They have lines above the table, semicolons, and a comma in each number.

```
Device report;unit 7
Trip;depot to clinic
Date;Time;Temperature C
2 Apr 2026;08:00:00;5,0
2 Apr 2026;08:30:00;1,2
2 Apr 2026;09:00:00;-0,8
2 Apr 2026;09:30:00;3,9
```

Expect: "A reading of -0.8 degrees. The profile says discard. Reject." and rule 3.

A logger's PDF report that holds its readings as text is read the same way. A scanned one is refused, with the reason.

### The full allowance

For more temperature ranges, discard readings, handling rules or a team that takes the holds, open "Product".

### In Jira

* Attach a logger file to a work item, open it, press the app button beside the plus and pick Cold Verdict. Give the lot and press "Judge" and the file name.
* On "Holds", pick a project and press "Open a work item". The decision you record is written there as a comment.
* "Settings", "Notice new logger files": give a project key. A file attached there is listed on "Records" until somebody judges it.

### Rovo and outside tools

* In Rovo chat pick the agent "Cold Verdict" and ask "Write the deviation note for record NWD-103". Expect a note that holds only the code's numbers. (Rovo asks you to confirm a save before it runs.)
* Outside tools are off until an admin switches them on: Apps, Sites, your site, Connected apps, Cold Verdict. A tool client then connects to `https://mcp.atlassian.com/forge/e972de71-31ee-46ae-abbb-14c5100c9be4`. This is not a second way to install.

## Check the code

In the repository: `npm install`, then `npx vitest run cold-verdict`. Expect 414 tests to pass in 48 files. The last run, with the 20 browser walks, is written in `docs/submission/cold-verdict/TEST-RUN.md`.

Real data: `REAL-DATA.md` in the submission folder holds what the app was run on (public data, with sources and the scripts that read it) and what it found.

## Admin and removal

Only a Jira admin, or a person an admin names under "Settings", accepts an allowance or decides a hold, and the server takes the name from the account. "Settings", "Remove the sample" takes away what the first button made and nothing else. Expect: "Removed 3 records and 1 product. Nothing else was touched."

Fair use: each site has 500 units of server time a month, and "Settings" shows how many are used. Past them the saved records still open, nothing is asked of Jira, and changes wait for next month.
