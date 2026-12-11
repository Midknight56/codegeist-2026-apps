# Before Install: a guide for the judge

## What you will see

A package update that says "fixes" and now runs a script at install that reads every key on the machine. You refuse it, approve another with reasons, and get the line that guards a build.

## Install

1. Open the installation link from the submission, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site, then choose Jira. Accept the permissions the app asks for.
3. Open Before Install from the Apps menu. The screen says "Approve a package with evidence." It reads public package files and the public list of malicious packages. No outside account is needed.

## The short path

1. Open Before Install from the Apps menu and press "Create a starter project and load it".
2. Open the garden-utils 2.3.1 request: a script now runs at install, with its file and line.
3. Type why in "Reason to refuse" and press "Refuse": the same words are on the work item.
4. Open the garden-seed-index request, give its two findings a reason, press "Approve 1.0.1", then open "Approved": the line your build is guarded by.
5. Open "Check", type yargs and 18.0.0 and press "Check": a real update with 3 findings, 2 of them new since 17.7.3, not the whole package.

## The full walk

1. Press "Create a starter project and load it". Or choose one of your own projects under "Or use a project you already have" and press "Load the starter data".
   Expect: "Making the sample." Then 4 requests as work items. garden-utils is a made up package inside the app; it is never fetched from the registry. esbuild is a real one.
2. Open the garden-utils 2.3.1 request.
   Expect: "garden-utils 2.3.1: 6 things found. 5 are new since 2.3.0. A script now runs at install." Each finding shows its file and line. Under "Approval", one reason is already filled in from the approval of 2.3.0, for the line that did not change.
3. This one should not be installed. Under the findings, type why in "Reason to refuse" and press "Refuse".
   Expect: "Refused by" you, with the reason. The same words are a comment on the work item.
4. Open "Requests" and the garden-seed-index 1.0.1 request. Press "Approve 1.0.1" with the boxes empty.
   Expect: "Not saved. Every finding needs a reason." Two findings: a script at install, and a command it runs.
5. Give each finding its own reason and press "Approve 1.0.1".
   Expect: "Approved for garden-seed-index 1.0.1" with both reasons.
6. Open "Approved".
   Expect: The line for npm: "allowScripts": { "garden-seed-index@1.0.1": true }. Under it, "Guard your build" copies the approved list and a short script that fails a build on anything not approved. The picture docs/submission/before-install/stills/19-from-a-yes-to-a-failed-build.png shows what it prints then.
7. Open "Requests" and the esbuild 0.25.12 request. This reads the real package from the public registry.
   Expect: "esbuild 0.25.12: 11 things found. 0 are new since 0.25.11. A script runs at install." Under it: "Nothing new since 0.25.11. Every line below was there before." Under "Approval" one box takes a reason for all 11 lines: type one and press "Approve 0.25.12, nothing new".
8. Open "Check", type yargs and 18.0.0 and press "Check". This also reads a real package from the public registry.
   Expect: "yargs 18.0.0: 3 things found. 2 are new since 17.7.3." A different publisher and one outside address, so a reviewer has two lines to read, not the whole package.

### If you have more time (optional)

If the npm registry or the public list of malicious packages cannot be reached, the app says so on the screen and keeps nothing: try again later. Steps 1 to 8 need neither, because they use the built in examples.

9. Open "Lockfile" and, under "Or use a sample lockfile:", press "package-lock.json".
   Expect: "6 versions. 2 approved. 4 with no approval." The refused version is listed as an install script no approval covers.
10. Open "Check", type left-pad and 1.3.0, and press Enter. This reads the public package.
   Expect: A line saying how many things were found and how many are new since the version before, with each file and line. It never says "safe".
11. Then type 1.0.0 in "Compare with" and press Enter.
   Expect: The same version read against 1.0.0. No approval form: a decision is made against the version before.
12. On "Check", type flatmap-stream and 0.1.1 and press Enter.
   Expect: "on the public list of malicious packages. The registry no longer holds this version, so no file was read." It cannot be approved. ua-parser-js 0.7.29 answers the same way.
13. Save a file named package.json holding {"allowScripts":{"garden-utils@2.3.1":true,"esbuild":true}} and drop it on "Lockfile".
   Expect: Two lines: no approval for garden-utils 2.3.1, and esbuild allows every version.
14. Open the garden-utils 2.3.1 request again and press "Look at" under "Enters the code here".
   Expect: The pull requests or linked work items of the request, read as you. On a new project: "Nothing linked to this request."
15. Open the work item of the garden-utils 2.3.1 request and add the Before Install panel from the apps button of that work item.
   Expect: The summary line, the new findings and "refused", with who and when.
16. Open the Rovo chat and pick the agent "Before Install". Ask: "Check garden-utils 2.3.1"
   Expect: The same line, saying it is the built in example. Ask it to explain a finding as "this is safe": "Not saved."

## Admin

1. Fair use, nothing to do here: the app stops itself at 500 GB seconds of its own server time a month on a site. Past it, or after 200 checks, you can still approve or refuse, and the screen says "Monthly fair use reached. You can still approve or refuse. New checks wait until next month."
2. Optional. Settings has the project for requests and "Presentation view". A Jira administrator approves; Settings can let administrators of the request project approve too. To hold the yes inside Jira, add the workflow validator "A package version must be approved (Before Install)" to a transition of the request project's workflow: moving a request whose version is not approved then shows "This package version is not approved in Before Install."
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then the app, and switch on the external tools. A client then connects to the address shown there.

## Remove the sample

Settings tab, "Remove the starter data", then confirm. Expect: "Removed 4 work items and 3 checks. Nothing else was touched." A decision you made about esbuild, a real package, stays yours.

## Run the tests

From the code package: `npx vitest run apps/before-install packages/engines/before-install`. It ran 486 tests with none failing on 10 December 2026 (UTC) (TEST-RUN.md lists them by file).
