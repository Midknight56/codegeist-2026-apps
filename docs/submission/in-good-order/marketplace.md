# Marketplace listing draft: In Good Order

Draft only. Nothing is published or sent. Field lengths and picture sizes of the listing form have not been checked.

## Name

In Good Order

## Tagline

Know which customer files cannot be used, and why, before anyone opens them.

## Summary

For service desks that collect documents. Every PDF and photo is checked as it arrives, the customer gets one message that says what to send again, and the request waits until each required document passes.

## Highlights

### 1. See at a glance what passes and what does not

One row of document slots on the request, each with a tick or a cross and one reason: a blank page, a locked file, a blurred photo, a missing page.

Picture: `stills/01-request-panel.png`

### 2. Ask once, for exactly what is needed

The message names each file, the page and the reason. One button adds it to the request. A new file is checked when it arrives.

Picture: `stills/03-one-message.png`

### 3. The customer sees their own list

On the portal request page: what passed, what to send again, and which files they sent before. No internal notes.

Picture: `stills/05-customer-page.png`

## Privacy and security

**Runs on:** Atlassian Forge only. **Outside connections:** none. The app has no external fetch or remote in its manifest, so it cannot call an outside address.

**What is stored, and where**

| Data | Where |
| --- | --- |
| Check results: file names, pass or fail, reasons, a fingerprint (SHA 256) of each file, and which files were sent before | A property on the work item |
| An override reason, the completion time, a reworded message, which slot a file was moved to | Properties on the work item |
| A copy of each request's last result, shown when the month's use is spent. Removed when the request is deleted | Forge app storage |
| Document lists per project and request type, waiting proposals, the limits, the keys of recently checked requests, a usage counter, the view setting | Forge app storage |
| For each file fingerprint, the keys of the requests it was checked on (at most 10), so a file sent before can be named | Forge app storage |
| A mark on a request the app could not check, so the workflow rule lets it move until the month ends | A property on the work item |

**No file and no file content is stored.** Files are read to be checked and then dropped.

**Personal data:** the app stores no account ID. Who overrode or completed a request is recorded by Jira on the comment that person writes. File names are stored as the customer wrote them, and a file name can contain a name.

**Deletion:** results go with the work item. App storage goes when the app is removed, under Forge's own rules.

**Who can see what:** screens read as the signed in person. The customer page checks that the customer may see the request, then shows a short list. With the month's server time used up it shows only a note. "Sent before" looks only at requests raised by the same customer in the same service project.

**AI:** the checks use no model. The optional Rovo agent and MCP tools receive file names, results and reasons for a request the person asks about, never a file. External MCP clients work only if an admin turns them on.

**Permissions and why**

| Permission | Used for |
| --- | --- |
| Read and write Jira work | Read attachments, store results, add the comment |
| Read and write service desk requests | The customer page and the first request |
| Manage Jira configuration | Only to create and remove a practice project on a site with no service project, for a site admin |
| App storage | The settings above |

## Support

The support address is the owner's to give before the listing is sent.

## Pricing

Free.
