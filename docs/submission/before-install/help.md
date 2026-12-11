# Before Install help

## What it does

Before Install shows what a new package version runs at install, and what changed, before anyone approves it. It opens that version and the one before it, reads the files as text and lists each line a rule found. It never runs a package and never says that one is safe.

## Install

An organization admin installs Before Install on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), from the Marketplace or an installation link. It needs no other account.

It asks to:

* read projects and request work items, and write request work items and approvals
* read your user details, to record who approved
* manage Jira configuration, only to make and remove the starter project
* read linked work items and pull requests
* report stored accounts to Atlassian, so closed ones can be erased
* keep its own records in the app storage Atlassian hosts for your site

It sends package names and versions to `registry.npmjs.org` and `api.osv.dev`. Nothing else goes there.

## First steps

Open Before Install from the Apps menu. On a new site you see "Approve a package with evidence." and the line "Name a package and a version. Before Install opens that version and the one before it, reads the files as text, and shows each line a rule found, marked new or was there before. Nothing in the package is ever run." Below it: "It says what it found and what it did not find. It never says "safe"."

A Jira administrator sees "Create a starter project and load it" until the site has one. For your own project, pick it under "Or use a project you already have", then press "Load the starter data".

The sample is two made up packages: `garden-utils`, whose new version you should refuse, and `garden-seed-index`. It adds 4 requests as work items, marked with a sample label: the fourth is the real package esbuild.

## Everyday use

### Check

Type a package name and a version, then press "Check". Findings are marked new or was there before, with the file and line. Open one to read why the rule exists. A version on the public list of malicious packages is blocked and cannot be approved.

### Approval

On the same screen, give a reason for every finding, then approve. An update starts with earlier reasons filled in, and with nothing new takes one reason. Or give a reason and refuse. A Jira administrator approves or refuses, and it is recorded under that name. A Jira administrator may also let the administrators of the request project do so (Settings). The approval covers that exact version only. A new version needs a new approval.

### Requests

Each request with its state: requested, checked, approved or refused. Open a row to read the version again.

### Approved

Every approval and refusal, plus the lines for the `allowScripts` field of `package.json`, ready to copy.

Under "Guard your build" you copy the approved list as a file and a short script. Run the script in your build: it fails for a script at install that nobody approved, a refused version, or a file that differs from the approved one. The lock files of pnpm 9 and later and of yarn do not say which packages have a script, so for those it checks the last two only.

### Lockfile

The Lockfile tab and the build script both read `package-lock.json`, `pnpm-lock.yaml` and `yarn.lock`. A `package-lock.json` says which packages run a script at install, and so does a pnpm lock file made before pnpm 9. The lock files of pnpm 9 and later and of yarn do not, so for those the script checks refused versions and changed bytes only, and says so. Drop a lock file here. It shows which versions have no approval, which changed since approval and which are on the malicious list. Click a name to read it. Some lock files cannot say which run a script.

Drop a `package.json` and only its `allowScripts` lines are checked against the approvals. A `package.json` holds ranges of versions, so its dependencies are not checked.

Only names and versions leave your browser.

### On the work item

On a request's work item, add the Before Install panel. It shows what was found and what was decided.

Plain rules miss things. "Nothing found" does not mean safe.

## The Rovo agent

Pick the agent "Before Install" in Rovo chat. You can ask:

* Check a package and version
* Is this version approved?
* Ask for approval to use a package

It never changes a verdict and never calls a package safe. It can explain a finding in plain words, which only you see. Chat checks have a daily limit for each person. Rovo asks you to confirm before a save.

## Settings

* Project for requests: where requests are made as work items. A Jira administrator changes this.
* Presentation view: plain words instead of outside names. It is your own, in your browser.
* Sample: load it or remove it.

There are two monthly limits on a site: 200 checks, and 500 GB seconds of the app's own server time (memory used times seconds run). After 200 checks, new checks stop. After 500 GB seconds, new requests, the agent and its tools wait for next month too, and nothing new is read from outside. What is saved still shows. In both cases the screen says "Monthly fair use reached. You can still approve or refuse. New checks wait until next month." A version that has an open request can still be checked, 20 times a month, so the request can be decided. The weekly privacy step always runs. The numbers show under "Privacy and fair use".

### After those 20 checks

This matters only if you added the workflow rule. The rule asks the app's own record of approvals, so a value written on a work item by hand does not pass. For a request that was not checked, you see:

1. In Before Install, "Check" answers "Monthly fair use reached. You can still approve or refuse. New checks wait until next month." With no check there is nothing to approve or refuse.
2. In Jira, moving that work item is refused with "This package version is not approved in Before Install. Open the request there and approve it first."

You can wait for next month. Or a Jira administrator turns the rule off:

1. Open Jira settings (the gear), then "Work items", then "Workflows".
2. Find the workflow of the request project, open its menu and choose "Edit". In a team managed space, go to "Space settings", then "Work types", pick the type and choose "Edit workflow".
3. Select the transition that has the rule. In its "Rules" panel, under "Validate details", remove "A package version must be approved (Before Install)".
4. Save the workflow.

While the rule is off, Jira lets any request move, checked or not. Add the rule back the same way next month.

## Remove the sample and uninstall

The sample goes only where you could take it out again: a project where you may delete work items, or the starter project the app makes. If Jira refuses a removal, the screen says why and offers "Forget the starter data": it leaves the app and its work items stay in Jira.

A Jira administrator opens Settings, presses "Remove the starter data" and confirms. Only what the sample made is removed.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items in Jira are yours and stay.

A starter project goes to Jira's trash only when nothing in it is anyone else's. Otherwise it is kept, and the app removes its own starter items there, for a Jira administrator only.

## Privacy

Package names and versions are all that leave your site, and nothing is sold or tracked: https://midknightltd.com/legal/before-install-privacy

## Contact

adrian@midknightltd.com

## The permissions, by name

These are the permissions in the manifest, as Atlassian names them:

- `read:jira-work`: read projects and work items
- `read:graph:pull-request:external`: read the pull requests linked to work items from the Teamwork Graph, as the person looking
- `read:graph:issue:jira`: read work items from the Teamwork Graph (Atlassian's map of people, teams and work), as the person looking
- `manage:jira-configuration`: make and remove the starter project (projects, versions and components)
- `read:jira-user`: read user details, to record who asked or approved
- `write:jira-work`: write work items, comments and labels when you ask
- `storage:app`: keep its own records in the storage Atlassian hosts for your site
- `report:personal-data`: report stored accounts to Atlassian, so closed ones can be erased

