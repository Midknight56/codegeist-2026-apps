# Between Queues help

## What it does

Two queues often split one project: one component and every other, or my work and everyone else's work. Between Queues runs both queue rules on the project and names every ticket that reaches neither queue, or both. It writes the repaired rule, tests it on the same tickets, and keeps the case as a check that runs again once a day.

## Checked against Jira's own search

This is the first table on the app's Help page. It runs 10 rules on 166 tickets fixed in 3 XWiki releases, 4 of them with no component. Jira's answers were read from jira.xwiki.org on 2026-12-09 (`raw/xwiki-jira-rules.json`). The reader runs each rule again in the page and compares the keys.

| Rule | Jira picked | This reader picked | Same keys |
| --- | --- | --- | --- |
| `component = "Development Issues only"` | 37 | 37 | yes |
| `component != "Development Issues only"` | 125 | 125 | yes |
| `component != "Development Issues only" OR component is EMPTY` | 129 | 129 | yes |
| `component is EMPTY` | 4 | 4 | yes |
| `component is not EMPTY` | 162 | 162 | yes |
| `component in ("Development Issues only", "Old Core")` | 42 | 42 | yes |
| `component not in ("Development Issues only", "Old Core")` | 120 | 120 | yes |
| `component = "Development Issues only" OR issuetype = Task` | 88 | 88 | yes |
| `component != "Development Issues only" AND issuetype != Task` | 74 | 74 | yes |
| `issuetype = Bug AND component != "Development Issues only" OR component is EMPTY` | 63 | 63 | yes |

10 of 10 the same, ticket by ticket.

Rules the reader does not read. It says so and counts nothing for them, so it never guesses. On your own site Jira runs these rules itself.

| Rule | What the reader says |
| --- | --- |
| `component WAS "Development Issues only"` | The operator "WAS" is not supported here, so the app could not read this rule. |
| `component CHANGED` | The operator "CHANGED" is not supported here, so the app could not read this rule. |
| `summary ~ "release notes"` | The operator "~" is not supported here, so the app could not read this rule. |

## Install

A Jira administrator installs Between Queues on a Jira site, from the Marketplace or an installation link. It needs no other account.

It asks to:

* read tickets, saved filters and service desk queues, as the person using it
* read your user details and permissions
* write work items and saved filters: a repair you confirm into a saved filter you own, and the sample's 10 tickets and 2 saved filters
* read saved filters and their rules, so a saved check runs again the moment one of its filters is edited
* keep its own records in the app storage Atlassian hosts for your site

The app cannot make, change or delete a project or a component. The sample goes into an empty project you make yourself in Jira (Spaces, Create space; Projects, Create project on some sites). "Add sample tickets" refuses a project that already has tickets, so it never writes into a team's real project. A test fails if a project or component permission comes back into the app.

## First steps

Open Between Queues from the Apps menu. It needs no project and no setup.

If your saved filters hold two that split one project and lose tickets, it opens on the pair that loses the most, counted as you, and says so.

If not, it opens on a saved snapshot of a real release, stored in the app (it does not read XWiki's Jira when it opens): XWiki's own saved filter "Issues fixed in XWiki 16.10.0" (`component != "Development Issues only"`) and its plain opposite, on the 90 tickets fixed in that release, as they were public on 11 Feb 2025. The first line reads:

"90 tickets. 3 missing. 0 in both queues."

The 3 tickets fixed with no component sit between the two queues: not in the release notes, not in the developers only list. Under it, "What happened next" says what XWiki did. The presentation view says "a public project" and does not name it.

"Try an example", in the More row on Check, holds "Two more traps", on a public week of open Apache Hadoop tickets with example rules. "The usual fix": on a rule with two parts, "add OR is EMPTY" puts a bug with no component in both queues. "The other components, listed by name": a ticket with two components is in both queues, and a component added later reaches neither. Press a tile to see the rows; in both, the repair puts every ticket in one queue. "Check this pair" opens it.

When you press Preview the repair, the app picks the queue that is most likely right as it is: the one that names what it takes, not the "everything else" queue with a "not". It says why in one line. Pick the other if you trust it more.

The Check page shows four steps when a split goes wrong: See the gap, Preview the repair, Save as a check, Use this repair. Under the result, one quiet row of links starts "More:". It holds three links: "Find leaking pairs in my filters" ("Run on my site" on the saved snapshot), "Find requests no team queue shows" and "Try an example". The row hides while a repair is open. "Try an example" opens "Make a sample and check it live", the other public tickets (or the way back to them), the full list of 5 tasks ("See every ticket", "Find leaking pairs in my filters", "Check two of my queues", "Find requests no team queue shows" and "Try other rules") and the two traps. A task's result opens on Check.

To try it with no queues of your own: make an empty project in Jira, then press "Try an example", then "Make a sample and check it live", choose it under Project and press "Add sample tickets". It adds 10 real Hadoop tickets with their components as labels, and two saved filters: "KEY common" (`labels = common`) and "KEY every other label" (`labels != common`).

"Find requests no team queue shows" checks a whole service desk. A request may sit in two team queues, but it should sit in at least one. It reads every team queue as you, leaves out the catch all queue and personal queues (`currentUser()`), and names the open requests in none. It reads up to 12 team queues in one run.

## Everyday use

### The result

The first line gives the tickets in scope, the missing ones and the ones in both queues. Under it are the two queues with their totals, and the problem tickets between them. "See every ticket", in the row under the result, lists every group with its keys.

### Find leaking pairs in my filters

The scan reads the saved filters you can see (the first 100 by name) and the queues of up to 10 service desks. The lists you pick a filter or queue from stop at the same numbers. It keeps a pair only when its two rules are meant to split one project: every ticket with a value reaches exactly one of them. Each kept pair is checked as you, with the repaired filter text beside it. Press "Open" to see its tickets.

### Check two of my queues

Choose a project, then a saved filter, a service desk queue or a typed rule for each queue, and press "Check these queues". Jira runs the rules as you.

More than two queues, such as three teams on one project: press "Add a queue" (up to 6 in all), then "Check these N queues". The answer names each ticket in no queue, and each ticket in more than one queue with the queues it is in. "Try other rules" has an example of three on the public week. Press "Preview the repair for this set": the "everything else" queue (the one with a "not" in it, else the last) becomes every ticket the other queues do not take, empty fields included, and the set is checked again on the same tickets. If two of the other queues overlap, it names those tickets and leaves those queues as written.

### Preview the repair

Pick the queue that is right as it is. The other becomes "every ticket the kept rule leaves out", with empty values counted. For my work and everyone else's work, that is `assignee != currentUser() OR assignee is EMPTY`. The repair is measured on the same tickets before anything changes.

Press "Use this repair". On a saved filter you own, the button goes on with the filter's name, as Use this repair in filter "NAME". A box shows the filter now and after; nothing changes until you press "Write it into Jira". The write runs as you, so Jira allows it only on a filter you own. The app reads the filter back, counts again, and shows an Undo button. Undo puts the old text back only if nobody changed the filter since. Your last 20 writes are listed on the Saved checks tab, each with its own Undo. On a service desk, Jira lets apps read queues but not change them, so step 4 there is "Copy the rule": paste it into the queue in the project's settings.

"Tickets not made yet" shows where each kind of future ticket would land, on any field the rules compare with a value. Priority, component, labels and fix version need no value named: they include a ticket with two values at once, a released or unreleased version, and a work type with no priority field, which no rule on priority reaches.

### Saved checks

"Save as a check" remembers each ticket that went wrong and the queue it belongs in. After any edit to a rule, press "Run again": a ticket back in the wrong place fails the check, by key.

When someone edits or deletes a saved filter that a check reads, that check runs at once. The card names the filter and who edited it, and lists each kind of ticket not made yet that the edited rule would put in neither queue or in both. A card shows the words of a rule only while Jira lets you read the saved filter or service desk behind it; otherwise it says the rules are not shown. A saved check runs when you save it, and again the moment one of its saved filters is edited. Anything else, such as a service desk queue edit, waits for the daily run. The daily run takes saved checks and saved service desks in turn, about 7 a run. On a site with 200 saved checks, each one has its turn about once in 29 days. Past the site's monthly fair use the daily run and the filter edit run do not run, and each card says "Not run: this site's monthly fair use is used up. It runs again next month." Undo and "Remove the sample" still work then. Both runs work as the app, because nobody is signed in then. When a check fails, it names the remembered tickets that are now in the wrong place, and any other ticket now in neither queue or in both, but only one Jira says you may see (it asks Jira first), and shows the words of the rule that changed since the last pass. A failure shows on the card and on the tab. Right after you save, while the repair is open and not used yet, the badge is amber, "Saved. Not fixed yet", and the card says which button to press. A daily run or a filter edit run that fails is red. When the daily run or the filter edit run could not read a check, or did not run, its badge is grey ("Not read" or "Not run"), never an older pass, and the card says why, naming a saved filter or queue by its number only. Your own last run stays under it, after "Your last run" and its time. "Run again" reads as you. You can keep up to 20 checks and 10 saved service desks.

A saved service desk works the same way. Jira sends the app no event when someone edits a service desk queue, so that edit waits for the daily run, as above, or your own Run again. Each card says when it ran, and whether the daily run or you ran it.

## The Rovo agent

Pick the agent "Between Queues" in Rovo chat. Ask "Which tickets do the two example rules miss?", "Run my saved checks" or "Does assignee = currentUser() and assignee != currentUser() cover every ticket?". It runs the same check as the page, as you, and repeats its counts and keys. It never works out a number itself and does not change any filter or queue. An admin can also let outside AI tools call the same three tools through the Model Context Protocol.

## Settings

"Presentation view" shows plain words instead of outside names. Counts and rules do not change. It is yours only. Your saved checks are yours only too: nobody else on the site can see or run them.

## Fair use

Each site has 500 GB seconds of server time a month (memory used times seconds run), which keeps the app free. Past it, the page, the agent and outside tools count nothing on your site and say "Monthly fair use reached. Counting resumes next month." The saved snapshot of the public release is still counted, on your own screen. You can still undo a write, delete a saved check or a saved service desk, change your setting and remove the sample. Counting starts again on the first day of the next month (UTC).

## Remove the sample and uninstall

"Remove the sample" (in Settings) deletes the 10 tickets and the 2 saved filters the sample added, after checking each is still as the sample left it. The project and anything else in it stay. Jira gives "Delete work items" to project administrators by default. If you do not have it, the app removes the 2 filters and says so; move the project to the trash in Jira (Spaces, the ... menu beside the project, Move to trash), then press the button again. If you cannot do that either, press "Let go of the sample, keep its tickets": it deletes nothing, names the tickets that stay and a search that finds them, and lets you add a new sample to another empty project.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Your own filters, queues and work items in Jira stay as they are.

## Privacy

On screen and in Rovo, everything is read as you. The filter edit run and the daily run work as the app, because nobody is signed in then, so they name a ticket outside the saved check only after Jira's own permission check says the person who saved it may see it. Nothing leaves Atlassian. See https://midknightltd.com/legal/between-queues-privacy

## Contact

adrian@midknightltd.com

The XWiki release is read from XWiki's public Jira, jira.xwiki.org; Between Queues keeps only each ticket's key, the day it was made, its work type and its components on 11 Feb 2025. The week of Apache Hadoop tickets and the public sprint records come from The Public Jira Dataset by Lloyd Montgomery, Clara Lüders and Walid Maalej (Zenodo, doi:10.5281/zenodo.15719919); the sprints as adapted by MA-PMO in Jira Sprint Delivery (Hugging Face, revision 8f00be0). Licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Between Queues keeps only the ticket key, its work type and its components for the week, and the ticket key, whether it had an owner and its story points for the sprints.
