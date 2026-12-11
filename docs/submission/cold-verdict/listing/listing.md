# Marketplace listing: Cold Verdict

Free. Not submitted. The lead fills the form after the owner sees this text.

## Name

Cold Verdict

## Tagline

Release, hold or reject: temperature records judged by a written rule, with the hours each lot has left.

## Summary

For people who move goods that must stay cold. Drop in a logger file and see the verdict, the rule that decided it and the allowed hours the lot has used over every shipment. A hold waits for a named person.

## More details

A logger file comes back with a few hours above the range. Is the lot still good? The answer often depends on what happened on the trips before.

Cold Verdict reads the file and adds the time outside the range to the lot's running total. It judges by seven written rules and shows which one decided. The same file with the same limits gives the same verdict.

The limits come from the maker's own document. You enter them, name the source, and a quality person accepts them. With no accepted limits the answer is hold. The tool never invents one.

A held lot can become a work item, and the decision is noted on it. An admin, or a person an admin names, records release or reject with a reason, and you can copy the whole record for an auditor. Each product keeps its own limits.

An optional chat agent writes the deviation note. Code refuses a number or a verdict that differs from the result.

It does not replace your quality system.

## Highlight 1

Picture: `highlight-1.png`, cropped: `crop-1.png`

Title: The verdict and the rule behind it

Summary: Each record gets release, hold or reject, with the written rule that decided and the temperature line to check it against.

Caption: Three excursions put this lot over its allowance, so it is held.

## Highlight 2

Picture: `highlight-2.png`, cropped: `crop-2.png`

Title: Hours add up across shipments

Summary: A lot keeps one running total for each temperature band. Before the next trip you can see what the rules would say.

Caption: 76 of 72 allowed hours used over three records.

## Highlight 3

Picture: `highlight-3.png`, cropped: `crop-3.png`

Title: A named person decides

Summary: A held lot waits for a quality person. Their decision, name and reason are kept with the record.

Caption: A hold with its work item, above an earlier decision with its name and reason.

## Release summary

First release: logger files judged by seven written rules, lot totals and holds.

## Permissions and why

| Scope | Reason |
| --- | --- |
| `storage:app` | Keep your records, product limits, decisions and settings. |
| `read:jira-work` | Check admin rights, list projects, read an attached logger file. |
| `write:jira-work` | Open a work item for a hold, note the decision, and note a new logger file where an admin asked. |
| `read:jira-user` | Put your own name on a decision, and list your groups when you ask. |
| `read:graph:user:atlassian` | Look up your own record to find your teams. |
| `read:graph:team:atlassian` | List your teams when you ask. |
| `report:personal-data` | Report stored accounts to Atlassian so closed ones are erased. |

## Outside connections

None. The code sends nothing to any host outside Atlassian.

## Third party account needed

No.
