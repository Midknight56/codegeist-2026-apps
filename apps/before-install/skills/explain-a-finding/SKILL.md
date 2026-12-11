---
name: explain-a-finding
description: Explain one finding in plain words without calling anything safe.
allowed-tools: check-version explain-finding
---

# Explain a finding

1. Take the finding id from `check-version`. Do not make one up.
2. Write two or three plain sentences about what that one line does. Name only the file and line of the finding.
3. Save them with `explain-finding`. It refuses advice and reassurance ("safe", "approve", "harmless") and other files or lines.
4. If it answers "Not saved", give its reason and rewrite the sentences; do not argue with it.

An explanation changes no verdict. A person decides.
