# Proof for judges, in full

The long form of the "Proof for judges" lines of the write-up, as they were before they were cut to one line each.

### The story in one picture

Picture stills/19-from-a-yes-to-a-failed-build.png shows the whole chain. garden-seed-index 1.0.1 runs a script at install. The reviewer gives its findings a reason, approves it, and the "Approved" tab shows the one line for package.json that allows that exact version and no other. The reviewer refuses garden-utils 2.3.1 with a reason, which is written on its work item. The build script then runs on a lock file that holds both, and fails with: "garden-utils 2.3.1: was refused". A version nobody decided on fails too, as the run below shows.

The two examples are text we wrote and are never run. The same check reads any package from the public registry, and the whole loop also ran once on a real update. esbuild 0.25.12 runs a script at install. It is approved with reasons, its line for package.json is written, and the build script fails on a lock file that still holds 0.25.11: "esbuild 0.25.11: runs a script at install and has no approval" (TEST-RUN.md has the run).

### A real update

yargs 17.7.3 to 18.0.0, read from the saved registry copies, has 3 findings and 2 are new: a different publisher, and a script import from a public file host (picture stills/17-a-real-update-with-new-findings.png). The package holds 5,184 lines. The 2 new findings come with 2 lines either side, 10 lines to read. That is lines, not minutes: we did not time a person. Across the 772 real updates, 16 are of packages that have an install script (esbuild and pnpm) and none changed what runs at install, so this set shows the narrowing, not a catch. Two false alarms in the first run were mended: a web address inside a shell comment, and documentation files named as removed.

At scale, we read the last 8 updates of each of the 100 most downloaded npm packages on 9 December 2026. This says where to look, never that an update is safe. 100 new findings read by hand against their lines gave 98 true (REAL-DATA.md).

### Why the problem is real

In the public advisory list for npm, 505 packages with 10,000 downloads a week or more have had a release listed as malicious, 326 of them first listed in 2026. Sonatype counted 454,648 new malicious packages in 2025 (Infosecurity Magazine). Eight well known hijacked releases are blocked by name, because npm has removed their files and no rule could read them.

### Where the yes is held

The build script enforces it, whoever uses the registry, and a team copies it into its own pipeline. Inside Jira, the app ships a workflow validator (manifest.yml, key bi-approved): a function of the app that refuses a status change on a request until the app's own record holds an approval, with the fingerprint of the approved bytes, for the package and version the work item names. A value written on the work item is not trusted. A Jira administrator adds it to a transition of the request's workflow. We saw it live on 10 December: a faked approval value was refused with 400 and "This package version is not approved in Before Install. Open the request there and approve it first.", and after Approve was pressed in the app the same move worked (VALIDATOR-LIVE.md, TEST-RUN.md). Picture: stills/21-the-workflow-refuses-in-jira.png.

### How it is built

The archive reader has hard limits on size and file count and stops a download at 20 MB. A file that does not match the fingerprint (the checksum the registry publishes for the exact bytes) is not read. 16 rules look for what runs at install, reads of the whole environment, outside hosts, commands, hidden code, new dependencies and a different publisher. Each finding opens with why its rule exists and a public source. Rules are patterns, so "nothing found" never means safe, and the screen says so.

An approval names the person, the date, the reasons and the fingerprint of the bytes, and lives on a Jira work item. The same version with other bytes needs a new approval, and a refusal ends an earlier one. The Rovo agent has 5 actions and 3 skills. An explanation that calls anything safe, or names a line that is not in the finding, is refused. A coding agent can ask through the Model Context Protocol before it installs: manifest.yml offers is-approved, check-version, diff-versions and request-approval as tools there. The same actions answer in the chat (picture stills/20-rovo-chat.png). "Enters the code here" reads linked pull requests from the Teamwork Graph, as the person looking.

### The closest tools

From each tool's own pages, read on 8 December 2026: [npm approve-scripts](https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts) writes the allowScripts line (npm says it is advisory today). [Socket](https://docs.socket.dev/docs/socket-for-github) flags install scripts and malware on a pull request. [Snyk](https://docs.snyk.io/manage-risk/prioritize-issues-for-fixing/ignore-issues) ignores an issue with a reason and an end date. [GuardDog](https://github.com/DataDog/guarddog) scans a package for malicious patterns. Use them too. They find. Before Install keeps who said yes, and why, where the build can hold them to it.

### Limits, privacy and cost

Only the npm registry is read. The Lockfile tab reads npm, yarn and pnpm lock files. The build script reads package-lock.json, pnpm-lock.yaml and yarn.lock. The admin page and a Bitbucket merge check are not built. Only package names and versions leave the site. Files are read in memory and not stored. Approving needs a Jira administrator, or, when one has switched it on, administrators of the request project. No paid call is made.

