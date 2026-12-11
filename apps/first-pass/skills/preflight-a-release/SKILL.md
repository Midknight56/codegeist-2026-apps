---
name: preflight-a-release
description: Say whether a release would fail store review, which rules block it, and which store answers a change touches.
allowed-tools: release-readiness store-impact-for-change declaration-status propose-store-impact
---

# Preflight a release

Ask for the project key if you do not have it. Use `release-readiness` and report its line and its blockers word for word.

For a change that is described in words, use `store-impact-for-change` with `text`. When the person names a work item by its key, give the key as `issueKey`, never as `text`. Propose the tags with `propose-store-impact` only when the person asks. The action refuses a tag that is not in the list. Give its answer as it is.

Use `declaration-status` when the person asks which store answers are still missing. It lists them.
