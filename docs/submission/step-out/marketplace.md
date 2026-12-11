# Marketplace listing draft: Step Out

Draft only. Nothing is published or sent. Field lengths and picture sizes of the listing form have not been checked.

## Name

Step Out

## Tagline

See who must step out of an approval, and who can decide instead.

## Summary

People declare their interests once. When an approver on a work item has one in that vendor, the work item says so, one button hands over, and the keeper can look back over this quarter's approvals.

## Highlights

### 1. The answer is on the work item

Who must step out, why (for the keeper and the person only), and who decides instead.

Picture: `stills/04-on-the-work-item.png`

### 2. Look back at this quarter

How many approvals were decided by a person with a declared interest.

Picture: `stills/05-look-back.png`

### 3. Others never learn why

Everyone else sees only that an approver stepped out.

Picture: `stills/02-what-others-see.png`

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest.

**What is stored, and where**

| Data | Where |
| --- | --- |
| Declarations (firm, kind, share, dates, note) under each person's account ID. This is sensitive personal data | Forge app storage |
| Keeper list, deputy rows, the people asked in the yearly round, their answers, proposals that two names are one firm | Forge app storage |
| The rules and the view setting | Forge app storage |
| A log of hand overs: day, work item, account IDs of who left and who came, no reason | Forge app storage |
| The vendor, the approvers' account IDs while no Jira approvers field holds them, how many approvals are needed, the hand over record and who stepped out | Properties on the work item |
| A note that an approver stepped out, with no reason | A comment on the work item |
| A monthly count of the app's own server time, with no names | Forge app storage |

**Personal data:** yes. The app reports every account it holds in its storage to Atlassian every week and erases a closed account's data, including its name on keeper lists, deputy rows and notes. Account IDs written on a work item stay with that work item, as Jira's own approver field does, and are not part of that report.

**Who can see what:** a person sees their own declarations. The keeper, named first by a site admin, sees the register. The app's screens, agent and tools do not tell anyone else about a person's declaration. One limit: after a hand over, the approvers on the work item show who now decides, and someone who knows the named deputy could draw a conclusion from that.

**AI:** the match uses no model. The optional Rovo agent and MCP tools answer about the asking person's own declarations, or with the same view of a work item that person gets on screen. Step Out never sends the register to a model on its own. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| Read and write Jira work | Read the vendor and approvers, hand over, add the note, send a private warning |
| Read Jira users | Show names |
| Read service desk requests | The look back over approvals |
| Manage Jira configuration | Only to create and remove a starter project, for a site admin |
| App storage, report personal data | The table above and the weekly report |

## Support

The support address is the owner's to give before the listing is sent.

## Pricing

Free.
