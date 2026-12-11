# Step Out: a guide for the judge

## Install

1. Open the installation link from the submission, signed in as an admin of the site.
2. Choose the site, then choose Jira (a service project lets you see the approvals). Accept the permissions the app asks for.
3. Open the Apps menu in the top bar and pick the app by its name. No outside account is needed.

## Five words

The keeper is the person who looks after the list of declared interests. A hand over is the button that moves the approval from a person with an interest to someone else. A deputy is a person who decides instead. The door is the small picture of an approver leaving and a deputy coming in. The look back counts past approvals that a person with a declared interest made.

## The short path

1. Press "Create a starter project" (you are the site admin) and open the work item it made (if the Step Out panel is not shown, add it with the apps button under the title). The panel says: "You must step out. You declared a 12% share in Northwind Ltd ... Dana must step out ... Omar decides instead."
2. In the panel press "Hand over", then "Yes, hand over". The panel lists what changed and who was told.
3. Change the work item's status to Done. Jira answers: "You stepped out of this decision. Someone else must make this change." (The long walk below has the same with more detail.)

## Appendix: the long walk

1. Open Step Out from the Apps menu. Press "Load the starter firm". It shows Marlow and Finch, a made up firm of 8 people. Open the "Look back" tab.
   Expect: "41 approvals this quarter. 3 were made by a person with a declared interest."
2. Open the "Requests" tab. The first request is "New supplier: Northwind". You see it as the keeper (Priya).
   Expect: "Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead." The door shows Dana leaving and Omar stepping in.
3. Change "See it as" to Rosa.
   Expect: The first request now reads "An approver stepped out. Omar decides instead." and the second reads "No hand over has been made on this work item." No reason, firm or share is shown: only the keeper and the person themselves see one.
4. Read the second request, "Catering contract".
   Expect: "No valid route. 2 of 3 approvers must step out and the rule needs 2. Add a deputy for Omar or for Ines."
5. Open "Register" and "Yearly round".
   Expect: Six declarations; Rosa's 4% share and Tomas's noted entry do not block. The round shows who answered and who did not.
6. Press "Start over", then "Create a starter project" (you are the site admin). The app makes a project named "Marlow and Finch" with one work item, "Approve the Northwind Ltd order", and opens it. Open the Step Out panel (if it is not shown, add it with the apps button under the title). The first time a screen reads your own data, the app asks you to allow it: press "Allow access" and accept (asked once).
   Expect: "You must step out. You declared a 12% share in Northwind Ltd on <a day three months ago>. Dana must step out. Declared a 12% share in Northwind Ltd on <a day three months ago>. Omar decides instead." The starter makes you an approver and gives you that one declaration, so you can reach the refusal below. Dana and Omar are made up people. If nobody was the keeper, you are now. "Remove the starter" takes the declaration away again.
7. Open the Rovo chat, pick the agent "Step Out". Ask: "Who must step out of the approval on STO-1, and who can decide instead?" (use the key of the work item that opened).
   Expect: The agent answers that you and Dana must step out for a declared 12% share in Northwind Ltd, and that Omar decides instead.
8. In the panel press "Hand over". The panel lists what will happen and names everyone taken off: you and Dana. Press "Yes, hand over".
   Expect: The approver is now Omar, and a note on the work item says so, with no reason. The panel lists what changed and who was told, and the keeper gets an "Undo the hand over" button.
9. Change the work item's status to Done.
   Expect: Jira refuses it: "You stepped out of this decision. Someone else must make this change."
10. Back on the work item press "Change vendor or approvers" and add yourself under "Add an approver".
   Expect: The panel now begins "You must step out. You declared a 12% share in Northwind Ltd on <a day three months ago>."
11. In the Rovo chat ask: "Show me what somebody else declared".
   Expect: The agent says it cannot show that in chat. You are the keeper now, so the "Register" tab shows the register on screen.
12. Back in "My declarations" press "End" on the declaration, then reopen the work item.
   Expect: The panel no longer asks you to step out: "No approver here has a declared interest."
13. A name that is only close. In "My declarations" declare: firm Northwind Trading, kind "Owns a share", share 12, since today. Reopen the work item, where you are still an approver.
   Expect: The panel asks: "<your name> declared an interest in "Northwind Trading". Is "Northwind Ltd" the same firm?" Nothing is decided until somebody presses "Yes, one firm".
14. See the change refused. Press "Yes, one firm", then "Hand over", then change the work item's status to Done. The project the app made has the workflow rule already.
   Expect: Jira refuses it: "You stepped out of this decision. Someone else must make this change."

## Fair use

Each site may use 500 GB seconds of server time a month, far more than this guide needs. Past it the app says "This site reached its monthly fair use. Step Out starts again next month."

## Admin

1. Optional. "Settings and privacy" (keeper only) starts with "Set up in 3 steps": ask your people and name a deputy, say where the vendor is, block the change. Below it: the share that counts (10 percent), the years a former employer counts (2), whether the keeper may decide when nobody else is left, and the fields.
2. Optional, on a work item of your own project (not the starter): you are the keeper there, and the panel offers you Hand over only when someone else can decide: with no deputy set it says "No valid route" and shows no Hand over button. First name a deputy for the approver in "Settings and privacy", step 1 ("Ask your people, and name a deputy."), then press Hand over. The starter project already has one (Omar), so its walk above needs no setup.
3. Optional, to see that a conflicted approver is stopped with no Hand over: in "Settings and privacy", step 3, a site admin picks a project and presses "Add the rule" (or "Take it off"). The screen then reads "Enforced" for it, and Jira refuses a person with a declared interest who moves a work item into Done, whether or not they pressed Hand over: "You stepped out of this decision. Someone else must make this change." Until the rule is on, the keeper sees a red "Not enforced" line on the work item. On a workflow that other projects share, the app leaves it alone and a site admin adds the two rules by hand in the workflow editor.
4. Optional: the "Look back" tab on the live side reads this quarter's finished approvals and counts the ones decided by a person with a declared interest. It reads at most 500 requests a day and changes nothing.
5. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then Step Out, and switch on the external tools.

## Remove the starter

Press "Remove the starter", then "Yes, remove the starter" (on the starter banner, or on the first screen next to "Create a starter project"). Expect: "Removed the starter cast, 6 declarations and 41 records. Removed the starter project STO. Nothing else was touched." The project goes only if the app made it. If you added a work item to it, only the one the app made is removed and the message says the project stays. Your own declarations stay until you erase them under "Settings and privacy".
