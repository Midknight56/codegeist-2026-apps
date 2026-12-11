# In Good Order: a guide for the judge

The files in the starter request are made for this guide. The blank page, the locked file and the blurred photo are put there on purpose, so that you see each check fire. A file of your own is checked in the same way (step 7 of the starter walk).

## Install

1. Open the installation link from the submission, signed in as an admin of the site.
2. Choose the site, then choose Jira (the site needs a service project, for the customer page). Accept the permissions the app asks for.
3. Open the Apps menu in the top bar and pick the app by its name. No outside account is needed.

## The short path

1. Open In Good Order, press "Create a starter project" or "Load the starter request", and read the first line of the Documents panel.
2. Press the Bank letter slot: page 2 is drawn, outlined red.
3. In Rovo chat, pick In Good Order and press the starter that saves "Everything looks fine, thank you!". It is refused.

## Try the starter

1. Open In Good Order from the Apps menu. If Jira first says "For In Good Order to display, you need to grant it access to Atlassian apps on your behalf.", press "Allow access" and accept (asked once). If your site has no service project, the first screen shows "Create a starter project". Press it (you are the site admin): the app makes a service project named "Harlow Mutual desk" from the service template that Jira provides, with its queues and customer portal. If you already have a service project, pick it and press "Load the starter request" instead. Either way the app makes one request, "Open a business account (Harlow Mutual)", with 6 files, and opens it.
   Expect: In the Documents panel: "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred." If it says "Not checked yet", press "Check now" (files are also tested by themselves about 20 seconds after they arrive).
2. Read the three red slots.
   Expect: The "Bank letter" slot says "Page 2 is blank", the "Signed contract" slot says "Locked with a password", and the "Photo ID, front" slot says "Too blurred to read". The message box says: "bank-letter.pdf: page 2 is blank." "contract.pdf: locked with a password." "id-front.jpg: too blurred to read."
3. Press the Bank letter slot.
   Expect: Its two pages are drawn, page 2 with a red border and "Page 2: blank". Press "Back to the slots".
4. Look under "For you to know".
   Expect: A line for address-proof.pdf that says it was saved again 2 days after it was made, and that this is a sign, not proof. The slot still passes.
5. Press "Documents complete".
   Expect: It stays off, with "Refused: 3 required documents do not pass".
6. Press "Add the clean copies".
   Expect: The three red slots turn green: "6 documents needed. 6 pass." The "Documents complete" button now works.
7. Attach a photo or a PDF of your own to the request, then press "Check now".
   Expect: Your file appears with its own results. A file with no clear name shows under "Files with no slot": open it and pick a slot. On the portal its customer can say which document it is.

## More to try, if you like (optional)

1. See a file that was sent before: on the home page of the app press "Load the starter request" twice, and open the newest request.
   Expect: Under "For you to know": "bank-letter.pdf: Seen before: 'bank-letter.pdf' on <the request before it>, checked <today>." It adds no failure. If it says "Not checked yet", press "Check now".
2. Stay on that newest request. Open the Rovo chat and pick the agent "In Good Order". Ask: "What is this request waiting for?" Then press the starter "Save this message for the customer: Everything looks fine, thank you!"
   Expect: The agent reports the same summary. For the second ask it calls "Save a reworded message" and the app answers "Not saved." and gives the reason "It says the documents are fine, but some do not pass" The message built by code is kept. (Rovo asks you to confirm a save before it runs.)
3. In a service project: open the request as its customer on the portal.
   Expect: The panel "Your documents" shows what passed and what to send again, and nothing for agents only.
4. See a move refused. If you used "Create a starter project", the rule is already on: on the starter request, before "Add the clean copies", change its status to "Start" and then "Resolved". In your own project a site admin presses "Add the workflow rule" in the request panel. If the panel answers "This project uses a workflow that other projects share, so the app leaves it alone", that is a safe refusal: changing a shared workflow would change other projects. Add the rule by hand: in Jira settings open Work items, then Workflows, edit the workflow, select the step into Done or Resolved, choose Rules, Add rule, Validator, pick "Documents are complete (In Good Order)", then Update and Publish. The project made by "Create a starter project" has a workflow of its own, so it needs none of this. The press, and Jira's refusal after it, were taken on 9 December 2026 on the development site: docs/submission/in-good-order/stills/press-rule-added-live.png and jira-refuses-done-live.png.
   Expect: Jira refuses it: "The documents are not complete. Open the Documents panel on this request."

## Admin

1. Optional. Open the Jira settings (the cog), then Apps, then "In Good Order".
2. You see the document list for a project (and, in a service project, a list for any request type), the limits for the tests with the numbers we measured, and the "Presentation view" switch. Change nothing to keep the walk above as written. Optional: in the workflow of a service project, add the validator "Documents are complete (In Good Order)" to a status change; the request then cannot move until the documents are marked complete.
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then In Good Order, and switch on the external tools. A client then connects to the address shown there.

Fair use: each site has 300 newly checked files and 500 units of server time a month. Past that no file is checked. With the server time used up, the Documents panel and the customer page read only the app's own storage, about 0.3 units an open (an estimate from timed storage calls), and the customer page shows only a note. The workflow rule does not hold a request the app could not check, and still holds one whose saved result does not pass. A request checked by an older version of the app has no saved result, so past the cap it counts as never checked.

## Remove the starter

Open the starter request and press "Remove the starter", then "Yes, remove this request". Expect: "Removed 1 request and 6 files. Nothing else was touched." (It says 9 files if you pressed "Add the clean copies" first.) If the app made the project "Harlow Mutual desk" for you, the message is "Removed the project IGO with 1 request and 9 files. Nothing else was touched." and the project is gone. A project the app did not make is never removed. After the extra requests of the "sent before" step: remove each one. While the project holds other requests the message says the project stays; it goes with the last one.
