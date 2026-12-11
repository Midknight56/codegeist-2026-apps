# Marketplace listing draft: My Year

Draft only. Nothing is published or sent. Field lengths and picture sizes of the listing form have not been checked.

## Name

My Year

## Tagline

Your yearly review, written from what you really did, with proof on each line.

## Summary

Counts the work you finished and the pages you wrote, helps you draft each section of your review, refuses a line whose mark or number your own work does not back, and shows the large pieces you forgot. Only you can see it.

## Highlights

### 1. Every line has its proof

Each sentence about work ends with the work item or page behind it. A sentence that cites work you did not do is refused, with the reason.

Picture: `stills/03-sentence-refused.png`

### 2. Find the work you forgot

Your 10 largest pieces of work, and which of them your draft does not name.

Picture: `stills/04-forgotten-work.png`

### 3. Your whole year in one look

Counts by kind and a ring of twelve months, counted fresh from your own work.

Picture: `stills/01-year-ring.png`

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest.

**What is stored, and where** (all in Forge app storage, under the person's own account)

| Data | How long |
| --- | --- |
| The draft the person chooses to save | Until they delete it, or after 365 days unopened |
| Their form questions and view setting | Until they delete them, the account closes, or after 365 days unused |
| The key of one work item of theirs, for the weekly reminder they turn on | Until they turn it off, the account closes, or after 365 days unused |
| A copy of their work counts, so follow up questions need no second read | 10 minutes |
| A count of how many full reads they ran today | 2 days |
| Their account ID and the day they last used the app | Until erased |

The ledger of work itself is counted again each time. A copy is kept for 10 minutes so the agent can answer follow up questions.

**Personal data:** yes, as above. The app reports the accounts it holds to Atlassian every week and erases a closed account's data. "Delete my draft" erases the saved draft and the copy of the counted work at once; the form and the view setting stay.

**Who can see what:** only the person. There is no manager view, no ranking and no admin view of anyone's draft. Every read of Jira and Confluence runs as the signed in person.

**What leaves the app:** nothing unless the person copies the text, or writes it to a Confluence page they choose.

**AI:** the counting and the checks use no model. The optional Rovo agent and MCP tools receive the asking person's own counts, work item titles and draft. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| Read Jira work, search Confluence, read spaces | Count the person's own work |
| Write Confluence pages | Only the person's own export |
| Write Jira work and manage Jira configuration | To make and remove a starter project, for a site admin, and to send the weekly reminder a person turns on |
| App storage, report personal data | The table above and the weekly report |

## Support

The support address is the owner's to give before the listing is sent.

## Pricing

Not set. The owner decides.
