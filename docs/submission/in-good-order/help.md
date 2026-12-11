# In Good Order help

## What it does

In Good Order checks the files on a request and says which ones cannot be used, and why. It writes one message to the customer about what to send again. A request can only be marked complete when every required document passes, or when you give a written reason.

## Install

A Jira admin installs it, from the Marketplace or with an installation link, and picks Jira. The customer page and the waiting list need a service project. No outside account is needed.

It asks to read and write work items and service requests, to keep its own settings, to manage Jira configuration so it can make and remove a practice project. It asks for no permission to read teams or people's groups.

The first time a screen reads your own data, Atlassian may ask you to allow access.

## First steps

Open In Good Order from the Apps menu. On a site with no service project, a site admin sees this:

> A request moves on only when every document sent can be read and is complete.
> Each file is checked, and the customer gets one message that says what to send again.

Then the ways to start. First is "Load the starter request":

> Makes one request, "Open a business account", with 6 files in the project you pick. Everything it makes is marked, and one button takes it all away.

With no project at all, it reads:

> No project found where you can create requests.

The second is "Create a starter project":

> No service project was found on this site. This makes one named Harlow Mutual desk (with a number if that name is taken), with its queues and customer portal, and puts the starter request in it. "Remove the starter" takes the project away again. Requests you add are kept, and then the project stays.

The third is "Set up a document list":

> Pick the documents a request type needs. Open Jira settings, then Apps, then In Good Order.

The starter request shows 6 documents, 3 that pass and 3 with a clear reason.

## Everyday use

### The Documents panel on a request

Files are checked soon after they arrive. You can also press "Check now". Each required document has a slot with a small picture of the photo, a tick or a cross and one reason, such as a blank page, a locked file or a photo too blurred to read. Click a slot to see every check and a PDF's pages. A file with no clear slot is listed so you can place it. The blur check is the weakest check: of 109 real phone photos that text recognition could not read, it refused 75, sent 15 to a person as "cannot tell" and let 19 through, so a person still looks at photos. A photo whose sharpness cannot be told goes to the person who opens the request, marked "cannot tell".

"For you to know" lists signs that do not fail a file, such as a file the same customer sent before.

"Send as a comment" adds the message to the request. "Documents complete" works only when everything passes. "Override with a reason" asks for at least 10 characters and writes them on the request as an internal note. The customer does not see it.

### The customer page

On the portal, the customer sees "Your documents": how many can be used, then one row for each document, with the ones to send again first. They can say which document a camera named photo is. Once an agent marks the documents complete, they are asked for nothing. They see no internal notes. A file your team attached as internal is never named there and its fault is not shown: its document reads "Our team is checking this one".

### Waiting on documents

In a service project queue view, this page lists requests that still wait, with how long and what is missing.

## The Rovo agent

Where Rovo is on, pick the agent In Good Order. Ask "What is this request waiting for?" or "Ask the customer once for what is missing". It works only from the check results and never sees a file. It can propose a document list, for a project or one request type, that an admin accepts. Where a file cannot be checked, the customer reads that your team is checking it.

It will not approve a document. It will not save a message that says all is fine while something fails. A document list it suggests waits for an admin to accept it.

## Settings

In Jira settings, then Apps, then In Good Order, or in a project's own settings for its admin, set the documents for each project, and for any request type that needs its own list, and the limits for the checks. An iPhone HEIC photo is taken: size is checked, a person looks at sharpness. Files larger than the limit, and photos of more than 25 megapixels, are marked so a person can open them. A file is checked once. Each site has a monthly amount of use (see Fair use).

To make a request wait in the workflow too, a site admin presses "Add the workflow rule" in the request panel. Or add the rule "Documents are complete (In Good Order)" to a status change in your project's workflow. The request then cannot move until the documents are marked complete.

## Fair use

Each site has, a month, 300 newly checked files and 500 units (GB seconds) of server time. This keeps the app free.

* At 300 files no more files are checked. The screens and the saved results still open.
* When the server time is used up, no file is checked. The Documents panel shows the last saved result from the app's own storage, as it was, and the customer page shows no result, only the note. Neither asks Jira anything. One such open uses about 0.3 units of server time (an estimate from timed storage calls). A change to the document list or a limit made after that is not looked at until next month. The note is: "Monthly fair use reached. Checks start again next month. A request that was not checked can still move." "Documents complete" and "Override with a reason" still work. The other screens, the chat assistant and outside tools show only the note.
* In both cases the workflow rule does not hold a request that the app could not check: one never checked, or one whose files changed since the check. The mark ends with the month. A request whose saved result does not pass stays held.
* At the file limit the app marks such a request when you open its Documents panel or a file arrives. With the server time used up, it marks it when a new file arrives, or when the Documents panel or the customer page of a request with no saved result is opened. A file removed then is not noticed: use "Override with a reason".
* A request checked by an older version of the app has no saved result, so past the cap it counts as never checked.

It starts again on the first day of the next month (UTC).

## Remove the starter and uninstall

Open the starter request, press "Remove the starter", then confirm. It deletes that request and its files. It deletes the practice project only if the app made it and nothing else is in it.

When you uninstall, Atlassian keeps the app's storage for 28 days. Check results and comments on your own requests stay with those requests.

## Privacy

Files are read to be checked and are not stored. Full details: https://midknightltd.com/legal/in-good-order-privacy

## Contact

adrian@midknightltd.com
