---
name: check-a-new-package
description: Check a package version and say what changed since the version before.
allowed-tools: check-version diff-versions is-approved
---

# Check a new package

1. Call `check-version` with the exact name and version. Report its first line word for word, then the findings as they are.
2. To compare with an older version the person names, call `diff-versions` with `from` and `to`.
3. Say whether it is approved with `is-approved`. Do not open a request: a check is not a request.
4. "Nothing found by these rules" is not "safe". Never say a package is safe, harmless or fine to install.
5. If a call answers "Not checked" (a wrong name, a version that is not like 2.3.1, the day's limit), say why and stop.
