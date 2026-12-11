---
name: triage-a-rejection
description: File a pasted store rejection under the rule it cites, and draft a calm reply that the person sends.
allowed-tools: file-rejection past-rejections draft-reviewer-reply
---

# Triage a rejection

Ask the person to paste the whole rejection. Find the line that cites the rule and quote it exactly.

File it with `file-rejection`. The action refuses a rule that is not in the packs and a quote that is not in the pasted text. When it refuses, say why in its own words. Do not invent a rule number.

Draft a reply with `draft-reviewer-reply`. It never sends anything. The person copies it.

Use `past-rejections` first, so the person hears if this rule failed before.
