# Support Clock help

## What it does

Support Clock lists the software and devices you run and reads each maker's public end of support date. Nothing stays past that date unless somebody decided so: upgrade it, retire it, or sign an exception with an end date.

## Install

An organization admin installs Support Clock on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), from the Marketplace or an installation link. It needs no other account.

It asks to:

* read projects and the work items it made, and write upgrade work items when you ask
* read your user details, to record who asked for or approved an exception
* manage Jira configuration, to make and remove the starter project
* read your teams
* report stored accounts to Atlassian, so closed ones can be erased
* keep its own records in the app storage Atlassian hosts for your site

Once a day it may also write on its own: one comment on a work item whose exception has run out, and new work items if an administrator switched that on.

It reads the public list at endoflife.date. Only the product name is sent there.

## First steps

Open Support Clock from the Apps menu. On a new site you see "What do you run, and when does it stop?"

Press the one button on the first screen: "Create a starter project and load it". (When the site already has a Support Clock starter project the same button reads "Load the starter data".) To use a project of your own, open "Use my own project", choose it, and press "Load the starter data into this project". To leave the starter data out, press "Add what we run" in the same place. The project you chose there becomes the project for work items. With none chosen, set one later under Settings.

A Jira administrator loads the starter data and chooses the project, because both set where work items go.

The starter data is a made up firm with 61 components of real public products. It opens an upgrade work item for each one that is past or near its end.

## Everyday use

### The release after "Use"

The release after "Use" is the smallest step up: the oldest release newer than yours that is still in support, and a long term support release when the product has them. For PostgreSQL 13 it names release 15, because 15 is the oldest major release still in support. A signed reason may name another target, such as PostgreSQL 17. The reason is the team's plan. "Use" is the nearest safe step.

### Add

Type a product and version, paste a table, or drop files: `package.json`, `.nvmrc`, `.python-version`, `.ruby-version`, `go.mod`, `pyproject.toml`, `pom.xml`, a `.csproj`, `Gemfile`, `Dockerfile`, `docker-compose.yml`, `runtime.txt`, `manifest.yml` or a CycloneDX component list (`bom.json` or a name ending `.cdx.json`) or an SPDX one (a name ending `.spdx.json`). Files are read in your browser. Check each match, then press "Add it".

### Board

The top line says how much runs past support with nobody's name on it, and when the next exception runs out. Below it is one clock for each component that is past support, has 180 days or less left, or has no date. Those with more time are counted beside the clocks. Under them are columns by how soon support ends. The "As of" date looks ahead; it is your own view. On an upgrade work item, add the Support Clock panel to see the component and its end date, and to record the upgrade there. "No date published" is never read as fine.

### A component

Open one to see the date that counts and its source. "Upgraded" checks that the new release is still in support. "Retired" takes it off the board and the counts. It stays in "List" as retired, and "Bring it back" on its card undoes it. "Exception" needs a reason and an end date, and only a Jira administrator approves it, under their name. When its date passes, the card turns red again and its work item gets a comment, an internal note on a service project. An administrator can also press "End this exception now". If you are not an administrator, press "Ask an administrator for an exception". The card keeps every past decision.

### Check a file

Paste a project file and press "Check it". Each runtime says whether to use it. One past support says who signed for it and until when, or that nobody has, and names a supported release. Nothing is added.

### List and Exceptions

"List" filters by product, owner, state or your teams, and copies the whole register as CSV (a table for a spreadsheet). "Exceptions" shows what waits for approval, what has run out and what is open. Everyone on your site who can open Support Clock sees these.

## The Rovo agent

Pick the agent "Support Clock" in Rovo chat. You can ask:

* What ends in the next 90 days?
* Add our Node 20 workers
* Request an exception for a component
* "Check this Dockerfile", with the text of the file

It never writes a date of its own and never chooses an exception's end date for you. A product it cannot match is answered with "Not saved." and close names. In chat an exception is only a request. Rovo asks you to confirm before a save.

## Settings

A Jira administrator changes these:

* Lead times: how many days before the end a work item is opened, by how much the component matters.
* The longest an exception may run.
* The project for work items, and, under "A project of its own for an owner", a project for each owner (shown once a component names an owner).
* "Open those work items by itself, once a day". It needs a project for work items and opens at most 40 a day. Switching it on approves, in your name, the entries already on the list. After that, only entries from people who may create work items there are opened.

Anyone may switch the Presentation view for their own screen. It shows each component by its kind and version only. For a release with no published date, open its card and type the date with the web address it comes from.

## Remove the sample and uninstall

In Settings, press "Remove the starter data" and confirm. A Jira administrator, or an administrator of that project, can do this. Only what the starter data made is removed. If Jira refuses, the screen says why and offers "Forget the starter data": it leaves the app and its work items stay in Jira.

With nothing of your own on the list, the app then shows its first screen again. Otherwise Settings has "Load the starter data", which keeps what you entered.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it. Work items in Jira are yours and stay.

A starter project goes to Jira's trash only when nothing in it is anyone else's. Otherwise it is kept, and the app removes its own starter items there, for a Jira administrator only.

## Fair use

The app counts its own server time on your site. The limit is 500 GB seconds a month (memory used times seconds run). Past it, the screens, the agent and its tools say "Monthly fair use reached. The app works again next month." and read and write nothing in Jira or the public list until then. The app then shows only that line, so the list and Settings are not on screen. The daily run is skipped. The weekly privacy step still runs. Your list and decisions stay. Before the limit, the count shows under Settings, "Privacy and fair use".

## Privacy

Only product names leave your site, and nothing is sold or tracked: https://midknightltd.com/legal/support-clock-privacy

## Contact

adrian@midknightltd.com

## The permissions, by name

These are the permissions in the manifest, as Atlassian names them:

- `read:jira-work`: read projects and work items
- `read:graph:user:atlassian`: read people from the Teamwork Graph, as the person looking
- `read:graph:team:atlassian`: read your teams from the Teamwork Graph, as the person looking
- `manage:jira-configuration`: make and remove the starter project (projects, versions and components)
- `read:jira-user`: read user details, to record who asked or approved
- `write:jira-work`: write work items, comments and labels when you ask, and once a day as said under Install
- `storage:app`: keep its own records in the storage Atlassian hosts for your site
- `report:personal-data`: report stored accounts to Atlassian, so closed ones can be erased

