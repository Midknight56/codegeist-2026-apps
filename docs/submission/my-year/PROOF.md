# What was run, and what it said

10 December 2026 (UTC). The automated tests below were run on this date. The steps inside Forge were run on the date given under "Inside Forge".

11 of 11 steps passed inside Forge, and 557 of 557 automated tests passed (10 December, UTC).

## Inside Forge

Run on 9 December 2026, on the development site, by the app's own self check (a secured test function that is removed from the production copy).

### The self check inside Forge: 11 of 11 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | the sample year headline | You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June. |
| pass | a made up key is refused | PG-999 is not in your ledger |
| pass | a number for the wrong noun is refused | The number 14 is not a count in your ledger |
| pass | forgotten work | Your draft leaves out 5 of your 10 largest pieces of work, all from before June. |
| pass | a draft is stored under its own account only | another account reads nothing |
| pass | the account is in the report while data is stored, and gone after the erase | {"before": 2, "after": 1} |
| pass | the first question of the sample project is allowed by the permissions the app holds | {"permissionsQuestion": 200, "oldWhoAmIQuestion": 401} |
| pass | my-counts runs inside Forge for an account with no work | {"headline": "You finished nothing this year.", "notCounted": null} |
| pass | save-section refuses a mark that is not in the ledger and changes nothing | Not saved. "I led the billing rewrite [PG-999].": PG-999 is not in your ledger. Nothing was changed. |
| pass | save-section refuses a sentence with no proof mark | Not saved. "I led the billing rewrite.": It has no proof mark. Nothing was changed. |
| pass | check-my-draft judges and saves nothing | [{"sentence": "I gave 14 reviews [PG-1].", "reason": "PG-1 is not in your ledger"}] |

## Automated tests

    Test Files  45 passed (45)
    Tests  557 passed (557)

317 tests are this app’s own (test/, beside this file) and 240 are its checking engine’s (engine/test/). From the repository root:

    npx vitest run apps/my-year packages/engines/my-year --testTimeout=60000 --reporter=verbose

Every test, by file and name:

    ✓ test/agent-actions.test.ts > the check tool refuses what the save refuses > an unknown section
    ✓ test/agent-actions.test.ts > the check tool refuses what the save refuses > a text over the limit
    ✓ test/agent-actions.test.ts > the agent can read the form it drafts > counts come with the section ids, titles and kinds
    ✓ test/agent-actions.test.ts > reads answer cleanly > a failed read is a sentence, not a crash
    ✓ test/agent-actions.test.ts > reads answer cleanly > refuses a period or a kind it does not know, instead of guessing
    ✓ test/agent-actions.test.ts > reads answer cleanly > a read never says "Not saved"
    ✓ test/agent-actions.test.ts > reads answer cleanly > links to the work items it lists
    ✓ test/agent-actions.test.ts > reads answer cleanly > hands the assistant one finished line per finished item, with its own mark
    ✓ test/agent-actions.test.ts > the screen and the agent share one count > counting on screen leaves the copy the agent reads, so a second run is not spent
    ✓ test/agent-actions.test.ts > the screen and the agent share one count > has no resolver that checks against the made up year
    ✓ test/agent-note.test.ts > what the agent is told when a source cannot be read > every answer says it is not an error and the answer stands
    ✓ test/agent-note.test.ts > what the agent is told when a source cannot be read > and says nothing when everything was read
    ✓ test/agent-note.test.ts > what the agent is told when a source cannot be read > and the agent is told the same in its own instructions
    ✓ test/before-and-after.test.ts > before and after > "from memory" is the first lines of the example draft, none of them older than June
    ✓ test/before-and-after.test.ts > before and after > "from your work" is a line for each of the largest items that draft leaves out, and each passes the check
    ✓ test/before-and-after.test.ts > before and after > is on the first screen
    ✓ test/before-and-after.test.ts > before and after > is in the write-up, line for line
    ✓ test/before-and-after.test.ts > a first sentence reads as English > puts "the" before a title that begins in small letters, and not before one that has its own start
    ✓ test/before-and-after.test.ts > the lines the write-up shows as refused > is what the check says for I closed 200 tickets [SAM-101].
    ✓ test/before-and-after.test.ts > the lines the write-up shows as refused > is what the check says for I single-handedly finished the supplier onboarding rewrite [SAM-101].
    ✓ test/before-and-after.test.ts > the lines the write-up shows as refused > is what the check says for I led the contract renewal [PG-999].
    ✓ test/before-and-after.test.ts > the screen explains itself > says what the marks beside the questions mean
    ✓ test/before-and-after.test.ts > the screen explains itself > the privacy line does not look like a button
    ✓ test/before-and-after.test.ts > the assistant writes one claim to a line > is told to put each sentence on its own line, from the line the ledger gives
    ✓ test/before-and-after.test.ts > a title that begins with a verb reads as "I finished adding ..." > turns the first verb into its -ing form
    ✓ test/before-and-after.test.ts > a title that begins with a verb reads as "I finished adding ..." > leaves a title alone when its first word may be a thing, not a verb
    ✓ test/before-and-after.test.ts > a title that begins with a verb reads as "I finished adding ..." > a title that is only a verb is left as it is
    ✓ test/before-and-after.test.ts > a title that begins with a verb reads as "I finished adding ..." > the sentence passes the check, and "adding" matches the title's "Add"
    ✓ test/before-and-after.test.ts > no capital stands in the middle of a first sentence > puts a title that starts with a capital only because it starts the title in small letters, with "the"
    ✓ test/before-and-after.test.ts > no capital stands in the middle of a first sentence > keeps the capital of a name, of a title with capitals of its own, and of a word on its own
    ✓ test/before-and-after.test.ts > an honest "I led" can be owned by the person, and every reader sees it > is refused as written, and passes with (my words) in it
    ✓ test/before-and-after.test.ts > an honest "I led" can be owned by the person, and every reader sees it > the words stay in the text, so the exported page shows them to every reader
    ✓ test/before-and-after.test.ts > an honest "I led" can be owned by the person, and every reader sees it > does not add it twice, and a sentence with no full stop gets it at the end
    ✓ test/before-and-after.test.ts > an honest "I led" can be owned by the person, and every reader sees it > the screen offers the button only on a refusal that names the way out
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > is refused, and the reason says what to do
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > passes when the claim is marked as the person's own, and every reader sees the mark
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > passes when the claim uses words of the work it cites
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > a claim that only points back at the cited work rests on it
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > I built the plan [SAM-101]. names a thing the title does not show, so it is refused
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > I built the rollout [SAM-101]. names a thing the title does not show, so it is refused
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > I built the plan [SAM-101]. names a thing the title does not show, so it is refused
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > I built this project [SAM-101]. names a thing the title does not show, so it is refused
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > I designed the whole system [SAM-101]. names a thing the title does not show, so it is refused
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > whole words are compared, with their endings off, not first letters
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > a title with no words in it cannot show a named thing
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > one of several cited items is enough
    ✓ test/claims-and-first-draft.test.ts > "I built the pricing strategy" on work that says nothing of it > "(my words)" never excuses a wrong number or work that is not theirs
    ✓ test/claims-and-first-draft.test.ts > only the person can vouch: the assistant cannot add (my words) or (my figure) > refuses a mark of the person's own that the assistant wrote
    ✓ test/claims-and-first-draft.test.ts > only the person can vouch: the assistant cannot add (my words) or (my figure) > keeps a marked sentence the person already wrote
    ✓ test/claims-and-first-draft.test.ts > a first draft without the assistant > writes one sentence for each of the largest finished things, one mark each, and every one passes
    ✓ test/claims-and-first-draft.test.ts > a first draft without the assistant > leaves out what the draft already names
    ✓ test/claims-and-first-draft.test.ts > a first draft without the assistant > writes pages under documents
    ✓ test/claims-and-first-draft.test.ts > a first draft without the assistant > writes nothing for a question of opinion
    ✓ test/claims-and-first-draft.test.ts > a workflow with no "in progress" step still has sizes > sizes by the days the work was theirs, and says that is what it did
    ✓ test/claims-and-first-draft.test.ts > a workflow with no "in progress" step still has sizes > days a thing was open are not days spent, so a sentence may not claim them
    ✓ test/claims-and-first-draft.test.ts > a workflow with no "in progress" step still has sizes > work made and closed in the same minute has no size, as before
    ✓ test/emptysite.test.ts > Create a starter project > uses Jira's own business template, the key MYS, the mark, and puts the person as the lead
    ✓ test/emptysite.test.ts > Create a starter project > makes three work items, assigned to the person, and moves each to Done
    ✓ test/emptysite.test.ts > Create a starter project > is for a site admin only, checked on the server
    ✓ test/emptysite.test.ts > Create a starter project > takes the next free key, and records the project in the ledger
    ✓ test/emptysite.test.ts > Remove the starter project removes it, and only it > deletes the ledger project while its mark is there
    ✓ test/emptysite.test.ts > Remove the starter project removes it, and only it > leaves a project alone when its mark is gone
    ✓ test/emptysite.test.ts > Remove the starter project removes it, and only it > does nothing with no ledger entry, and for a person who is not an admin
    ✓ test/emptysite.test.ts > Remove the sample never takes a work item a person added > removes only the work items the loader made, keeps the project and says so
    ✓ test/emptysite.test.ts > Remove the sample never takes a work item a person added > removes the project later, when the person has taken their own work items out
    ✓ test/emptysite.test.ts > Remove the sample never takes a work item a person added > says it when Jira refuses to delete a work item the loader made, and keeps it on the list
    ✓ test/emptysite.test.ts > Remove the sample never takes a work item a person added > keeps everything when the work items cannot be read
    ✓ test/emptysite.test.ts > Remove the sample never takes a work item a person added > keeps a project that has work items when the sample kept no list of its own (made by the version before)
    ✓ test/emptysite.test.ts > the hint on the screen > names the project the app really makes, and says what Remove keeps
    ✓ test/emptysite.test.ts > what the first screen says about the ledger > does not say it is not kept: a copy is held for ten minutes
    ✓ test/emptysite.test.ts > the first screen > shows what Remove answered
    ✓ test/emptysite.test.ts > the person who asked can look after the starter project > gives the clicking account the project admin role, as the app, never an account from the input
    ✓ test/emptysite.test.ts > the person who asked can look after the starter project > still makes the sample when Jira refuses the role
    ✓ test/emptysite.test.ts > the project name > holds no word that says the data is made up
    ✓ test/emptysite.test.ts > the project name > is the next one when a project already has that name
    ✓ test/emptysite.test.ts > no consent screen halfway through the starter project > asks as the person before anything is made, and only the moves to Done run as them after that
    ✓ test/emptysite.test.ts > no consent screen halfway through the starter project > removing it runs as the app too, after the same admin check
    ✓ test/emptysite.test.ts > the manifest holds the scopes this needs > has write:jira-work and manage:jira-configuration
    ✓ test/export-and-form.test.ts > nothing unproved leaves the app, by copy or by page > Copy the text refuses while any sentence is refused, and names each
    ✓ test/export-and-form.test.ts > nothing unproved leaves the app, by copy or by page > the page export checks and writes the words on the screen, not an older saved draft
    ✓ test/export-and-form.test.ts > nothing unproved leaves the app, by copy or by page > a proof mark on the page is a link a manager can open
    ✓ test/export-and-form.test.ts > the form > "Back to the default" is saved, not only shown
    ✓ test/export-and-form.test.ts > the ledger filter > shows the graph rows when a graph kind is picked, and filters them like the others
    ✓ test/export-and-form.test.ts > the ring > puts each month where the month is on a year, and says what the marks mean
    ✓ test/export-and-form.test.ts > the work you forgot can go into the draft > offers a sentence the check passes
    ✓ test/export-and-form.test.ts > screens > hold no button that can never be pressed, and the draft list can be searched
    ✓ test/export-and-form.test.ts > a source that is only partly read says so > one failing graph query is named while the others answer
    ✓ test/export-and-form.test.ts > the export screen promises only what it shows > in the example year it names no page button
    ✓ test/export.test.ts > export refuses while any sentence fails > names every failing sentence with its section and reason, and writes no page
    ✓ test/export.test.ts > export refuses while any sentence fails > saving keeps the draft as typed, failing sentences and all
    ✓ test/export.test.ts > export refuses while any sentence fails > writes the page when every sentence passes
    ✓ test/export.test.ts > export refuses while any sentence fails > refuses when the work cannot be read, since nothing can be checked
    ✓ test/fair-use.test.ts > the cap > is 500 GB seconds a month for each site, with the money sum written beside it
    ✓ test/fair-use.test.ts > the cap > knows every function in the manifest
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > refuses a screen call with the one message
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > still shows a person their own draft, and still lets them erase it
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > answers every Rovo action with the one message
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > sends no reminder, and still makes the weekly personal data report, which is a duty
    ✓ test/fair-use.test.ts > every call under the cap is counted > counts a screen call, a failed screen call, each action and the weekly run
    ✓ test/fair-use.test.ts > every call under the cap is counted > sends the reminder while there is use left
    ✓ test/fair-use.test.ts > the screen past the cap > leaves the page only after its last hook, or React breaks the screen
    ✓ test/fair-use.test.ts > the screen past the cap > shows the message, the draft to read, and a two press erase
    ✓ test/finished-by-others.test.ts > work you did and someone else closed is still yours > counted when it was assigned to you at the moment it was closed
    ✓ test/finished-by-others.test.ts > work you did and someone else closed is still yours > even if closing handed it to someone else in the same step
    ✓ test/finished-by-others.test.ts > work you did and someone else closed is still yours > not when it was somebody else's
    ✓ test/finished-by-others.test.ts > work you did and someone else closed is still yours > and Jira is asked for both
    ✓ test/finished-by-others.test.ts > work you did and someone else closed is still yours > the words say what "finished" means
    ✓ test/finished-by-others.test.ts > the graph > a project in the goals answer is not a goal called "A goal"
    ✓ test/finished-by-others.test.ts > the graph > says when only the first were read
    ✓ test/finished-by-others.test.ts > numbers > a count written in words is checked like one in figures
    ✓ test/finished-by-others.test.ts > numbers > "10 may be enough" is a number in an opinion section too
    ✓ test/finished-by-others.test.ts > numbers > a plan for next year may say how many
    ✓ test/finished-by-others.test.ts > numbers > but never a count of work in your ledger
    ✓ test/finished-by-others.test.ts > open work given to you has a size too > its history is read
    ✓ test/finished-by-others.test.ts > the agent can send you to a page > as well as to a work item
    ✓ test/finished-by-others.test.ts > the screens > a source that could not be read is not shown as 0
    ✓ test/finished-by-others.test.ts > the screens > the default form is called the default form
    ✓ test/finished-by-others.test.ts > the screens > "Add to draft" opens the section it wrote in
    ✓ test/finished-by-others.test.ts > the screens > the name is not printed twice inside Jira
    ✓ test/finished-by-others.test.ts > the screens > days or points can be switched without starting over
    ✓ test/finished-by-others.test.ts > the screens > a refused sentence shows on the export tab before anything is pressed
    ✓ test/finished-by-others.test.ts > the screens > the month bars say their numbers
    ✓ test/finished-by-others.test.ts > the screens > under a sentence, what it cites
    ✓ test/finished-by-others.test.ts > the screens > the first screen has its ways in in either view
    ✓ test/finished-by-others.test.ts > the write up claims only what happens > a draft may be saved with refused lines; the agent and the export may not
    ✓ test/finished-by-others.test.ts > the write up claims only what happens > no inside talk under "What is not built"
    ✓ test/graph-call.test.ts > the call to the graph > passes the query's own name as the operation name
    ✓ test/graph-is-off.test.ts > the Graph is off > a ledger built with the Graph off has no "could not read" line about it
    ✓ test/graph-is-off.test.ts > the Graph is off > the engine still reports an empty Graph answer when the Graph is on
    ✓ test/graph-is-off.test.ts > the Graph is off > the app does not read the Graph unless CG_GRAPH is 1, and the manifest asks for no Graph permission
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > every query the app sends has a midknight_ name
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > and so has every query written anywhere in the server code
    ✓ test/imported-items-read.test.ts > work moved in already done > is counted when it is assigned to the person and resolved in the period, and marked
    ✓ test/imported-items-read.test.ts > work moved in already done > is spread over the months it was resolved in, not put into the month of the count
    ✓ test/imported-items-read.test.ts > work moved in already done > the screen says so, and marks each item
    ✓ test/listing-copy.test.ts > the screens > in the listing copy none of them speaks of the wiki
    ✓ test/listing-copy.test.ts > the screens > the judges' app keeps the wiki line, the wiki export and the page counts
    ✓ test/listing-copy.test.ts > the server > in the listing copy never asks the wiki, so nothing "could not be read" there
    ✓ test/listing-copy.test.ts > the server > the judges' app still asks it
    ✓ test/listing-copy.test.ts > the server > the built in example year holds no page in the listing copy, and still proves its own draft
    ✓ test/listing-copy.test.ts > the server > the agent is not handed page counts in the listing copy
    ✓ test/listing-copy.test.ts > the words the agent reads > the copy's manifest and skills speak of no wiki and no page kind
    ✓ test/listing-copy.test.ts > the flag is the one the deploy script sets > deploy-listing-bz.sh exports VITE_LISTING=1, and rebuilds the judges' build afterwards
    ✓ test/listing-copy.test.ts > the flag is the one the deploy script sets > the server bundle really changes with it
    ✓ test/listing-manifest.test.ts > the manifest of a listing copy > My Year: no Confluence scope or module, and the judges' manifest keeps all three
    ✓ test/listing-manifest.test.ts > the manifest of a listing copy > every app: the id is the copy's own
    ✓ test/listing-manifest.test.ts > the manifest of a listing copy > In Good Order and Step Out: nothing else differs
    ✓ test/listing-manifest.test.ts > the manifest of a listing copy > refuses an id that is not an app id, or the judges' own
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > offers a first line that claims no more than is known, with the proof mark
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > a title with a number in it is left out, so the line can pass
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > saves the line into the draft, after what was there, with the mark added if it was taken out
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > keeps nothing for a work item the person cannot see
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > refuses an empty line
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > is a button on the work item, with its own small screen
    ✓ test/note-on-work-item.test.ts > "Add to my review" on a work item > the help pages say so
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > nothing to say for your own finished work
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > not assigned to you and not done
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > finished work of another person
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > yours, still open
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > never stops the line being added
    ✓ test/note-on-work-item.test.ts > it says at once when the work does not show as yours, or is not done > the screen shows it
    ✓ test/note-on-work-item.test.ts > a business team is not shown counts of things it does not have > pull requests, goals and teams show only when there are some
    ✓ test/one-name.test.ts > one name for the starter > no label of the live screens says sample or practice
    ✓ test/one-name.test.ts > one name for the starter > no label of the Presentation view says sample or practice
    ✓ test/one-name.test.ts > one name for the starter > the first-screen titles and buttons are the same words in both views
    ✓ test/period-words-and-stronger.test.ts > the agent says the period the screen shows > counts and rows carry the period in words, and follow the screen
    ✓ test/period-words-and-stronger.test.ts > the agent says the period the screen shows > the skill tells the agent to use those words and never to say "this year" for another period
    ✓ test/period-words-and-stronger.test.ts > the draft is grouped, largest first > the skill asks for the largest first and groups by the row group
    ✓ test/period-words-and-stronger.test.ts > the draft is grouped, largest first > rows asked largest first carry a group
    ✓ test/period-words-and-stronger.test.ts > Say it stronger is a button for the person, not an action for the agent > the Draft tab uses the engine function and puts the person's words in the draft
    ✓ test/period-words-and-stronger.test.ts > Say it stronger is a button for the person, not an action for the agent > the agent still may not write (my words), and the skill says the button exists for the person
    ✓ test/period-words-and-stronger.test.ts > the three real years in the write-up are the numbers in the results file > each row of the table in REAL-YEARS.md matches the file
    ✓ test/period-words-and-stronger.test.ts > the three real years in the write-up are the numbers in the results file > no name, title or work item number is in the file
    ✓ test/period-words-and-stronger.test.ts > the three real years in the write-up are the numbers in the results file > the write-up has the short Technological part, the checker file and the Graph statement
    ✓ test/period-words-and-stronger.test.ts > the top of the write-up is short and plain, and the proof comes last > is about 150 words, with no file name, picture number or section number
    ✓ test/period-words-and-stronger.test.ts > the top of the write-up is short and plain, and the proof comes last > has an example, what it costs, who it is for and how to try it
    ✓ test/period-words-and-stronger.test.ts > the top of the write-up is short and plain, and the proof comes last > the criteria are one short paragraph each, then the proof for judges
    ✓ test/periods-and-saving.test.ts > writing the page checks the period that was counted > a count since a date is checked against the same count, with no second run
    ✓ test/periods-and-saving.test.ts > writing the page checks the period that was counted > with nothing cached it reads that same period
    ✓ test/periods-and-saving.test.ts > writing the page checks the period that was counted > the screen sends both
    ✓ test/periods-and-saving.test.ts > saving never wipes what the assistant saved meanwhile > keeps the assistant's section when the person did not touch it
    ✓ test/periods-and-saving.test.ts > saving never wipes what the assistant saved meanwhile > says so when both changed the same section, and keeps the person's words
    ✓ test/periods-and-saving.test.ts > reads that stop early say so > history pages, long comment threads and refused reads
    ✓ test/periods-and-saving.test.ts > the screens > pick a start date in the header without losing the draft
    ✓ test/periods-and-saving.test.ts > the screens > put a forgotten page under the documents question
    ✓ test/periods-and-saving.test.ts > the screens > open the form with its questions in it
    ✓ test/periods-and-saving.test.ts > the screens > open the assistant on the section being written
    ✓ test/periods-and-saving.test.ts > the screens > show a refused export as an error block
    ✓ test/periods-and-saving.test.ts > the guides > the help page covers the pages the app counts and writes; the listing has its own
    ✓ test/periods-and-saving.test.ts > the guides > say what the two write permissions are for
    ✓ test/permissions.test.ts > permissions > finds the calls
    ✓ test/permissions.test.ts > permissions > every call is in the list, so a new one is looked up before it ships
    ✓ test/permissions.test.ts > permissions > every call is covered by a permission the app asks for
    ✓ test/personal-data.test.ts > every kind of stored data puts the account in the weekly report > a form, a view setting, a ledger copy and a count of runs
    ✓ test/personal-data.test.ts > every kind of stored data puts the account in the weekly report > two people at the same moment are both kept (one key each, no shared list to overwrite)
    ✓ test/personal-data.test.ts > every kind of stored data puts the account in the weekly report > still reads the list stored before this change
    ✓ test/personal-data.test.ts > every kind of stored data puts the account in the weekly report > reports more than a page of accounts
    ✓ test/personal-data.test.ts > closing an account erases everything stored under it > the form, the view, the copy, the run counts of every day and the account entry
    ✓ test/personal-data.test.ts > the ledger copy does not outlive its ten minutes > is stored with an expiry, as are the run counts
    ✓ test/personal-data.test.ts > the ledger copy does not outlive its ten minutes > the weekly run removes an old copy even if the person never comes back
    ✓ test/presentation.test.ts > the copy with Presentation view on > holds no outside name and no sample word
    ✓ test/presentation.test.ts > the copy with Presentation view on > has no sample controls at all
    ✓ test/presentation.test.ts > the copy with Presentation view on > is off by default: the plain copy still names things, so the test is not empty
    ✓ test/presentation.test.ts > the copy with Presentation view on > keeps the same keys with the setting on and off, so nothing else changes
    ✓ test/presentation.test.ts > the copy with Presentation view on > scrub swaps every outside name that can come from the server, and leaves the words alone when the setting is off
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > lists the screen files it reads
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > App.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > main.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Note.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Ring.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Tabs.tsx
    ✓ test/presentation.test.ts > the words the server sends to a screen > hold no outside name in an error or a refusal
    ✓ test/privacy-and-forms.test.ts > Delete my draft deletes the draft, and only the draft > keeps the form, the view and the day's run count
    ✓ test/privacy-and-forms.test.ts > a site admin can set the form everyone starts with > only an admin
    ✓ test/privacy-and-forms.test.ts > a site admin can set the form everyone starts with > others see it until they save their own
    ✓ test/privacy-and-forms.test.ts > a site admin can set the form everyone starts with > an empty text takes the company form away
    ✓ test/privacy-and-forms.test.ts > the agent can read a long ledger > says where to read on, and reads on
    ✓ test/privacy-and-forms.test.ts > the agent can read a long ledger > the manifest offers offset and order, and the skill knows the 30 day period
    ✓ test/privacy-and-forms.test.ts > picking a space instead of typing a key > lists the spaces the person may see
    ✓ test/privacy-and-forms.test.ts > picking a space instead of typing a key > a site with no Confluence gives none
    ✓ test/privacy-and-forms.test.ts > picking a space instead of typing a key > the screen links to the page it wrote and says when copying fails
    ✓ test/privacy-and-forms.test.ts > words and looks > pull requests are not called reviews you gave
    ✓ test/privacy-and-forms.test.ts > words and looks > the app has its own icon
    ✓ test/privacy-and-forms.test.ts > words and looks > the period, the start date, story points and the unsaved guard are on screen
    ✓ test/project-headline-and-notes.test.ts > the headline > says how many of the largest pieces the draft leaves out, and from when
    ✓ test/project-headline-and-notes.test.ts > the headline > says so when there is no draft
    ✓ test/project-headline-and-notes.test.ts > the headline > says nothing about a draft when nothing was finished
    ✓ test/project-headline-and-notes.test.ts > the headline > counts what is left out of all finished work when no size is known
    ✓ test/project-headline-and-notes.test.ts > one project > keeps only that project and counts it afresh
    ✓ test/project-headline-and-notes.test.ts > one project > is found by its key or by the name a person says
    ✓ test/project-headline-and-notes.test.ts > one project > is asked for by the agent, on every action that reads
    ✓ test/project-headline-and-notes.test.ts > what a site does not have > is a quiet note, apart from a read that failed
    ✓ test/project-headline-and-notes.test.ts > what a site does not have > is nothing when all was read
    ✓ test/real-thirty-days.test.ts > a real 30 days > the write-up gives the middle person and the median from the file
    ✓ test/real-thirty-days.test.ts > a real 30 days > the write-up quotes three public voices, each with its link
    ✓ test/real-thirty-days.test.ts > a real 30 days > the top of the write-up opens on a December scene
    ✓ test/real-thirty-days.test.ts > a real 30 days > REAL-YEARS.md has the table from the file
    ✓ test/real-thirty-days.test.ts > a real 30 days > the copy in the submission folder is the same file
    ✓ test/real-thirty-days.test.ts > a real 30 days > no name, title or work item number is in the file
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > scrub swaps every outside name in any case, and the words about made up data
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the first screen error is scrubbed like the others
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the agent answers name no outside product when the view is on
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the agent prompt and the skills use plain words
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the sample page titles hold no word about testing
    ✓ test/screen-words.test.ts > what is stored is said as it is > no claim that nothing but the draft is stored
    ✓ test/screen-words.test.ts > the sample numbers of plan section 13 > "You finished 3 things in the last 30 days."
    ✓ test/screen-words.test.ts > the sample numbers of plan section 13 > the screen and the agent can count the last 30 days
    ✓ test/screen-words.test.ts > the sample numbers of plan section 13 > the mock screen of "my own work" shows 3
    ✓ test/security.test.ts > rule 4: a draft belongs to its owner > saves under the caller, whatever account the payload names
    ✓ test/security.test.ts > rule 4: a draft belongs to its owner > start returns only the caller's own draft
    ✓ test/security.test.ts > rule 4: a draft belongs to its owner > deleting erases the caller's draft and no other
    ✓ test/security.test.ts > rule 4: a draft belongs to its owner > refuses a call with no signed in person
    ✓ test/security.test.ts > the weekly report and the year long erase > reports every account, erases the closed ones and the unused ones, and keeps the rest
    ✓ test/security.test.ts > the weekly report and the year long erase > sends at most 90 accounts in one report
    ✓ test/security.test.ts > the weekly report and the year long erase > does nothing when no account holds data
    ✓ test/security.test.ts > the weekly report and the year long erase > saving a draft records the account, so the report lists it
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the committed manifest has no web trigger, no self test, and asks for no scope it does not use
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the gate needs the secret in a header
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the self test reads no other person's work
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > a call chain is the person unless it runs inside withApp, even when two run together
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > every action refuses when no person is signed in
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > reads the ledger of the caller, whatever account an input names
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > save-section saves a text that passes, under the caller
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > save-section refuses a sentence with no proof, a foreign mark and a wrong number, and changes nothing
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > check-my-draft saves nothing
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > keeps a copy of the counts for ten minutes only, under the caller's key
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > another person never gets the copy of this person
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > refuses after the sixth full count of a day, and says so
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > the weekly sweep erases the copy and the setting of a closed account
    ✓ test/security.test.ts > the Rovo actions: the person is the caller, the check is code, a refusal changes nothing > presentation view is the person's own setting and changes nobody else's
    ✓ test/sizes-and-sentences.test.ts > the skills say what the code does > a firm's questions are named by their real ids
    ✓ test/sizes-and-sentences.test.ts > the skills say what the code does > no example the checker refuses, and a total is shown with one example of it
    ✓ test/sizes-and-sentences.test.ts > the agent is told what the screen is told > the hint about a mark that does not fit
    ✓ test/sizes-and-sentences.test.ts > the agent is told what the screen is told > no size is said as no size, and the pages left out are named
    ✓ test/sizes-and-sentences.test.ts > the agent is told what the screen is told > a count made on screen since a date, in points, is the one it answers from
    ✓ test/sizes-and-sentences.test.ts > a size nobody knows is not zero > work that never entered an in progress step has no size
    ✓ test/sizes-and-sentences.test.ts > a size nobody knows is not zero > work that did has one
    ✓ test/sizes-and-sentences.test.ts > the checker reads sentences as a person writes them > one sentence: I rewrote the vendor forms, e.g. The onboarding one [SAM-101].
    ✓ test/sizes-and-sentences.test.ts > the checker reads sentences as a person writes them > one sentence: I paired with Dr. Chen on the audit [SAM-101].
    ✓ test/sizes-and-sentences.test.ts > the checker reads sentences as a person writes them > one sentence: We picked the new tool vs. The old one [SAM-101].
    ✓ test/sizes-and-sentences.test.ts > the checker reads sentences as a person writes them > a company name at the end of a sentence still ends it
    ✓ test/sizes-and-sentences.test.ts > a lower case mark is still a link on the page > and is written in capitals
    ✓ test/sizes-and-sentences.test.ts > reading runs side by side, so one slow part does not spend the time of the others > the pages and the graph are asked before the comments are waited for
    ✓ test/sizes-and-sentences.test.ts > the screens > the form tab shows all ten questions and says whose form it is after a save
    ✓ test/sizes-and-sentences.test.ts > the screens > pages and work items open from the ledger and from forgotten work
    ✓ test/sizes-and-sentences.test.ts > the screens > an empty section does not ask to be picked, and the assistant is told which one and which period
    ✓ test/sizes-and-sentences.test.ts > the made up year looks like a year > busy months and quiet ones
    ✓ test/sizes-and-sentences.test.ts > the made up year looks like a year > is the work of a business team
    ✓ test/sizes-and-sentences.test.ts > a half year draft is still there at the year end > a draft is kept for a year unopened
    ✓ test/sizes-and-sentences.test.ts > the write up > says the listing difference once, and names the chat picture
    ✓ test/sizes-and-sentences.test.ts > a total still needs to be the real total > is refused when it is not
    ✓ test/sizes-and-sentences.test.ts > a total still needs to be the real total > passes when it is
    ✓ test/weekly-reminder.test.ts > finished this week > is what was closed in the last 7 days of the period and the draft does not name, newest first
    ✓ test/weekly-reminder.test.ts > the reminder > is a message to that person on one of their own work items, sent by the app, with no work named in it
    ✓ test/weekly-reminder.test.ts > the reminder > stops when the work item it hangs on is gone
    ✓ test/weekly-reminder.test.ts > the reminder > is turned off by the person, and is erased with their data
    ✓ test/weekly-reminder.test.ts > the screens > offers this week's work and the reminder on the Year tab, and says where to go next
    ✓ test/weekly-reminder.test.ts > the screens > has no tab pushed to the side
    ✓ test/weekly-reminder.test.ts > the screens > the weekly job sends the reminders
    ✓ test/wiki-door-and-hints.test.ts > My Year opens from Confluence too > has a page there, and the Jira only copy does not
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > says so when nothing in the sentence is about "travel policy review notes"
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > is a hint, not a refusal
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > is quiet for: I delivered the travel policy review notes [SAM-106].
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > is quiet for: I reworked the travel work [SAM-106].
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > is quiet for: I delivered it [SAM-106].
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > is quiet for: I finished 143 things this year [SAM-106].
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > the agent gets it too; the sample achievements have none, and what a person learned is marked as theirs to say
    ✓ test/wiki-door-and-hints.test.ts > a hint when the words and the mark do not meet > shows under the sentence
    ✓ test/wiki-door-and-hints.test.ts > a sentence whose item and numbers hold, with words only the person can vouch for > the agent is told which sentences are linked, and the screen shows one plain state, "Backed by your work", with the detail in its hover
    ✓ test/year-tab-and-next-steps.test.ts > the Year tab > shows three counts and keeps the others under More counts
    ✓ test/year-tab-and-next-steps.test.ts > every tab has a visible next step > Year, Forgotten work and Draft each end on a Next button, and the Draft tab has one main button at a time
    ✓ test/year-tab-and-next-steps.test.ts > every tab has a visible next step > the Draft tab shows one main button at a time, a folded legend for the four answers, and the other buttons under More
    ✓ test/year-tab-and-next-steps.test.ts > every tab has a visible next step > the ledger offers pull requests, goals and teams only when there are some
    ✓ test/year-tab-and-next-steps.test.ts > every tab has a visible next step > the first screen has one main action, "See a starter year", and the person's own count after it
    ✓ test/year-tab-and-next-steps.test.ts > every tab has a visible next step > the Draft tab shows how many questions are proved
    ✓ test/year-tab-and-next-steps.test.ts > the pill and the line under a sentence say what "Backed by your work" rests on > shows, in words and not only on hover, that for most sentences only the item and the numbers match
    ✓ test/year-tab-and-next-steps.test.ts > a sentence that needs a look is not called backed > counts it on its own, shows it amber, and puts a full stop before the next step
    ✓ engine/test/actions.test.ts > get_my_ledger returns only the caller's own rows > refuses a ledger that belongs to another person
    ✓ engine/test/actions.test.ts > get_my_ledger returns only the caller's own rows > returns the rows of one kind, or all, up to a limit
    ✓ engine/test/actions.test.ts > get_my_ledger returns only the caller's own rows > returns the counts of the whole ledger, not only of the rows shown
    ✓ engine/test/actions.test.ts > save_section refuses any sentence the check refuses, and leaves the draft as it was > saves a text that passes
    ✓ engine/test/actions.test.ts > save_section refuses any sentence the check refuses, and leaves the draft as it was > refuses a sentence with no proof mark, a mark that is not the person's, and a number for the wrong noun
    ✓ engine/test/actions.test.ts > save_section refuses any sentence the check refuses, and leaves the draft as it was > refuses when the ledger is not the caller's, and for an unknown section
    ✓ engine/test/actions.test.ts > save_section refuses any sentence the check refuses, and leaves the draft as it was > refuses a text that is empty or very long
    ✓ engine/test/actions.test.ts > save_section refuses any sentence the check refuses, and leaves the draft as it was > a reflection section saves a sentence with no mark, but not a count
    ✓ engine/test/actions.test.ts > check_my_draft judges a text without saving it > returns each refused sentence with its reason, and the sentences that pass
    ✓ engine/test/actions.test.ts > check_my_draft judges a text without saving it > uses the achievements section when none is named
    ✓ engine/test/actions.test.ts > check_my_draft judges a text without saving it > refuses a ledger that is not the caller's
    ✓ engine/test/check-this.test.ts > a claim to have made something > is not shown as proved for work only given to you
    ✓ engine/test/check-this.test.ts > a claim to have made something > nor for finished work whose title does not say it was made
    ✓ engine/test/check-this.test.ts > a claim to have made something > is proved when the title itself says so
    ✓ engine/test/check-this.test.ts > a claim to have made something > is left alone when the person says it is their view
    ✓ engine/test/check-this.test.ts > words the work does not hold > praise is marked, and named
    ✓ engine/test/check-this.test.ts > words the work does not hold > an effect is marked
    ✓ engine/test/check-this.test.ts > words the work does not hold > a plain statement of the work stays proved
    ✓ engine/test/check-this.test.ts > words the work does not hold > every line of the example year's achievements stays proved
    ✓ engine/test/claims-and-names.test.ts > a claim to have finished work needs work you finished > is refused for an item you only touched
    ✓ engine/test/claims-and-names.test.ts > a claim to have finished work needs work you finished > passes for your own finished item, and for help you really gave
    ✓ engine/test/claims-and-names.test.ts > numbers that are part of a name are not counts > I fixed the HTTP 500 on sign in
    ✓ engine/test/claims-and-names.test.ts > numbers that are part of a name are not counts > I moved the service to Node 24
    ✓ engine/test/claims-and-names.test.ts > numbers that are part of a name are not counts > I shipped version 2.1 of the export
    ✓ engine/test/claims-and-names.test.ts > numbers that are part of a name are not counts > I closed out Sprint 14 work
    ✓ engine/test/claims-and-names.test.ts > a figure of your own is allowed only when it says so > is refused unmarked and passes marked as yours
    ✓ engine/test/claims-and-names.test.ts > a figure of your own is allowed only when it says so > never lets a count of your own work be your own figure
    ✓ engine/test/counts-by-verb.test.ts > a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61 > passes the right verb with its own count
    ✓ engine/test/counts-by-verb.test.ts > a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61 > refuses a count of another verb
    ✓ engine/test/counts-by-verb.test.ts > a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61 > refuses a count with no verb that says what it counts
    ✓ engine/test/counts-by-verb.test.ts > a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61 > refuses 0 when the ledger has none of that kind to show
    ✓ engine/test/counts-by-verb.test.ts > a count is tied to the verb: finished 143, given 151, reported 34, touched 187, helped 22, logged 61 > the pages follow the verb: wrote 9, improved 14
    ✓ engine/test/counts-by-verb.test.ts > the other bypasses > a number before "may" is a day only when it is 1 to 31 and reads as a date
    ✓ engine/test/counts-by-verb.test.ts > the other bypasses > a minus sign is part of the number
    ✓ engine/test/counts-by-verb.test.ts > the other bypasses > a letter in front of a number is a label only for short tags such as Q3 and v2
    ✓ engine/test/counts-by-verb.test.ts > the other bypasses > an ordinal is a date or a rank: only 1st to 31st pass
    ✓ engine/test/imported-items.test.ts > the query also asks for work assigned to the person and resolved in the period > has a third clause, after the two that read the history
    ✓ engine/test/imported-items.test.ts > an item with no history at all > is counted as finished on the day it was resolved, and marked as having no history
    ✓ engine/test/imported-items.test.ts > an item with no history at all > is not counted when it is assigned to someone else
    ✓ engine/test/imported-items.test.ts > an item with no history at all > is not counted when it was resolved outside the period
    ✓ engine/test/imported-items.test.ts > an item with no history at all > an item with a history that closed it by someone else, while it was not mine, is still not counted
    ✓ engine/test/imported-items.test.ts > an item with no history at all > an item whose history shows I moved it is counted by the history, with no mark
    ✓ engine/test/imported-items.test.ts > the ledger says how many have no history > counts them, so the screen can say so
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > refuses "single-handedly" when the work does not say it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > refuses "massive" when the work does not say it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > refuses "company-wide" when the work does not say it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > refuses "significantly" when the work does not say it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > refuses "by myself" when the work does not say it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > takes it as the person's own view when they say so
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > takes it when the title of the cited work says it
    ✓ engine/test/inflated-and-joined.test.ts > words that make the work sound bigger > leaves a question of opinion alone
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > refuses: I led the supplier onboarding rewrite [SAM-101].
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > refuses: I also managed the supplier onboarding rewrite [SAM-101].
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > refuses: Spearheaded the supplier onboarding rewrite [SAM-101].
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > refuses: I drove the supplier onboarding rewrite [SAM-101].
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > takes it as the person's own words
    ✓ engine/test/inflated-and-joined.test.ts > leading is not something a work item can show > leaves "managed to" alone: that is not leading
    ✓ engine/test/inflated-and-joined.test.ts > what it cannot catch: it reads words, not meaning > passes "I built" for work you were given when a word of the title is repeated, whatever your part really was
    ✓ engine/test/inflated-and-joined.test.ts > what it cannot catch: it reads words, not meaning > passes praise with no listed word
    ✓ engine/test/inflated-and-joined.test.ts > what the assistant checks and saves: one mark to a sentence > a sentence with two marks is not saved
    ✓ engine/test/inflated-and-joined.test.ts > what the assistant checks and saves: one mark to a sentence > and the check says so before the save
    ✓ engine/test/inflated-and-joined.test.ts > what the assistant checks and saves: one mark to a sentence > a sentence the person wrote that way stays, when the assistant saves around it
    ✓ engine/test/inflated-and-joined.test.ts > what the assistant checks and saves: one mark to a sentence > on screen the person may still mark two
    ✓ engine/test/my-year.test.ts > the period > year, half, quarter and since, to the given day
    ✓ engine/test/my-year.test.ts > the period > lists the months
    ✓ engine/test/my-year.test.ts > what is asked of Jira and Confluence > writes the five JQL queries and two CQL queries
    ✓ engine/test/my-year.test.ts > what is asked of Jira and Confluence > does not let a quote in a name break out of the query
    ✓ engine/test/my-year.test.ts > reading recorded answers > reads work items
    ✓ engine/test/my-year.test.ts > reading recorded answers > reads change history from the bulk answer
    ✓ engine/test/my-year.test.ts > reading recorded answers > reads a change time that Jira gives as a number of milliseconds, and as text
    ✓ engine/test/my-year.test.ts > reading recorded answers > keeps only my comments, in the period, on work not assigned to me
    ✓ engine/test/my-year.test.ts > reading recorded answers > keeps only my worklogs in the period
    ✓ engine/test/my-year.test.ts > reading recorded answers > reads pages
    ✓ engine/test/my-year.test.ts > reading recorded answers > caps comment and worklog reads at 500 and counts the rest as touched
    ✓ engine/test/my-year.test.ts > the size of an item: days in progress while assigned to the person > counts only the time in progress and assigned to me
    ✓ engine/test/my-year.test.ts > the size of an item: days in progress while assigned to the person > counts a status that is in the list and ignores one that is not
    ✓ engine/test/my-year.test.ts > the size of an item: days in progress while assigned to the person > does not count time that is assigned to someone else
    ✓ engine/test/my-year.test.ts > the size of an item: days in progress while assigned to the person > runs an open item to the end of the last day of the period
    ✓ engine/test/my-year.test.ts > the size of an item: days in progress while assigned to the person > says the size is not known when there is no history
    ✓ engine/test/my-year.test.ts > the ledger > merges the kinds of one item and counts every kind
    ✓ engine/test/my-year.test.ts > the ledger > says what it could not read when the graph gives nothing
    ✓ engine/test/my-year.test.ts > the ledger > puts graph rows in the ledger when the graph answers
    ✓ engine/test/my-year.test.ts > the ledger > leaves out work outside the period
    ✓ engine/test/my-year.test.ts > the ledger > gives the size from the history
    ✓ engine/test/my-year.test.ts > the check on each sentence > splits sentences and finds their marks, with the mark at either end
    ✓ engine/test/my-year.test.ts > the check on each sentence > passes a sentence with its proof
    ✓ engine/test/my-year.test.ts > the check on each sentence > refuses a sentence with no proof mark
    ✓ engine/test/my-year.test.ts > the check on each sentence > refuses a mark that is not in the ledger
    ✓ engine/test/my-year.test.ts > the check on each sentence > refuses a number the ledger does not hold, and allows one it holds
    ✓ engine/test/my-year.test.ts > the check on each sentence > does not read the digits inside a mark as a number
    ✓ engine/test/my-year.test.ts > the check on each sentence > lets a reflection section have no mark, but not name a count
    ✓ engine/test/my-year.test.ts > the check on each sentence > still checks a mark inside a reflection section
    ✓ engine/test/my-year.test.ts > the check on each sentence > an empty section passes (nothing was claimed)
    ✓ engine/test/my-year.test.ts > the template > has ten sections, with some reflection ones
    ✓ engine/test/my-year.test.ts > the template > reads a firm's own questions, one a line, with (reflection) for opinion
    ✓ engine/test/my-year.test.ts > the template > limits the form to 30 questions
    ✓ engine/test/my-year.test.ts > forgotten work > lists the 10 largest, marks each in the draft or missing, and says so in one line
    ✓ engine/test/my-year.test.ts > forgotten work > says so when the draft names all of them
    ✓ engine/test/my-year.test.ts > forgotten work > works with fewer than 10 items
    ✓ engine/test/my-year.test.ts > the sample year, section 13 of the plan > has Sam Rivera with 143 finished items, and the exact headline
    ✓ engine/test/my-year.test.ts > the sample year, section 13 of the plan > has a draft that passes its own check, and a made up key that is refused
    ✓ engine/test/my-year.test.ts > the sample year, section 13 of the plan > is the same every time
    ✓ engine/test/my-year.test.ts > the sample year, section 13 of the plan > marks every row as a sample
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I led
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I built
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I architected
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I owned
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I launched
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I implemented
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I migrated
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > I designed
    ✓ engine/test/ownership-and-points.test.ts > a claim to have led or built something needs work that was yours > helping to build it is not a claim to have built it
    ✓ engine/test/ownership-and-points.test.ts > story points can be said when sizes are points > the points of the marked item pass
    ✓ engine/test/ownership-and-points.test.ts > story points can be said when sizes are points > points are refused when sizes are days
    ✓ engine/test/ownership-and-points.test.ts > the graph counts pull requests, not reviews > "N pull requests" passes, "N reviews" does not
    ✓ engine/test/ownership-and-points.test.ts > a goal set before the period still counts > is kept, dated to the start of the period
    ✓ engine/test/ownership-and-points.test.ts > a new form keeps what was written > a question that stays keeps its id wherever it moves
    ✓ engine/test/ownership-and-points.test.ts > a new form keeps what was written > a new question never takes the id of another, so no text lands under it
    ✓ engine/test/ownership-and-points.test.ts > a new form keeps what was written > two equal questions get two ids
    ✓ engine/test/ownership-and-points.test.ts > the sample draft reads like a person > no two sentences of a section start the same way, and all pass
    ✓ engine/test/privacy.test.ts > a draft is erased after a year without use > keeps 365 days and erases from the 366th
    ✓ engine/test/privacy.test.ts > a draft is erased after a year without use > does not erase a draft whose last use is not known
    ✓ engine/test/privacy.test.ts > the personal data report > erases closed accounts that the app holds, and no other
    ✓ engine/test/privacy.test.ts > the personal data report > a report with nothing to do erases nothing
    ✓ engine/test/privacy.test.ts > the weekly sweep > erases closed accounts and drafts nobody opened for more than a year, with the reason
    ✓ engine/test/privacy.test.ts > the weekly sweep > says closed first when an account is both
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I raised PR #6716 for the supplier onboarding rewrite [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I added KAFKA-18622 as a subtask of this one [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I created OAK-11486 to track that [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I updated the major-changes-in-solr-10.adoc document [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I removed the region property from StandardS3EncryptionService [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I checked the channel from trst_sirot_3344 being blocked [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I applied the change to 4.0 -> trunk [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I tested the upgrade to 3.0.0 [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I tested the upgrade from 2.x [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I merged the deprecation for 4.17 main branch [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I merged your change, and the fix will be in 9.9.1 and 9.10 as well as 10.0 [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I updated the heuristic check (added offsetReversed > 0 condition) [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I also checked that the memory error occurred in the new merged vertex, Map 3 [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > I rebuilt the supplier forms on Python 3.11 [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I cut the cost by 40% [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I increased the disk to 160GB [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I saved the team undefined [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I saved the team USD500000 [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I ran it 4 times before the patch [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: It now takes 3.25s on average [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I cut the cost by 2.5 million [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I cut the cost by 2.5 percent [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I saved Anna 5 hours [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a figure the record cannot show is still refused: I got up to 1000 clean seeds [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a refused figure with nothing to count says how to keep it
    ✓ engine/test/real-shaped-sentences.test.ts > a number that is part of a name is not a count > a count of your own work does not get that offer
    ✓ engine/test/real-shaped-sentences.test.ts > work done on the way is not refused because the title does not name it > I created a q-test for it [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > work done on the way is not refused because the title does not name it > I created a pull request with the fix [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > work done on the way is not refused because the title does not name it > I created a ticket to track the follow up [SAM-101].
    ✓ engine/test/real-shaped-sentences.test.ts > work done on the way is not refused because the title does not name it > a thing nothing shows is still refused
    ✓ engine/test/real-shaped-sentences.test.ts > three answers for a sentence that passes > Backed by your work: it says only what the work holds
    ✓ engine/test/real-shaped-sentences.test.ts > three answers for a sentence that passes > Item checked: details the record cannot hold, and nothing that claims more
    ✓ engine/test/real-shaped-sentences.test.ts > three answers for a sentence that passes > Needs a look: praise, an effect, or a claim to have made it
    ✓ engine/test/real-shaped-sentences.test.ts > three answers for a sentence that passes > Needs a look: words that point at some other work
    ✓ engine/test/real-shaped-sentences.test.ts > a true count alone > is proved: the number and what it counts are both checked
    ✓ engine/test/real-shaped-sentences.test.ts > an item whose title holds a number > can be quoted: the number is the work's own name
    ✓ engine/test/real-shaped-sentences.test.ts > an item whose title holds a number > praise beside that number is still not shown as proved
    ✓ engine/test/real-shaped-sentences.test.ts > an item whose title holds a number > a count of work is still checked, even if the title holds the same number
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > Add a config entry to make IPC.Client checkAsyncCall off by default
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > Remove usage of sun.misc.Signal
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > GroupKey.Builder should not create array for every row
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > Document .NET API for cancel
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > Camel JBang update list is broken java.lang.IndexOutOfBoundsException
    ✓ engine/test/real-shaped-sentences.test.ts > a name with a dot in it is not the end of a sentence > a full stop with no space after it still ends a claim, so one claim cannot borrow the next one's mark
    ✓ engine/test/sentences-and-periods.test.ts > each number is tied to what it counts > allows a number that matches its own noun
    ✓ engine/test/sentences-and-periods.test.ts > each number is tied to what it counts > refuses a number that belongs to another count
    ✓ engine/test/sentences-and-periods.test.ts > each number is tied to what it counts > does not take a number glued to a letter or an ordinal for a count
    ✓ engine/test/sentences-and-periods.test.ts > lines and bullets are sentences > splits on line breaks, bullets and a missing space
    ✓ engine/test/sentences-and-periods.test.ts > lines and bullets are sentences > refuses an unproved line that sits beside a proved one
    ✓ engine/test/sentences-and-periods.test.ts > the edges of the period > counts the whole last day of the period
    ✓ engine/test/sentences-and-periods.test.ts > the edges of the period > does not count time after the period for work that finished later
    ✓ engine/test/sentences-and-periods.test.ts > the edges of the period > does not count time before the period
    ✓ engine/test/sentences-and-periods.test.ts > work updated after the period is not in it > asks updatedBy up to the last day, not one day more
    ✓ engine/test/sentences-and-periods.test.ts > work updated after the period is not in it > leaves out touched work made after the period ended
    ✓ engine/test/sentences-and-periods.test.ts > the graph rows must be in the period, and have a parser > reads the three curated answers
    ✓ engine/test/sentences-and-periods.test.ts > the graph rows must be in the period, and have a parser > reads an empty answer as nothing, so the ledger says it could not read
    ✓ engine/test/sentences-and-periods.test.ts > the graph rows must be in the period, and have a parser > keeps only the rows inside the period, and a goal set before it
    ✓ engine/test/sentences-and-periods.test.ts > only sentences that pass count as named > does not count a sentence with a wrong number
    ✓ engine/test/sentences-and-periods.test.ts > only sentences that pass count as named > does not count a sentence that mixes a good mark and a bad one
    ✓ engine/test/sentences-and-periods.test.ts > only sentences that pass count as named > counts a sentence that passes
    ✓ engine/test/sentences-and-periods.test.ts > only sentences that pass count as named > ignores text under a section that is not in the form
    ✓ engine/test/sentences-and-periods.test.ts > only sentences that pass count as named > a refused sentence leaves the largest item marked missing
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > counts the status changes I made, in the period only
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > gives the named count of each month
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > a comment of mine on work assigned to me is not help
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > drops comments and worklogs outside the period, before and after
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > leaves out given, reported, and improved pages outside the period
    ✓ engine/test/sentences-and-periods.test.ts > rules that were not tested > the comment on a changed answer is still mine (the cap says shared)
    ✓ engine/test/sentences-and-periods.test.ts > the sample counts are the rows of the ledger > has a row for every count of an item kind
    ✓ engine/test/sentences-and-periods.test.ts > ledger integrity > a given item resolved after the period gets a date inside the period
    ✓ engine/test/sentences-and-periods.test.ts > ledger integrity > a reported item is only mine when I am the reporter
    ✓ engine/test/sentences-and-periods.test.ts > ledger integrity > a help item takes the day of my comment
    ✓ engine/test/sentences-and-periods.test.ts > ledger integrity > a comment outside the period does not make help
    ✓ engine/test/sentences-and-periods.test.ts > ledger integrity > somebody else's work that somebody else closed is not mine; what I moved counts on that day
    ✓ engine/test/sentences-and-periods.test.ts > the largest list > leaves out items whose size is not known, and says so when none is known
    ✓ engine/test/sentences-and-periods.test.ts > the largest list > a team mark does not set the month of the recency line
    ✓ engine/test/sentences-and-periods.test.ts > story points > reads the points of a work item from the field the site uses
    ✓ engine/test/sentences-and-periods.test.ts > story points > sizes by points when the person switches
    ✓ engine/test/sentences-and-periods.test.ts > wording, the sample, the shared cap > says "is" for one missing item
    ✓ engine/test/sentences-and-periods.test.ts > wording, the sample, the shared cap > the sample pages have clean, different titles
    ✓ engine/test/sentences-and-periods.test.ts > wording, the sample, the shared cap > plans comments and worklogs against one shared budget
    ✓ engine/test/starter-year-and-recency.test.ts > the starter year > holds no review, goal or team: the app has no permission to read them
    ✓ engine/test/starter-year-and-recency.test.ts > "all from before June" is about finished work > does not change when the draft also names a page from January
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > starts from a line that is proved
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > adds the person's own words and marks them as theirs, in one sentence with the same proof mark
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > keeps the work and the words apart: the proved part is the line the ledger supports, unchanged
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > refuses a base line the ledger does not support
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > refuses a base line with no proof mark
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > refuses empty words, a proof mark inside the words, and a second "(my words)"
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > refuses words that run to a second sentence or past 240 characters
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > a number in the words must be marked as the person's own figure, or it is refused with the check's reason
    ✓ engine/test/stronger-and-grouped.test.ts > say it stronger > never makes a claim of leading look proved: the words stay marked as the person's own
    ✓ engine/test/stronger-and-grouped.test.ts > ledger rows grouped for a draft > largest first, with the five largest in one group and the rest by month
    ✓ engine/test/stronger-and-grouped.test.ts > ledger rows grouped for a draft > gives no group for the other orders
    ✓ engine/test/stronger-and-grouped.test.ts > ledger rows grouped for a draft > a later page keeps the rank of the whole list, so the group of a row does not change
    ✓ engine/test/unsized-and-opinion.test.ts > work with no size is still listed > lists the finished work, oldest first, and says why
    ✓ engine/test/unsized-and-opinion.test.ts > work with no size is still listed > three items with no size, as in a new project
    ✓ engine/test/unsized-and-opinion.test.ts > work with no size is still listed > with sizes, the largest come first as before
    ✓ engine/test/unsized-and-opinion.test.ts > work with no size is still listed > lists the pages the draft does not name
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > passes: In 2027 I want to lead a project.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > passes: I want to ship version 2.1 in Q3.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > passes: By 3 March 2027 I want to know the billing code.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > passes: In FY27 I would like more time for reviews.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > still refuses: I closed 2026 tickets.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > still refuses: I want to grow sign ups by 40%.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > still refuses: I gave 12 reviews.
    ✓ engine/test/unsized-and-opinion.test.ts > an opinion section may name a year, a quarter or a version > still refuses: I saved the firm 50,000 dollars.
    ✓ engine/test/unsized-and-opinion.test.ts > a finish claim needs finished work, however it is worded > a bullet with no "I"
    ✓ engine/test/unsized-and-opinion.test.ts > a finish claim needs finished work, however it is worded > a team or a graph row proves nothing finished
    ✓ engine/test/unsized-and-opinion.test.ts > a finish claim needs finished work, however it is worded > a page proves a page was written, not that other work was finished
    ✓ engine/test/unsized-and-opinion.test.ts > "(my figure)" covers one number > the number before it, and no other
    ✓ engine/test/unsized-and-opinion.test.ts > a size in points is not a number of days > "N days" is refused when sizes are story points
    ✓ engine/test/unsized-and-opinion.test.ts > a long ledger can be read to the end > takes an offset
    ✓ engine/test/unsized-and-opinion.test.ts > a long ledger can be read to the end > takes an order
