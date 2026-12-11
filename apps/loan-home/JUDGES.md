# Loan Home: a guide for the judge

**Install:** [Install Loan Home](https://developer.atlassian.com/console/install/f39719a0-481d-4362-a09c-dd3b9453b7dc?signature=AYABeF8Mw0nZaVOD8RdQfAgaZcEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBFfch8YpzRvBQy3984T%2BccQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBUgyztO7wwdcxAz8AIBEIA7lsaSvLnE2GEA0tixGUPOM0fcDpzyBiH41tsIMFNb%2F7mAVa6Kz1PVqabHkhGX%2Fz%2F8EC%2FJ7u6Exg6VevEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG9%2FIP%2BtZoTBkSw8ej9kFv9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDEm5LfEmZFP2bVPLAgEQgDunlz%2FsEu5frMZZZ9%2FBvumsr5zz285ONqhLG4%2FetbX05QcnuHHV1e40VHCXW9ceykz%2BMHI4feSHG6701wAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaKxHYpQzzxrMYuMmVmKJooAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwHMmQFCk81V8J4RLcCARCAO%2B5vHkH09pBSV10Jr0ntAajoFeCuAcBjFg6C22agUUwlmg%2BHmzOXOvx6557CohHmJsvvhf1zwUkdtolLAgAAAAAMAAAQAAAAAAAAAAAAAAAAAOqEcJzt3zR7MBWjOIaYq8T%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIoqPPk3dPhEiQKk3ha5nSqUrvkeofhKAfHgs2oytPhVo1QWQiA9GLIJvNisTrQL8nZMQ7WeL4oyEFWHJjjbOdUjAs%3D&product=jira&product=confluence) (you need to be an organization admin, because of its Teamwork Graph permissions; Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The Marketplace listing is not live yet. The Forge docs ("Distribute your apps", "Restrict installation links") say a link stops working only when the app's owner generates a new one or stops sharing; they give no time limit. The same link is in `docs/submission/loan-home/INSTALL.md`.

## Install

Use the installation link. The Atlassian Marketplace listing is not live yet. Only the Confluence permission is optional: it is for "Read the linked papers" and nothing else needs it.

1. Open the install link above, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site and Jira. Choose Confluence too only if you want "Read the linked papers". Accept the permissions.
3. Open the Apps menu in the top bar and pick Loan Home. If the site asks, press "Allow access".

An admin of the site can change everything. A registrar who is not an admin is named by an admin in one step: Settings, "Who may change this app", type the name under "Find a person by name", press "Find", then press "Add" with their name. That person can then record looks, decide marks and attach papers; passing a gate with a written reason stays with admins. Anyone else sees the loans and cannot change them.

## The main path, 6 steps

1. Press "Load loan L-2026-014". It loads 12 objects that are on their way home.
   Expect: "12 objects. 37 marks at departure. At return: 34 as before, 1 changed, 2 new. 5 are not yet accounted for." and the panel "It cannot close yet", which names the objects: HM-003 and HM-007.
2. Open "Loan file" and press "Close the loan".
   Expect: it is refused, with "5 marks are not accounted for".
3. Open "Return check", then object HM-007. Press "Slider".
   Expect: a tea bowl before it left and on its return, one laid over the other, with 4 old marks and 1 new mark. At the foot, "When did it appear?" shows a strip of the four looks with N1 set on the stretch "while the borrower had it", and says "N1, chip. Appeared while the borrower had it." with the two names and dates; "Details: who looked, and when" opens the four looks.
4. On HM-007 press "Confirm the 2 old marks nobody has looked at are unchanged" (only when the photographs show them as before).
   Expect: those 2 marks read "As before".
5. Still on HM-007, choose "Happened on loan: borrower told" under "Decide the open marks as" and press "Decide the 2 open marks". Then press "Next open object: HM-003". Only its new scratch is open: choose "Happened on loan: borrower told" in the list beside N1. The scratch appeared on the way back, which is still part of the loan; the packet keeps "Appeared on the way back", so it is not put down to the borrower's rooms.
   Expect: "Every mark of this object is accounted for."
6. Open "Loan file" and press "Close the loan".
   Expect: it closes. The loan is then locked: only an admin opens it again, on "Loan file", with a reason.

That is the product. Everything below is optional.

## If you have time (about 10 minutes more)

None of this is needed to judge the main path.

### Jira and Rovo

* **Closing waits for Jira.** On a new site the loaded loan has this switched on (in "Settings": "Closing waits until every follow up work item is done"; tick it if you turned it off). Before step 5, under a mark decided "Happened on loan", pick any project and press "Open a work item". On "Loan file", expect the line "Work item", its key and "is not done", and a refused close. Move that work item to Done, then close.
* **The agent's summary is checked.** Before the loan is closed, in Rovo chat pick the agent "Loan Home" and ask it to save a summary of L-2026-014 that says there is no new damage. Expect: the save is refused, because a new mark is on record.
* **The answer is only as sharp as the looks.** On HM-003 under "Return check" the new scratch "Appeared on the way back." Open "Details: who looked, and when" and press "Remove this look" under "Before leaving the borrower". Expect: "while the borrower had it or on the way back". Record the look again with a name: the date already holds one that fits.
* **A second venue.** On "Loan file", press the heading "The loan file" to open it, then under "Borrower and dates" type a name in "Second venue, if the loan goes on to one". On HM-003 under "Return check", open "Details: who looked, and when": two more looks appear. Record "On arrival at the second venue" with a name: the date already holds one that fits. Expect: the scratch now "Appeared while the second venue had it or on the way back".
* **The agent cannot move the blame.** In Rovo chat, ask it to save a summary that says the chip on HM-007 appeared on the way back. Expect: refused, because the record places it while the borrower had it.
* **A summary that is wrong twice.** On "Packets", open "Check a summary before it is saved", press "Try: a summary that moves the damage and names a mark that is not there", then "Check the summary". Expect: both are named in the refusal.
* **The box on the work item.** On the work item you opened from a mark, add Loan Home from the item's app button. Expect: the object, the mark and when it appeared.
* **The packet.** On "Packets", give a work item key under "Keep it with the pictures" and press "Attach the packet". "Copy the results as CSV" gives lines for a collections system.
* **Papers.** On "Loan file", press the heading "Papers of this loan" to open it, then give a work item key and choose a file. Expect: it is on that work item and listed on the loan.
* **A conservator.** Decide a new mark "Ask a conservator", open its work item, press "Where does it stand?", then write the answer and choose.

### Your own objects

* On "Loans" press "Start another loan", open "Objects", give a number and a name, and press "Add". Or paste a list with the first line `Number,Description,Crate`.
* Open the object, tick "I may use this picture" and choose a photo. Click the photo to place two marks. They stay on the same spots when the window changes size.
* Line up two photos yourself: on HM-003 under "Return check", open "More: add a photograph, line up the pictures", press "Undo the line up", then "Line up the pictures", and click the same two spots on both.
* An object numbered HM-007 on a new loan shows "This object on other loans" with the marks of L-2026-014.
* "Packets", "Travelling report: HM-007" is the courier's sheet. "Download the report" saves one page that prints.

## Check the code

In the repository: `npm install`, then `npx vitest run loan-home`. Expect 397 tests to pass in 50 files. The last run, with the 17 browser walks, is written in `docs/submission/loan-home/TEST-RUN.md`.

Real data: `REAL-DATA.md` in the submission folder holds what the app was run on (public data, with sources and the scripts that read it) and what it found.

## Admin and removal

Only a Jira admin, or a person an admin names under "Settings", changes a loan. Only an admin switches a gate off or passes one with a written reason. "Settings", "Remove the sample" takes away loan L-2026-014 and nothing else. Expect: "Removed 1 loan and 12 objects. Nothing else was touched."

Fair use: each site has 500 units of server time a month, and "Settings" shows how many are used. Past them the saved loans still open, nothing is asked of Jira, and changes wait for next month.
