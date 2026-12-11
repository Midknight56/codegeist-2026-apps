# Step Out: test run, steps inside Forge and real data runs

Made by `tools/test-run-bz.py` on 2026-12-10 03:10 UTC, from a fresh run. Nothing is written when a test fails.

## Tests, run fresh

| Package | Folder | Passed | Failed |
| --- | --- | --- | --- |
| Engine (name matching, open declaration rule, deputy order, route check, look back, supplier list check) | `packages/engines/step-out` | 128 | 0 |
| App (the Forge app: panel, workflow rule, register, Rovo actions, MCP tools) | `apps/step-out` | 362 | 0 |
| **All** | | **490** | **0** |

Per file:

| File | Tests |
| --- | --- |
| `packages/engines/step-out/test/actions.test.ts` | 7 |
| `packages/engines/step-out/test/more-near-names.test.ts` | 6 |
| `packages/engines/step-out/test/names-and-dates.test.ts` | 26 |
| `packages/engines/step-out/test/near-names-real.test.ts` | 22 |
| `packages/engines/step-out/test/security.test.ts` | 6 |
| `packages/engines/step-out/test/step-out.test.ts` | 42 |
| `packages/engines/step-out/test/supplier-list.test.ts` | 11 |
| `packages/engines/step-out/test/trading-names.test.ts` | 8 |
| `apps/step-out/test/agent-actions.test.ts` | 8 |
| `apps/step-out/test/agent-note.test.ts` | 2 |
| `apps/step-out/test/arrivals-and-blocking.test.ts` | 21 |
| `apps/step-out/test/conflict-validator.test.ts` | 16 |
| `apps/step-out/test/emptysite.test.ts` | 21 |
| `apps/step-out/test/enforcement.test.ts` | 13 |
| `apps/step-out/test/fail-closed.test.ts` | 5 |
| `apps/step-out/test/fair-use.test.ts` | 12 |
| `apps/step-out/test/graph-call.test.ts` | 1 |
| `apps/step-out/test/graph-is-off.test.ts` | 2 |
| `apps/step-out/test/graph-names.test.ts` | 3 |
| `apps/step-out/test/hand-over-order.test.ts` | 16 |
| `apps/step-out/test/heldout-numbers.test.ts` | 5 |
| `apps/step-out/test/log-and-names.test.ts` | 27 |
| `apps/step-out/test/near-names-and-reminders.test.ts` | 12 |
| `apps/step-out/test/near-names.test.ts` | 11 |
| `apps/step-out/test/no-way-back-in.test.ts` | 14 |
| `apps/step-out/test/nobody-can-probe.test.ts` | 11 |
| `apps/step-out/test/one-click-rule.test.ts` | 11 |
| `apps/step-out/test/one-name.test.ts` | 4 |
| `apps/step-out/test/permissions.test.ts` | 3 |
| `apps/step-out/test/personal-data.test.ts` | 4 |
| `apps/step-out/test/presentation.test.ts` | 12 |
| `apps/step-out/test/race-and-handover.test.ts` | 6 |
| `apps/step-out/test/recheck.test.ts` | 5 |
| `apps/step-out/test/sample-case.test.ts` | 8 |
| `apps/step-out/test/sample-look-back-label.test.ts` | 3 |
| `apps/step-out/test/screen-words.test.ts` | 7 |
| `apps/step-out/test/security.test.ts` | 26 |
| `apps/step-out/test/supplier-list-check.test.ts` | 7 |
| `apps/step-out/test/undo-hand-over.test.ts` | 11 |
| `apps/step-out/test/validator-could-not-read.test.ts` | 5 |
| `apps/step-out/test/warnings-and-door.test.ts` | 23 |
| `apps/step-out/test/why-that-deputy.test.ts` | 5 |
| `apps/step-out/test/write-up-agrees.test.ts` | 16 |
| `apps/step-out/test/write-up-top.test.ts` | 6 |

Every test by name is in `PROOF.md` in this folder.

## Steps run inside Forge

Copied from `PROOF.md`. The self check is a secured test function of the app that is removed from the production copy. It was run after the last code change of the day.

Run on 9 December 2026, on the development site, by the app's own self check (a secured test function that is removed from the production copy).

#### The self check inside Forge: 21 of 21 steps passed

| | Step | What came back |
| --- | --- | --- |
| pass | the look back line | 41 approvals this quarter. 3 were made by a person with a declared interest. |
| pass | Northwind, as the keeper | Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead. |
| pass | declarations are kept apart per person | another account reads 0 |
| pass | the person who must step out sees why | You must step out. You declared a 12% share in Acme on 3 Mar 2026. Hand over: the person who decides is set by the register keeper. |
| pass | someone else sees nothing before the hand over | {"key": "ITS-6338", "counterparty": "Acme Ltd", "counterpartySource": "property", "approvers": ["selftest-a", "selftest-b"], "needed": 1, "line": "", "mustStepOut": false, "viewerIsKeeper": false, "valid": true, "deci... |
| pass | the keeper sees the reason | selftest-a must step out. Declared a 12% share in Acme on 3 Mar 2026. selftest-b decides instead. |
| pass | hand over: the approver is the other one, and the person who left is not shown the list | {"approvers": ["selftest-b"], "line": "Handed over. The person who decides is set by the register keeper."} |
| pass | Jira runs the workflow rule on this work item: it refuses the one who stepped out and allows the other | {"steppedOut": false, "stayed": true} |
| pass | after a person's hand over others see only that an approver stepped out | An approver stepped out. The person who decides is set by the register keeper. |
| pass | must-i-step-out answers for the caller | You declared a 12% share in Acme on 3 Mar 2026. |
| pass | declare-interest refuses a kind that is not one of the six, and saves nothing | Not saved. The kind must be one of: ownership, relative, former-employer, paid-by, outside-business, other. Nothing was saved. |
| pass | propose-same-name refuses a person who is not the keeper | Not saved. Only the keeper may propose that two names are one firm. Nothing was saved. |
| pass | who-can-approve gives a person who is not affected only the one allowed line | An approver stepped out. The person who decides is set by the register keeper. |
| pass | the note names no reason | comment checked |
| pass | the account is in the report while data is stored, and gone after the erase | {"before": 4, "after": 3} |
| pass | hand over by itself, with no click: the approver with the interest is taken off, kept out, noted and logged | {"approvers": ["selftest-b"], "logged": ["automatic"]} |
| pass | one press puts the rule on the new project’s own workflow | Done. In Step Out self test, a person who stepped out can no longer move a work item into Done. |
| pass | Jira refuses the move into Done to the one who stepped out | {"status": 400, "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"} |
| pass | and lets the same move through when it was somebody else who stepped out | {"status": 204} |
| pass | the temporary project is removed | STOCHK |
| pass | the temporary work item is removed | ITS-6338 |

## Live check of the function validator

A site admin added the validator "Approver with a declared interest cannot move this (Step Out)" by hand to the transition "Mark as done" of the workflow "ITS: Jira Service Management default workflow" on the development site. The self check then made a work item in that project, with nobody pressing Hand over, and tried to move it to Done. The answers, as Jira gave them:

| | Step | What came back |
| --- | --- | --- |
| pass | Jira refuses the conflicted approver with no Hand over | `{"status": 400, "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"}` |
| pass | the approver list is unchanged and nothing was written to stepout.excluded | `{"excludedStatus": 404}` |
| pass | and lets the same approver through when the vendor is a firm nobody declared | `{"status": 204}` |

Raw answer (`docs/reports/step-out/selftest-conflict-live.json`):

```json
{
 "ok": true,
 "steps": [
  {
   "step": "Jira refuses the conflicted approver with no Hand over",
   "ok": true,
   "detail": {
    "status": 400,
    "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"
   }
  },
  {
   "step": "the approver list is unchanged and nothing was written to stepout.excluded",
   "ok": true,
   "detail": {
    "excludedStatus": 404
   }
  },
  {
   "step": "and lets the same approver through when the vendor is a firm nobody declared",
   "ok": true,
   "detail": {
    "status": 204
   }
  }
 ]
}
```

## Live check of the one press (the app adds the function validator itself)

On the development site, on a project (Commercial Legal Service Desk) that was not enforced, the self check pressed the one press, read the status, asked Jira to move a work item with a conflicted approver to Done with no Hand over, and then took the rule off. The answers, as Jira gave them:

| | Step | What came back |
| --- | --- | --- |
| pass | the project is not enforced before the press | `{"enforced": false, "message": "Not enforced: Jira does not yet stop a person with a declared interest who never presses Hand over. A site admin adds the rule in Settings and privacy, step 3."}` |
| pass | the press adds the rule | `"Done. In Commercial Legal Service Desk, a person who stepped out can no longer move a work item into Done."` |
| pass | the project reads as enforced | `{"enforced": true, "message": "Enforced: a person who declared an interest cannot move a work item here into Done, whether or not they pressed Hand over."}` |
| pass | Jira refuses with no Hand over (400), and lets a firm nobody declared through (204) | `[{"step": "Jira refuses the conflicted approver with no Hand over", "ok": true, "detail": {"status": 400, "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"}}, {"step": "the approver list is unchanged and nothing was written to stepout.excluded", "ok": true, "detail": {"excludedStatus": 404}}, {"step": "and lets the same approver through when the ve` |
| pass | taking the rule off puts the project back | `{"off": "Done. The rule is off in Commercial Legal Service Desk.", "status": {"enforced": false, "message": "Not enforced: Jira does not yet stop a person with a declared interest who never presses Hand over. A site admin adds the rule in Settings and privacy, step 3."}}` |

Raw answer (`docs/reports/step-out/selftest-enforce-live.json`):

```json
{
 "ok": true,
 "steps": [
  {
   "step": "the project is not enforced before the press",
   "ok": true,
   "detail": {
    "enforced": false,
    "message": "Not enforced: Jira does not yet stop a person with a declared interest who never presses Hand over. A site admin adds the rule in Settings and privacy, step 3."
   }
  },
  {
   "step": "the press adds the rule",
   "ok": true,
   "detail": "Done. In Commercial Legal Service Desk, a person who stepped out can no longer move a work item into Done."
  },
  {
   "step": "the project reads as enforced",
   "ok": true,
   "detail": {
    "enforced": true,
    "message": "Enforced: a person who declared an interest cannot move a work item here into Done, whether or not they pressed Hand over."
   }
  },
  {
   "step": "Jira refuses with no Hand over (400), and lets a firm nobody declared through (204)",
   "ok": true,
   "detail": [
    {
     "step": "Jira refuses the conflicted approver with no Hand over",
     "ok": true,
     "detail": {
      "status": 400,
      "said": "{\"errorMessages\":[\"You stepped out of this decision. Someone else must make this change.\"],\"errors\":{}}"
     }
    },
    {
     "step": "the approver list is unchanged and nothing was written to stepout.excluded",
     "ok": true,
     "detail": {
      "excludedStatus": 404
     }
    },
    {
     "step": "and lets the same approver through when the vendor is a firm nobody declared",
     "ok": true,
     "detail": {
      "status": 204
     }
    }
   ]
  },
  {
   "step": "taking the rule off puts the project back",
   "ok": true,
   "detail": {
    "off": "Done. The rule is off in Commercial Legal Service Desk.",
    "status": {
     "enforced": false,
     "message": "Not enforced: Jira does not yet stop a person with a declared interest who never presses Hand over. A site admin adds the rule in Settings and privacy, step 3."
    }
   }
  }
 ]
}
```

## Real data runs

Each file below is in this folder. Its first part is copied here; the rest (method, limits, what it does not show) is in the file.

### `REAL-REGISTERS.md`

# Step Out on real public lists: declared interests against payments to suppliers

Read on 8 and 9 December 2026. Nothing here names a person or a firm.

**Headline.** Five English NHS bodies publish two lists on their own web sites: the firms their staff declared an interest in, and the
suppliers they paid. Step Out's own name matching, run on both lists, found **138 declarations (65 firms) where a declared firm is a supplier
the same body paid**, and **133 more (103 firms) where the names are close and the keeper would be asked**. Counting the near names the
earlier code missed, the two steps together now catch about 82% of the same-firm pairs, up from about 58%. A match is not wrongdoing: NHS
bodies manage declared interests in the open, and the files do not say who approved a payment. It is the case Step Out exists for: a person's
declared firm is the vendor on an approval.

### `REAL-REGISTERS-HELDOUT.md`

# Step Out's near names on bodies it was not tuned on

9 December 2026. The near name step (`looksLike`) was rewritten after reading pairs from five NHS bodies (REAL-REGISTERS.md), so its 82% there is measured on the pairs it was
fixed for. This is the same check on two other bodies. Nothing here names a person.

**Headline.** On Chelsea and Westminster, a body no rule was made from, the two steps together caught **14 of 22** same-firm names (**64%**, an upper bound), and every near
name they raised was worth asking (6 of 6). On The Christie the first read caught 7 of 12 (58%); a trading name rule was then added from that body's own misses, and it caught
8 of 12 (67%) on the same pairs, which is no longer a held-out number.

## Files in this folder

* `PROOF.md`
* `REAL-REGISTERS.md`
* `REAL-REGISTERS-HELDOUT.md`
* `real-registers-sources.json`
* `real-registers-heldout-sources.json`
* `selftest-conflict-live.json` (raw answer of a live run on the development site)
* `selftest-enforce-live.json` (raw answer of a live run on the development site)
