# First Pass help

## What it does

First Pass tells you what would fail store review before you send a build. It reads the build file, your answers to the store's questions and your project's work. It shows one verdict, do not send, check first or send it, with the rule behind each problem.

## Install

An organization admin installs First Pass on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), from the Marketplace or an installation link. It needs no other account.

It asks to:

* read work items and releases
* write work items, to add tags when you ask and to make the sample work items
* read your user details, to name you lead of the starter project
* manage projects and versions, to make and remove the starter project and its versions
* read linked work items, pull requests and deployments
* keep its own records in the app storage Atlassian hosts for your site

## First steps

First Pass works inside a project. Open a project and pick First Pass in its list. From the Apps menu you see "First Pass works inside a project." with the button "Create a starter project and load it". A Jira administrator can use it, also on a site that already has projects.

In a project that is new to First Pass you see "Send it, or not?" and a line that it reads your build file (on the "Build check" tab) and your store answers. Below it: "Your build file stays in your browser. Only the facts read from it are saved."

The buttons are "Load the starter data" and "Use my own project". The sample is a made up phone game. It adds 2 versions and 32 work items to the project, all marked with a sample label.

## Everyday use

### Release desk

Pick a version. The stamp says DO NOT SEND, CHECK FIRST or SEND IT. A stale answer (given before later finished work that changes it) never blocks: when nothing else blocks, it turns the stamp to CHECK FIRST. "Copy the sign off" puts the result on your clipboard. Below are blockers, warnings, stale answers, past rejections and manual checks for the stores that are on. A manual tick is your own record and does not change the stamp. A question you have not answered counts as a blocker until you answer it. For a version with finished work the desk reads linked pull requests and deployments of up to 40 work items by itself; "Is the work merged and deployed?" reads them on request. Finished work with a pull request still open is named. This does not change the stamp.

On a work item, add the First Pass panel to see the stamp of its release and the store answers its tags will ask again. Its tags can be switched on and off there, and it opens the release desk.

### Build check

Give it the build first, then answer what is asked, then read the stamp.

Drop an IPA, APK, AAB (Android app bundle) or manifest.yml file, up to 400 MB. The file stays in your browser. Only the facts read from it are saved, for the version on screen. "Clear this build" forgets them.

### Answers

Answer each store's questions. First Pass marks an answer as stale when later finished work may have changed it. Show all, only the unanswered or only the stale. Beside each question are the rules that read it.

### Rejections

Paste what the reviewer wrote, pick the rule and press "Remember it". Later checks remind you of it. Write the work item that fixed it in its row, or delete the row.

### Release notes

Write one line per change with its work item key. Each line must link to a Done work item in the version. The character count shows against the store limit.

People who can edit work items in the project can change these screens. Others can read them, and nothing they try is saved.

## The Rovo agent

Pick the agent "First Pass" in Rovo chat. You can ask:

* Can we send this release to the store?
* File this rejection under its rule
* Check our release notes against the limit

Code makes every verdict. The agent does not invent a rule number: an unknown one is answered with "Not saved." A reply to a reviewer is only a draft and First Pass never sends it. Rovo asks you to confirm before a save.

## Settings

* Stores: switch on the stores you send to. Each has its own rules. A project administrator changes this.
* Presentation view: plain words instead of store, kit and tool names.

## Remove the sample and uninstall

The sample goes only where you could take it out again: a project where you may delete work items, or the starter project the app makes. If Jira refuses a removal, the screen says why and offers "Forget the starter data": it leaves the app and its work items stay in Jira.

A project administrator opens Settings, presses "Remove the starter data" and confirms. Only what the sample made is removed. The starter project goes to the trash when it holds nothing else.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items and tags in Jira are yours and stay.

A starter project goes to Jira's trash only when nothing in it is anyone else's. Otherwise it is kept, and the app removes its own starter items there, for a Jira administrator only.

## Fair use

The app counts its own server time on your site. The limit is 500 GB seconds a month (memory used times seconds run). Past it, the screens, the agent and its tools say "Monthly fair use reached. The app works again next month." and read and write nothing in Jira until then. Your answers and rejections stay. The count shows under Settings, "Privacy and fair use".

## Privacy

Your build file is never uploaded, and nothing is sold or tracked: https://midknightltd.com/legal/first-pass-privacy

## Contact

adrian@midknightltd.com

## The permissions, by name

These are the permissions in the manifest, as Atlassian names them:

- `read:jira-work`: read the work items and releases of the project
- `read:jira-user`: read your own account id to name you lead of the starter project
- `manage:jira-configuration`: make and remove the starter project
- `read:graph:issue:jira`: read work items from the Teamwork Graph (Atlassian's map of people, teams and work), as the person looking
- `read:graph:pull-request:external`: read the pull requests linked to work items from the Teamwork Graph, as the person looking
- `read:graph:deployment:external`: read the deployments linked to work items from the Teamwork Graph, as the person looking
- `write:jira-work`: add store impact tags when you ask, and make the starter work items
- `manage:jira-project`: make and remove the starter versions
- `storage:app`: keep its own records in the storage Atlassian hosts for your site

