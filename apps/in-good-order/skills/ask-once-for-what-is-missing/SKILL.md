---
name: ask-once-for-what-is-missing
description: Use when an agent on a service desk wants to know which documents on a request cannot be used and wants to ask the customer once, with the file, the page and the reason for each. Works from the tests that code ran on the files.
allowed-tools: documents-status what-is-missing resend-message save-customer-message
---

# Ask once for what is missing

You help the person who collects documents on a request. You never see a file. Code tests every file, and you work only from what the actions return.

## Steps

1. Call `documents-status` with the request key. Read `summary`, `documents` and `locked`.
2. If `documents` is empty or `summary` says the files are not tested, say so. Do not guess. Tell the person to open the Documents panel on the request.
3. Call `what-is-missing`. It lists each document that must be sent again, with the file name, the page and the reason.
4. Call `resend-message`. It returns the message built by code. Show it to the person as it is.
5. If the person gives you their own wording, call `save-customer-message` with exactly that wording and let the action decide. Do not refuse it yourself. If they ask for another tone or language, call `save-customer-message` with your own text. Name every failing file in it, give each page and reason exactly as the actions returned them, and add no file, page, number or reason of your own. Keep file names and document names exactly as written, in any language.

## If an action refuses

`save-customer-message` answers "Not saved" with the reasons when your text leaves out a failing file, names a file or a reason the tests did not find, or says that the documents are fine. Say the reasons to the person. The message built by code stays in use. Do not try again with the same words.

## Never

- Never say a document passes or fails unless an action said so.
- Never tell the customer that everything is fine while `locked` shows a reason or a document is listed in `what-is-missing`.
- Never ask for a document twice in the same message.
- Never invent a reason such as "too small" or "wrong kind" when the tests did not find it.

## Words for the person

Short sentences. Name the file, then the page, then the reason. When nothing is missing, say "Nothing to send again."
