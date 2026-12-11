# Marketplace listing: In Good Order

Free. Not submitted. The lead fills the form after the owner sees this text.

## Name

In Good Order

## Tagline

Know which customer files cannot be used, and why, before anyone opens them.

## Summary

For service desks that collect documents. PDFs and photos are checked as they arrive, the customer gets one clear message about what to send again, and the request waits until every required document passes.

## More details

You collect passports, bank letters and signed forms. Someone opens each one, finds a blank page or a locked file, and writes back. Then it happens again.

In Good Order checks each file when it lands on the request. It spots locked files, blank pages, missing pages, blurred photos, tiny pictures and the same file sent twice. You see one row of document slots with a tick or a cross and one reason each.

Plain code does the checking, so the same file gets the same answer every time. The message to the customer is written from those results. One button adds it to the request.

The customer sees what passed and what to send again on the portal. You can override a failed check, but only with a written reason.

Files are read and then dropped. Nothing goes outside Atlassian.

New to it? A site admin can create a practice service project from the first screen and remove it later.

## Highlight 1

Picture: `highlight-1.png`, cropped: `crop-1.png`

Title: See at once what passes

Summary: One row of document slots on the request. Each has a tick or a cross and one reason, such as a blank page, a locked file or a photo too blurred to read.

Caption: Six documents needed, three pass, and each problem is named.

## Highlight 2

Picture: `highlight-2.png`, cropped: `crop-2.png`

Title: Ask once for exactly what is needed

Summary: The message names every file, the page and the reason. Send it as a comment with one button. When the new file arrives it is checked again.

Caption: One message built from the check results, ready to send.

## Highlight 3

Picture: `highlight-3.png`, cropped: `crop-3.png`

Title: Your customer sees their own list

Summary: The portal request page shows what passed, what to send again and which files they sent before. No internal notes and no test details.

Caption: The customer view of the same request.

## Release summary

First release: file checks, one message, a customer view and a chat agent.

## Permissions and why

| Scope | Reason |
| --- | --- |
| `read:jira-work` | Read requests and their attached files so they can be checked. |
| `write:jira-work` | Save check results on the request and add the comments you send. |
| `storage:app` | Keep your settings and document lists. |
| `read:servicedesk-request` | Show customers only the requests they may see. |
| `write:servicedesk-request` | Create the practice request. |
| `manage:jira-configuration` | Create and remove the practice project, and make you its admin. |

## Outside connections

None. The code sends nothing to any host outside Atlassian.

## Third party account needed

No.
