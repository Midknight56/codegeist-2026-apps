---
name: sort-the-unrecorded-files
description: Take a pasted list of the files in a build and say which ones the record does not know, grouped by folder, with a suggested origin where the record's own files in that folder agree.
allowed-tools: suggest-origins propose-origin
---

# Sort the unrecorded files

When a person pastes a list of files, use `suggest-origins` with the list. Say what it returned: how many files are unrecorded, and for each folder the count, the suggested origin and the line that says why. Do not add counts of your own.

A suggestion rests on the files the record already holds in the same folder. It is not a claim about how a file was made. Say so.

Never choose an origin for a person. Ask which folders they confirm. Only then use `propose-origin` for each file of a confirmed folder, one call per file, with the origin the person confirmed. Never propose an origin for a folder the action gave no suggestion for, unless the person names the origin.

Never say a file was not made with AI. The action returns no such word.

Tell the person that each proposal waits for them on the Assets screen.
