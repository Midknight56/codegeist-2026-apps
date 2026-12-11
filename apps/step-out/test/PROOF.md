# What was run, and what it said

10 December 2026 (UTC). The automated tests below were run on this date. The steps inside Forge were run on the date given under "Inside Forge".

21 of 21 steps passed inside Forge, and 490 of 490 automated tests passed (10 December, UTC).

## Inside Forge

Run on 9 December 2026, on the development site, by the app's own self check (a secured test function that is removed from the production copy).

### The self check inside Forge: 21 of 21 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | the look back line | 41 approvals this quarter. 3 were made by a person with a declared interest. |
| pass | Northwind, as the keeper | Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead. |
| pass | declarations are kept apart per person | another account reads 0 |
| pass | the person who must step out sees why | You must step out. You declared a 12% share in Acme on 3 Mar 2026. Hand over: the person who decides is set by the register keeper. |
| pass | someone else sees nothing before the hand over | {"key": "ITS-6338", "counterparty": "Acme Ltd", "counterpartySource": "property", "approvers": ["selftest-a", "selftest-b"], "needed": 1, "line": "", "mustStepOut": false, "viewerIsKeeper": false, "valid": true, "deci... |
| pass | the keeper sees the reason | selftest-a must step out. Declared a 12% share in Acme on 3 Mar 2026. selftest-b decides instead. |
| pass | hand over: the approver is the other one, and the person who left is not shown the list | {"approvers": ["selftest-b"], "line": "Handed over. The person who decides is set by the register keeper."} |
| pass | Jira runs the workflow rule on this work item: it refuses the one who stepped out and allows the other | {"steppedOut": false, "stayed": true} |
| pass | after a person's hand over others see only that an approver stepped out | An approver stepped out. The person who decides is set by the register keeper. |
| pass | must-i-step-out answers for the caller | You declared a 12% share in Acme on 3 Mar 2026. |
| pass | declare-interest refuses a kind that is not one of the six, and saves nothing | Not saved. The kind must be one of: ownership, relative, former-employer, paid-by, outside-business, other. Nothing was saved. |
| pass | propose-same-name refuses a person who is not the keeper | Not saved. Only the keeper may propose that two names are one firm. Nothing was saved. |
| pass | who-can-approve gives a person who is not affected only the one allowed line | An approver stepped out. The person who decides is set by the register keeper. |
| pass | the note names no reason | comment checked |
| pass | the account is in the report while data is stored, and gone after the erase | {"before": 4, "after": 3} |
| pass | hand over by itself, with no click: the approver with the interest is taken off, kept out, noted and logged | {"approvers": ["selftest-b"], "logged": ["automatic"]} |
| pass | one press puts the rule on the new project’s own workflow | Done. In Step Out self test, a person who stepped out can no longer move a work item into Done. |
| pass | Jira refuses the move into Done to the one who stepped out | {"status": 400, "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"} |
| pass | and lets the same move through when it was somebody else who stepped out | {"status": 204} |
| pass | the temporary project is removed | STOCHK |
| pass | the temporary work item is removed | ITS-6338 |

## Automated tests

    Test Files  44 passed (44)
    Tests  490 passed (490)

362 tests are this app’s own (test/, beside this file) and 128 are its checking engine’s (engine/test/). From the repository root:

    npx vitest run apps/step-out packages/engines/step-out --testTimeout=60000 --reporter=verbose

Every test, by file and name:

    ✓ test/agent-actions.test.ts > the work item key and clean answers > takes the key from the context Forge passes beside the inputs
    ✓ test/agent-actions.test.ts > the work item key and clean answers > a work item that cannot be read gives a sentence, not a crash
    ✓ test/agent-actions.test.ts > the work item key and clean answers > a read never says "Not saved"
    ✓ test/agent-actions.test.ts > declare-interest > returns the saved fields and a source
    ✓ test/agent-actions.test.ts > declare-interest > does not turn blanks or true and false into a share
    ✓ test/agent-actions.test.ts > declare-interest > the screen refuses the same
    ✓ test/agent-actions.test.ts > the keeper can work without the agent > finds people by name, for the keeper only, and leaves apps out
    ✓ test/agent-actions.test.ts > the deputy list shows names, never account ids > the register answers with a name for everyone on the deputy and keeper lists
    ✓ test/agent-note.test.ts > what the agent is told when the teams cannot be read > says it is only about who can stand in, and the answer stands
    ✓ test/agent-note.test.ts > what the agent is told when the teams cannot be read > and the agent is told the same in its own instructions
    ✓ test/arrivals-and-blocking.test.ts > a request that arrives with its vendor and approvers is looked at > on the day it is made, not only when it changes
    ✓ test/arrivals-and-blocking.test.ts > a request that arrives with its vendor and approvers is looked at > but nothing is queued while nobody has declared anything
    ✓ test/arrivals-and-blocking.test.ts > "block before the click" blocks the approval itself > hands over by itself: off the Approvers field, the deputy on, kept out, said and logged
    ✓ test/arrivals-and-blocking.test.ts > "block before the click" blocks the approval itself > with nobody to take it, keeps the person out and moves nothing
    ✓ test/arrivals-and-blocking.test.ts > "block before the click" blocks the approval itself > off, it moves nothing
    ✓ test/arrivals-and-blocking.test.ts > "block before the click" blocks the approval itself > the setting says what it now does
    ✓ test/arrivals-and-blocking.test.ts > a new declaration is checked against work already open > queued the same for every declaration, whatever it matches
    ✓ test/arrivals-and-blocking.test.ts > a new declaration is checked against work already open > looks at the open work that names the person
    ✓ test/arrivals-and-blocking.test.ts > a person who hands over sees the same thing whether someone could take it or not > field for field
    ✓ test/arrivals-and-blocking.test.ts > the sample screens keep the promise of the live ones > a bystander sees nothing about a request nobody has handed over
    ✓ test/arrivals-and-blocking.test.ts > an empty team list is an answer, not a failure > says nothing could not be read
    ✓ test/arrivals-and-blocking.test.ts > when the app acts by itself it does not ask for teams > Atlassian gives an app on its own no way to read them, so nothing is asked or logged
    ✓ test/arrivals-and-blocking.test.ts > ending a declaration takes a real day, not before it began > refuses a day that does not exist
    ✓ test/arrivals-and-blocking.test.ts > ending a declaration takes a real day, not before it began > refuses an end before the start
    ✓ test/arrivals-and-blocking.test.ts > ending a declaration takes a real day, not before it began > takes the same day twice without complaint
    ✓ test/arrivals-and-blocking.test.ts > the keeper can order deputies, search the register and read every table > a new deputy goes last, and each can move
    ✓ test/arrivals-and-blocking.test.ts > the keeper can order deputies, search the register and read every table > the register has a search and a filter
    ✓ test/arrivals-and-blocking.test.ts > the keeper can order deputies, search the register and read every table > every table has headings
    ✓ test/arrivals-and-blocking.test.ts > the keeper can order deputies, search the register and read every table > the look back says first when no field holds the vendor
    ✓ test/arrivals-and-blocking.test.ts > the first screen offers the same ways in, in either view > three, in plain words
    ✓ test/arrivals-and-blocking.test.ts > the guide describes the colours as they are > step 11
    ✓ test/conflict-validator.test.ts > the function validator > refuses an approver whose own declaration matches the vendor, with the same words as the other rule
    ✓ test/conflict-validator.test.ts > the function validator > lets a clean approver through
    ✓ test/conflict-validator.test.ts > the function validator > lets someone who is not an approver through, even with a declaration
    ✓ test/conflict-validator.test.ts > the function validator > writes nothing and leaves the approver list as it was
    ✓ test/conflict-validator.test.ts > the function validator > a declaration under the share that counts, or one that has ended, does not block
    ✓ test/conflict-validator.test.ts > the function validator > a noted declaration (the keeper said it does not block) does not block
    ✓ test/conflict-validator.test.ts > the function validator > a close name is only a question, so it does not block
    ✓ test/conflict-validator.test.ts > the function validator > reads only the acting person's own declarations, never another person's
    ✓ test/conflict-validator.test.ts > the function validator > a work item with no vendor, and bad input, let the change through
    ✓ test/conflict-validator.test.ts > the function validator > when the lookup fails it lets the change through and says so in the log, never a stack
    ✓ test/conflict-validator.test.ts > the module is in the manifest and the bundle > is a second workflow validator that is a function, beside the expression one
    ✓ test/conflict-validator.test.ts > the module is in the manifest and the bundle > is exported from the entry point
    ✓ test/conflict-validator.test.ts > the live answer is written down > Jira said 400 with the refusal, wrote nothing to the exclusion, and said 204 for a firm nobody declared
    ✓ test/conflict-validator.test.ts > the live answer is written down > the write-up and the test run say so
    ✓ test/conflict-validator.test.ts > the one press, live > went from not enforced, to enforced, to a 400 and a 204, and back
    ✓ test/conflict-validator.test.ts > the one press, live > the test run script writes it into TEST-RUN.md
    ✓ test/emptysite.test.ts > Create a starter project > uses Jira's own business template, the key STO, the mark, and puts the person as the lead
    ✓ test/emptysite.test.ts > Create a starter project > makes one open work item and gives back its key, and moves nothing to Done
    ✓ test/emptysite.test.ts > Create a starter project > is for a site admin only, checked on the server
    ✓ test/emptysite.test.ts > Create a starter project > takes the next free key, and records the project in the ledger
    ✓ test/emptysite.test.ts > Remove the starter removes the starter project, and only it > deletes the ledger project while its mark is there
    ✓ test/emptysite.test.ts > Remove the starter removes the starter project, and only it > leaves a project alone when its mark is gone
    ✓ test/emptysite.test.ts > Remove the starter removes the starter project, and only it > does nothing with no ledger entry, and for a person who is not an admin
    ✓ test/emptysite.test.ts > Remove the starter never takes a work item a person added > removes only the work items the loader made, keeps the project and says so
    ✓ test/emptysite.test.ts > Remove the starter never takes a work item a person added > removes the project later, when the person has taken their own work items out
    ✓ test/emptysite.test.ts > Remove the starter never takes a work item a person added > says it when Jira refuses to delete a work item the loader made, and keeps it on the list
    ✓ test/emptysite.test.ts > Remove the starter never takes a work item a person added > keeps everything when the work items cannot be read
    ✓ test/emptysite.test.ts > Remove the starter never takes a work item a person added > keeps a project that has work items when the sample kept no list of its own (made by the version before)
    ✓ test/emptysite.test.ts > the hint on the screen > names the project the app really makes, and says what Remove keeps
    ✓ test/emptysite.test.ts > the first screen > shows what Remove answered
    ✓ test/emptysite.test.ts > the person who asked can look after the starter project > gives the clicking account the project admin role, as the app, never an account from the input
    ✓ test/emptysite.test.ts > the person who asked can look after the starter project > still makes the sample when Jira refuses the role
    ✓ test/emptysite.test.ts > the project name > holds no word that says the data is made up
    ✓ test/emptysite.test.ts > the project name > is the next one when a project already has that name
    ✓ test/emptysite.test.ts > no consent screen on the way to the starter project > every call that makes it runs as the app, and the admin check names the caller from the request context
    ✓ test/emptysite.test.ts > no consent screen on the way to the starter project > removing it runs as the app too, after the same admin check
    ✓ test/emptysite.test.ts > the manifest holds the scopes this needs > has write:jira-work and manage:jira-configuration
    ✓ test/enforcement.test.ts > the two rules > have their own names, from the app and the environment
    ✓ test/enforcement.test.ts > the two rules > both go on the step into Done, with the rule key Jira reads back for each
    ✓ test/enforcement.test.ts > the two rules > a project that has only the first one gets the second, and nothing is added twice
    ✓ test/enforcement.test.ts > the two rules > both come off again, leaving what was there
    ✓ test/enforcement.test.ts > is this project enforced > yes when every step into Done holds the function validator
    ✓ test/enforcement.test.ts > is this project enforced > no when a step into Done lacks it, even if the other rule is there
    ✓ test/enforcement.test.ts > is this project enforced > no when one of two steps into Done lacks it
    ✓ test/enforcement.test.ts > is this project enforced > no when the workflow has no step into Done to hold it
    ✓ test/enforcement.test.ts > the app says so > the one press uses both names
    ✓ test/enforcement.test.ts > the app says so > a resolver answers whether a project is enforced, to the keeper or a site admin, as the app
    ✓ test/enforcement.test.ts > the app says so > the work item panel shows the keeper a red "not enforced" line until the rule is there
    ✓ test/enforcement.test.ts > the app says so > the setup step shows the status of the project picked
    ✓ test/enforcement.test.ts > the empty state has a next action > says what to do when no approver has a declared interest
    ✓ test/fail-closed.test.ts > when the check cannot read > lets the change through by default, as before
    ✓ test/fail-closed.test.ts > when the check cannot read > holds the change when the keeper chose to, with a plain message, and still tells the keeper
    ✓ test/fail-closed.test.ts > when the check cannot read > a check that reads is not held, whatever the setting
    ✓ test/fail-closed.test.ts > when the check cannot read > a bad request is let through even with the setting on, because there is nothing to check
    ✓ test/fail-closed.test.ts > the setting > is saved by the resolver and shown on the settings screen
    ✓ test/fair-use.test.ts > the cap > is 500 GB seconds a month for each site, with the money sum written beside it
    ✓ test/fair-use.test.ts > the cap > knows every function in the manifest
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > refuses a screen call with the one message
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > still opens the page with the message, and still lets a person delete what they declared
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > answers every Rovo action with the one message
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > never blocks a person: the rule lets the change through and says so once in the log
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > does no automatic check
    ✓ test/fair-use.test.ts > past the cap nothing calls Jira > still makes the weekly personal data report, which is a duty
    ✓ test/fair-use.test.ts > automatic checks stop first, so people keep working > stops them at 400 and leaves screens and the rule working
    ✓ test/fair-use.test.ts > every call under the cap is counted > counts a screen call, a failed screen call, each action, the rule, both automatic parts and the weekly report
    ✓ test/fair-use.test.ts > an event that cannot matter never starts the app > keeps one trigger that passes every new item, and a change only to the approvers or a custom field
    ✓ test/fair-use.test.ts > the screen past the cap > shows the message from the server and a two press erase, and nothing else to press
    ✓ test/graph-call.test.ts > the call to the graph > passes the query's own name as the operation name
    ✓ test/graph-is-off.test.ts > the Graph is off > sends no query and says nothing about teams
    ✓ test/graph-is-off.test.ts > the Graph is off > the manifest asks for no Graph permission
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > every query the app sends has a midknight_ name
    ✓ test/graph-names.test.ts > every GraphQL operation is named for the gateway > and so has every query written anywhere in the server code
    ✓ test/graph-names.test.ts > the "Could not read" line is plain words > is not there when the teams were read, and never prints what the gateway said when they were not
    ✓ test/hand-over-order.test.ts > a person's own hand over follows the same order as the keeper's view > takes a team mate with no interest before the keeper
    ✓ test/hand-over-order.test.ts > a person's own hand over follows the same order as the keeper's view > never gives it to a keeper who must also step out, or when the rules keep the keeper out
    ✓ test/hand-over-order.test.ts > who stepped out cannot decide > is written on the work item, and a workflow rule reads it
    ✓ test/hand-over-order.test.ts > who stepped out cannot decide > is written to the field the keeper picked, for Jira's own "exclude approvers"
    ✓ test/hand-over-order.test.ts > adding yourself on a work item that has Jira's own approvers field > writes the field, not a property nobody reads
    ✓ test/hand-over-order.test.ts > the look back > reads every page of requests changed this quarter, not the first hundred created in it
    ✓ test/hand-over-order.test.ts > the yearly round and the register > counts who answered "nothing new", who declared, and who has not answered
    ✓ test/hand-over-order.test.ts > the yearly round and the register > remembers that two names are one firm for declarations made later
    ✓ test/hand-over-order.test.ts > what the person who must step out sees > is not drawn as a dead end while they can hand over
    ✓ test/hand-over-order.test.ts > the screens > draw the person leaving, not an empty doorway
    ✓ test/hand-over-order.test.ts > the screens > keep a long line beside the door
    ✓ test/hand-over-order.test.ts > the screens > say when the teams could not be read
    ✓ test/hand-over-order.test.ts > the screens > hold no dead button and no field id to type, and let a keeper name another keeper
    ✓ test/hand-over-order.test.ts > the screens > show the sample as a bystander sees it, never beside the person who stepped out
    ✓ test/hand-over-order.test.ts > the screens > offer the fields to pick from, to the keeper only
    ✓ test/hand-over-order.test.ts > the agent > can be asked whether a route is valid
    ✓ test/heldout-numbers.test.ts > the held-out check of the near names > the write-up and the results file give the same count
    ✓ test/heldout-numbers.test.ts > the held-out check of the near names > gives 14 of 22 as the score from before the two rules, and says they were added after reading its misses
    ✓ test/heldout-numbers.test.ts > the held-out check of the near names > every payment file has an address, a size and a SHA-256
    ✓ test/heldout-numbers.test.ts > the held-out check of the near names > the results file keeps no name of a person
    ✓ test/heldout-numbers.test.ts > the second read, after two rules were added > says that 16 of 22 is no longer held out, and that a third body is still owed
    ✓ test/log-and-names.test.ts > the audit file puts a yearly answer under the person, not under "stepped out" > has a column of its own
    ✓ test/log-and-names.test.ts > names are read together, and big groups are not cut in silence > the register asks for names in one read, not one for each person
    ✓ test/log-and-names.test.ts > names are read together, and big groups are not cut in silence > a group of 450 is added whole
    ✓ test/log-and-names.test.ts > names are read together, and big groups are not cut in silence > past 1000 the keeper is told
    ✓ test/log-and-names.test.ts > names are read together, and big groups are not cut in silence > the agent names all 130 who have not answered, not the first 100
    ✓ test/log-and-names.test.ts > the yearly button follows a new declaration > addDeclaration gives the round back
    ✓ test/log-and-names.test.ts > a person can change their own declaration > saves the new words and drops the keeper's "does not block" note
    ✓ test/log-and-names.test.ts > a person can change their own declaration > never another person's
    ✓ test/log-and-names.test.ts > what is saved is shown > the note, on both lists
    ✓ test/log-and-names.test.ts > what is saved is shown > the keeper's reason in plain sight, not only on hover
    ✓ test/log-and-names.test.ts > what is saved is shown > the day has a visible label, which says what it means for a former employer
    ✓ test/log-and-names.test.ts > a look back with no service project says why > on the server and on screen
    ✓ test/log-and-names.test.ts > an empty Approvers field is still Jira's field > a change in the panel is written to it
    ✓ test/log-and-names.test.ts > an empty Approvers field is still Jira's field > where Jira will not take it, the app still keeps the list
    ✓ test/log-and-names.test.ts > an empty Approvers field is still Jira's field > but a field that already holds people may not be refused quietly
    ✓ test/log-and-names.test.ts > after their own hand over, the person is not told who came in > on the panel
    ✓ test/log-and-names.test.ts > after their own hand over, the person is not told who came in > nor by the agent
    ✓ test/log-and-names.test.ts > after their own hand over, the person is not told who came in > the one who now decides still sees it
    ✓ test/log-and-names.test.ts > the keeper can say two names are one firm without the assistant > and the match follows
    ✓ test/log-and-names.test.ts > the keeper can say two names are one firm without the assistant > nobody else can
    ✓ test/log-and-names.test.ts > searches wait for the typing to stop > on the panel and in the settings
    ✓ test/log-and-names.test.ts > the door > is shut when nobody steps out
    ✓ test/log-and-names.test.ts > the door > shows both when two step out
    ✓ test/log-and-names.test.ts > Step Out has its own icon > not the starter one
    ✓ test/log-and-names.test.ts > no word claims what Jira cannot do > no "exclude approvers" setting that follows our field
    ✓ test/log-and-names.test.ts > no word claims what Jira cannot do > the write up says what an outside agent can really ask
    ✓ test/log-and-names.test.ts > the guide does not ask a keeper to be refused as if they were not one > step 10
    ✓ test/near-names-and-reminders.test.ts > a name that is nearly one the person declared is put to that person > asks the approver about their own declaration, and decides nothing
    ✓ test/near-names-and-reminders.test.ts > a name that is nearly one the person declared is put to that person > asks nobody else
    ✓ test/near-names-and-reminders.test.ts > a name that is nearly one the person declared is put to that person > when they say it is the same firm, they must step out
    ✓ test/near-names-and-reminders.test.ts > a name that is nearly one the person declared is put to that person > a person can only do this for a name that is near, and only on their own list
    ✓ test/near-names-and-reminders.test.ts > approvers typed into the panel are found again after a declaration > the work item is remembered, and a new declaration warns
    ✓ test/near-names-and-reminders.test.ts > approvers typed into the panel are found again after a declaration > finished work is left alone
    ✓ test/near-names-and-reminders.test.ts > approvers typed into the panel are found again after a declaration > the remembered list is reported to Atlassian and erased with the account
    ✓ test/near-names-and-reminders.test.ts > more than 20 open work items are all looked at > carries on in the next queued step
    ✓ test/near-names-and-reminders.test.ts > the yearly round reminds the person where they work > someone the keeper asks, who has not answered, reads it on the work item
    ✓ test/near-names-and-reminders.test.ts > the yearly round reminds the person where they work > not after they answered, and not someone who is not asked
    ✓ test/near-names-and-reminders.test.ts > the screens > the keeper has one setup list
    ✓ test/near-names-and-reminders.test.ts > the screens > after their own hand over a person is told what happens next, with no name and no reason
    ✓ test/near-names.test.ts > names that are nearly the same > Harbor Catering looks like Harbour Catering
    ✓ test/near-names.test.ts > names that are nearly the same > Northwind Traders looks like Northwind
    ✓ test/near-names.test.ts > names that are nearly the same > Acme Logistics Ltd looks like ACME
    ✓ test/near-names.test.ts > names that are nearly the same > Harbour Catering does not look like Harbour Catering Ltd
    ✓ test/near-names.test.ts > names that are nearly the same > Acme does not look like Apex
    ✓ test/near-names.test.ts > names that are nearly the same > City Bank does not look like City Cleaning
    ✓ test/near-names.test.ts > names that are nearly the same > AB Group does not look like AC Group
    ✓ test/near-names.test.ts > the keeper is asked, and nothing is decided > sees the near name an approver declared
    ✓ test/near-names.test.ts > the keeper is asked, and nothing is decided > is not asked once the two are one firm: then it matches
    ✓ test/near-names.test.ts > the keeper is asked, and nothing is decided > nobody else is told, not even the person
    ✓ test/near-names.test.ts > the keeper is asked, and nothing is decided > one button says they are one firm
    ✓ test/no-way-back-in.test.ts > who stepped out cannot put themselves back > "Add me" is refused
    ✓ test/no-way-back-in.test.ts > only fields that hold several people are offered > a single person field is left out
    ✓ test/no-way-back-in.test.ts > a vendor that comes from a field is changed in that field > the panel does not pretend to change it
    ✓ test/no-way-back-in.test.ts > a vendor that comes from a field is changed in that field > a change of the field in Jira lets the people kept out back in
    ✓ test/no-way-back-in.test.ts > the panel always says something > the screen fills an empty line with words that tell nothing about anyone
    ✓ test/no-way-back-in.test.ts > the optional hard block > is off unless the keeper turns it on
    ✓ test/no-way-back-in.test.ts > the optional hard block > keeps a conflicted approver from deciding before anyone clicks
    ✓ test/no-way-back-in.test.ts > the log of hand overs > is for the keeper, with who left, who came and how
    ✓ test/no-way-back-in.test.ts > the log of hand overs > a closed account leaves no id in it
    ✓ test/no-way-back-in.test.ts > the log of hand overs > is a tab of its own
    ✓ test/no-way-back-in.test.ts > the screens > offer others "Add me", not "Change vendor or approvers"
    ✓ test/no-way-back-in.test.ts > the screens > hide product names in a warning, and open the assistant
    ✓ test/no-way-back-in.test.ts > the screens > read the settings again after the sample is removed, and confirm each change of your own
    ✓ test/no-way-back-in.test.ts > the screens > work on an entry from its own row
    ✓ test/nobody-can-probe.test.ts > a viewer who is neither keeper nor approver > gets the same answer and the same work whether the approver has a declaration, when the rule needs more people than are named
    ✓ test/nobody-can-probe.test.ts > a viewer who is neither keeper nor approver > the same when the number needed is met
    ✓ test/nobody-can-probe.test.ts > a viewer who is neither keeper nor approver > reads no declaration at all and asks the graph nothing
    ✓ test/nobody-can-probe.test.ts > an approver who is not the keeper > with no interest of their own reads only their own list, and learns nothing about a co-approver
    ✓ test/nobody-can-probe.test.ts > an approver who is not the keeper > who must step out learns their own reason, and still nothing about a co-approver
    ✓ test/nobody-can-probe.test.ts > an approver who is not the keeper > hands over with the same result whether the co-approver has a declaration
    ✓ test/nobody-can-probe.test.ts > the one allowed line after a hand over > shows it to others, with no reason, firm or share, and reads no declaration
    ✓ test/nobody-can-probe.test.ts > the one allowed line after a hand over > does not become a probe: change the vendor and the line is gone, whatever the new approver declared
    ✓ test/nobody-can-probe.test.ts > the one allowed line after a hand over > is gone when the approvers change too
    ✓ test/nobody-can-probe.test.ts > a person who is not the keeper cannot rearrange the work item > adding themselves keeps the people already named
    ✓ test/nobody-can-probe.test.ts > a person who is not the keeper cannot rearrange the work item > may name the vendor only while there is none, and may not change how many are needed
    ✓ test/one-click-rule.test.ts > the rule on a workflow > goes on the steps into Done, beside what was there
    ✓ test/one-click-rule.test.ts > the rule on a workflow > comes off again, leaving what was there
    ✓ test/one-click-rule.test.ts > the rule on a workflow > changes nothing when there is nothing to change
    ✓ test/one-click-rule.test.ts > one press > adds the rule once for a workflow two work types share, and says what it did
    ✓ test/one-click-rule.test.ts > one press > is for a site admin only
    ✓ test/one-click-rule.test.ts > one press > leaves a workflow other projects use, and says to add it by hand
    ✓ test/one-click-rule.test.ts > one press > says so for a team managed project, which keeps its workflow to itself
    ✓ test/one-click-rule.test.ts > one press > takes no project key that is not a key
    ✓ test/one-click-rule.test.ts > where it is offered > in the setup steps, three of them, numbered
    ✓ test/one-click-rule.test.ts > where it is offered > the project the app makes has the rule from the start
    ✓ test/one-click-rule.test.ts > where it is offered > a list of projects is given to a site admin only
    ✓ test/one-name.test.ts > one name for the starter > no label of the live screens says sample or practice
    ✓ test/one-name.test.ts > one name for the starter > no label of the Presentation view says sample or practice
    ✓ test/one-name.test.ts > one name for the starter > the first-screen titles and buttons are the same words in both views
    ✓ test/one-name.test.ts > the first screen has one main button > "Create a starter project" is the main one for an admin with none yet; "Load the starter firm" takes over otherwise
    ✓ test/permissions.test.ts > permissions > finds the calls
    ✓ test/permissions.test.ts > permissions > every call is in the list, so a new one is looked up before it ships
    ✓ test/permissions.test.ts > permissions > every call is covered by a permission the app asks for
    ✓ test/personal-data.test.ts > every stored account is reported, however it was stored > a keeper, a deputy and the person they stand for, a proposal author and a note author
    ✓ test/personal-data.test.ts > every stored account is reported, however it was stored > two people at the same moment are both kept
    ✓ test/personal-data.test.ts > closing an account removes every mention > declarations, rounds, keeper and deputy lists, proposals and notes on other people's entries
    ✓ test/personal-data.test.ts > "delete my declarations" leaves no report entry when nothing else is stored > removes the person from the report, and keeps a keeper in it
    ✓ test/presentation.test.ts > the copy with Presentation view on > holds no outside name and no sample word
    ✓ test/presentation.test.ts > the copy with Presentation view on > has no banner that calls the data made up (the ways in stay, in plain words)
    ✓ test/presentation.test.ts > the copy with Presentation view on > is off by default: the plain copy still names things, so the test is not empty
    ✓ test/presentation.test.ts > the copy with Presentation view on > keeps the same keys with the setting on and off, so nothing else changes
    ✓ test/presentation.test.ts > the copy with Presentation view on > scrub swaps every outside name that can come from the server, and leaves the words alone when the setting is off
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > lists the screen files it reads
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Door.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > main.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Page.tsx
    ✓ test/presentation.test.ts > no screen file shows an outside name or a sample word outside the copy file > Panel.tsx
    ✓ test/presentation.test.ts > the words the server sends to a screen > hold no outside name in an error or a refusal
    ✓ test/presentation.test.ts > the panel on a work item reads at a glance > sets the one line at 22 px and the small text at 14 px
    ✓ test/race-and-handover.test.ts > two writes at the same moment lose nothing > two first declarations both stay in the register
    ✓ test/race-and-handover.test.ts > two writes at the same moment lose nothing > two deputies set at once both stay
    ✓ test/race-and-handover.test.ts > two writes at the same moment lose nothing > reads what was stored before, and a change wins over it
    ✓ test/race-and-handover.test.ts > a person hands over: the same words whether their deputy is free or not > says the same in both cases, and the item goes to the keeper when the deputy must also step out
    ✓ test/race-and-handover.test.ts > a person hands over: the same words whether their deputy is free or not > before the hand over the panel gives the own reason and names no one
    ✓ test/race-and-handover.test.ts > a person hands over: the same words whether their deputy is free or not > with no keeper set, nobody can hand over, whatever the deputy declared
    ✓ test/recheck.test.ts > Step Out texts agree with the screens and the pictures > says what a colleague reads when there is no valid route
    ✓ test/recheck.test.ts > Step Out texts agree with the screens and the pictures > names in the film script the gallery picture of each shot
    ✓ test/recheck.test.ts > Step Out texts agree with the screens and the pictures > does not name a picture with other numbers for the yearly round shot
    ✓ test/recheck.test.ts > Step Out texts agree with the screens and the pictures > counts the gallery pictures it has
    ✓ test/recheck.test.ts > Step Out texts agree with the screens and the pictures > does not call a picture deputies when it shows none
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > on the panel, for the person who made it
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > and from the agent
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > the maker becomes the keeper only when there is none
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > hand over works on it
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > the two made up people are never asked in the round, nor reported as accounts
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > the maker is an approver with a made up 12% interest, and "Remove the starter" takes only that declaration away
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > with nothing else declared, removing the sample leaves no declaration of the maker
    ✓ test/sample-case.test.ts > a new starter project shows a real step out at once > "Remove the starter" takes them out again, with their log lines
    ✓ test/sample-look-back-label.test.ts > the sample look back says whose numbers they are > has a line beside the count that says the firm is made up and the count is not a measured rate
    ✓ test/sample-look-back-label.test.ts > the sample look back says whose numbers they are > is gone in the Presentation view, which has no sample words
    ✓ test/sample-look-back-label.test.ts > the sample look back says whose numbers they are > the screen is given the Presentation view setting
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > scrub swaps every outside name in any case, and the words about made up data
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > every error and note banner is scrubbed
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the work item panel knows the view and gets plain words from the server
    ✓ test/screen-words.test.ts > Presentation view reaches everything a person reads > the agent prompt, the skills and the mock bridge use plain words
    ✓ test/screen-words.test.ts > no claim the app cannot back > does not promise that nobody approves, or that nothing ever reaches a model
    ✓ test/screen-words.test.ts > short sentences in the skills > none is longer than 30 words
    ✓ test/screen-words.test.ts > the sample screens can be filmed in Presentation view > a keeper can turn the view on from the sample screens, and the switch is gone once it is on
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > a person who is not the keeper cannot name another person as an approver
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > a person may add only themselves
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > the keeper may name approvers
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > a viewer sees the same panel whether or not an approver has a declaration
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > a viewer is not told that a route is short because of a conflict
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > a noted entry is not shown to someone else, and is shown to the keeper
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > the keeper and the person themselves see the line
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > after the hand over the conflicted person is no longer an approver, and the note on the work item names no reason
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > someone else cannot hand over
    ✓ test/security.test.ts > rule 4: nobody learns another person's entry, not even by a yes or no > declarations are saved and read under the caller only
    ✓ test/security.test.ts > rule 3: keeper calls check the caller on the server > refuses a person who is not a keeper on the register, the notes and the settings
    ✓ test/security.test.ts > rule 3: keeper calls check the caller on the server > lets the keeper read the register
    ✓ test/security.test.ts > the weekly report: closed accounts are erased everywhere > erases declarations, round answers and every mention in the keeper and deputy lists
    ✓ test/security.test.ts > the weekly report: closed accounts are erased everywhere > sends at most 90 accounts in one report, and does nothing with no accounts
    ✓ test/security.test.ts > the weekly report: closed accounts are erased everywhere > saving a declaration records the account, so the report lists it
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the committed manifest has no web trigger and no self test
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the self test never touches the live keeper list, reads its key from a header, and shows no stack
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > the gate needs the secret in a header
    ✓ test/security.test.ts > rules 1 and 2: the self test and the way a call runs > a call chain is the person unless it runs inside withApp, even when two run together
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > every action refuses when no person is signed in
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > must-i-step-out answers from the caller's own declarations only
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > declare-interest saves under the caller whatever the inputs name, and refuses a bad kind, share and date
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > propose-same-name refuses anyone but the keeper, and saves a proposal for the keeper
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > accepting a proposal needs the keeper, and adds the other name to the matching declarations
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > who-can-approve gives a person who is not affected nothing about declarations
    ✓ test/security.test.ts > the Rovo actions: the caller only, the keeper only, refusals save nothing > presentation view is the keeper's switch
    ✓ test/supplier-list-check.test.ts > check a supplier list > refuses a person who is not the keeper, on the server
    ✓ test/supplier-list-check.test.ts > check a supplier list > tells the keeper how many suppliers were read, and which declared firms are on the list
    ✓ test/supplier-list-check.test.ts > check a supplier list > never returns an account id or the name of a person
    ✓ test/supplier-list-check.test.ts > check a supplier list > writes nothing
    ✓ test/supplier-list-check.test.ts > check a supplier list > says plainly when the list is empty or too long
    ✓ test/supplier-list-check.test.ts > the Register screen has the check for the keeper > calls it from the keeper register screen only
    ✓ test/supplier-list-check.test.ts > one row for each firm, however many people declared it > two people, one firm: one row, one firm in the line
    ✓ test/undo-hand-over.test.ts > the keeper can undo a hand over > puts the approvers back, lets everyone back in, says so on the work item and logs it
    ✓ test/undo-hand-over.test.ts > the keeper can undo a hand over > also undoes a hand over the person made, for the keeper
    ✓ test/undo-hand-over.test.ts > the keeper can undo a hand over > is for the keeper only, and only when there is a hand over
    ✓ test/undo-hand-over.test.ts > the keeper can undo a hand over > is a resolver, and the screen shows the keeper the button
    ✓ test/undo-hand-over.test.ts > a hand over asks first and says what it did > the first press only opens the list of what will happen; the second makes it
    ✓ test/undo-hand-over.test.ts > a hand over asks first and says what it did > lists the note on the work item, who is told, and who can undo
    ✓ test/undo-hand-over.test.ts > a hand over asks first and says what it did > after it, shows what changed and who was told
    ✓ test/undo-hand-over.test.ts > a hand over asks first and says what it did > does not tell the person who handed over who came in
    ✓ test/undo-hand-over.test.ts > the hand over names everyone it takes off > the keeper, conflicted too, is named first: "You" and then the other
    ✓ test/undo-hand-over.test.ts > the hand over names everyone it takes off > a person who is not the keeper takes off only themselves, and hears only that
    ✓ test/undo-hand-over.test.ts > the hand over names everyone it takes off > the confirm and Done lines are written from that list
    ✓ test/validator-could-not-read.test.ts > a check that could not read > lets the change through and remembers that it could not read
    ✓ test/validator-could-not-read.test.ts > a check that could not read > the keeper sees a red line on the work item, and nobody else does
    ✓ test/validator-could-not-read.test.ts > a check that could not read > a later check that reads clears it
    ✓ test/validator-could-not-read.test.ts > a check that could not read > a check that reads fine never leaves a mark
    ✓ test/validator-could-not-read.test.ts > the screen > shows the keeper the line in red
    ✓ test/warnings-and-door.test.ts > the door is told who leaves and who comes, whatever the names > two word names
    ✓ test/warnings-and-door.test.ts > the door is told who leaves and who comes, whatever the names > after the keeper hands over, a bystander sees who came in
    ✓ test/warnings-and-door.test.ts > the door is told who leaves and who comes, whatever the names > after a person hands over, nobody is named
    ✓ test/warnings-and-door.test.ts > a hand over with nobody to take it > never leaves the work item with no approvers; the person is kept out and not asked again
    ✓ test/warnings-and-door.test.ts > a hand over with nobody to take it > tells the keeper privately, the same way whether somebody was found or not
    ✓ test/warnings-and-door.test.ts > a hand over with nobody to take it > says so when Jira refuses the note or the field
    ✓ test/warnings-and-door.test.ts > an approver is warned before they decide > by a private message to them only, with no reason and no vendor in it
    ✓ test/warnings-and-door.test.ts > an approver is warned before they decide > when the approvers or the vendor field change in Jira, and not on other changes
    ✓ test/warnings-and-door.test.ts > an approver is warned before they decide > when the panel changes them, queued so the person at the screen learns nothing from the wait
    ✓ test/warnings-and-door.test.ts > an approver is warned before they decide > is wired in the manifest
    ✓ test/warnings-and-door.test.ts > the approvers field can be picked, for sites in another language > reads and writes the picked field
    ✓ test/warnings-and-door.test.ts > the approvers field can be picked, for sites in another language > and the settings keep it
    ✓ test/warnings-and-door.test.ts > the keeper names approvers from the panel > gets their ids, and nobody else does
    ✓ test/warnings-and-door.test.ts > the yearly round has a list of people to ask > one person or a whole group, so the silent ones show
    ✓ test/warnings-and-door.test.ts > the yearly round has a list of people to ask > is for the keeper only, and is erased with the account
    ✓ test/warnings-and-door.test.ts > the yearly round has a list of people to ask > the agent can tell the keeper who has not answered, and nobody else
    ✓ test/warnings-and-door.test.ts > what the keeper adds, the keeper can take away > a keeper, but not the last one
    ✓ test/warnings-and-door.test.ts > what the keeper adds, the keeper can take away > an accepted pair of names, and one other name on one entry
    ✓ test/warnings-and-door.test.ts > the look back reads service projects only > asks Jira for them, and counts approvals that name no vendor
    ✓ test/warnings-and-door.test.ts > the look back reads service projects only > with no service project, reads nothing
    ✓ test/warnings-and-door.test.ts > the screens > open on the register once it is in use
    ✓ test/warnings-and-door.test.ts > the screens > can remove keepers, names and one deputy, and add people to the round
    ✓ test/warnings-and-door.test.ts > the screens > report a failure instead of doing nothing
    ✓ test/why-that-deputy.test.ts > why that person > says which rule in the order chose them
    ✓ test/why-that-deputy.test.ts > why that person > names each of several
    ✓ test/why-that-deputy.test.ts > why that person > says nothing when nobody comes in
    ✓ test/why-that-deputy.test.ts > why that person > the sample firm has an answer for its first request
    ✓ test/why-that-deputy.test.ts > why that person > is shown to the keeper only
    ✓ test/write-up-agrees.test.ts > the write-up counts what the manifest holds > agent actions and skills
    ✓ test/write-up-agrees.test.ts > the write-up counts what the manifest holds > MCP tools
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > the four words are explained at the start of the proof, before the criteria that use them in full
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > the top and the one line criteria use none of the four words as terms
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > the sample number is not given as a measured rate
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > the second audit is quoted with its figures and its link
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > a conflict of interest product outside Jira is named, with only what its page says
    ✓ test/write-up-agrees.test.ts > a reader is not left to guess > the guide tries a name that is only close
    ✓ test/write-up-agrees.test.ts > what it is compared with, and what it costs > real tools, each with its own page
    ✓ test/write-up-agrees.test.ts > what it is compared with, and what it costs > why only an exact name decides
    ✓ test/write-up-agrees.test.ts > what it is compared with, and what it costs > the audit is quoted, and a match from a sixth body is replayed as a work item
    ✓ test/write-up-agrees.test.ts > what it is compared with, and what it costs > a separation of duties app is compared by its own page
    ✓ test/write-up-agrees.test.ts > the hand over by itself > is run inside Forge by the self check
    ✓ test/write-up-agrees.test.ts > the workflow rule > in the manifest is the one the self check runs
    ✓ test/write-up-agrees.test.ts > the workflow rule > can be asked about one named person, with their id written in
    ✓ test/write-up-agrees.test.ts > the workflow rule > refuses an id that could change the expression
    ✓ test/write-up-top.test.ts > the top of the write-up > is about 150 words, with no file name, picture number or section number
    ✓ test/write-up-top.test.ts > the top of the write-up > has the result line, who it is for and how to try it
    ✓ test/write-up-top.test.ts > the criteria and the proof > are one short paragraph each, then the proof for judges
    ✓ test/write-up-top.test.ts > the criteria and the proof > no heading appears twice
    ✓ test/write-up-top.test.ts > the criteria and the proof > Technological Implementation is three bullets
    ✓ test/write-up-top.test.ts > the criteria and the proof > the 82 and 58 percent detail is in REAL-REGISTERS.md, not in the write-up
    ✓ engine/test/actions.test.ts > must_i_step_out answers about the caller only > says yes with the sentence, for a firm the caller declared
    ✓ engine/test/actions.test.ts > must_i_step_out answers about the caller only > says no for another firm, and does not look at anyone else's declarations
    ✓ engine/test/actions.test.ts > must_i_step_out answers about the caller only > says noted, not blocking, for a declaration the keeper marked
    ✓ engine/test/actions.test.ts > must_i_step_out answers about the caller only > says no for an empty name
    ✓ engine/test/actions.test.ts > propose_same_name refuses anyone but the keeper, and a pair that makes no sense > accepts two different names for a keeper
    ✓ engine/test/actions.test.ts > propose_same_name refuses anyone but the keeper, and a pair that makes no sense > refuses a caller who is not the keeper
    ✓ engine/test/actions.test.ts > propose_same_name refuses anyone but the keeper, and a pair that makes no sense > refuses an empty name, two names that are already the same, and a very long name
    ✓ engine/test/more-near-names.test.ts > short forms of one word > "St" and "Saint" are one word
    ✓ engine/test/more-near-names.test.ts > short forms of one word > a short form is whole words only, so "stone" is not "saint one"
    ✓ engine/test/more-near-names.test.ts > the words that name the firm, with the kind of body left out > "Hospital Foundation Trust" and "Hospitals NHS FT" are asked about
    ✓ engine/test/more-near-names.test.ts > the words that name the firm, with the kind of body left out > names that share only kind-of-body or generic words are never alike
    ✓ engine/test/more-near-names.test.ts > the words that name the firm, with the kind of body left out > a word the other name does not have is not a spelling or an order, so it is not asked about
    ✓ engine/test/more-near-names.test.ts > the words that name the firm, with the kind of body left out > does not turn a close name into a match
    ✓ engine/test/names-and-dates.test.ts > an other name must match the request, never the declared name > does not match every firm because an other name equals the declared name
    ✓ engine/test/names-and-dates.test.ts > an other name must match the request, never the declared name > matches through the other names only
    ✓ engine/test/names-and-dates.test.ts > an other name must match the request, never the declared name > a route steps a person out through an other name
    ✓ engine/test/names-and-dates.test.ts > an other name must match the request, never the declared name > a name that is only a legal ending or punctuation never matches
    ✓ engine/test/names-and-dates.test.ts > a declaration that ended today does not count today > is open the day before its end day, and closed on it
    ✓ engine/test/names-and-dates.test.ts > a declaration that ended today does not count today > declared and ended on the same day never counts
    ✓ engine/test/names-and-dates.test.ts > a declaration that ended today does not count today > the red line is gone the moment the person ends it
    ✓ engine/test/names-and-dates.test.ts > duplicates, blanks and a rule that needs nobody > counts a person once
    ✓ engine/test/names-and-dates.test.ts > duplicates, blanks and a rule that needs nobody > does not count a blank id as an approver or a deputy
    ✓ engine/test/names-and-dates.test.ts > duplicates, blanks and a rule that needs nobody > is not valid when the rule needs none, or a number that is not one
    ✓ engine/test/names-and-dates.test.ts > legal endings > does not strip ordinary words that are also legal endings in some countries
    ✓ engine/test/names-and-dates.test.ts > legal endings > strips dotted forms
    ✓ engine/test/names-and-dates.test.ts > legal endings > still strips two endings in a row
    ✓ engine/test/names-and-dates.test.ts > the deputy order is tier by tier > takes the named deputy of the second person before a group member for the first
    ✓ engine/test/names-and-dates.test.ts > the deputy order is tier by tier > does not let a group fallback take the named deputy of another person
    ✓ engine/test/names-and-dates.test.ts > what each viewer sees > says plainly when the rule needs more people than are named
    ✓ engine/test/names-and-dates.test.ts > what each viewer sees > a keeper who must step out also sees the others who must
    ✓ engine/test/names-and-dates.test.ts > what each viewer sees > does not say that no deputy is set when one is
    ✓ engine/test/names-and-dates.test.ts > what each viewer sees > gives a person only their own declaration in the route they may read
    ✓ engine/test/names-and-dates.test.ts > what each viewer sees > a route view for a non keeper never shows the invalid line with names
    ✓ engine/test/names-and-dates.test.ts > rules that were not tested > leaves out an approval after the quarter ended
    ✓ engine/test/names-and-dates.test.ts > rules that were not tested > counts one approval once when two people on it have an interest
    ✓ engine/test/names-and-dates.test.ts > rules that were not tested > reads a declined approval and a person who declined
    ✓ engine/test/names-and-dates.test.ts > rules that were not tested > accepts a declaration that starts today
    ✓ engine/test/names-and-dates.test.ts > small cases > refuses a firm name that is only punctuation or a legal ending
    ✓ engine/test/names-and-dates.test.ts > small cases > skips an approver that has no account id
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Leeds Teaching Hospital Trust looks like LEEDS TEACHING HOSPITALS NHS TRUST
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Cheshire Moorland hospital looks like Cheshire Moorland Hospitals NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Cheshire Moorlnd hospital looks like Cheshire Moorland Hospitals NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Seacroft Primary Care Network (PCN) looks like SEACROFT PCN
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Central North Leeds PCN looks like Central North Leeds Primary Care Network
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Pfizer and Bayer looks like Bayer Plc
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Sanofi looks like Aventis Pharma trading as Sanofi
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Riverside Community Health and Care NHS Foundation Trust looks like Riverside Community NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Queens' University, Belfast looks like Queen's University Belfast
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Bradford University looks like University of Bradford
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Northwind Traders looks like Northwind
    ✓ engine/test/near-names-real.test.ts > names a keeper should be asked about > Harbor Catering looks like Harbour Catering
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > University of Liverpool does not look like Liverpool University Hospitals NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Royal Cornwall Hospitals NHS Trust does not look like Bradford Teaching Hospitals NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Airedale NHS Foundation Trust does not look like Bradford Teaching Hospitals NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Mid Cheshire Hospitals NHS Foundation Trust does not look like Somerset NHS Foundation Trust
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Bradford City Federation does not look like Bradford City 4 PCN
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Grant Thornton does not look like Thornton Lodge Surgery
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > NHS Trust does not look like Riverside NHS Trust
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Care NHS Foundation Trust does not look like Mersey Care NHS Foundation Trust and Others
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > Acme does not look like Apex
    ✓ engine/test/near-names-real.test.ts > names that only share kind-of-body words are not asked about > City Bank does not look like City Cleaning
    ✓ engine/test/security.test.ts > a viewer who is neither the keeper nor the person gets the same line, whatever the declarations say > shows nothing for a conflict, for no conflict, and for an invalid route, until the hand over is announced
    ✓ engine/test/security.test.ts > a viewer who is neither the keeper nor the person gets the same line, whatever the declarations say > says what happened once the hand over is announced
    ✓ engine/test/security.test.ts > a viewer who is neither the keeper nor the person gets the same line, whatever the declarations say > still says the rule needs more people than are named, which depends on no declaration
    ✓ engine/test/security.test.ts > a viewer who is neither the keeper nor the person gets the same line, whatever the declarations say > the keeper and the person themselves still see their lines
    ✓ engine/test/security.test.ts > the route a viewer may read hides a noted entry too > gives a non keeper none of the noted entries of others, and the keeper all
    ✓ engine/test/security.test.ts > the personal data report > names the closed accounts that the app holds, and no other
    ✓ engine/test/step-out.test.ts > names are made plain, and nothing fuzzy decides > drops case, punctuation and legal endings
    ✓ engine/test/step-out.test.ts > names are made plain, and nothing fuzzy decides > matches equal plain names
    ✓ engine/test/step-out.test.ts > names are made plain, and nothing fuzzy decides > does not match a near miss
    ✓ engine/test/step-out.test.ts > names are made plain, and nothing fuzzy decides > matches a name the keeper accepted
    ✓ engine/test/step-out.test.ts > when a declaration is open > counts on and after the day it starts, not before
    ✓ engine/test/step-out.test.ts > when a declaration is open > stops on the day it ended: "not ended" means the end day has not come
    ✓ engine/test/step-out.test.ts > when a declaration is open > counts a former employer for 2 years after the person left
    ✓ engine/test/step-out.test.ts > when a declaration is open > counts ownership from the threshold, 10 percent by default
    ✓ engine/test/step-out.test.ts > when a declaration is open > counts a relative, a payment and an outside business with no share
    ✓ engine/test/step-out.test.ts > the match > finds a blocking declaration of that person for that firm
    ✓ engine/test/step-out.test.ts > the match > "noted, does not block" is reported as noted, not as blocking
    ✓ engine/test/step-out.test.ts > the match > is not found before the declaration starts
    ✓ engine/test/step-out.test.ts > the match > writes the sentence for each kind
    ✓ engine/test/step-out.test.ts > the deputy and the route > is valid when enough approvers are left, and says who decides instead
    ✓ engine/test/step-out.test.ts > the deputy and the route > takes the named deputy first
    ✓ engine/test/step-out.test.ts > the deputy and the route > skips a named deputy who has an interest too, then takes another group member, then the keeper
    ✓ engine/test/step-out.test.ts > the deputy and the route > does not use the keeper when the setting is off, and does not use one deputy twice
    ✓ engine/test/step-out.test.ts > the deputy and the route > says there is no valid route, and what would fix it
    ✓ engine/test/step-out.test.ts > the deputy and the route > a noted declaration does not make anyone step out
    ✓ engine/test/step-out.test.ts > the deputy and the route > one line for one person, "A, B or C" for more
    ✓ engine/test/step-out.test.ts > who sees what > the keeper sees the whole register
    ✓ engine/test/step-out.test.ts > who sees what > a person sees only their own declarations
    ✓ engine/test/step-out.test.ts > who sees what > the keeper sees the reason, the person sees it in the first person, everyone else sees no reason
    ✓ engine/test/step-out.test.ts > who sees what > shows nothing when nobody steps out
    ✓ engine/test/step-out.test.ts > who sees what > a conflicted approver with no deputy is told so, even when they are the keeper
    ✓ engine/test/step-out.test.ts > who sees what > only the keeper may propose that two names are one firm
    ✓ engine/test/step-out.test.ts > what a declaration may say > accepts a good one
    ✓ engine/test/step-out.test.ts > what a declaration may say > refuses a kind that is not one of the six
    ✓ engine/test/step-out.test.ts > what a declaration may say > refuses a share that is not a number from 0 to 100, and an ownership with no share
    ✓ engine/test/step-out.test.ts > what a declaration may say > refuses a date in the future or one that is not a date
    ✓ engine/test/step-out.test.ts > what a declaration may say > refuses an empty counterparty and a very long note
    ✓ engine/test/step-out.test.ts > the look back > finds the quarter of a day
    ✓ engine/test/step-out.test.ts > the look back > reads the approvals of a request
    ✓ engine/test/step-out.test.ts > the look back > counts approvals in the quarter and the ones made by a person with a declared interest
    ✓ engine/test/step-out.test.ts > the look back > does not flag an approval made before the declaration began, or a noted one
    ✓ engine/test/step-out.test.ts > the look back > says none when none
    ✓ engine/test/step-out.test.ts > the yearly round > lists who answered and who did not
    ✓ engine/test/step-out.test.ts > the sample cast, section 13 of the plan > has 8 people, 6 declarations and 41 approvals this quarter
    ✓ engine/test/step-out.test.ts > the sample cast, section 13 of the plan > says 41 approvals, 3 by a person with a declared interest
    ✓ engine/test/step-out.test.ts > the sample cast, section 13 of the plan > Northwind: Dana must step out, Omar decides instead
    ✓ engine/test/step-out.test.ts > the sample cast, section 13 of the plan > Catering contract: no valid route
    ✓ engine/test/step-out.test.ts > the sample cast, section 13 of the plan > the small holding and the noted declaration do not block
    ✓ engine/test/supplier-list.test.ts > reading the list > takes one name a line, and drops blanks and repeats
    ✓ engine/test/supplier-list.test.ts > reading the list > takes the supplier column of a table that has a header
    ✓ engine/test/supplier-list.test.ts > reading the list > stops at 5,000 names and says it did
    ✓ engine/test/supplier-list.test.ts > reading the list > drops a name longer than 200 characters
    ✓ engine/test/supplier-list.test.ts > the check > finds a declared firm by exact name, with its endings set aside
    ✓ engine/test/supplier-list.test.ts > the check > uses an accepted other name
    ✓ engine/test/supplier-list.test.ts > the check > does not count a declaration that has ended
    ✓ engine/test/supplier-list.test.ts > the check > a close name is a question, never an exact match
    ✓ engine/test/supplier-list.test.ts > the check > a name that is exact is not listed again as close
    ✓ engine/test/supplier-list.test.ts > the check > counts firms and people, so a keeper sees how many are behind the lines
    ✓ engine/test/supplier-list.test.ts > the check > nothing matches an empty list or an empty register
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > HCA Christie and THE CHRISTIE CLINIC (HCA) may be one firm
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > Spire Cambridge and Spire Lea Cambridge Hospital may be one firm
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > Marlow Finch and Finch and Marlow Partners may be one firm
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > Grant Thornton and Thornton Lodge Surgery are not alike
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > Leeds Teaching Hospital and Bradford Teaching Hospital are not alike
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > NHS Foundation Trust and Foundation Hospital Trust NHS Group are not alike
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > Christie Private Clinic and THE CHRISTIE CLINIC (HCA) are not alike
    ✓ engine/test/trading-names.test.ts > the shorter name is all in the longer name, in another order > in another order, more than three extra words is not alike
