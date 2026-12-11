# Before Install: Marketplace listing

## Name

Before Install

## Tagline

See what a new package version runs at install before you approve it.

## Summary

Before Install reads an npm package version and the one before it as text, shows what is new and what runs at install, and records approval for that exact version.

## More details

A package update can start running code on your machine the moment you install it.

Name a package and a version. Before Install downloads it and the version before, reads the files as text and never runs them. 16 rules show each line they found, marked new or was there before, with a check against the public list of known bad packages.

Approval needs a reason for every finding, comes from a Jira administrator, and covers that exact version. Requests live as work items. Drop a lockfile to see which versions were never approved.

Ask the Before Install agent in Rovo to check a version or ask for approval. Rules in code make every finding.

It never says a package is safe. It says what it found and what it did not look for.

## Highlights

### Highlight 1

Title: What changed, line by line

Summary: Each finding names the file and line, and says whether it is new in this version or was there before.

Caption: A checked version with its findings.

Screen to capture (not listing text): The starter request for the 2.3.1 version, opened

### Highlight 2

Title: Approval with reasons

Summary: Nothing is approved until every finding has a reason. The approval is recorded on the work item for that exact version.

Caption: The list of approved versions.

Screen to capture (not listing text): Approved tab after one approval

### Highlight 3

Title: Check a whole lockfile

Summary: Drop a lockfile to find versions that are not approved or are on the known bad list. Only names and versions leave your browser.

Caption: The lockfile report.

Screen to capture (not listing text): Lockfile tab with a lockfile chosen

## Release summary

First release: package checks and approvals inside Jira.

## Permissions, one reason each

* `read:jira-work`: Reads projects and the request work items.
* `write:jira-work`: Makes request work items and records approvals on them.
* `read:jira-user`: Records who approved, and keeps that name current.
* `manage:jira-configuration`: Makes and removes the starter project.
* `read:graph:issue:jira`: Finds what is linked to a request.
* `read:graph:pull-request:external`: Shows linked pull requests.
* `report:personal-data`: Reports stored account ids to Atlassian every week, so closed accounts are erased.
* `storage:app`: Keeps the app's own records in Atlassian's storage for your site.

## Outside services

* registry.npmjs.org: Receives package names and versions, to download what you check.
* api.osv.dev: Receives package names and versions, to ask whether they are known to be bad.

## Third party account needed

No.
