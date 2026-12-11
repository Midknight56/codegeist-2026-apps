# Marketplace listing draft: Cold Verdict

Draft only. Nothing is published or sent. Lengths follow Atlassian's page "Building your presence on Marketplace" (dated 2020; check the live form).

## Name

Cold Verdict

## Tagline

A temperature record becomes release, hold or reject, with the rule shown.

## Summary

Reads your logger's file, adds up the time a lot spent outside its range across shipments, and applies the maker's own allowance in 7 written rules. A named person decides every hold. A decision aid, not a validated quality system.

## Highlights

### 1. The verdict and the rule behind it

The temperature line, each stretch outside the range, and the one rule that decided. With no allowance on file the answer is hold.

Picture: `marketplace/highlight-1.png` (from `stills/01-hold-with-its-rule.png`)

Caption: 76 of 72 allowed hours used. Hold for quality.

### 2. The lot, not the trip

Time outside the range is added over every shipment of a lot. Records that each look fine can be over the allowance together.

Picture: `marketplace/highlight-2.png` (from `stills/05-lot-allowance.png`)

Caption: Two records release. The third takes the lot past its allowance.

### 3. A person decides, by name

A hold waits for an admin or a named quality person. The decision keeps the reason and the name from the signed in account.

Picture: `marketplace/highlight-3.png` (from `stills/09-a-person-decides.png`)

Caption: The decision, who made it and why.

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest. No analytics and no tracking.

**What is stored, and where**

| Data | Where |
| --- | --- |
| Temperature files (long ones are squeezed; one too large even then is not kept), lot numbers, the product profile and its source, saved column choices, deviation notes, a usage count | Forge app storage |
| Each hold decision: release or reject, reason, date, and the name and account ID of the person | Forge app storage |
| Who accepted the profile, and the people an admin named (name and account ID) | Forge app storage |

A temperature record holds no personal data.

**Personal data:** yes, the names of the people who decide. The app reports the accounts it holds to Atlassian every week and replaces a closed account's name with "Former member". The decision and its reason stay.

**Who can see what:** anyone who can open the app sees the records and decisions. Only a site admin, or a person an admin named, loads files, accepts a profile or decides a hold; the server checks every call and takes the name from the account.

**AI:** the verdict uses no model. The optional Rovo agent writes notes and proposes; code refuses a note whose numbers or verdict differ from its own, and a person accepts every proposal. The app makes no model calls of its own. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| `storage:app` | Keeping records, the profile and decisions |
| `read:jira-work` | Check admin rights, list projects, read an attached logger file |
| `write:jira-work` | Open a work item for a hold, note the decision, and note a new logger file where an admin asked |
| `read:jira-user` | Your own name and your groups |
| `read:graph:user:atlassian`, `read:graph:team:atlassian` | Your teams from the Teamwork Graph |
| `report:personal-data` | The weekly report of stored accounts |

## Support

Questions and problems: the support address of the listing. The owner sets it before the listing is submitted.
