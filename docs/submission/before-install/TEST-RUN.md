# Test run

Run on 2026-12-10 (UTC) with `npx vitest run apps/before-install packages/engines/before-install`: 486 passed, 0 not passed, in 50 files.

| Folder | Files | Passed | Not passed |
| --- | --- | --- | --- |
| apps/before-install | 31 | 234 | 0 |
| packages/engines/before-install | 19 | 252 | 0 |

| File | Passed |
| --- | --- |
| apps/before-install/test/approved-screen-words.test.ts | 2 |
| apps/before-install/test/build-guard-and-lines.test.ts | 8 |
| apps/before-install/test/by-risk.test.ts | 4 |
| apps/before-install/test/compare-and-approval.test.ts | 15 |
| apps/before-install/test/doc-counts.test.ts | 6 |
| apps/before-install/test/enforcement-note.test.ts | 2 |
| apps/before-install/test/fair-use.test.ts | 11 |
| apps/before-install/test/filters.test.ts | 3 |
| apps/before-install/test/forget.test.ts | 2 |
| apps/before-install/test/guide-and-presentation.test.ts | 12 |
| apps/before-install/test/kept-reasons.test.ts | 3 |
| apps/before-install/test/long-lists-and-words.test.ts | 13 |
| apps/before-install/test/next-action.test.ts | 7 |
| apps/before-install/test/no-film-tools.test.ts | 1 |
| apps/before-install/test/npm-names-in-pictures.test.ts | 2 |
| apps/before-install/test/one-reason.test.ts | 5 |
| apps/before-install/test/one-way-in.test.ts | 4 |
| apps/before-install/test/plain-findings.test.ts | 5 |
| apps/before-install/test/presentation-names.test.ts | 2 |
| apps/before-install/test/project-gone.test.ts | 4 |
| apps/before-install/test/real-package.test.ts | 4 |
| apps/before-install/test/recheck.test.ts | 4 |
| apps/before-install/test/rights-and-panel.test.ts | 7 |
| apps/before-install/test/rovo.test.ts | 18 |
| apps/before-install/test/scopes.test.ts | 6 |
| apps/before-install/test/server.test.ts | 66 |
| apps/before-install/test/styles.test.ts | 1 |
| apps/before-install/test/text.test.ts | 5 |
| apps/before-install/test/way-back.test.ts | 1 |
| apps/before-install/test/worked-card.test.ts | 2 |
| apps/before-install/test/workflow-validator.test.ts | 9 |
| packages/engines/before-install/test/advice-and-personal-data.test.ts | 10 |
| packages/engines/before-install/test/approval-integrity.test.ts | 10 |
| packages/engines/before-install/test/build-guard-lockfiles.test.ts | 11 |
| packages/engines/before-install/test/bytes-and-lockfiles.test.ts | 6 |
| packages/engines/before-install/test/comments-and-types.test.ts | 10 |
| packages/engines/before-install/test/decisions-and-obfuscation.test.ts | 6 |
| packages/engines/before-install/test/engine.test.ts | 47 |
| packages/engines/before-install/test/github-and-install-commands.test.ts | 8 |
| packages/engines/before-install/test/hostile-archives.test.ts | 28 |
| packages/engines/before-install/test/hostile-code.test.ts | 31 |
| packages/engines/before-install/test/malware-advisories.test.ts | 6 |
| packages/engines/before-install/test/numeric-addresses.test.ts | 6 |
| packages/engines/before-install/test/own-version.test.ts | 5 |
| packages/engines/before-install/test/pnpm.test.ts | 2 |
| packages/engines/before-install/test/real-noise.test.ts | 10 |
| packages/engines/before-install/test/registry-limits.test.ts | 4 |
| packages/engines/before-install/test/rules.test.ts | 41 |
| packages/engines/before-install/test/sample-lock.test.ts | 5 |
| packages/engines/before-install/test/split-words.test.ts | 6 |

## What ran where

Every test above runs in Node with Vitest, against a fake Jira, a fake Forge and saved copies of registry files: they are mocks. The "Real run" sections below are not: one reads the live npm registry, two read saved copies of real packages, and four were on a live Jira site (among them the workflow rule refusing, written in VALIDATOR-LIVE.md, with six cases of the rule checked in Jira's own expression evaluator).

## Real run: A real listed incident whose files are still on the registry: fsevents 1.2.10 (public list entry MAL-2023-462) and its fix 1.2.11, read from the live registry

Command: `npx vite-node apps/before-install/tools/real-incident-run.ts`, run on 2026-12-10.

```text
The public list, asked for fsevents 1.2.10 and 1.2.11: listed 1.2.10 (MAL-2023-462); unread 0.

fsevents 1.2.9 to 1.2.10: fsevents 1.2.10: 38 things found. 2 are new since 1.2.9. A script runs at install. (38 found, 2 new)
  NEW  K1 (public list)  MAL-2023-462: Malicious code in fsevents (npm)
  old  X1 at install install.js:2  var spawn = require('child_process').spawn;
  old  X1 at install install.js:5  var child = spawn(require.resolve('node-pre-gyp/bin/node-pre-gyp'), args, options);
  old  I1 package.json:17  "install": "node install"

fsevents 1.2.10 to 1.2.11: fsevents 1.2.11: 36 things found. 2 are new since 1.2.10. A script now runs at install. (36 found, 2 new)
  NEW  I1 package.json:1  "install": "node-gyp rebuild"
  NEW  D1 package.json:7  "bindings": "^1.5.0"
```

## Real run: Two real updates read from saved registry copies

Command: `npx vite-node apps/before-install/tools/real-update-run.ts`, run on 2026-12-10.

```text
yargs 18.0.0: 3 things found. 2 are new since 17.7.3. (3 found, 2 new, 2 file-list notes not counted). The package holds 56 code and data files with 5184 lines.
  NEW  S1 (files)  1 file added: locales/he.json
  NEW  S1 (files)  6 files removed: yargs, build/index.cjs, index.cjs, yargs.cjs, helpers/index.js, yargs.mjs
  NEW  M1 (registry record)  published by "oss-bot"; the version before (17.7.3) was published by "account AM"
  old  N1 build/lib/yargs-factory.js:592  'https://yargs.js.org/docs/#api-reference-version',
  NEW  N1 lib/platform-shims/browser.mjs:4  import cliui from 'https://unpkg.com/cliui@8.0.1/index.mjs'; // eslint-disable-line
esbuild 0.25.12: 11 things found. 0 are new since 0.25.11. A script runs at install. (11 found, 0 new, 1 file-list notes not counted). The package holds 4 code and data files with 3296 lines.
  old  I2 install.js  reached from the postinstall script
  old  X1 install.js:94  var child_process = require("child_process");
  old  X1 install.js:102  stdout = child_process.execFileSync(command.shift(), command, {
  old  X1 install.js:120  os3 = "macOS " + child_process.execFileSync("sw_vers", ["-productVersion"]).toString().tri
  old  E1 install.js:180  const env = { ...process.env, npm_config_global: void 0 };
  old  X1 install.js:186  child_process.execSync(
  old  X1 install.js:216  require('child_process').execFileSync(${pathString}, process.argv.slice(2), { stdio: 'inhe
  old  N1 lib/main.js:1715  feature: https://yarnpkg.com/configuration/yarnrc/#supportedArchitectures
  old  X1 lib/main.js:1787  var child_process = require("child_process");
  old  X1 lib/main.js:1978  let child = child_process.spawn(command, args.concat(`--service=${"0.25.12"}`, "--ping"), 
  old  X1 lib/main.js:2082  let stdout = child_process.execFileSync(command, args.concat(`--service=${"0.25.12"}`), {
  old  I1 package.json:10  "postinstall": "node install.js"
```

## Real run: The whole loop once on a real update: esbuild 0.25.12 approved, the build script on a lock file that still holds 0.25.11

Command: `npx vite-node apps/before-install/tools/closed-loop-real.ts`, run on 2026-12-10.

```text
esbuild 0.25.12: 11 things found. 0 are new since 0.25.11. A script runs at install.
Findings needing a reason: 11
Line for package.json:
"allowScripts": {
  "esbuild@0.25.12": true
}
Build script on a lock file that still holds esbuild 0.25.11 (exit 1):
Before Install: 1 to decide.
esbuild 0.25.11: runs a script at install and has no approval
```

## A real run on a real Jira site

Done by hand on a free developer site. A record names its picture where there is one.

### The record approve-button-run-2026-12-09.txt

```text
Before Install, run on the real Jira site midknight-dev, 9 Dec 2026.
The test project BIVAL has the rule on its Done transition. BIVAL-1 is "Approve yargs 18.0.0", BIVAL-2 is "Approve yargs 18.1.0".
The Approve button was pressed in the app by a person, for yargs 18.0.0 only (not by a REST call).

Read the approval record on BIVAL-1 (written by the Approve button)
  GET /rest/api/3/issue/BIVAL-1/properties/bi.approval -> HTTP 200
  state=approved, name=yargs, version=18.0.0, fingerprint=sha512-4UEqdc2RYGHZc7Doy..., reasons=3, recorded by the app

BIVAL-2 (yargs 18.1.0, not approved): move to Done
  POST /rest/api/3/issue/BIVAL-2/transitions -> HTTP 400
  Jira said: This package version is not approved in Before Install. Open the request there and approve it first.

BIVAL-2 status after the refusal
  GET /rest/api/3/issue/BIVAL-2?fields=status -> HTTP 200
  status: Backlog

BIVAL-1 (yargs 18.0.0, approved by the button): move to Done
  POST /rest/api/3/issue/BIVAL-1/transitions -> HTTP 204
  (no body)

BIVAL-1 status
  GET /rest/api/3/issue/BIVAL-1?fields=status -> HTTP 200
  status: Done
```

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
