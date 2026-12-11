# Marketplace listing draft: Loan Home

Draft only. Nothing is published or sent. Lengths follow Atlassian's page "Building your presence on Marketplace" (dated 2020; check the live form).

## Name

Loan Home

## Tagline

A museum loan that comes home with every mark accounted for.

## Summary

For registrars who lend objects: mark each object before it leaves, check the same marks when it returns, and close the loan only when every old and new mark has a name and a decision. It does not replace your collections system.

## Highlights

### 1. Out and back, side by side

The departure picture and the return picture stand together, with a slider, a flick and a line up from two points. You look; no program judges.

Picture: `marketplace/highlight-1.png` (from `stills/01-return-check.png`)

Caption: Old marks to tick and a new one found at return.

### 2. A count that must reach zero

Every loan shows how many marks are not yet accounted for. While one is open the loan does not close.

Picture: `marketplace/highlight-2.png` (from `stills/02-where-the-damage-happened.png`)

Caption: 5 marks are not yet accounted for.

### 3. The papers write themselves

A travelling report for the courier and a return packet with every mark, who checked it and when, both built from the record.

Picture: `marketplace/highlight-3.png` (from `stills/09-travelling-report.png`)

Caption: The travelling report: the object as it left, with its numbered marks.

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest. No analytics and no tracking.

**What is stored, and where**

| Data | Where |
| --- | --- |
| The loan: borrower, contact, dates, agreement and insurance references, objects, marks, decisions, with the names of those who checked and decided | Forge app storage |
| Photos you add, made smaller in your browser | Forge app storage; deleted with the loan |
| Papers you add to a loan | Jira attachments on the work item you name; the app keeps the file name and the key |
| The people an admin named, and who checked the facilities report (name and account ID) | Forge app storage |

**Personal data:** yes. The app reports the accounts it holds to Atlassian every week and erases a closed account's name there. Contact details and checker names typed by hand stay until you change them or remove the loan.

**Who can see what:** anyone who can open the app sees the loans. Only a site admin, or a person an admin named, changes it; the server checks every call.

**AI:** the gates and the count use no model, and no program judges a picture. The optional Rovo agent writes a summary or a letter draft; code refuses a summary that differs from the record, and nothing is sent by the app. The app makes no model calls of its own. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| `storage:app` | Keeping your loans and their photos |
| `read:jira-work` | Asking whether you are an admin, and listing projects |
| `write:jira-work` | Creating a work item when you press "Open a work item"; attaching the packet or a paper you choose |
| `read:jira-user` | Your own name, and finding a person an admin names |
| `report:personal-data` | The weekly report of stored accounts |

The listing copy asks for no Confluence or Teamwork Graph permission.

## Support

Questions and problems: the support address of the listing. The owner sets it before the listing is submitted.
