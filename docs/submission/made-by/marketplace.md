# Marketplace listing draft: Made By

Draft only. Nothing is published or sent. Lengths follow Atlassian's page "Building your presence on Marketplace" (dated 2020; check the live form).

## Name

Made By

## Tagline

Before a game ships: who made it, what was made with AI, and what must be credited.

## Summary

One record of every asset's origin and every person's work. A gate stops a build with a leftover placeholder or a missing credit. Store statement, award statement and credits come out of the same record.

## Highlights

### 1. A gate for every build

Paste the build's file list. It says stop when a placeholder is still inside or a person is missing from the credits, and it names the files.

Picture: `marketplace/highlight-1.png` (from `stills/01-gate-stop.png`)

Caption: Two placeholders and seven missing people stop build 0.41.

### 2. Every file with its origin

Paste file paths, set many at once, or drop pictures and let the app read their origin mark. Each asset keeps what it was before.

Picture: `marketplace/highlight-2.png` (from `stills/05-assets-made-with-ai.png`)

Caption: The AI assets of the game, each with its origin.

### 3. Credits that play

The credit rule is the same for everyone, also for people who left. The roll plays like the end of a film and downloads as text or data.

Picture: `marketplace/highlight-3.png` (from `stills/10-credits-roll.png`)

Caption: The credits roll, built from the record.

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest. No analytics and no tracking.

**What is stored, and where**

| Data | Where |
| --- | --- |
| Assets, their origin, licence and credit line, build file lists, the credit rule | Forge app storage |
| People on the record: name, role, days with work, account ID when known, the name and role they asked for, written opt out requests | Forge app storage |
| The people an admin named to change the record (account ID and name) | Forge app storage |
| Suggestions from the chat agent and from tools, saved statements, texts the check turned down, release notes and settings | Forge app storage |
| A monthly usage count, with no names | Forge app storage |

Pictures dropped on the screen are read in the browser and are not uploaded.

**Personal data:** yes. The app reports the accounts it holds to Atlassian every week and erases a closed account's entry and its naming. Names typed by hand for people without an account stay until the owner changes them. Credits you have exported are your own documents.

**Who can see what:** anyone who can open the app sees the record and the credits. Departure notes, hand set days and account IDs are hidden from people who cannot change the record. An opt out statement is visible to the owner and to that person. Only a site admin, or a person an admin named, changes the record; the server checks every call. A linked person changes only their own name, role and opt out.

**AI:** the gate, the roll and the statements use no model. The optional Rovo agent proposes, and a person accepts; code checks a rewritten statement before it is saved. The app makes no model calls of its own. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| `storage:app` | Keeping the record |
| `read:jira-work` | Reading the work items of the project you name, and asking whether you are an admin |
| `read:jira-user` | Your own name |
| `write:jira-work` | Create one work item for a release that was not cleared, only if an admin switches that on |
| `report:personal-data` | The weekly report of stored accounts |

The listing copy asks for no Confluence or Teamwork Graph permission.

## Support

Questions and problems: the support address of the listing. The owner sets it before the listing is submitted.
