A store rejects a build for a fault the team could have caught, and each rejection costs another round of review. First Pass is for the person on a mobile team who presses Submit: inside Jira (on Atlassian Forge, with a Rovo agent) it checks the build and the store answers and shows one stamp, "Do not send", "Check first" or "Send it". To try it, install the app, press "Create a starter project and load it", and read the stamp.

Why it matters: Apple rejected 2,093,244 of 9,100,620 submissions in 2025 (23%). Example, made up for this page: your March answer on the store form said "no ads" and in May you shipped an ads kit, so the stamp says "Do not send". An answer is stale when the work that changes it was finished after you gave it. A stale answer turns the stamp to "Check first" only when nothing blocks the release.

Try it: install, press "Create a starter project and load it", open the data form blocker (third) and press "Fix it", answer yes, then press "pocket-garden-2.4.0-clean.ipa" next to "Or use a bundled file" under "Build check". The same row holds CountAway 1.2.7, a real public app we did not make. The same reader reads it as reads a file you drop, and because it is not your app it is shown on its own and never joins your release. The stamp reads "CHECK FIRST" because one answer is old. Answer that question again and it turns to "SEND IT". A short path and a full walk are in the [JUDGES.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/first-pass/JUDGES.md) file of the code repository.

**What the site needs:** Jira Cloud, and an organization admin to install (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. No screen calls Rovo.

The gallery picture 7 follows one finished work item to the answers it makes old. The picture [09-check-first](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/stills/09-check-first.png) in the stills folder of the code repository shows the "Check first" stamp itself.

## Judging criteria at a glance

**Technological Implementation.** Our own readers for the archive, the manifests, property lists and native libraries. 55 rules in a separate engine. A Rovo agent with 8 actions. 672 tests, and a second reader on 150 real builds.

**Design.** One screen and one stamp, with one main button, "Fix first", under it. The first blocker is open and the others fold under their titles. A loaded build offers the answers it already gives in one press. The desk says how many rules run: only the rules of the stores that are switched on.

**Potential Impact.** It catches, before you send, some of what a store sends back: a permission text left at its default (rule A5), a data form that disagrees with the build (rule G3) and a target level that is too old. On 150 real open source Android builds from F-Droid, 37% target an older level than Google Play now asks for (open source builds, not Play builds).

**Innovation/Idea.** An answer on a store form goes stale when a work item finished after it touches that answer. The stamp says so and the desk asks again, and a past rejection is held against every new build. The nearest tools are Xcode's upload validation (it checks the build you upload), the Play Console's data safety, target level and 16 KB page warnings (they check the build and the form once, in the console) and fastlane precheck. The nearest scanners of a build file are MobSF (a security research platform that reads APK, AAB and IPA files, GPL-3.0) and the APK Analyzer in Android Studio. They read the file you give them. None of them knows that finished work made a store answer old. That is the new part, and the stale pictures show it.

**Presentation.** The write-up opens with the problem in three sentences, shows the answer as one stamp, and gives a short try path with the stamp it should show at each step.

## How a release goes through First Pass

1. A person drops the build (an iPhone archive, an Android package or a Forge manifest). It is read in the browser, and only its facts are saved, because a build can hold secrets.
2. First Pass asks the questions each store asks (logins, accounts, purchases, data collected, audience, permissions) once for the project, and keeps the answers with the date they were given.
3. 55 rules run on the build and the answers. A rule that cannot tell, because an answer is missing, counts as a blocker.
4. Work items finished after an answer was given can make that answer old. The stamp then reads "Check first" and names the work item and both dates.
5. The stamp reads "Do not send" with the line that would fail, "Check first", or "Send it". A past rejection is held against every new build, and a sign off can be copied for whoever asks why it was sent.

## Who uses it, and when

The release lead opens the desk before every submission and reads the stamp. A developer who finishes a work item that changes what the app collects tags it, and the desk asks the lead to answer the store form again. Someone who is asked why we sent a release gets the sign off the desk can copy, with the stamp, the version, the day, the stores checked and each blocker and warning. A person who may only look sees the same desk and cannot change an answer.

## A finished work item, followed on a real site

This happened on a real Jira site and was written down ([`records/live-run-2026-12-09.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/records/live-run-2026-12-09.txt) in the code repository). The pictures are stills 23 and 24, and the panel is still 10.

A work item called "Backup to the cloud", labelled for sign in, was moved from To Do to Done. Nobody told First Pass anything else, and nine answers about signing in went old. A person answered one of them again, the login question. The desk then read "DO NOT SEND. 3 things would fail review. 1 warning." with a chip for 9 stale answers, and under "Stale answers" it named the work item: "FPDEMO-24 (sign in) was finished after these 8 answers were given:", followed by the eight questions. The ninth old answer came from earlier ads work. One press on "Answer again" opens the question, and once it is answered the old mark goes: the Answers tab read "25 of 25 answered, 9 stale", with the login question marked answered that day and no longer old.

The same fact shows where the developer already is. The panel on the ads work item said "This work item is done, so these store answers are asked again:" with one question, whether the data form declares ad data. Asked in the Rovo chat what the backup item changes, the agent called one action and answered that it may touch 9 store answers because of its sign in tag, and that a person should check each of them ([`records/live-run-2026-12-09-rovo.txt`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/records/live-run-2026-12-09-rovo.txt)).

The stamp did not change in this run, and that is on purpose. A blocker already stops the release. An old answer turns the stamp to "Check first" only when nothing else is in the way, and the desk says so in a line under the chips.

## What real builds showed

The rules were run over builds nobody here made ([`REAL-BUILDS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/REAL-BUILDS.md)). Of 150 Android builds from F-Droid, 73 carry native libraries, and 14 of those have a library that is not aligned for the 16 KB memory pages Google asks for. Of 25 iPhone archives from public projects, 21 have no privacy manifest at the root of the app.

Running on real files also showed one of our rules was wrong. The rule for the method limit of a code file first flagged 22 builds, every one of them split over several files, where the first file is filled to the limit by design. It now fails only a build with a single code file at the limit. A made up test file would not have shown that.

Apple's own 2025 report says which parts of its guidelines it cites most when it rejects: Performance in 65 of 100 rejected submissions, Legal in 24, Design in 20, Business in 14 and Safety in 7 (one rejection can cite more than one part; [`SOURCES.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/SOURCES.md)). First Pass has 12 Apple rules with at least one for each of those parts. A build file can only show some of what a reviewer looks at, so the rules read what a file can show (the privacy manifest, usage texts and the tracking flag) and ask you the rest, such as whether a demo login is filled in.

## What the tag reader gets right, and what it misses

An answer only goes old when a work item carries a tag, so it matters how good the proposals are. On the 32 starter work items the tag reader gives exactly the right tags to 25. It proposed 8 tags, of which 7 are right and 1 is wrong, and it missed 6 ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/TEST-RUN.md)). "Friend list" is user content and it did not see that. "Backup to the cloud" needs sign in and it did not see that either. That is why a person confirms every proposal, and why a team that knows a change matters should tag it by hand.

## What it will not do

The agent has no way to change a store answer or a rule. The actions that write say "Not saved." and the reason when they refuse, and the chat shows those words as they are. They refuse a tag that is not on the list, a work item you cannot see, a rejection filed by someone who may not edit the project, and a rule that is not in the packs. A reply to a reviewer that makes a promise or lays blame is refused too: it has to stay calm and state facts. The app never sends that reply. You copy it.

It also will not try to read a file that is too big for a browser tab. Build files up to 400 MB are read, and a larger one is turned away with its size and the limit ([`App.tsx`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/first-pass/static/desk/src/App.tsx) in the code repository).

## What it costs to run

A build is read in your browser, so the reading itself costs no server time, however large the file. What does run on the server is counted, and each site stops at 500 GB seconds a month (memory used, times the seconds it runs). The app runs at 256 MB, so that is about 2,000 seconds of server work a month for one site. Atlassian gives an app 200,000 GB seconds a month free and charges $0.000025 for each one after that, so 400 sites could each use their whole limit before anything is paid, and each full site past that costs about $0.0125 a month ([`apps/first-pass/src/fairuse.js`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/first-pass/src/fairuse.js)).

## Proof for judges

The long form is in [PROOF.md](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/PROOF.md) in the code repository.

- **The readers agree with a second reader.** 1,035 of 1,050 Android readings and all 150 iPhone readings agree, on 150 real F-Droid builds and 25 iPhone archives. The facts the rules judge from are read correctly.
- **A rejection reason is caught, on stand-in text.** An Apple forum post says App Review rejected a camera text, but it does not show the poster's own text. So we ran three stand-in texts through rule A5: the Xcode default text and "The app needs access to your camera." are blockers, and a text that says what the camera is for passes. The word rules are weak outside what they were mended on: A5 blocks 15 of 16 weak texts among the 98 we mended it on, and on 120 texts it had never seen (labelled before the run) it caught 8 of 25 weak ones, with 8 of its 13 blocks right.
- **One release, from Friday to sent.** The starter stamp reads "Do not send. 3 things would fail review": a default camera text that failed once before, a privacy file that lists tracking domains while saying tracking is off, and a data form with no ad data beside a build that holds an ads kit.
- **What plain preflight tools do not do.** A checklist leaves the reading to a person. A precheck tool such as fastlane precheck scans the details in the store console, not the build. The Play pre-launch report taps through an uploaded build. None of them knows that an answer was given before work that changed the app, or remembers a past rejection.
- **Limits.** Code gives every verdict, on facts saved from your build and your answers: the screens run the rules in your browser, and the agent runs the same rules in the app's own server function. A build can fill in 4 of the 71 questions (the ads, analytics and login kits it holds). The agent (the picture [20-rovo-chat](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/first-pass/stills/20-rovo-chat.png) in the stills folder of the code repository) has 8 actions and 3 skills, reads the saved facts and never changes an answer or a rule. Two actions write after a person confirms: propose-store-impact adds a label to a work item, and file-rejection saves a rejection. 672 tests pass. A build is added by a person, or by the facts file a build step wrote. The note limits are those of Apple and Google (4,000 and 500). On the developer site no pull request is linked to the starter work items, so the Teamwork Graph box on the desk reads "Nothing linked was read from the graph". The graph read works only for items that have linked pull requests. Changing which stores are checked needs a project administrator. Staleness needs a tag on the finished work item: a person adds it, or the agent proposes it and a person confirms (the tag reader finds about half of the right tags). Fair use: 500 GB seconds a month on a site; past it the app reads and writes nothing in Jira until next month.

## Built with

Atlassian Forge, Jira Cloud, Forge Custom UI, Forge resolvers, Forge key value storage, Rovo agent, Rovo actions, Rovo skills, Model Context Protocol, Teamwork Graph API, TypeScript, JavaScript, React, Vite, Vitest, Node.js, esbuild, Playwright.

## Category and bonus prizes

Apps for Software Teams. Bonus prize: Best Marketplace published app. It also uses a Rovo agent, the Rovo MCP module and the Teamwork Graph. The listing copy is submitted for Marketplace review.
