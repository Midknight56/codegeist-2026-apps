# Step Out help

## What it does

People declare their interests, such as owning part of a supplier or having a relative who works there. When an approver on a work item has an interest in that vendor, the work item says they must step out and who can decide instead. The register keeper can look back over this quarter's approvals.

## Install

A Jira admin installs it, from the Marketplace or with an installation link, and picks Jira. The look back needs a service project with approvals. No outside account is needed.

It asks to read and write work items, to read user names, to read service request approvals, to manage Jira configuration so it can make and remove a starter project, to keep the register in its own storage, and to report stored accounts to Atlassian so closed ones are erased. It asks for no permission to read teams.

The first time a screen reads your own data, Atlassian may ask you to allow access.

## First steps

Open Step Out from the Apps menu. You see this:

> Spot declared interests before a deal is approved. Step Out knows who must stay out of it, and who decides instead.

The first choice is "Load the starter firm":

> A made up firm, Marlow and Finch: 8 people, 6 declarations, 41 approvals. It makes nothing in your Jira. Look around, then remove it.

A site admin also sees "Create a starter project":

> No work item to try it on? This makes a project named Marlow and Finch (with a number if that name is taken) with one work item, "Approve the Northwind Ltd order", and opens it. Its approver has a declared share in Northwind Ltd, so you see who must step out. If there is no keeper yet, you become the keeper. "Remove the starter" takes the project away again. Work items you add are kept, and then the project stays.

The last choice is "Start a register". The first keeper is a Jira admin, who presses "Make me the keeper" under "Settings and privacy".

## Everyday use

### My declarations

Add the firm or person, the kind of interest, the share if you own one, and the day it started (for a former employer, the day you left). "Change" puts it right. Press "End" when it stops, with the day it ended. "Nothing new to declare" records your yearly answer.

### The Step Out panel on a work item

Type the vendor and press "Save". Add yourself, or as the keeper use "Add an approver". An approver with an interest also gets a private Jira notification before they decide. Jira sends it by email only if your site sends email, and we have not seen one arrive, because our test site sends none. If you have an interest, the panel tells you to step out, and "Hand over" passes the approval on. Other people see only that an approver stepped out. When a declared name is nearly the vendor's, you and the keeper are asked if it is one firm. A reminder shows until you answer the yearly round. On a service desk approval the hand over rewrites the Approvers field, and the waiting approval follows it.

To stop that person moving the work item into Done, a site admin presses "Add the rule" under "Set up in 3 steps". The press puts two rules on every step into Done of that project's own workflow: "Who stepped out cannot move this (Step Out)", and "Approver with a declared interest cannot move this (Step Out)". The second one looks up the declarations of the person making the change, and only theirs, refuses the change if one matches the vendor and the person is an approver, and changes nothing on the work item. So an approver with an interest is stopped even if they never press Hand over. Only that person sees the refusal. The same screen says "Enforced" or "Not enforced" for the project picked, and the keeper sees a red "Not enforced" line on a work item until the rule is there.

If the check cannot read the declarations, the change goes through and the keeper sees a red "Could not read" line on the work item; a keeper can switch on "hold the change" in Settings to stop it instead. A workflow that other projects share is left alone: add the two rules there by hand in the workflow editor, on the status change into Done.

### Register, Yearly round and Look back

For the keeper, who reads declarations, notes ones that do not block, says that two names are one firm, names deputies, adds the people or groups to ask each year, sees who has answered, and runs the look back over finished approvals. The look back reads at most 500 requests a day and changes nothing. The Log tab lists this quarter's hand overs and the yearly answers, to copy as CSV.

## The Rovo agent

Where Rovo is on, pick the agent Step Out. Ask "Must I step out of a deal with Northwind?" or "Who can approve this purchase?". It can word your declaration and shows it first. It tells the keeper who has not answered the yearly round.

Code decides every match, not the agent. It will not clear anyone, approve anything, or show another person's declaration.

## Settings

Under "Settings and privacy" the keeper sets the share that counts (10 percent to start), how many years a former employer counts (2), whether the keeper may decide when nobody else is left, whether the app hands over by itself, usually within two minutes, when a conflicted approver is named (off to start), which field holds the vendor, which holds the approvers if yours is not named "Approvers", and a field for who stepped out. The keeper also names other keepers and deputies there.

### Monthly fair use

Step Out is free, so each site may use a set amount of server time in a month: 500 GB seconds (memory used, times the seconds it runs). On our own site one automatic check of a new work item used about 0.65 on average (Forge's own run times for the week to 10 December 2026; the figures are in the code repository, check-cost-metrics.json).

* At 400, the automatic checks stop for the rest of the month. New and changed work items are not looked at, and nobody is warned or handed over by itself. Screens, Hand over, the agent and the workflow rules keep working.
* At 500, screens and the agent say "This site reached its monthly fair use. Step Out starts again next month." Step Out then reads nothing from Jira.
* Past 500, the rule that checks declarations lets a change through, also if you chose to hold changes that cannot be checked. It never blocks a person because of this limit. The rule for a person who already stepped out is Jira's own and keeps refusing.
* You can always erase your declarations, and the weekly personal data report still runs.

## Remove the starter and uninstall

Press "Remove the starter". The made up firm goes. If the app made a starter project, it goes too when a site admin presses the button. If you added work items to it, they are kept and the project stays. Your own declarations stay until you press "Erase my declarations".

When you uninstall, Atlassian keeps the app's storage for 28 days. Notes and comments on your work items stay with them.

## Privacy

Only you and the keeper can read your declarations. Full details: https://midknightltd.com/legal/step-out-privacy

## Contact

adrian@midknightltd.com
