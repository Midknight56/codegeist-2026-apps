# Made By help

## What it does

Made By keeps one record of each asset's origin and each person's work. Before you ship, it says what is still wrong and writes your store, award and credit text.

## Install

An organization admin installs Made By on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"), with no other account. Two ways in: an installation link, and the Marketplace listing once it is live.

Jira alone is enough. The installation link can also read Confluence pages, spaces and contributors, for one part only: the button "Find people in the pages" on The roll. The Marketplace version asks for Jira only, and asks to:

* keep its own data in the app storage Atlassian hosts for your site
* read work items, to count who worked and to check whether you are an admin
* read your user details, to show your name on what you change
* create a work item for a release, only if an admin asks for that
* report stored accounts to Atlassian, so closed ones can be erased

Open it from the Apps menu.

## First steps

On a new site you see the name **Made By** and the line "Before a game ships: who made it, what was made with AI, and what must be credited."

Under it are two buttons: "Load Lanternfall", an example game, and "Start with my project".

To start, type the name of your game and press "Start with my project". For a first result, stay on The gate: type a project key and press "Read the work", then paste the file list of a build below. To give files an origin, open Assets and paste your file paths, one per line.

Only a Jira administrator, or one they name, can change a record. A site holds several games: add one under Settings and pick it at the top.

## Everyday use

### The gate

Pick or name a build and give its file list. The gate shows STOP while a placeholder is still in the build, a person is missing from the credits, or the review is not done. Amber means check, such as an unknown file or a shipped asset with no origin. Each reason has a button that fixes it. More than 12 unknown files are shown by folder, with the file names folded under "Show the file names". When origins are missing, the number line says so and makes no claim about AI. A Jira release with a build's name notes what the gate said. An admin can have a release that was not CLEAR open one work item, with counts and no names.

### Assets

Every asset has an origin: Handmade, Bought, Edited with AI, Made with AI, or "Algorithm, no outside data set". A tick marks a placeholder, to replace before you ship. Mark whether it ships, set its kind, or remove it. Give bought assets a licence and credit line. Pick several and set their origin at once. Drop a file to read its origin mark, in your browser.

### The roll

Type a project key and press "Read the work". A person counts for a day when they finished an item, changed its status, commented or logged time. Being assigned alone does not count. "Read older work" reads past 500 items. Press "Edit" beside anyone to set their days, role, discipline, group, whether they left and the share of the project they led. Then add the missing people. Under "Credits review", date the team's first look.

### My credit

A person whose account is linked to the record sets the name they want and picks among their roles. A new role is asked of the owner. They can also opt out, in writing.

### Outputs

Copy the store, indie page and award statements. They speak about the chosen build. A rewritten text that no longer fits the record is marked out of date. "Check a text" tries your own words. Play the credits, or copy or download them as text or as data.

## Outside tools

An art tool can log where a file came from. A build agent can send a build's file list and read the gate.

1. An administrator opens the site's connected apps, picks Made By and switches on its outside tools.
2. Add the server address shown in Settings under "Connect your pipeline" to your tool as a remote MCP server, and sign in.
3. The tool finds `submit-build`, `log-asset-origin`, `asset-origin`, `release-gate` and `who-is-missing`. Their arguments for your game are shown with the address.

Without a signed in person, use a private address: an administrator presses "Turn on and make a key" under Settings, "Connect your pipeline". The key shows once. STOP fails the build step. If the key leaks, "Make a new key".

## The Rovo agent

Pick the agent "Made By" in Rovo chat. You can ask:

* What stops the ship of build 0.41?
* Rewrite the store statement so it fits a short form

It proposes, and you accept on screen. It refuses to save a statement that does not match the record, such as "no AI" while the record holds AI content.

## Settings

* Games: add another, or an administrator removes one.
* The game: its name, your role list and the launch date.
* The credit rule: who is credited, how many days it takes, and the order of names. Each row can be switched off or changed.
* Who may change this app: administrators find other people by name and add them.
* Under "Advanced": pages of the game (not in the Marketplace version): the page space to search for people the work items miss.
* Under "Advanced": the server address for your tools, the build address and the release work item.

## Remove the sample and uninstall

"Remove the sample" in Settings removes only what the sample added.

Atlassian deletes the storage 28 days after uninstall.

## Monthly fair use

Made By is free, so each site may use a set amount of server time in a month: 500 GB seconds (memory used, times the seconds it runs).

* At 500, the app says "This site reached its monthly fair use. You can still read the record. Changes start again next month." Everyone sees the record as a viewer does, and Made By asks Jira nothing.
* The agent and outside tools answer with the same line. A build sent to the build address is answered as busy (HTTP 429) and is not recorded. A release is not noted.
* The workflow check lets a work item move on. It never blocks a team because of this limit.
* The weekly erasing of closed accounts still runs.

## Privacy

Your data stays in Atlassian's storage for your site and is not sold or tracked: https://midknightltd.com/legal/made-by-privacy

## Contact

adrian@midknightltd.com
