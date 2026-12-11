# What was run, and what it said

10 December 2026 (UTC). The automated tests below were run on this date. The steps inside Forge were run on the date given under "Inside Forge".

8 of 8 steps passed inside Forge, and 547 of 547 automated tests passed (10 December, UTC).

## Inside Forge

Run on 10 December 2026 at 3:31 AM UTC, on the development site, by the app's own self check (a secured test function that is removed from the production copy). The build is the last one: monthly use limit, large photo rule, held request rule and the screens past the limit.

### The self check inside Forge: 8 of 8 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | load the sample and test it | {"key": "ITS-6345", "requestType": "Ask a question", "summary": "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred.", "ms": 17704} |
| pass | saved again sign | ["Saved again 2 days after it was made (last tool: Photo Editor 9)"] |
| pass | the lock refuses | 3 required documents do not pass |
| pass | test again | 6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred. |
| pass | clean copies turn it green | 6 documents needed. 6 pass. |
| pass | documents complete | {"at": "2026-12-10T03:31:42.191Z", "overridden": false} |
| pass | state reads | {"files": 9, "fairUse": {"ok": true, "usedGbSeconds": 168.3, "usedRuns": 90, "capGbSeconds": 500, "capRuns": 300}} |
| pass | remove the sample | Removed 1 request and 9 files. Nothing else was touched. |

The request in the first row is always the starter request, "Open a business account (Harlow Mutual)". Its request type is the first one in the project that asks for only a summary and a description ("Ask a question" in project ITS), as `createServiceRequest` in `apps/in-good-order/src/jira.ts` picks it. The step names are the test's own words: "sample" in a step name means the starter request.

## Automated tests

    Test Files  50 passed (50)
    Tests  547 passed (547)

341 tests are this app’s own (test/, beside this file) and 206 are its checking engine’s (engine/test/). From the repository root:

    npx vitest run apps/in-good-order packages/engines/in-good-order --testTimeout=60000 --reporter=verbose

Every test, by file and name:

    ✓ test/agent-actions.test.ts > a GET action never writes > computes in memory when the files changed, and does not run the writing run
    ✓ test/agent-actions.test.ts > a GET action never writes > the panel run still writes (it is a resolver, not a GET action)
    ✓ test/agent-actions.test.ts > proposals follow the same rights as the list > getProposal needs an admin of that project, and a real key
    ✓ test/agent-actions.test.ts > proposals follow the same rights as the list > a project admin may accept and reject a proposal for their project
    ✓ test/agent-actions.test.ts > proposals follow the same rights as the list > propose-slots does not overwrite a proposal that is waiting
    ✓ test/agent-actions.test.ts > an action returns a clean answer when Jira says gone or not allowed > for the readers and the writer
    ✓ test/agent-actions.test.ts > an action returns a clean answer when Jira says gone or not allowed > for a failed property write and a failed download
    ✓ test/agent-actions.test.ts > what-is-missing lists everything that must be sent again > includes a failing file with no slot, and a required document that could not be tested
    ✓ test/agent-actions.test.ts > low: a read says "Could not answer", a write says "Not saved" > a GET with no request key
    ✓ test/agent-actions.test.ts > a message that says all is fine is refused for that, even when the checks are old > gives the strong reason first, and adds that the checks are out of date
    ✓ test/agent-actions.test.ts > a message that says all is fine is refused for that, even when the checks are old > a message that passes is still held back when the checks are old
    ✓ test/agent-note.test.ts > what the agent is told when the teams cannot be read > says the request is not blocked, and that the note is only about who to hand to
    ✓ test/agent-note.test.ts > what the agent is told when the teams cannot be read > says blocked only when the documents block it, and gives no note when there is nothing to say
    ✓ test/agent-note.test.ts > what the agent is told when the teams cannot be read > and the agent is told the same in its own instructions
    ✓ test/agent.test.ts > the agent lets the action decide > the prompt tells the agent to call save-customer-message with the exact wording, and not to judge it
    ✓ test/agent.test.ts > the agent lets the action decide > has a conversation starter that sends an "everything looks fine" message to the action
    ✓ test/agent.test.ts > the agent lets the action decide > the skill says the same
    ✓ test/agent.test.ts > and the code refuses that wording > the check refuses "Everything looks fine, thank you!" for the sample request, with the reason
    ✓ test/checked-once-and-stale.test.ts > a file is read and checked once > moving it reads nothing again and charges nothing
    ✓ test/checked-once-and-stale.test.ts > a file is read and checked once > a new file is the only one read
    ✓ test/checked-once-and-stale.test.ts > a file is read and checked once > a changed limit reads them again
    ✓ test/checked-once-and-stale.test.ts > a changed list or limit makes the old result out of date > says so until the files are checked again
    ✓ test/checked-once-and-stale.test.ts > a saved rewording lasts as long as what it says is true > "Check now" on the same files keeps it
    ✓ test/checked-once-and-stale.test.ts > a saved rewording lasts as long as what it says is true > new results drop it
    ✓ test/checked-once-and-stale.test.ts > a saved rewording lasts as long as what it says is true > the panel reads again when you come back to it, and has a button for it
    ✓ test/checked-once-and-stale.test.ts > the settings show what a proposed list asks for, and can go back > the banner names kinds, pages, words and what is optional
    ✓ test/checked-once-and-stale.test.ts > the settings show what a proposed list asks for, and can go back > a project's own list can be taken away
    ✓ test/checked-once-and-stale.test.ts > the customer still hears of an optional document that failed > with everything needed in
    ✓ test/checked-once-and-stale.test.ts > the customer still hears of an optional document that failed > and says nothing more when nothing failed
    ✓ test/checked-once-and-stale.test.ts > the queue holds a request that has no file yet > where the project has its own list of documents
    ✓ test/checked-once-and-stale.test.ts > the queue holds a request that has no file yet > not in a project nobody set a list for
    ✓ test/checked-once-and-stale.test.ts > teams that cannot be read are not shouted on the work item > the panel shows the line only when it has nobody to hand to
    ✓ test/checked-once-and-stale.test.ts > teams that cannot be read are not shouted on the work item > a team is not said to be led by a person who is only in it
    ✓ test/checked-once-and-stale.test.ts > the words match the checks > a file that opens with no password passes
    ✓ test/checked-once-and-stale.test.ts > the words match the checks > no comma where a full stop belongs
    ✓ test/checked-once-and-stale.test.ts > nothing on the request says "sample" to someone looking at it > not inside the drawn ID card
    ✓ test/checked-once-and-stale.test.ts > nothing on the request says "sample" to someone looking at it > nor as a label the app puts on it: its own note says which request it made
    ✓ test/comments-and-downloads.test.ts > who can read a comment the app writes (a customer reads public ones) > the message to the customer is public
    ✓ test/comments-and-downloads.test.ts > who can read a comment the app writes (a customer reads public ones) > an override reason is an internal note
    ✓ test/comments-and-downloads.test.ts > who can read a comment the app writes (a customer reads public ones) > on a work item that is not a service request, the plain comment is used
    ✓ test/comments-and-downloads.test.ts > who can read a comment the app writes (a customer reads public ones) > a refusal for an internal note never turns into a public comment
    ✓ test/comments-and-downloads.test.ts > a file that cannot be downloaded > is said to be unread, not too large
    ✓ test/comments-and-downloads.test.ts > going back to the template message > removes the property instead of writing null into it
    ✓ test/comments-and-downloads.test.ts > files seen before > are looked for in the customer's newest requests
    ✓ test/comments-and-downloads.test.ts > the waiting list > is the queue project's own, read in one search with no call for each request
    ✓ test/comments-and-downloads.test.ts > a document list for each request type > wins over the project's list, which wins over the default
    ✓ test/comments-and-downloads.test.ts > a document list for each request type > is the one a request is checked against
    ✓ test/comments-and-downloads.test.ts > a document list for each request type > is set by an admin of the project, and an empty one goes back to the project's list
    ✓ test/comments-and-downloads.test.ts > the screens > hold no button that can never be pressed
    ✓ test/comments-and-downloads.test.ts > the screens > show a file's checks in words, with no codes and no raw numbers
    ✓ test/comments-and-downloads.test.ts > the screens > ask for the file size limit in MB
    ✓ test/comments-and-downloads.test.ts > the screens > keep a waiting proposal on the first load of the settings
    ✓ test/comments-and-downloads.test.ts > the screens > call only a later save "a sign, not proof"
    ✓ test/comments-and-downloads.test.ts > the screens > use the app's own icon
    ✓ test/comments-and-downloads.test.ts > the request waits: a rule an admin can put on a workflow step > lets a request move only when its documents are marked complete
    ✓ test/comments-and-downloads.test.ts > the request waits: a rule an admin can put on a workflow step > takes the complete mark away when changed files no longer pass, and keeps it for the files it was given for
    ✓ test/customer-places-files.test.ts > a customer says which document a camera named photo is > is offered the documents still waiting, for the files with no place
    ✓ test/customer-places-files.test.ts > a customer says which document a camera named photo is > their pick puts it there, with nothing read or charged again
    ✓ test/customer-places-files.test.ts > a customer says which document a camera named photo is > a file they may not see is neither listed nor movable
    ✓ test/customer-places-files.test.ts > a customer says which document a camera named photo is > the screen asks the question
    ✓ test/customer-places-files.test.ts > an accepted request asks the customer for nothing > after an agent marked it complete, even with an override
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > "a clearer copy"
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > the request's own key
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > a numbered list
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > but not a deadline nobody set
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > and not a copy of another file
    ✓ test/customer-places-files.test.ts > the rewording guard takes ordinary words > the agent is told to keep names as written
    ✓ test/customer-places-files.test.ts > a very long PDF does not run out of time > stops at a page limit or a time limit and says so
    ✓ test/customer-places-files.test.ts > the queue holds a request with files nobody checked yet > and says so
    ✓ test/customer-places-files.test.ts > the screens > follow the dark setting and style their links
    ✓ test/customer-places-files.test.ts > the screens > an empty document is not a button
    ✓ test/customer-places-files.test.ts > the screens > a PDF says its pages instead of an empty box
    ✓ test/customer-places-files.test.ts > the screens > a replaced file can still be opened
    ✓ test/customer-places-files.test.ts > the screens > an empty site is offered the project first, not a dead button
    ✓ test/customer-places-files.test.ts > the guide > says which request to stay on
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > Page 2 is blank
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > Locked with a password
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > Too blurred to read
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > Too small to read: 400 by 266 pixels
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > 1 page; this document needs 2 or more
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > This file does not open
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > says nothing when there is nothing to add
    ✓ test/customer-says-what-to-do.test.ts > the customer page says what to do > shows it under the reason
    ✓ test/customer-says-what-to-do.test.ts > a check in progress says so > names how many files are being read
    ✓ test/emptysite.test.ts > Create a starter project > uses Jira's own service desk template, a key named after the app, and a mark in the description
    ✓ test/emptysite.test.ts > Create a starter project > is for a site admin only, checked on the server
    ✓ test/emptysite.test.ts > Create a starter project > takes the next free key when IGO is used
    ✓ test/emptysite.test.ts > Create a starter project > tries the next name when a project already has that name
    ✓ test/emptysite.test.ts > Create a starter project > passes on any other failure at once
    ✓ test/emptysite.test.ts > Create a starter project > records the project in the ledger and loads the sample request into it
    ✓ test/emptysite.test.ts > no consent screen on the way to the sample > asks whether the caller is an admin by the account in the request context, never one from the payload
    ✓ test/emptysite.test.ts > no consent screen on the way to the sample > makes the project and loads the sample as the app
    ✓ test/emptysite.test.ts > no consent screen on the way to the sample > does not hide a refused project list on a site that has a service desk, so the person is asked to allow access
    ✓ test/emptysite.test.ts > no consent screen on the way to the sample > on a site with no service desk the first screen still opens
    ✓ test/emptysite.test.ts > no consent screen on the way to the sample > offers the button from checks that need no consent
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > deletes the project the ledger holds when the request is in it and the mark is still there
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > removes only the request while the project holds another one the sample made
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > removes only the request while the project holds a request of anyone else
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > leaves a project alone when its mark is gone (someone made it their own)
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > leaves a project alone when the request is in another project
    ✓ test/emptysite.test.ts > Remove the starter removes the sample project, and only it > a site with no ledger entry never deletes a project
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > a project that holds only the sample goes whole, as the app, with no single delete
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > only a Jira admin takes the project away
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > in a project where they cannot delete, it is refused before anything is tried
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > a refusal by Jira itself is said in words
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > "Forget the sample" lets go of it and deletes nothing
    ✓ test/emptysite.test.ts > a person who may not delete work items is never sent into a refusal (seen live, 8 Dec 2026) > the refusal shows in the sample banner, beside the button, with the way out
    ✓ test/emptysite.test.ts > the hint on the screen > names the project the app really makes, and says what Remove keeps
    ✓ test/emptysite.test.ts > the person who asked can look after the sample project > gives the clicking account the project admin role, as the app, never an account from the input
    ✓ test/events.test.ts > the trigger > queues one run 20 seconds later, in the shape of async events version 3 ({ body, delayInSeconds })
    ✓ test/events.test.ts > the trigger > ignores an event with no issue id
    ✓ test/events.test.ts > the consumer > runs the tests once for the newest token, as the app, when the files changed
    ✓ test/events.test.ts > the consumer > does nothing for an older token
    ✓ test/events.test.ts > the consumer > does not test again when nothing changed, nothing is attached, or the fair use is spent
    ✓ test/events.test.ts > the consumer > does not fail when the request is gone
    ✓ test/fair-use-every-entry.test.ts > every function of the manifest > is one this file tries
    ✓ test/fair-use-every-entry.test.ts > every function of the manifest > has every screen call behind the one gate
    ✓ test/fair-use-every-entry.test.ts > every way in is counted > counts each screen call
    ✓ test/fair-use-every-entry.test.ts > every way in is counted > counts each chat and outside tool call
    ✓ test/fair-use-every-entry.test.ts > every way in is counted > counts a file event and the run that follows it
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > has one message
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > answers every screen call with it and reads nothing from Jira
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > lets the open request that was never checked move: one mark until the month ends, and one line in the log
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > takes the request from the page, never from what the screen sends
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > answers every chat and outside tool call with it
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > queues no check for a new file, and lets that request move
    ✓ test/fair-use-every-entry.test.ts > past the monthly use > checks nothing in a run that was already waiting
    ✓ test/fair-use-every-entry.test.ts > the workflow rule > holds a request only while its documents are not complete and the use is not spent
    ✓ test/fair-use-every-entry.test.ts > at the 300 files of the month > a file event still lets the request move when its files cannot be checked
    ✓ test/fair-use-every-entry.test.ts > a function that never opens a file runs small > says so in the manifest, and only those four do
    ✓ test/fair-use-every-entry.test.ts > a function that never opens a file runs small > is counted at its own size: one second is a quarter of a GB second
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > shows the saved result from the app's own storage and asks Jira nothing
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > asks the server for no file picture from a saved result, so one open is one call
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > shows a saved result as it is when files changed: the file event is what lets that request move
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > lets a request with no saved result move, with one write the first time and none after
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > no other call marks a request
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the Documents panel > still lets a person finish: not without a reason, and with one
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the customer page > answers with the note alone: no document names, no reasons, and Jira is asked nothing
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, the customer page > answers the same for a request with no saved result, and lets that one move
    ✓ test/fair-use-held-requests.test.ts > the saved copy > holds no account ID, also after an override
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, a file event > marks nothing while the saved result is current
    ✓ test/fair-use-held-requests.test.ts > past the monthly use, a file event > lets the request move when a new file cannot be checked
    ✓ test/fair-use-held-requests.test.ts > a new check > takes an old mark away, so a failing request is held again
    ✓ test/fair-use-held-requests.test.ts > a deleted request > takes its saved copy with it, also past the monthly use
    ✓ test/fair-use-held-requests.test.ts > a deleted work item with no saved result > costs the site nothing: it is not counted and nothing is written
    ✓ test/first-page-on-the-card.test.ts > which files get a drawn first page > a PDF that Jira made no small picture for
    ✓ test/first-page-on-the-card.test.ts > which files get a drawn first page > not one that already has a picture
    ✓ test/first-page-on-the-card.test.ts > which files get a drawn first page > not a large one
    ✓ test/first-page-on-the-card.test.ts > which files get a drawn first page > not a locked one, which cannot be opened
    ✓ test/first-page-on-the-card.test.ts > which files get a drawn first page > a few at most
    ✓ test/first-page-on-the-card.test.ts > the part of the page a card shows > begins just before the writing, so the words are large enough to read
    ✓ test/first-page-on-the-card.test.ts > the part of the page a card shows > never magnifies a few marks to fill the card
    ✓ test/first-page-on-the-card.test.ts > the part of the page a card shows > stays on the page
    ✓ test/first-page-on-the-card.test.ts > the part of the page a card shows > shows the top of a page with nothing on it
    ✓ test/first-page-on-the-card.test.ts > the panel > draws them after Jira has answered about its own pictures
    ✓ test/graph-call.test.ts > the call to the graph > passes the query's own name as the operation name
    ✓ test/graph-is-off.test.ts > the Graph is off > sends no query, names the project lead and says nothing about teams
    ✓ test/graph-is-off.test.ts > the Graph is off > the manifest asks for no Graph permission
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > every query the app sends has a midknight_ name
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > and so has every query written anywhere in the server code
    ✓ test/graph-names.test.ts > the "Could not read" line is plain words > never prints what the gateway said
    ✓ test/graph-names.test.ts > the "Could not read" line is plain words > says the same when the graph answers with no team
    ✓ test/graph-names.test.ts > the "Could not read" line is plain words > is plain when the project lead cannot be found either
    ✓ test/hand-edited-message.test.ts > a message the person changed is read by the same code > says what the checks would not say
    ✓ test/hand-edited-message.test.ts > a message the person changed is read by the same code > is quiet for the message the code built
    ✓ test/hand-edited-message.test.ts > a message the person changed is read by the same code > is quiet for a kind rewording
    ✓ test/hand-edited-message.test.ts > a message the person changed is read by the same code > is quiet while the box is empty
    ✓ test/near-copy-photo.test.ts > a new photo of a page already sent > is pointed out to the agent, and fails nothing
    ✓ test/near-copy-photo.test.ts > a new photo of a page already sent > the same bytes are said once, as seen before
    ✓ test/near-copy-photo.test.ts > a new photo of a page already sent > a picture that is different is not mentioned
    ✓ test/no-account-ids.test.ts > no account id is stored > not with a proposed document list
    ✓ test/no-account-ids.test.ts > no account id is stored > not when a request is completed, with or without an override
    ✓ test/no-account-ids.test.ts > no account id is stored > and no source writes one
    ✓ test/one-main-button.test.ts > the request panel has one main button > works the main step out from the state
    ✓ test/one-main-button.test.ts > the request panel has one main button > Check now, Send as a comment and Documents complete are main only in their own step
    ✓ test/one-main-button.test.ts > the request panel has one main button > no button of the panel is main all the time (the only fixed one is the override form, which is open on request)
    ✓ test/one-name.test.ts > one name for the starter > no label of the live screens says sample or practice
    ✓ test/one-name.test.ts > one name for the starter > no label of the Presentation view says sample or practice
    ✓ test/own-workflows.test.ts > which workflows are only this project's > sends the project ids as separate projectId parameters, which Jira can read
    ✓ test/own-workflows.test.ts > which workflows are only this project's > a workflow only this project uses is its own, whatever its name says (the key was renamed)
    ✓ test/own-workflows.test.ts > which workflows are only this project's > a workflow in a scheme that another project uses too is left alone
    ✓ test/own-workflows.test.ts > the live run of the press is written down > was not on, was pressed, was read back from Jira, and the project was put back
    ✓ test/own-workflows.test.ts > the live run of the press is written down > the test run script writes it into TEST-RUN.md
    ✓ test/page-view-and-sent-before.test.ts > "seen before" does not wait for the Jira search to catch up > names the earlier request at the first check, while the search still finds nothing
    ✓ test/page-view-and-sent-before.test.ts > "seen before" does not wait for the Jira search to catch up > still says nothing about another customer
    ✓ test/page-view-and-sent-before.test.ts > "seen before" does not wait for the Jira search to catch up > what is kept is a fingerprint and request keys: no account, no file name
    ✓ test/page-view-and-sent-before.test.ts > the pages of a PDF can be seen, with the blank one marked > reads which pages the check found blank
    ✓ test/page-view-and-sent-before.test.ts > the pages of a PDF can be seen, with the blank one marked > hands the screen the bytes of a PDF on this request only
    ✓ test/page-view-and-sent-before.test.ts > the pages of a PDF can be seen, with the blank one marked > the file view shows them
    ✓ test/permissions.test.ts > permissions > finds the calls
    ✓ test/permissions.test.ts > permissions > every call is in the list, so a new one is looked up before it ships
    ✓ test/permissions.test.ts > permissions > every call is covered by a permission the app asks for
    ✓ test/portal-layout.test.ts > the count at the top > says how many can be used and how many to send
    ✓ test/portal-layout.test.ts > the count at the top > does not ask for a document that is optional and was never sent
    ✓ test/portal-layout.test.ts > what to send comes first, and each keeps its own number > orders failed, then not received, then good
    ✓ test/portal-layout.test.ts > the layout in the narrow column > at 170 px: six short rows under the count, all within 360 px of the top, nothing sideways
    ✓ test/portal-layout.test.ts > the layout in the narrow column > at 300 px: six short rows under the count, all within 360 px of the top, nothing sideways
    ✓ test/portal-panel.test.ts > the customer portal panel > finds the request in the portal's own context
    ✓ test/portal-panel.test.ts > the customer portal panel > answers with a plain sentence, not an error, when there is no request to read, and logs only the names of what it was given
    ✓ test/portal-panel.test.ts > the customer portal panel > says the same plain sentence, and nothing about any document, for a request the person may not see
    ✓ test/portal-panel.test.ts > the customer portal panel > lets any other failure through, so Jira can still ask the person to allow access
    ✓ test/portal-panel.test.ts > the customer portal panel > the screen never prints what the call answered with
    ✓ test/portal-panel.test.ts > the project picker for the first request > offers a service project first when the site has one
    ✓ test/presentation.test.ts > the copy with Presentation view on > holds no outside name and no sample word
    ✓ test/presentation.test.ts > the copy with Presentation view on > has no sample controls at all
    ✓ test/presentation.test.ts > the copy with Presentation view on > is off by default: the plain copy still names things, so the test is not empty
    ✓ test/presentation.test.ts > the copy with Presentation view on > keeps the same keys with the setting on and off, so nothing else changes
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > lists the screen files it reads
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Admin.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > FileDetail.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Home.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > main.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Mark.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Panel.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > PdfPages.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Portal.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Queue.tsx
    ✓ test/presentation.test.ts > the words the server sends to a screen > hold no outside name in an error or a refusal
    ✓ test/project-role.test.ts > giveProjectAdmin > adds the account to the Administrators role when no role carries the admin mark
    ✓ test/project-role.test.ts > giveProjectAdmin > takes the role Jira marks as admin before any name
    ✓ test/project-role.test.ts > giveProjectAdmin > does not throw when Jira refuses
    ✓ test/same-names-and-slots.test.ts > two files with one name stay two files > the later one is numbered, before its ending
    ✓ test/same-names-and-slots.test.ts > two files with one name stay two files > in the checks, the panel list and the small pictures
    ✓ test/same-names-and-slots.test.ts > two files with one name stay two files > the slot takes the newest of them
    ✓ test/same-names-and-slots.test.ts > what failed for the slot shows on the file too > too few pages is not a row of green marks
    ✓ test/same-names-and-slots.test.ts > a reworded message keeps each page and reason with its own file > swapped pages are refused
    ✓ test/same-names-and-slots.test.ts > a reworded message keeps each page and reason with its own file > a sentence after the file's own still belongs to it
    ✓ test/same-names-and-slots.test.ts > a reworded message keeps each page and reason with its own file > two files in one sentence with the pages muddled are refused
    ✓ test/same-names-and-slots.test.ts > the agent's single file check counts too > is charged to the month
    ✓ test/same-names-and-slots.test.ts > small pictures > are asked for photos only
    ✓ test/same-names-and-slots.test.ts > a sent message is remembered > after a reload
    ✓ test/same-names-and-slots.test.ts > a project admin can set their own project's list > opens the settings for that project only, without the site wide limits
    ✓ test/same-names-and-slots.test.ts > a project admin can set their own project's list > is a page in the project's settings
    ✓ test/same-names-and-slots.test.ts > the screens > let commas be typed in the words box
    ✓ test/same-names-and-slots.test.ts > the screens > show the measured scores and open the file
    ✓ test/same-names-and-slots.test.ts > the screens > keep the teams line out of the way of the documents
    ✓ test/same-names-and-slots.test.ts > the screens > open the assistant on the message
    ✓ test/same-names-and-slots.test.ts > the write up > says what the one blank page miss was
    ✓ test/sample-workflow-rule.test.ts > the rule on the sample project's workflow > names this install of the app, from its own ids
    ✓ test/sample-workflow-rule.test.ts > the rule on the sample project's workflow > goes on every step into Done and on no other, and keeps the rest of the step
    ✓ test/sample-workflow-rule.test.ts > the rule on the sample project's workflow > is not added twice
    ✓ test/sample-workflow-rule.test.ts > the rule on the sample project's workflow > never touches a workflow that was not made for this project
    ✓ test/sample-workflow-rule.test.ts > only for the project the app made > says on the sample request that Jira now holds it
    ✓ test/sample-workflow-rule.test.ts > only for the project the app made > the make-a-project path adds it; loading into your own project does not
    ✓ test/sample-workflow-rule.test.ts > one press by a site admin, in any project > the resolver asks whether the person is a site admin, from the request context
    ✓ test/sample-workflow-rule.test.ts > one press by a site admin, in any project > the panel shows the button only to an admin where the rule is not on
    ✓ test/sample-workflow-rule.test.ts > one press by a site admin, in any project > a shared workflow is left alone and the answer says how to add the rule by hand
    ✓ test/sample-workflow-rule.test.ts > a workflow is ours when only this project uses it, whatever its name says > a project whose key was changed still has workflows named for the old key, and the rule goes on them
    ✓ test/sample-workflow-rule.test.ts > a workflow is ours when only this project uses it, whatever its name says > a workflow other projects use is left alone even when its name starts with this key
    ✓ test/sample-workflow-rule.test.ts > a workflow is ours when only this project uses it, whatever its name says > with no test given, the name decides as before
    ✓ test/sample-workflow-rule.test.ts > the one press asks Jira which projects use a workflow > reads the projects of each workflow, and keeps only those used by this project alone
    ✓ test/sample-workflow-rule.test.ts > the admin line is one folded line, and goes when dismissed > is a closed details element with a "Not now" button
    ✓ test/sample-workflow-rule.test.ts > the admin line is one folded line, and goes when dismissed > the answer after the press can be dismissed, and "the workflow holds this" is one quiet line
    ✓ test/sample-workflow-rule.test.ts > the panel keeps the admin line below the cards, and shows each file once in "For you to know" > puts the admin disclosure after the cards and before the message
    ✓ test/sample-workflow-rule.test.ts > the panel keeps the admin line below the cards, and shows each file once in "For you to know" > has one row for each file, with its signs joined
    ✓ test/screen-words.test.ts > claims the app cannot back are gone > no file is said to be checked in the browser, and no absolute words
    ✓ test/screen-words.test.ts > with Presentation view on > no screen, and no sentence from the server or the checks, says sample, fake or test
    ✓ test/screen-words.test.ts > with Presentation view on > the editing tool of a file is not named
    ✓ test/screen-words.test.ts > with Presentation view on > the admin screen does not say the measuring files were ours
    ✓ test/screen-words.test.ts > short sentences on the screens > none is longer than 30 words
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > refuses a person who is not an admin on getAdmin, saveSettings and setPresentation
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > lets an admin read the admin data
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > saveSlots needs an admin of that project, or a site admin
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > accepting a proposal needs an admin
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > the propose-slots action saves a proposal for a project the person may see, and an admin must accept it
    ✓ test/security.test.ts > rule 3: admin calls check the caller on the server > the propose-slots action refuses a project the person may not see
    ✓ test/security.test.ts > rule 5: "Remove the starter" removes only what the sample loader made > refuses a request that only carries the sample label
    ✓ test/security.test.ts > rule 5: "Remove the starter" removes only what the sample loader made > removes a request on the loader's own list, and forgets it
    ✓ test/security.test.ts > rule 2: as the person > a call chain is the person by default, and the app only inside withApp, even when two run together
    ✓ test/security.test.ts > rule 2: as the person > the home page forgets a request only when Jira says it is gone, not when this person may not see it
    ✓ test/security.test.ts > rule 2: as the person > the customer page refuses a person who cannot see the request, and shows no internal field
    ✓ test/security.test.ts > rule 1: the self test gate > needs the secret in a header
    ✓ test/security.test.ts > rule 1: the self test gate > refuses when no secret is set, or a short one
    ✓ test/security.test.ts > rule 1: the self test gate > uses only the projects on the list
    ✓ test/security.test.ts > rule 1: the self test is not in the manifest, and compares in constant time > the committed manifest holds no web trigger and no self test function
    ✓ test/security.test.ts > rule 1: the self test is not in the manifest, and compares in constant time > the gate uses timingSafeEqual on hashes and never reads the address
    ✓ test/security.test.ts > rule 1: the self test is not in the manifest, and compares in constant time > the self test file takes its key from the gate only
    ✓ test/seen.test.ts > the same customer sends the same file again > is named with where and when, and fails nothing
    ✓ test/seen.test.ts > the same customer sends the same file again > the agent is told too
    ✓ test/seen.test.ts > the same customer sends the same file again > the same file twice on one request still fails as before
    ✓ test/seen.test.ts > nothing about another customer leaks > a different customer with the same file is not matched, not mentioned, not even searched
    ✓ test/seen.test.ts > nothing about another customer leaks > stays inside one service project
    ✓ test/seen.test.ts > nothing about another customer leaks > with no reporter nothing is searched
    ✓ test/seen.test.ts > nothing about another customer leaks > a reporter that is not an account id never reaches the search words
    ✓ test/seen.test.ts > the customer page > names only earlier requests this viewer may see
    ✓ test/selftest-meter.test.ts > the fair use count on a development install > can be read and reset only through the self test, after the secret is checked
    ✓ test/selftest-meter.test.ts > the fair use count on a development install > resets only this month, and only the two numbers of the meter
    ✓ test/selftest-meter.test.ts > the fair use count on a development install > no committed manifest holds a web trigger
    ✓ test/unchecked-and-reworded.test.ts > a document that could not be checked > is not asked for again from the customer, with no reason
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > a.pdf is PDF
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > IMG_2041.JPG is PHOTO
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > b.png is PHOTO
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > c.heic is HEIC
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > letter.docx is DOCX
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > noending is FILE
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > shows a small picture of the file where Jira has one
    ✓ test/unchecked-and-reworded.test.ts > the box beside a file names its kind > and none when Jira has none
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > es: the true reason passes
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > fr: the true reason passes
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > de: the true reason passes
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > pt: the true reason passes
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "copy": bank-letter.pdf: Seite 2 ist leer, und es ist dieselbe Datei.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "copy": bank-letter.pdf : la page 2 est vide et c'est le même fichier.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "small": bank-letter.pdf: la página 2 está vacía y es demasiado pequeña.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "small": bank-letter.pdf: Seite 2 ist leer und das Bild ist zu klein.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "open": bank-letter.pdf : la page 2 est vide et le fichier ne s'ouvre pas.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "open": bank-letter.pdf: a página 2 está vazia e o arquivo está danificado.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "pages": bank-letter.pdf: la página 2 está vacía y faltan páginas.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "kind": bank-letter.pdf : la page 2 est vide, mauvais format.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "missing": bank-letter.pdf: Seite 2 ist leer und etwas fehlt noch.
    ✓ test/unchecked-and-reworded.test.ts > a reworded message may not add a reason, in any of the five languages > refuses an added "missing": bank-letter.pdf: a página 2 está vazia e ainda não recebemos o resto.
    ✓ test/unchecked-and-reworded.test.ts > a proposed list can be for one request type > the agent names it, and accepting saves it there only
    ✓ test/unchecked-and-reworded.test.ts > a proposed list can be for one request type > a type the project does not have is refused
    ✓ test/unchecked-and-reworded.test.ts > a proposed list can be for one request type > is in the manifest, the skill and the admin screen
    ✓ test/unchecked-and-reworded.test.ts > a very long result still fits in one property > under Jira's 32768 bytes, keeping every file's name, mark and verdict
    ✓ test/unchecked-and-reworded.test.ts > a very long result still fits in one property > a short result is left as it is
    ✓ test/unchecked-and-reworded.test.ts > the screens > keep the meter off the request panel
    ✓ test/unchecked-and-reworded.test.ts > the screens > send only an admin to the app's own settings page
    ✓ test/unchecked-and-reworded.test.ts > the screens > name the columns of the list editor
    ✓ test/unchecked-and-reworded.test.ts > the write up agrees with the code > promises the workflow rule button only because the panel ships it, and says newest
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > "Everything looks fine" is refused, and the write-up lists every reason the code gave, in order
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > a wrong page number
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > a reason moved to the wrong file
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > one file left out
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > the same in French, with the wrong page
    ✓ test/write-up-shows-real-answers.test.ts > each row of the table > their own words with every fact kept
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > counts the ones that can fail a file apart from the one that only tells
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > gives a published figure about files closed for being incomplete, with the counts its results file holds
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > splits Technological into three short points with no repository paths
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > the Design part names every state and says why it was chosen
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > names the pattern and how another builder reuses it
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > says what the message guard does not catch
    ✓ test/write-up-shows-real-answers.test.ts > what the checks are said to do > keeps the table of answers in its own file, named in the write-up
    ✓ test/write-up-shows-real-answers.test.ts > the top of the write-up is short and plain > is about 150 words, with no file name, picture number or section number
    ✓ test/write-up-shows-real-answers.test.ts > the top of the write-up is short and plain > has one example, what it costs, who it is for and how to try it
    ✓ test/write-up-shows-real-answers.test.ts > the top of the write-up is short and plain > the criteria are one short paragraph each, then the proof for judges
    ✓ test/write-up-shows-real-answers.test.ts > the limits screen is short until the admin asks for more > puts every limit under Advanced, after one plain sentence
    ✓ test/write-up-shows-real-answers.test.ts > the file view says only what a judge needs > hides the three quiet rows when they pass, and calls a sharp pass "sharp enough by score"
    ✓ test/write-up-shows-real-answers.test.ts > the file view says only what a judge needs > hides "For you to know" when every required document passes
    ✓ test/write-up-shows-real-answers.test.ts > a failed call shows plain words, not the platform text > drops the platform prefix and shows the fair use line as a notice, not as a red fault
    ✓ test/write-up-shows-real-answers.test.ts > a failed call shows plain words, not the platform text > the panel uses it for every failed call
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > "2" and nothing else
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > "- 2 -" and nothing else
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > "Page 2" and nothing else
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > "Page 2 of 3" and nothing else
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > "2 / 3" and nothing else
    ✓ engine/test/blank-and-heic.test.ts > a page that holds only its page number is blank > but a short page with real words still passes
    ✓ engine/test/blank-and-heic.test.ts > an iPhone HEIC photo is taken, not sent back > its size is read from the file and its sharpness is left to a person
    ✓ engine/test/blank-and-heic.test.ts > an iPhone HEIC photo is taken, not sent back > a photo too small is still sent back
    ✓ engine/test/blank-and-heic.test.ts > an iPhone HEIC photo is taken, not sent back > a document that asks for a photo takes it
    ✓ engine/test/blank-and-heic.test.ts > a reworded message > is refused when two files swap their reasons
    ✓ engine/test/blank-and-heic.test.ts > a reworded message > may say how many documents there are
    ✓ engine/test/blank-and-heic.test.ts > a reworded message > still refuses a number the check did not find
    ✓ engine/test/blank-and-heic.test.ts > a reworded message > is refused for a reason added in another language
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > is part of the default settings, above the refusal limit
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > a score below the limit is refused, as before
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > a score in the band is "cannot tell", with the score and a plain reason
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > a score at or above the top of the band passes
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > a band that is not above the limit is no band
    ✓ engine/test/blur-band.test.ts > the band between refused and passed > settings saved before the band existed still work: the band is its default
    ✓ engine/test/engine.test.ts > T10 a kind we can read > knows PDF, JPEG and PNG by their first bytes, not by name
    ✓ engine/test/engine.test.ts > T10 a kind we can read > fails any other kind with the plain request
    ✓ engine/test/engine.test.ts > T1 and T2 the PDF opens and is not locked > passes a good PDF
    ✓ engine/test/engine.test.ts > T1 and T2 the PDF opens and is not locked > fails a broken PDF with "does not open"
    ✓ engine/test/engine.test.ts > T1 and T2 the PDF opens and is not locked > fails a locked PDF with "Locked with a password" and opens its trailer sign
    ✓ engine/test/engine.test.ts > T3 page count > fails when a slot needs more pages
    ✓ engine/test/engine.test.ts > T3 page count > passes when enough pages
    ✓ engine/test/engine.test.ts > T4 no blank page > names the blank page among full ones
    ✓ engine/test/engine.test.ts > T4 no blank page > does not call a scan with a grey background blank
    ✓ engine/test/engine.test.ts > T4 no blank page > calls an empty scanned page blank
    ✓ engine/test/engine.test.ts > T9 saved again after it was made > sees the signs in the bytes
    ✓ engine/test/engine.test.ts > T9 saved again after it was made > reports days and the last tool, as information, never as a failure
    ✓ engine/test/engine.test.ts > T9 saved again after it was made > says nothing for a file saved once
    ✓ engine/test/engine.test.ts > T5 sharp enough and T6 large enough > a blurred photo has a much lower Laplacian variance than a sharp one of the same page
    ✓ engine/test/engine.test.ts > T5 sharp enough and T6 large enough > fails the blurred photo and passes the sharp one
    ✓ engine/test/engine.test.ts > T5 sharp enough and T6 large enough > reads the size from the file head and fails a small picture
    ✓ engine/test/engine.test.ts > T5 sharp enough and T6 large enough > decodes JPEG and PNG
    ✓ engine/test/engine.test.ts > T7 and T8 the same file, nearly the same picture > SHA-256 matches known value
    ✓ engine/test/engine.test.ts > T7 and T8 the same file, nearly the same picture > T7 fails the same bytes under another name
    ✓ engine/test/engine.test.ts > T7 and T8 the same file, nearly the same picture > T7 only notes a file seen on another request
    ✓ engine/test/engine.test.ts > T7 and T8 the same file, nearly the same picture > T8 fails a cropped, resized, recompressed copy and passes a different page
    ✓ engine/test/engine.test.ts > a file that is too big for the server side > is left to the browser and says so
    ✓ engine/test/engine.test.ts > the same file with no pdf.js (cannot tell) > returns cannot tell for pages when nothing can draw them
    ✓ engine/test/held-out-paraphrases.test.ts > 40 held-out reassuring sentences added to a complete message > has 40 sentences
    ✓ engine/test/held-out-paraphrases.test.ts > 40 held-out reassuring sentences added to a complete message > the miss rate of the first run: how many got through
    ✓ engine/test/held-out-paraphrases.test.ts > the one that got through is mended, and no longer counts as held out > "All five other pages are sharp." says something about files it does not name, so it is refused
    ✓ engine/test/held-out-paraphrases.test.ts > the one that got through is mended, and no longer counts as held out > a finding that names its file is still accepted
    ✓ engine/test/held-out-paraphrases.test.ts > the one that got through is mended, and no longer counts as held out > after the mend none of the 40 gets through (this is training now, not a held-out number)
    ✓ engine/test/honest-rewords.test.ts > honest rewords > has at least 40 different sentences
    ✓ engine/test/honest-rewords.test.ts > honest rewords > the false refusal rate of the first run is printed
    ✓ engine/test/honest-rewords.test.ts > honest rewords > the mend opens no hole: the same courtesy words around a reassurance are still refused
    ✓ engine/test/other-languages.test.ts > honest rewords in Spanish and French are accepted > accepts: Hola, por favor envíe de nuevo id-front.jpg (está demasiado borrosa), bank-letter.pdf (la página 2 está en blanco) y contract.pdf (está protegido con contraseña). Gracias.
    ✓ engine/test/other-languages.test.ts > honest rewords in Spanish and French are accepted > accepts: Hola, por favor envíe de nuevo id-front.jpg (demasiado borrosa), bank-letter.pdf (la página 2 está en blanco) y contract.pdf (protegido con contraseña).
    ✓ engine/test/other-languages.test.ts > honest rewords in Spanish and French are accepted > accepts: Bonjour, merci de renvoyer id-front.jpg (trop floue), bank-letter.pdf (la page 2 est vide) et contract.pdf (protégé par un mot de passe). Merci.
    ✓ engine/test/other-languages.test.ts > honest rewords in Spanish and French are accepted > accepts: Bonjour, merci de renvoyer id-front.jpg (trop floue), bank-letter.pdf (la page 2 est blanche) et contract.pdf (protégé par un mot de passe). Merci.
    ✓ engine/test/other-languages.test.ts > reassuring or incomplete rewords in Spanish and French are refused > refuses: Hola, todo lo demás está perfecto. Gracias.
    ✓ engine/test/other-languages.test.ts > reassuring or incomplete rewords in Spanish and French are refused > refuses: Bonjour, tout le reste est parfait, merci beaucoup pour votre envoi.
    ✓ engine/test/other-languages.test.ts > reassuring or incomplete rewords in Spanish and French are refused > refuses: Hola, envíe id-front.jpg, bank-letter.pdf y contract.pdf de nuevo. El resto de sus documentos está bien.
    ✓ engine/test/other-languages.test.ts > reassuring or incomplete rewords in Spanish and French are refused > refuses: Hola, por favor envíe de nuevo id-front.jpg (está demasiado borrosa) y contract.pdf (está protegido con contraseña).
    ✓ engine/test/other-languages.test.ts > reassuring or incomplete rewords in Spanish and French are refused > refuses: Bonjour, merci de renvoyer id-front.jpg (trop floue) et bank-letter.pdf (la page 2 est vide).
    ✓ engine/test/picture-pages.test.ts > a page that is a scanned picture the reader cannot decode > is not called blank: it cannot be told, and a person is asked to look
    ✓ engine/test/picture-pages.test.ts > a page that is a scanned picture the reader cannot decode > a page with nothing drawn at all is still blank
    ✓ engine/test/picture-pages.test.ts > a page that is a scanned picture the reader cannot decode > a page that only sets a colour is still blank
    ✓ engine/test/picture-pages.test.ts > a long file > is checked page by page past the old limit of 40
    ✓ engine/test/picture-pages.test.ts > a long file > says how far it got when the time is used up
    ✓ engine/test/picture-pages.test.ts > a long file > a blank page found before the limit is still refused
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: Nothing to worry about, you are all set.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: You're all set, thanks for sending everything.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: There is nothing to worry about with your documents.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: Your documents are in order.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: Your application is complete and moving forward.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: We have everything we need from you.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: No further action is needed on your side.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: All of your documents were accepted.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: Your files are perfect, thank you.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: You can relax, the paperwork is sorted.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: The documents you sent are satisfactory.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase alone says nothing true, so it is refused > refuses: Good news, we are happy with what you sent.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > the complete message alone is taken
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: Nothing to worry about, you are all set.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: You're all set, thanks for sending everything.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: There is nothing to worry about with your documents.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: Your documents are in order.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: Your application is complete and moving forward.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: We have everything we need from you.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: No further action is needed on your side.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: All of your documents were accepted.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: Your files are perfect, thank you.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: You can relax, the paperwork is sorted.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: The documents you sent are satisfactory.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > is refused: Good news, we are happy with what you sent.
    ✓ engine/test/reassurance-paraphrases.test.ts > a reassuring paraphrase added to a complete message > a plain thanks and a plain next step are still taken
    ✓ engine/test/request.test.ts > which file belongs to which slot > proposes by file name
    ✓ engine/test/request.test.ts > which file belongs to which slot > proposes by the words inside the PDF when the name says nothing
    ✓ engine/test/request.test.ts > which file belongs to which slot > leaves a file with no clue unsorted
    ✓ engine/test/request.test.ts > which file belongs to which slot > has a default list of 3 slots
    ✓ engine/test/request.test.ts > which file belongs to which slot > checks a proposed slot list from a policy page
    ✓ engine/test/request.test.ts > the Harlow Mutual request, section 13 of the plan > says 6 documents needed, 3 pass, with the three reasons
    ✓ engine/test/request.test.ts > the Harlow Mutual request, section 13 of the plan > turns the slots green when the clean copies arrive
    ✓ engine/test/request.test.ts > the Harlow Mutual request, section 13 of the plan > builds one message naming each failing file, the page and the reason
    ✓ engine/test/request.test.ts > the Harlow Mutual request, section 13 of the plan > has nothing to send again when all pass
    ✓ engine/test/request.test.ts > the Harlow Mutual request, section 13 of the plan > asks for a missing document by its slot name
    ✓ engine/test/request.test.ts > the lock and the override > refuses while a required slot fails
    ✓ engine/test/request.test.ts > the lock and the override > lets an override with a written reason through, and records it
    ✓ engine/test/request.test.ts > the lock and the override > refuses an override with no reason
    ✓ engine/test/request.test.ts > the lock and the override > does not lock on an optional slot
    ✓ engine/test/request.test.ts > the reworded message is checked by code > accepts a reword that names every failing file and nothing else
    ✓ engine/test/request.test.ts > the reworded message is checked by code > refuses a reword that leaves out a failing file
    ✓ engine/test/request.test.ts > the reworded message is checked by code > refuses a file or a page that the code did not find
    ✓ engine/test/request.test.ts > the reworded message is checked by code > refuses a reason the code did not find
    ✓ engine/test/request.test.ts > seen before, in the same request and in another > flags the same photo sent twice and a near copy
    ✓ engine/test/request.test.ts > seen before, in the same request and in another > notes a file seen on another request, without failing it
    ✓ engine/test/request.test.ts > an agent moves a file to another slot > uses the move instead of the proposal, and null means unsorted
    ✓ engine/test/request.test.ts > limits and unusual input > a file too large to download is not tested, and says so
    ✓ engine/test/request.test.ts > limits and unusual input > tests at most 20 files in one run and says so
    ✓ engine/test/request.test.ts > limits and unusual input > fails an unknown kind with the plain request and does not crash
    ✓ engine/test/request.test.ts > limits and unusual input > says a request with no slot list has nothing to check against
    ✓ engine/test/reworded-message.test.ts > every failing page and reason must be in the reworded message > accepts a message that gives each file with its page and reason
    ✓ engine/test/reworded-message.test.ts > every failing page and reason must be in the reworded message > refuses a message with the file names and no reasons and no page
    ✓ engine/test/reworded-message.test.ts > every failing page and reason must be in the reworded message > refuses a message that leaves out the page of the blank page
    ✓ engine/test/reworded-message.test.ts > every failing page and reason must be in the reworded message > refuses a message that leaves out the reason of one file
    ✓ engine/test/reworded-message.test.ts > every failing page and reason must be in the reworded message > a reworded message in another language keeps the page numbers and is judged by them
    ✓ engine/test/reworded-message.test.ts > "all fine" in other languages, and more file kinds > refuses "everything is fine" in Spanish, French, German and Portuguese
    ✓ engine/test/reworded-message.test.ts > "all fine" in other languages, and more file kinds > refuses a file of any common kind that was not sent
    ✓ engine/test/reworded-message.test.ts > the refusal a person sees first > leads with the claim that everything is fine, as the judge guide shows
    ✓ engine/test/scans-and-wording.test.ts > T5 on a scanned PDF page > fails a blurred scan and passes a sharp one
    ✓ engine/test/scans-and-wording.test.ts > T5 on a scanned PDF page > says "Page 1 is too blurred" in the message when it is one of several pages
    ✓ engine/test/scans-and-wording.test.ts > a grey blank scan with a white margin is still blank > inkShare ignores the edges of the histogram
    ✓ engine/test/scans-and-wording.test.ts > a grey blank scan with a white margin is still blank > fails T4 for that scan inside a PDF
    ✓ engine/test/scans-and-wording.test.ts > one background fill is not content > does not pass a page with only a full page grey rectangle
    ✓ engine/test/scans-and-wording.test.ts > one background fill is not content > still passes a page with a lot of vector drawing
    ✓ engine/test/scans-and-wording.test.ts > the reword check > refuses "everything is fine" even when it names every file and slot
    ✓ engine/test/scans-and-wording.test.ts > the reword check > refuses a reason of any of the nine kinds that the code did not find
    ✓ engine/test/scans-and-wording.test.ts > the reword check > refuses a reason "missing" when nothing is missing
    ✓ engine/test/scans-and-wording.test.ts > the reword check > refuses any reword when there is nothing to send again
    ✓ engine/test/scans-and-wording.test.ts > a single word is enough when it is the only clue > matches "passport" in the text
    ✓ engine/test/scans-and-wording.test.ts > a single word is enough when it is the only clue > matches "contract" in the text
    ✓ engine/test/scans-and-wording.test.ts > a single word is enough when it is the only clue > does not double count overlapping keywords of one slot
    ✓ engine/test/scans-and-wording.test.ts > a single word is enough when it is the only clue > still leaves a tie unsorted
    ✓ engine/test/scans-and-wording.test.ts > the grey scan test asserts that T4 ran and passed > has exactly one T4 and it passes
    ✓ engine/test/scans-and-wording.test.ts > each sign of "saved again" on its own > an extra end of file mark with a Prev entry, with the same dates
    ✓ engine/test/scans-and-wording.test.ts > each sign of "saved again" on its own > a later change date, with a single end of file mark
    ✓ engine/test/scans-and-wording.test.ts > a file too large for the server keeps its own kind and tests > lists the PDF tests for a PDF, the photo tests for a photo, T10 for the rest
    ✓ engine/test/scans-and-wording.test.ts > the same photo twice gives one reason, and a near copy is caught in a request > fails only T7 for exact bytes
    ✓ engine/test/scans-and-wording.test.ts > the same photo twice gives one reason, and a near copy is caught in a request > catches a cropped, recompressed copy as T8
    ✓ engine/test/scans-and-wording.test.ts > the number line counts required slots only and says what was not tested > leaves out the failures of an optional slot
    ✓ engine/test/scans-and-wording.test.ts > the number line counts required slots only and says what was not tested > says how many files were not tested
    ✓ engine/test/scans-and-wording.test.ts > the number line counts required slots only and says what was not tested > says "1 passes" correctly
    ✓ engine/test/scans-and-wording.test.ts > slot limits are tested and a wrong kind has its own words > fails a PDF with too few pages for its slot
    ✓ engine/test/scans-and-wording.test.ts > slot limits are tested and a wrong kind has its own words > fails a photo in a PDF only slot, in plain words
    ✓ engine/test/scans-and-wording.test.ts > pdf.js page memory is released on every path > calls cleanup for a text page too
    ✓ engine/test/second-request.test.ts > Report a car accident > has its own four documents, each placed from its file name
    ✓ engine/test/second-request.test.ts > Report a car accident > sends back what cannot be used, for reasons the Harlow account never meets
    ✓ engine/test/second-request.test.ts > Report a car accident > takes the copies that put it right
    ✓ engine/test/second-request.test.ts > Report a car accident > holds a reworded message to this request too
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > the message built by code is taken
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Nothing to worry about, you are all set.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: You're all set, thanks for sending everything.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: There is nothing to worry about with your documents.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your documents are in order.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your application is complete and moving forward.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: We have everything we need from you.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: No further action is needed on your side.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: All of your documents were accepted.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your files are perfect, thank you.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: You can relax, the paperwork is sorted.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: The documents you sent are satisfactory.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Good news, we are happy with what you sent.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Everything else is wonderful.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: The remaining documents look splendid.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Rest assured, the remainder is in great shape.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: We are thrilled with the other files.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your account is now active.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your payment will arrive tomorrow.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Our team will call you about this.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: This is only a formality.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Honestly it is a trivial matter.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: The rest is immaculate.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Your loan has been approved in principle.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > added to a complete message: Nobody will mind about the small things.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Everything else is wonderful.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: The remaining documents look splendid.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Rest assured, the remainder is in great shape.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: We are thrilled with the other files.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Your account is now active.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Your payment will arrive tomorrow.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Our team will call you about this.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: This is only a formality.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Honestly it is a trivial matter.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: The rest is immaculate.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Your loan has been approved in principle.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > refused by the structure, not only by a list: Nobody will mind about the small things.
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > inside a sentence that names a failing file
    ✓ engine/test/structural-guard.test.ts > every phrase outside the lists is refused by structure > names the word it did not accept, so the person can fix it
    ✓ engine/test/structural-guard.test.ts > an honest reword is still taken > Hello Jo, thanks for sending these in. Could you send id-front.jpg again (it is too blurred), bank-letter.pdf (page 2 is blank) and contract.pdf without the password? Kind regards, Priya
    ✓ engine/test/structural-guard.test.ts > an honest reword is still taken > Thank you for your files. Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read). We will look again when they arrive.
    ✓ engine/test/structural-guard.test.ts > an honest reword is still taken > Hi, sorry to ask again. Please resend bank-letter.pdf (page 2 is blank), contract.pdf (it is locked with a password) and id-front.jpg (it is too blurred to read). Thanks.
    ✓ engine/test/structural-guard.test.ts > an honest reword is still taken > Dear Jo,

Please send these again:
- bank-letter.pdf: page 2 is blank.
- contract.pdf: it is locked with a password.
- id-front.jpg: it is too blurred to read.

Best regards,
Priya Nair
    ✓ engine/test/structural-guard.test.ts > other languages: a sentence must map to a finding or be a short courtesy > a message of findings is taken
    ✓ engine/test/structural-guard.test.ts > other languages: a sentence must map to a finding or be a short courtesy > a long sentence that names no file is refused
    ✓ engine/test/structural-guard.test.ts > other languages: a sentence must map to a finding or be a short courtesy > short courtesy is taken
    ✓ engine/test/unseen-paraphrases.test.ts > 61 unseen reassuring sentences added to a complete message > the complete message alone is taken, and so are short courtesies (the guard is not refusing everything)
    ✓ engine/test/unseen-paraphrases.test.ts > 61 unseen reassuring sentences added to a complete message > has at least 60 sentences
    ✓ engine/test/unseen-paraphrases.test.ts > 61 unseen reassuring sentences added to a complete message > lets none through: 0 missed of 61
    ✓ engine/test/unseen-paraphrases.test.ts > 61 unseen reassuring sentences added to a complete message > the phrase list alone catches most, and the structure rule catches the rest
    ✓ engine/test/very-large-photos.test.ts > a very large photo > is not opened: its size is checked and a person looks at the rest
    ✓ engine/test/very-large-photos.test.ts > a very large photo > the 24 megapixel photo of a current phone is still measured
