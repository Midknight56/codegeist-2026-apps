# Marketplace listing: Step Out

Free. Not submitted. The lead fills the form after the owner sees this text.

## Name

Step Out

## Tagline

See who must step out of an approval, and who can decide instead.

## Summary

People declare their interests once. When an approver has one in the vendor on a work item, the work item says so, one button hands the approval over, and the keeper can look back at the quarter.

## More details

A buyer owns part of a supplier. A manager's relative works there. Everyone means well, and the approval still goes to them.

Step Out keeps a register of declared interests. You add the vendor and the approvers on the work item. Code matches the names. It never guesses.

If an approver must step out, the work item says so and names who can decide instead. One button hands over. If nobody is left who may decide, it tells the keeper what to fix.

Only the person and the register keeper see a declaration and its reason. Everyone else sees only that an approver stepped out. One limit: after a hand over, the approvers show who decides now.

The keeper can run a yearly round and look back at this quarter's service desk approvals for ones made by a person with a declared interest.

New to it? Load the built in example firm, or let a site admin create a starter project.

## Highlight 1

Picture: `highlight-1.png`, cropped: `crop-1.png`

Title: The answer sits on the work item

Summary: Who must step out and who decides instead. The reason shows only to the keeper and the person.

Caption: An approver with a share in the vendor steps out.

## Highlight 2

Picture: `highlight-2.png`, cropped: `crop-2.png`

Title: Look back at this quarter

Summary: See how many approvals were made by a person with a declared interest, and which ones.

Caption: The keeper's look back over finished approvals.

## Highlight 3

Picture: `highlight-3.png`, cropped: `crop-3.png`

Title: Others do not learn why

Summary: Everyone else sees only that an approver stepped out, or that no hand over has been made yet.

Caption: The same request as a colleague sees it.

## Release summary

First release: a register of interests, hand over, look back and a chat agent.

## Permissions and why

| Scope | Reason |
| --- | --- |
| `read:jira-work` | Read the vendor and the approvers on a work item. |
| `write:jira-work` | Hand the approval over and add a short note. |
| `manage:jira-configuration` | Create and remove the starter project, and make you its admin. |
| `read:jira-user` | Show people's names and find a deputy by name. |
| `storage:app` | Keep the register, the keepers, the deputies and the rules. |
| `report:personal-data` | Report stored accounts to Atlassian so closed ones are erased. |
| `read:servicedesk-request` | Read finished approvals for the look back. |

## Outside connections

None. The code sends nothing to any host outside Atlassian.

## Third party account needed

No.
