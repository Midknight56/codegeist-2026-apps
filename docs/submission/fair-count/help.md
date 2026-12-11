# Fair Count help

## What it does

Fair Count shows which release truly has more of a problem, not which release is biggest. It reads two fields of your tickets, counts them and compares each release's share of a problem with the other releases. It shows the numbers behind every result so you can check them.

## Install

An organization admin installs Fair Count on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), from the Marketplace or an installation link. It needs no other account.

It asks to:

* read the two fields you pick from a project's tickets
* write work items, comments and labels when you ask
* read your user details, to name you lead of the starter project
* manage projects, versions and Jira configuration, only to make and remove the starter project and its versions
* read linked work items and deployments
* keep its own records in the app storage Atlassian hosts for your site

## First steps

Fair Count works inside a project. Open a project and pick Fair Count in its list. From the Apps menu you see "Fair Count works inside a project." with the button "Create a starter project and load it". A Jira administrator can use it.

In a project that is new to Fair Count you see "Which release truly has more of a problem?" and the line "A plain count of tickets blames your biggest release. Fair Count divides by share, so a release shows hot only when it has more of one problem than its share." Below it: "It reads two fields of your tickets, counts them, and keeps only the table of counts."

Press "Load the starter data" or "Use my own project". The sample is a made up phone app with 424 support tickets in three releases and six kinds of problem. A project administrator can write them into the project.

## Everyday use

### Two bars

Pick a kind of problem. The left bars are the plain count. The right bars are the share.

### Heat map

Every release against every kind of problem. A teal cell is above its fair share. A cell with very few tickets says "too few". Press "Count again" to read your tickets anew. Many cells are checked at once, so some teal cells can be chance.

### A cell

Click a cell for the four counts, the ratio, its range and the rule. From a teal cell you can open a work item for the owning team. "Look it up" shows linked deployments or component leads. "Check the note" tests a sentence against the numbers of the cell.

### New since last time

Results you have not seen yet. Open one work item for a result, mark them as seen, or dismiss one with a reason.

### Unsorted tickets

This screen, Method and Settings are under "More". Public trackers is in the tab bar.

Tickets with a release but no kind of problem. They are left out of every count.

### Method

The formulas, the published rule they come from and a worked example with your own numbers.

## The Rovo agent

Pick the agent "Fair Count" in Rovo chat. You can ask:

* Is 5.2 worse for login loops, or just bigger?
* What is new since last time?
* Write a note for the work item

Use your own release and problem names. Code computes every number. The agent refuses to save a note with a number the count did not give. When nothing was counted, it says so. Rovo asks you to confirm before a save.

## Settings

Pick the two fields (a custom field is chosen by name) and press "Save and count". Only an administrator of the project changes them. The kind on screen and the Presentation view are your own, in your browser.

* What to count: the two fields, the window in days and the smallest number of tickets that counts. A project administrator changes these, then "Save and count". You may count only some work item types. Epics, sub tasks and the app's own signal items are never counted. A count that is a day old is made again when someone opens the app. On a work item, add the Fair Count panel to see how its release and kind stand. On a dashboard, add the Fair Count gadget and pick a project to see what is above its fair share there.
* Presentation view: plain words instead of outside names.

## Remove the sample and uninstall

The sample goes only where you could take it out again: a project where you may delete work items, or the starter project the app makes. If Jira refuses a removal, the screen says why and offers "Forget the starter data": it leaves the app and its work items stay in Jira.

If the sample tickets were written into a project, a project administrator opens Settings, presses "Remove the starter data" and confirms. Only what the sample made is removed. If the sample only showed from inside the app, press "Back to the start".

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items, comments and labels in Jira are yours and stay.

A starter project goes to Jira's trash only when nothing in it is anyone else's. Otherwise it is kept, and the app removes its own starter items there, for a Jira administrator only.

## Fair use

The app counts its own server time on your site. The limit is 500 GB seconds a month (memory used times seconds run). Past it, the screen still opens on the last count and says "Monthly fair use reached. The app works again next month." Nothing is read from Jira or written there until then, by the screens, the agent or its tools. The count shows under "More", Settings.

## Privacy

Only your two chosen fields are counted, no ticket text is kept, and nothing is sold or tracked: https://midknightltd.com/legal/fair-count-privacy

## Contact

adrian@midknightltd.com

## The permissions, by name

These are the permissions in the manifest, as Atlassian names them:

- `read:jira-work`: read projects and work items
- `read:graph:deployment:external`: read the deployments linked to work items from the Teamwork Graph, as the person looking
- `read:graph:issue:jira`: read work items from the Teamwork Graph (Atlassian's map of people, teams and work), as the person looking
- `manage:jira-configuration`: make and remove the starter project (projects, versions and components)
- `read:jira-user`: read user details, to name you lead of the starter project and its component, and to show component leads
- `write:jira-work`: write work items, comments and labels when you ask
- `manage:jira-project`: make and remove the starter project and its versions
- `storage:app`: keep its own records in the storage Atlassian hosts for your site

