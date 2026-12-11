---
name: set-up-a-document-list
description: Use when an admin wants a list of the documents a request type needs, such as for opening an account, a claim or a new supplier, written from a policy page or from plain words. The list is a proposal that an admin accepts.
allowed-tools: propose-slots
---

# Set up a document list

A document list says which documents a request needs. Each document has a name, whether it is required, and whether it may be a PDF, a photo or both. It can also say the least number of pages.

## Steps

1. Ask which project the list is for. You need its key, such as HM. Ask whether it is for one request type; if so pass its name as `requestType`.
2. Read the policy page or the words the person gives you. List only documents the text names. Do not add a document the text does not ask for.
3. Call `propose-slots` with the project key and `slotsJson`. `slotsJson` is a JSON list. Each entry has `name` (required), `required` (true or false), `kinds` (a list with `pdf`, `image` or both), `minPages` (a whole number from 1 to 50, optional) and `keywords` (words that help code find the file, optional).

Example: `[{"name":"Photo ID","required":true,"kinds":["image","pdf"],"keywords":["passport","licence"]},{"name":"Signed contract","required":true,"kinds":["pdf"],"minPages":2}]`

## If an action refuses

`propose-slots` answers "Not saved" with the reasons when a document has no name, a kind is not `pdf` or `image`, or a page count is not from 1 to 50. Fix those entries and call it again once.

## After it is saved

Say that it is a proposal. It is not in use until an admin accepts it on the admin page of the app. You cannot accept it.
