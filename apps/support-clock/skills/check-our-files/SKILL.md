---
name: check-our-files
description: Before you choose or keep a runtime in a project file, check it against its end of support and the team's own decisions. Written for coding agents.
allowed-tools: check-a-file support-status open-exceptions
---

# Check our files

Do this before you write or change a Dockerfile, a package.json, a .nvmrc, a runtime.txt or an app manifest.

1. Call `check-a-file` with the file name and the whole text of the file.
2. Report the first line word for word. Then give each runtime its `answer` word for word, with its place in the file.
3. An answer that names who signed covers that one entry only, until that day. Do not treat it as support: nothing is fixed by its maker.
4. A runtime whose answer starts with "Do not" should not be added. Offer the release the answer names, or another that `support-status` shows as supported, and let the person choose.
5. For anything under `unread`, say that it could not be matched. Never guess its date.
6. Nothing is saved by this check.
7. If the person asks what is already signed for, call `open-exceptions` and give each entry with its name and end date as it is written.
