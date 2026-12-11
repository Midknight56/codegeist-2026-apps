# Loan Home help

## What it does

Loan Home follows a museum or gallery loan from request to return. You mark each object before it leaves and check the same marks when it comes back. The loan cannot close until every mark is accounted for.

## Install

An organization admin installs Loan Home on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), with no other account. Two ways in: an installation link, and the Marketplace listing once it is live.

There are two builds. The Marketplace version needs Jira only: it is built without the four Confluence and work graph permissions. The installation link version also asks to read Confluence pages and your teams, for one part only, "Read the linked papers". Both ask to:

* keep its own data, and the photos you add, in the app storage Atlassian hosts for your site
* read from Jira: your permissions (to check whether you are an admin), your projects, and the status of its work items
* create work items and attach files to one, only when you ask
* read your user details, to put your name on a check
* report stored accounts to Atlassian, so closed ones can be erased

Open it from the Apps menu.

## First steps

A new site shows **Loan Home** and the line "A museum loan that comes home with every mark accounted for."

Under it is one main button, `Load loan L-2026-014`, and a fold "Or start your own loan" that holds the museum name and the button "Start a loan".

To start your own, open "Or start your own loan", write your museum's name and press "Start a loan". Later ones: "Start another loan". Open Objects, give a number and a name, and press "Add". Open the object, tick "I may use this picture" and choose a photo. Click the photo to place each mark. With no damage, press "Record the condition check".

Only a Jira administrator, or one they name, can change a loan.

## Everyday use

### Loans

Every loan, from Requested to Closed. With more than one loan, press a card to see that loan below, with what stops it from closing, or "Ready to close". Press the marked card, or "Open the file", to open its file. With one loan, press its card.

### Loan file

Borrower, dates, agreement and insurance. Each step has a gate that says what is still missing, with your own checks as boxes to tick. It opens on the next step. You move the loan one step at a time. A closed loan is locked, and cannot be removed, until an administrator opens it again with a reason. "Papers of this loan" puts the signed agreement or a report on a work item. The borrower's contact and address show only to people who can change the loan.

### Objects

Each object has pictures, marks and condition checks. A mark has a kind, size and note. Under "About this object" you change its size, crate, value, currency and needs, or remove it. "Add a view" adds a side, such as the back. "Add from the list" reads many objects from a CSV file. An object lent again shows its old marks.

### Return check

Departure and return pictures sit side by side. "When did it appear?" holds a look on arrival at the borrower and one before leaving, and says on which stretch each new mark appeared. Compare by slider or flick, or line them up from two points. Tick each old mark, add any new one and decide what happened. "Next open object" goes on to the next one. No program reads your pictures. For damage on loan, or a question for a conservator, pick a project and press "Open a work item". Write the conservator's answer and choose what happened.

### Packets

The return packet and the courier's travelling report, written from the record. "Download the packet" or "Download the report" saves one page with its pictures to print. "Attach the packet" puts it, with its pictures, on a work item. "Check a summary" tries the agent's check. The agent's checked summary shows above the packet. "Copy the results as CSV" gives one line for each mark.

## Linked papers (not in the Marketplace version)

Added to Confluence by installation link, it also reads linked pages and your teams.

On Loan file, paste the loan page's address and press "Read the linked papers".

## Outside tools

An admin can switch them on for this app. Another agent can then ask for a loan's status, open marks, an object's marks and the packet.

## The Rovo agent

Pick the agent "Loan Home" in Rovo chat. You can ask:

* What stops loan `L-2026-014` from closing?
* Write the summary of the return of loan `L-2026-014`
* Draft the letter to the borrower about the new mark on `HM-007`

It can fill loan fields from a request letter. A person accepts them.

It cannot see pictures. It refuses a summary that differs from the record, or that says there is no new damage while a new mark is on file. It drafts letters and never sends them.

## Settings

* Gates: an administrator switches a gate off, or has closing wait for follow up work items. A work item is opened only for a mark you choose; closing waits for the ones that were opened, and none is required. A follow up work item that was deleted, or that you cannot read, is named as one that could not be read, and the loan stays open until an administrator passes the gate with a written reason. A work item moved to another project has not been tested.
* Your museum: its name.
* Passing a gate, and notice of dates: an administrator can pass a gate with a written reason, set the days of notice and add your own checks, such as "Courier booked".
* Reminders: once a day, coming dates open work items in the project an administrator picks.
* Who may change this app: administrators and the people an administrator names. To name a registrar who is not an administrator, an administrator opens Settings, finds "Who may change this app", types the person's name under "Find a person by name", presses "Find", then presses "Add" with their name. That is one step, and the registrar can then record looks, decide marks and attach papers. Passing a gate with a written reason stays with administrators. Anyone else who can open the app sees the loans and cannot change them.
* Presentation view: plain words for outside names.

## Fair use

Each site has 500 units (GB seconds) of server time a month, which keeps the app free. Settings shows how many are used. When they are used up:

* The saved loans and photographs still open. The app asks Jira and Confluence nothing: no lookups and no new work items, also none from dates.
* The borrower's contact and address are hidden, because the app does not ask Jira who you are.
* Changes are off. The screens, the chat assistant and outside tools say: "Monthly fair use reached. Saved loans still open. Changes start again next month."
* The weekly removal of closed accounts still runs.

It starts again on the first day of the next month (UTC).

## Remove the sample and uninstall

"Remove the sample" in Settings removes the sample loan with its objects. A loan of your own is not touched. An administrator removes any other loan with "Remove this loan" at the foot of its Loan file.

Atlassian keeps the storage, photos too, 28 days after uninstall.

## Privacy

Your data stays in Atlassian's storage for your site and is not sold or tracked: https://midknightltd.com/legal/loan-home-privacy

## Contact

adrian@midknightltd.com
