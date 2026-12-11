# My Year: a guide for the judge

## Install

1. Open the installation link from the submission, signed in as an admin of the site.
2. Choose the site, then choose Jira (Confluence is optional and only adds pages to the count; if you install on both, the Rovo agent picker lists My Year twice, one for each product, and either works). Accept the permissions the app asks for.
3. Open the Apps menu in the top bar and pick the app by its name. No outside account is needed.

## The short path

About a minute, and nothing is made on your site.

1. Open My Year and press "See a starter year". Read the headline.
2. Open "Draft" and add: I led the contract renewal [PG-999]. It turns red and says why.
3. Open "Forgotten work": the largest things the draft leaves out.

## Try the starter

1. Open My Year from the Apps menu. Press "See a starter year".
   Expect: "You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June." The Year tab shows a ring with twelve marks and the counts. A banner says the year is made up.
2. Open the "Draft" tab, pick "Achievements".
   Expect: Eight sentences, each ending with a proof mark such as [SAM-106]. Click a row on the right to add a mark.
3. In the "Draft" tab pick "Documents written" and press "Start from my work".
   Expect: One sentence for each page of the made up year the draft does not name, up to eight, each marked "Backed by your work".
4. Open "Forgotten work".
   Expect: "Your draft leaves out 5 of your 10 largest pieces of work, all from before June." The ten largest are listed, five marked "missing", with a bar for each month.
5. In the Draft tab, pick "Achievements" and add the sentence: I led the contract renewal [PG-999].
   Expect: The sentence turns red: "Refused: PG-999 is not in your ledger". Then add: I led the pricing strategy [SAM-106]. It is refused too: a work item cannot show that you led it.
6. Press "Start over". On the first screen press "Create a starter project" (you are the site admin). If Jira first says "For My Year to display, you need to grant it access to Atlassian apps on your behalf.", press "Allow access" and accept, then press "Create a starter project" again. It is asked once. The app makes a project named "My Year work" with 3 work items, assigned to you, moves each to Done as you, then counts them. Or choose "The last 30 days" and press "Count my own work" to count your own.
   Expect: The headline says "You finished 3 things in the last 30 days." (more if your site already holds work you finished lately). The ring and the ledger list "Refresh the supplier price list", "Fix the late invoice reminders" and "Plan the quarter with the team".
7. In the Rovo chat pick the agent "My Year". Ask: "Draft my achievements". Then ask it to save a sentence that cites a work item you did not do.
   Expect: It drafts from your own items. For the false one the app answers "Not saved." with the reason "is not in your ledger" and says nothing was changed
8. Open a work item of yours, open its actions menu and choose "Add to my review". Press "Add to my review".
   Expect: The screen says it was added to the section Achievements of your draft. The line is there, with the work item as its proof mark.
9. Open "Privacy". Press "Delete my draft", then "Yes, erase my draft".
   Expect: "Your draft is erased."

## What the check cannot catch

It reads words, not meaning. A sentence has three answers. "Backed by your work": the work item is yours and the numbers match (for most the other words are yours to vouch for; hover the label to see which). "Needs a look": "I built" on work whose title does not say it was built, praise such as "lovely job", or an effect; press "This claim is mine: add (my words)" to say it is yours. "Refused": the item is not in your ledger, or a number no count holds. Whatever your real part was, a sentence made only of words from the title is backed. The mark on the line is there so a reader can open the work and judge. "Days yours" means the days a work item was assigned to you before it was done, used when a workflow has no step for work in progress.

## A line that says "Could not read"

A line that starts "Could not read" (for example, a note that time logged was read for 100 items and 59 more were not read) means the app read the logged time for only the first items it counted, to keep a run short. The other items still count as finished, but their logged time is left out of the time total.

## Why a read-mostly app holds write permissions

My Year reads your work and writes nothing to your own work items. It asks for write:jira-work and manage:jira-configuration for two things only: making and removing the starter project (a project, a few work items and a role for you), and the weekly reminder, which is one notification (an email) from one of your own work items, sent by the app and only if you turned it on. Both stay off until you press the button or tick the box. The calls are in src/sampleproject.ts and src/reminder.ts. write:page:confluence is for the export page you ask for. Nothing else is written.

## Fair use

Each site may use 500 GB seconds of server time a month, far more than this guide needs. Past it the app says "This site reached its monthly fair use. My Year starts again next month."

## Admin

1. Nothing is needed for the steps above.
2. Optional, for pages: the Confluence install adds pages written to the count.
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then My Year, and switch on the external tools.

## Remove the starter

The starter year lives inside the app: press "Start over" to leave it. If you pressed "Create a starter project", press "Remove the starter project" on the first screen, then "Yes, remove the starter project". Expect the project "My Year work" to be gone from Jira. If you added a work item to it, only the 3 the app made are removed, the screen says the project stays, and your work item is still there. A project the app did not make is never removed. Your own draft is removed with "Delete my draft" on the Privacy tab.
