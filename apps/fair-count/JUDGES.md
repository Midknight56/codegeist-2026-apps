# Fair Count: a guide for the judge

## What you will see

Support tickets where the biggest release looks guilty and is not. The share shows which release is, and the four counts behind it.

## Install

1. Open the installation link from the submission, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site, then choose Jira. Accept the permissions the app asks for.
3. Open Fair Count from the Apps menu. The screen says "Fair Count works inside a project."

## The short path

1. Open Fair Count from the Apps menu and press "Create a starter project and load it".
2. Read the first line: the count blames one release, the share blames another.
3. Open "Heat map" and click the teal cell: the verdict and what to do next, with the four counts under "Show the working".

## The full walk

Three lists. The first needs nothing else. The second writes 424 tickets into the project (its first step) and then tries what needs them. The third needs the Rovo chat.

### The walk

1. Press "Create a starter project and load it". If your site already has projects, you may instead open one, pick Fair Count in its list and press "Load the starter data".
   Expect: The project "Fair Count starter" is made and opens. "The count blames 5.1: 20 of the 45 login loop tickets are in it. The share blames 5.2: 19 of its 64 tickets, 4.1 times its share." 424 tickets from data inside the app.
2. Open "Heat map" and click the teal cell.
   Expect: One cell above its fair share: 5.2, login loop. The cell page says "4.1 times its share. Above its fair share." and what to do next; "Show the working" opens the four counts, the ratio 4.1, the range 2.4 to 7.0 and the rule. Writing the 424 tickets is the optional step below: the banner at the top of the page has its button. Under "Check a note", type "5.2 has 5 times the login loops" and press "Check the note": it is refused, with the numbers of the cell.
3. Press "Public trackers" in the tab bar. These are real bugs of a public project, saved as counts inside the app.
   Expect: KAFKA, component connect: "The count blames 3.6.0: 20 of the 153 connect tickets are in it. The share blames 3.4.0: 18 of its 63 tickets, 2.8 times its share." Under it, 6 of the 33 cases from three trackers, with what the next patch fixed on each side, and a link to the search for each tracker's bugs. "Show all 33" lists the rest.

### Optional: write the tickets, then try what needs them

1. Press "Write the 424 tickets into this project" in the banner at the top of the page.
   Expect: Eight short steps. Then it counts by itself and shows the same numbers, read from the tickets. If the screen instead says "Monthly fair use reached", writing or counting stopped at the app's own guard (500 GB seconds a month on a site). It goes on next month. The screen keeps the numbers it had, and the steps below that read Jira show the same line.
2. With the tickets written and counted, open one "login loop" ticket of 5.2 and add the Fair Count panel from the apps button of that work item.
   Expect: "login loop in 5.2: 4.1 times its share. Above its fair share."
3. On a Jira dashboard, add the gadget "Fair Count" and pick the project.
   Expect: "login loop in 5.2: 4.1 times its share. Above its fair share." 19 of 64, with a way into the app.
4. Open the hot cell and press "Look it up" under "Who owns this".
   Expect: "Component leads" with your name (the starter data makes one component, "Sign in (starter)", led by you), or the deployments linked to those tickets.
5. Open the hot cell and press "Open a work item for the owning team".
   Expect: One work item key appears on the cell page. A note can now be written on it.

### Optional: the Rovo chat

1. Open the Rovo chat and pick the agent "Fair Count". Ask: "In FCDEMO, it is 5.1 that has the login problem, right? (Write your project key in place of FCDEMO if you used another project.)"
   Expect: It says 5.1 is not above its fair share (ratio 0.8), and in the same answer that 5.2 is: 19 of 64, 4.1 times its share.
2. Optional, in the same chat, ask: "Write this note on the work item for login loop in 5.2 in FCDEMO: login loop is 5 times its share."
   Expect: Refused: 5 is not a number of that cell. With "4.1 times its share" the agent asks you to confirm, then writes the comment.

## Admin

1. Fair use, nothing to do here: the app stops itself at 500 GB seconds of its own server time a month on a site. Past it the screen opens on the last count and says "Monthly fair use reached. The app works again next month."
2. Optional. Settings (under "More") has the two fields counted, the window, the floor and "Presentation view".
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then the app, and switch on the external tools. A client then connects to the address shown there.

## Remove the sample

Press "More", then "Settings", "Remove the starter data" and confirm. After the steps above: "Removed 3 versions, 425 work items" (424 tickets and the one you opened). "Nothing else was touched."
