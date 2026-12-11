## Real run, 10 December 2026: a faked value is refused, an approval passes

Run on the app's development site (version 5.29.0) through Jira's own REST API, on a new project BIGATE made for it. The
rule "A package version must be approved (Before Install)" was put on its move to Done. The work item BIGATE-1 was titled
"Approve left-pad 1.3.0".

| Step | Call or press | Answer |
| --- | --- | --- |
| 1. Move it to Done with nothing on it | `POST /rest/api/3/issue/BIGATE-1/transitions` | 400, status stays Backlog, "This package version is not approved in Before Install. Open the request there and approve it first." |
| 2. Write an approval value on the work item by hand | `PUT /rest/api/3/issue/BIGATE-1/properties/bi.approval` | 201 |
| 3. Move it to Done again | `POST .../transitions` | **400**, the same words. Status stays Backlog |
| 4. In Before Install, open the request for left-pad 1.3.0 and press "Approve 1.3.0" | the app's screen | approved |
| 5. Move it to Done again | `POST .../transitions` | **204**. Status: Done |

The sections below are from 9 December and an earlier build, whose rule was a Jira expression that read the value on the
work item. A person who could edit the work item could write that value. The rule is now a function of the app.

## Real run: the workflow validator refusing inside Jira

Run on 2026-12-09 on midknight-dev (Jira Cloud) with the production version of Before Install, through Jira's own REST API. A new throwaway project, BIVAL, was made for it, so no other project's workflow was touched. When the run ended the project, its workflow scheme and its workflow were deleted, and a read of each answered "not found".

| Step | Call | Answer |
| --- | --- | --- |
| 1. Read the rules the project's workflow offers | `GET /rest/api/3/workflows/capabilities?projectId=10024&issueTypeId=10009` | 200. The list of Forge rules holds "A package version must be approved (Before Install)", key `bi-approved` |
| 2. Add it to the Done transition | `POST /rest/api/3/workflows/update` with `{"ruleKey": "forge:expression-validator", "parameters": {"key": "ari:cloud:ecosystem::extension/fbcfdae7-babe-41a6-a89e-36ff84e2f964/cacd695f-3083-4876-b8c7-151f62e6b4ee/static/bi-approved", "config": ""}}` | 200. A read back of the workflow holds the validator on Done |
| 3. Make a request work item | `POST /rest/api/3/issue` | 201, BIVAL-1 |
| 4. Move it to Done with no approval on it | `POST /rest/api/3/issue/BIVAL-1/transitions` with transition 41 | **400** |
| 5. Read its status | `GET /rest/api/3/issue/BIVAL-1?fields=status` | Backlog. It did not move |
| 6. Put the approval record on it, in the shape the app writes | `PUT /rest/api/3/issue/BIVAL-1/properties/bi.approval` | 201 |
| 7. Move it to Done again | `POST /rest/api/3/issue/BIVAL-1/transitions` with transition 41 | **204**. Status: Done |

The body of the refusal in step 4, exactly as Jira sent it:

```json
{
  "errorMessages": [
    "This package version is not approved in Before Install. Open the request there and approve it first."
  ],
  "errors": {}
}
```

Step 6 was written by this run and not by the Approve button, because a button press needs a browser. The record has the same fields the app writes (name, version, fingerprint, approver, date, reasons), with the real fingerprint of yargs 18.0.0 from the npm registry. The full log of the calls is in validator-live.json.

## Real run: the rule checks the version and the state

Run on 2026-12-09 on midknight-dev with Jira's own expression evaluator (`POST /rest/api/3/expression/evaluate`), on a throwaway work item per case with the approval record written on it. The rule is the one in manifest.yml:

```text
issue.properties['bi.approval'] != null && issue.properties['bi.approval'].state == 'approved' && issue.properties['bi.approval'].fingerprint != null && issue.summary == 'Approve ' + issue.properties['bi.approval'].name + ' ' + issue.properties['bi.approval'].version
```

| Case | Work item summary | Lets the move through |
| --- | --- | --- |
| approved for this version | Approve yargs 18.0.0 | yes |
| no record | Approve yargs 18.0.0 | no |
| record is for another version | Approve yargs 18.0.1 | no |
| record is for a shorter number that starts the same | Approve yargs 18.0.10 | no |
| record says refused | Approve yargs 18.0.0 | no |
| record has no fingerprint | Approve yargs 18.0.0 | no |

The rule needs the record to be an approval (`state` is "approved"), to hold the fingerprint of the bytes, and to name the same package and version as the work item's own summary ("Approve <package> <version>", the words the app writes). The first version of the rule only checked that a record existed. A string method such as endsWith is not in Jira's expressions (the evaluator named the ones that are), so the check is an exact match.

The six work items of this run (BIDEMO2-6 to BIDEMO2-11, label validator-test-9dec) could not be deleted: the starter project gives its maker no right to delete work items. They are in the starter project of Before Install on midknight-dev and need a person with that right.

## Real run: the Approve button, then the workflow (9 Dec 2026)

This used a second throwaway project, made again under the key BIVAL after the first one was deleted. On the real site midknight-dev a person pressed "Approve 18.0.0" in the app for yargs 18.0.0 (request BIVAL-1) and gave three reasons. The approval record on the work item then read state approved, the registry fingerprint and three reasons. Moving BIVAL-1 to Done returned HTTP 204 and the status read Done.

Request BIVAL-2 (yargs 18.1.0) was not approved. Moving it to Done returned HTTP 400 with "This package version is not approved in Before Install. Open the request there and approve it first." and the status stayed Backlog.

The exact calls and answers are in `docs/submission/before-install/records/approve-button-run-2026-12-09.txt` and are copied into TEST-RUN.md. The pictures are stills 22 and 23 in the stills folder.
