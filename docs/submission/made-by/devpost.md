# Made By

Made By is for the producer who signs off a game before it ships. To try it you need to be an organization admin: [install it][install], press "Load Lanternfall" (the example game inside it) and read STOP for build 0.41, with 2 placeholders still in the build and 7 people who worked on it missing from the credits. Then press "Open The roll", "Add all 7", and back on "The gate" press "Use the file list of build 0.42": CLEAR.

Why it matters: a game can ship with generated textures its studio promised were not there. An award body gave a game two prizes on 18 December 2025 and withdrew both a few days later for that (PC Gamer, 21 December 2025).

![STOP for build 0.41, beside CLEAR for build 0.42](stills/gallery-stop-and-clear.png)

## Try it

You need to be an organization admin. Open the link, choose your site and Jira, and accept the permissions: [Install Made By][install]. The Marketplace listing is not live yet. The Forge docs give no time limit for such a link: it stops only if we make a new one or stop sharing.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen or workflow rule calls Rovo. Confluence is only for "Find people in the pages".

1. Press "Load Lanternfall": STOP.
2. On "The roll", press "Add all 7".
3. On "The gate", press "Use the file list of build 0.42": CLEAR.
4. On "Outputs", read the award statement.
5. Under "Check a text", try "No generative AI was used": it is turned down.

With your own project, a first result needs one screen: on "The gate" type a project key and press "Read the work", then drop the file list of a build. The files nobody recorded are listed. To give them an origin, open "Assets" (one per line as `art/hero.png, handmade`, or a JSON attribution file).

## On real data

Two open games went through the app itself (its own screens and server code, the Jira site stood in); how each was fed is in `REAL-DATA.md`. Space Station 14: 1,128 of 26,523 shipped files are in none of the game's own licence records (4.3% of the files, 28.5% of the sounds), so the gate says CHECK. Battle for Wesnoth: of 122 authors with 30 days of commits or more, the roll says 19 are missing from the credits; read by hand, 8 people are named in no credit line, a list to check and not a finding that anyone is owed a credit.

![The app on the real Space Station 14 file list: CHECK, 1128 files not in the record, by folder](stills/real-data-space-station-14.png)

![The app on the real history of Battle for Wesnoth: 485 people worked on it, 19 with 30 days or more are missing](stills/real-data-wesnoth-roll.png)

![A mark read from a file, and the no AI text the record refuses](stills/headline-mark-and-refusal.png)

On a real site on 9 December 2026, the agent was asked to write that no generative AI was used. It asked a person to confirm the save, the app refused it, and the try is on "Outputs".

![In a real chat the agent tries a no AI claim and the app refuses it](stills/agent-refuses-live.png)

On the same site, "Read the work" on a project of ours (9 work items, one person) put that person on the roll with 2 days of work, missing from the credits. The name is hidden.

![The roll read from a project on a live site: one person, 2 days, missing from the credits](stills/roll-from-a-jira-project-live.png)

## Judging criteria at a glance

**Technological Implementation.** Plain code decides the roll, the gate and every refusal; a rewritten statement is refused when one count or kind differs from the record. Seen on a real Jira site on 9 December 2026: the build step answers HTTP 409 on STOP and 200 on CLEAR, and the workflow validator keeps a work item from moving and the app refused a "no AI" line the agent tried to save (`LIVE-RUN.txt`).

**Design.** One stamp with its reasons, and each reason has a button to the screen that fixes it.

**Potential Impact.** No studio uses Made By yet, so there is no before and after. In the IGDA Game Crediting Guide 10.1 (March 2023), 299 of 582 surveyed game developers (51.3%) said they never, seldom or only sometimes receive official credit. For AI disclosure, 7,818 Steam games declared AI use by July 2025 (Totally Human Media, reported by Tom's Hardware). The first user is the producer of a small studio that keeps its work in Jira.

**Innovation/Idea.** Made By holds the build's file list, the origin of each file and the people found in the work items in one gate, before you send anything, and refuses a statement whose counts differ from that record. Steam's own review compares your answers with your build after you send them. On the pages we read, we found no tool that does the join.

**Presentation.** A producer signs three lists before a game ships: who made it, what was made with AI, and who must be credited. Made By checks the three against the build on one screen and says STOP, with reasons, before a store or an award body finds the gap.

## How it works

* **One record.** Every asset has one of 5 origins: handmade, bought, edited with AI, made with AI, or an algorithm with no outside data set. Dropped files are read in your browser for an origin mark (XMP DigitalSourceType); the app never says "not AI", because a mark can be stripped.
* **The roll.** A day counts for a person when they finished a work item, moved it, commented or logged time. 10 rules follow the IGDA guide, and each is open to change.
* **The gate.** STOP for a placeholder in the build, a person missing from the credits or a review still open. CHECK for an unknown file, a missing origin or a missing licence line. Else CLEAR.
* **Where it holds.** A build step fails on STOP, and a workflow validator keeps a work item from moving while its fix version is a STOP build. A release already made in Jira cannot be stopped, because Forge has no hook for it; the app opens a work item after it.
* **The outputs.** Store statement, indie page tag, award statement and credits, built by code from counts. "No generative AI was used" is written only when no asset ever had an AI origin.
* **The agent.** It proposes origins and roles, shortens a statement for a form and says what stops the ship. It cannot see a file, and every proposal waits for a person.

## One game, from STOP to CLEAR, on a real site

An admin loaded the example game, Lanternfall, on a real Jira site and turned the build address on. Then we met it from the command line, the way a build server and a workflow would (`LIVE-RUN.txt`).

The build step sent the 208 file names of build 0.41 and got HTTP 409 with "STOP. Open the gate in Made By for the reasons.", so the step failed. The same call with no key, or with a wrong key, got 401. We had first put the app's check, "Made By gate", on one step of the workflow. Then we asked Jira to take that step with a work item whose fix version was 0.41. Jira refused the move and showed why: "Made By says STOP for build 0.41 of Lanternfall. 2 placeholders are still in this build. 7 people are missing from the credits. Open Made By from the Apps menu for the reasons." The item stayed in To Do. An item with no fix version moved as usual.

Next, version 0.41 was released anyway. The app cannot stop that, so it wrote it down: a new work item, "Release 0.41 went out while the gate said STOP", with the reasons the gate gave at that moment. Releasing a version of the same name again made no second item.

Last, the 7 people were added, the roll was marked as checked and build 0.42 was sent: HTTP 200, CLEAR, and a work item with that fix version could start. On the screen the gate read "214 assets. 12 made or edited with AI. No placeholders are in build 0.42." and "64 people worked on it. The credits list 64. None are missing." The note of the earlier release stayed under the stamp, so a CLEAR today does not hide what went out before.

## What the lists looked like once a person read them

A gate is only useful if its list can be settled. So we read, one by one against the credit lines of Battle for Wesnoth, the 19 authors with 30 days of work or more that the roll called missing (`REAL-DATA.md`). Of all 485 authors, 239 did not match. 3 are old version control account numbers with no name at all. 5 are credited under another spelling or a nickname. 2 share a family name with a credit line and could not be settled. The other 9 rows are 8 people whom no credit line names by any word of their git name, one of them with 269 days of commits. The game may well list them under a name its history does not show. This is why the roll asks a person instead of deciding.

For Space Station 14 we searched every record file by hand for 10 of the 1,128 unrecorded files, and none was named. Its records say who made a file, not how, so the gate does not guess an origin. 4 of its shipped files have "placeholder" in their own name. Reading its list of 26,523 files, matching it and deciding took under 2 seconds on our computer.

## What it refuses, and why

A rewritten statement is checked against the record when it is saved, and again each time it is shown, so a later change of the record cannot leave an old text standing. It is refused when it says there is no AI, or that everything was made by hand, while the record holds AI content. It is refused when it gives a number the record does not hold, or leaves out a kind of asset that ships with AI. An award statement is held to more: it must also own up to AI code, work used behind the scenes, AI placeholders, AI assets that were removed, and files whose origin nobody recorded. The last few texts it turned down are listed on "Outputs" with the reasons.

The gate does not turn silence into good news. A file nobody recorded makes a CHECK, because it could be anything, a left over placeholder included. When some assets have no origin, the screen does not claim the build is free of placeholders. It says only "No asset is marked as a placeholder".

The roll starts where the IGDA guide does, and each rule can be changed: one day of work earns a credit (the Wesnoth list above is only the part with 30 days or more), a person who left keeps theirs, a team gets 14 days to review the roll, and the roll is checked again 3 months before launch. A person can opt out only with their own written statement (`credits.ts` in the code repository). Changes by a person, in the screens or through a tool, are for a Jira admin or a person an admin named, and the server checks who they are on each one; a button the screen hides is not the check. A person on the roll can say how their own name is credited. The build address is the one door with no person behind it: an admin turns it on and it takes a key. With the key, a build server can record a file list under a build name, which also marks the files that were in an earlier build and are gone, and gets one of a few fixed replies. It cannot add a person, set an origin, change the credits or the settings, or read your site.

## The closest tools, and what Made By adds

Read from their own pages on 9 December 2026. We did not install them, and a page that does not mention a thing is not proof the tool cannot do it.

| Tool | What its page says it does | What we did not find on it |
| --- | --- | --- |
| [Steam's content survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) | Asks about AI in content that ships. "Our team will compare the answers relative to the content in your build and on your store page" | A record for each file, or a check you can run before you send |
| [c2patool](https://opensource.contentauthenticity.org/docs/sdk-repos/c2patool/) and [Content Credentials Verify](https://verify.contentauthenticity.org/) | Read the signed history of one file, including AI actions | A list over all the files of a game, or the people who made them. A file can lose its credentials |
| Licence and parts scanners: [FOSSA](https://docs.fossa.com/docs/policies), [OSS Review Toolkit](https://oss-review-toolkit.org/ort/docs/tools/evaluator), [Syft](https://github.com/anchore/syft) | Check software licences, or list the software parts of a build | Art and sound files, their AI origin, or credits for people |
| Asset tools: [Perforce P4 DAM](https://help.perforce.com/helix-core/helix-dam/current/Content/HelixDAM-User/managing-project-metadata-fields.html), [Anchorpoint](https://docs.anchorpoint.app/assets/attributes/), [Autodesk Flow](https://help.autodesk.com/cloudhelp/ENU/SG-Administrator/files/ar-get-started/SG_Administrator_ar_get_started_ar_fields_html.html), [Unreal metadata](https://dev.epicgames.com/documentation/unreal-engine/asset-metadata-in-unreal-engine) | Hold facts about a file. A team could add its own AI origin field in them | A check of a statement against that field, or credits built from tracker work |
| [Credits Ledger](https://robertuskin.itch.io/credits-ledger) | Scans a project folder and writes a credits file | AI origin, people from tracker work, or a ship gate |
| [Release Gate for Jira](https://marketplace.atlassian.com/apps/2098465123/release-gate-for-jira) | GO or NO-GO for a version from rules about work items | File origins, a build's file list, or credits |

Made By's difference is the join: the file list of the build, the origin of each file and the people found in the work items meet in one gate, and the statements are written from those counts.

## Not claimed

* The roll was read from one small project on a real site (9 work items, one person, our own work). A team of many people is shown only in the example game and in tests.
* On a real site a model decides whether to call the save; we saw it do so once, on 9 December 2026. When it calls, code decides. Some pictures of a turned down text were made by calling the same action in a local copy.
* The Marketplace install is not yet seen on a real site. The Confluence read access serves one optional button, "Find people in the pages" on The roll; Jira alone is enough, and the Marketplace version asks for Jira only.
* The roll counts days with work as a stand in for effort, and a producer sets the real number. It reads work items and pages, not source control, and plain origin marks, not signed content credentials. It is not legal advice.
* We found no published count of studios that keep production work in Jira.
* Built as a Forge app with a React and TypeScript interface and a rules engine with no screen and no network; a Rovo agent with 6 actions and 4 skills, and 5 tools for outside agents. Tests are in `TEST-RUN.md`.

## Fair use

The app is free, so the server counts what each site uses and stops at 500 GB seconds a month. Past the limit the record can still be read, and the workflow check lets work move on.

The sums: the app runs at 256 MB, so 500 GB seconds is about 2,000 seconds of server work a month for one site. Atlassian gives an app 200,000 GB seconds a month free and charges $0.000025 for each one after that. That is 400 sites using their whole limit before anything is paid, and about $0.0125 a month for each full site past that. The sum is written in `server/index.ts` of the app.

## Built with

Forge, Jira, Confluence, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Teamwork Graph API, Forge Custom UI, Forge storage, Forge scheduled triggers, React, TypeScript, Node.js, esbuild, Vitest, Playwright

## Category and bonus prizes

Apps for Specialized Industries. Bonus prize: Best Agents - Rovo/Assignable agents. It also uses the Rovo MCP module and the Teamwork Graph. The listing copy is submitted for Marketplace review.

## Sources

* IGDA Game Crediting Guide 10.1, March 2023: https://igda.org/wp-content/uploads/2021/11/IGDA-Game-Crediting-Guidelines-10.1-March-2023.pdf
* Tom's Hardware, reporting Totally Human Media, read 6 December 2026: https://www.tomshardware.com/video-games/pc-gaming/1-in-5-steam-games-released-in-2025-use-generative-ai-up-nearly-700-percent-year-on-year-7-818-titles-disclose-genai-asset-usage-7-percent-of-entire-steam-library
* PC Gamer on Steam's rewritten AI form, January 2026: https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/
* itch quality guidelines: https://itch.io/docs/creators/quality-guidelines
* PC Gamer, 21 December 2025: https://www.pcgamer.com/games/rpg/indie-game-awards-pulls-two-awards-from-clair-obscur-over-generative-ai-use-we-have-a-hard-stance-against-gen-ai-in-videogames
* IPTC Photo Metadata Standard 2025.1: https://www.iptc.org/std/photometadata/specification/IPTC-PhotoMetadata

Counts about the app come from its code and tests.

[install]: https://developer.atlassian.com/console/install/b3a7cd89-24e5-4ebc-ba9a-1a343e48da7f?signature=AYABeJ2%2B0Oe8GhFukSHow2RgubcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBpa%2FHl59Trdr7YCc6QSndawAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCTmwZHOXPK8WjYWKAIBEIA7nwiSklrPJJhGsJdVYpYa3ocHfI%2BkhJF3Pw%2FiHXvkHCRYE8HB409qFhVodFC49FjXHHszt3zojV6IdmMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHxP%2FD4MkzKGI%2FlmvXgHHkmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM3tKsRISjWmfR4q%2BbAgEQgDtHHkEm3x1YS06IBFVa5fPuxM4S9YA0123nA64J3cEMHaB37FYTd%2BJv6b4rq01TsfoLlcY7V7my8lF%2FOwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARBT3vqtzftUt%2B4AfPWDWiIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxSAHTenqUkRXuUVtUCARCAO2OuhXmAt%2FBv93nw%2FUh29XzabP3YHKyNI4BEfS%2BayHNxMiQsB6n7YjyIhZra9iE8%2FvT6NlKyYyXh%2BvZqAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKqoMLAmiLrxpdcKrX%2FLyRf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIuTx3bJskqZtJdTAauIRg8RF27uqy15xZ5TRmgZ3wqg%2BDbL5ZEiz03bMCTY03uJa9B6e%2BJpaBYH9D6kYUyCsve1hE%3D&product=jira&product=confluence
