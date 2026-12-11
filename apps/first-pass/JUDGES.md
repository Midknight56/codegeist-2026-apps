# First Pass: a guide for the judge

## What you will see

A made up phone game that would fail store review for three reasons, each found in its build file or its stale answers. You fix two things and the stamp turns from "DO NOT SEND" to "SEND IT".

## Install

1. Open the installation link from the submission, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site, then choose Jira. Accept the permissions the app asks for.
3. Open First Pass from the Apps menu. On a site with no project it says "First Pass works inside a project." and offers "Create a starter project and load it". Once a project is open, the first screen asks "Send it, or not?" and offers "Load the starter data". Press whichever button you see.

## The short path

1. Open First Pass from the Apps menu and press "Create a starter project and load it". The stamp says "Do not send".
2. On the data form blocker press "Fix it" and answer yes.
3. Open "Build check", press "pocket-garden-2.4.0-clean.ipa", and go back to "Release desk": the stamp says "Check first", because one answer is older than finished work. Open "Answers" (the stamp is at the top of it too), press "Stale" and answer the subscription question again: the stamp there now says "Send it", and so does the one on "Release desk".

## The full walk

1. Press "Create a starter project and load it". If your site already has projects, you may instead open one, pick First Pass in its list and press "Load the starter data".
   Expect: The project "First Pass starter" is made and opens. "Making the sample. This takes a few seconds." Then the stamp "DO NOT SEND" with "3 things would fail review. 2 warnings." The app made 2 versions and 32 work items for the made up app Pocket Garden. "Rules you failed before: 2 of 2 checked again." The pictures named real-site, still 10 and gallery picture 00 come from a developer site project that was loaded before the last starter changes (one more work item and a microphone warning) and then used by hand, so their counts differ from a new install.
2. On the release desk, before you change anything, scroll to "Stale answers".
   Expect: Two answers are out of date, for two different changes: "Does the data form declare ad data?" (a finished work item tagged ads) and "Does the app sell subscriptions?" (a finished work item tagged purchases). The picture docs/submission/first-pass/stills/14-two-answers-gone-stale.png shows both. Warnings and the rejections you had before start folded; press them to open.
3. Read the first blocker, then press the titles of the other two to open them. On the data form blocker press "Fix it" and answer the ads question with yes.
   Expect: That blocker goes away: the build holds an ads kit and the form now says so.
4. Open "Build check". Next to "Or use a bundled file" press "pocket-garden-2.4.0-clean.ipa". The bundled builds are inside the app, so there is nothing to download.
   Expect: The file is read in your browser; only the facts are saved. Go back to "Release desk": the stamp now says "CHECK FIRST" and under it: "check 1 answer first. 0 blockers. 2 warnings." The two warnings are the missing block control and the missing microphone text. The one answer to check is the subscription answer: it does not block, and it is named further down. Open "Answers", press "Stale", answer "Does the app sell subscriptions?" again and go back to "Release desk": the stamp says "SEND IT".
5. Open "Build check" again and press "CountAway 1.2.7, a real public app, not ours". It is a real public app that we did not make (Apache 2.0, taken from F-Droid, hash in docs/submission/first-pass/records/real-build-countaway.txt).
   Expect: A block headed "A public app, read here" shows its facts. It does not join your release, so the stamp stays as it was. The same reader reads a file you drop by hand.
6. Open the work item "Add rewarded video ads" of version 2.4.0 and add the First Pass panel from the apps button of that work item.
   Expect: The stamp of version 2.4.0, the store impact tags as switches with "ads" on, the store answers it asks again, and "Open the release desk".
7. Back on the release desk, under "From the graph", press "Is the work merged and deployed?"
   Expect: With no linked pull requests it says nothing was read from the graph, and that a missing permission reads as empty too.
8. Open the Rovo chat and pick the agent "First Pass". Ask: "Can we send this release in <your project key>?"
   Expect: The same verdict line. In a project that was never set up it answers "First Pass is not set up in KEY yet." Ask it to file a rejection under rule 9.9.9: "Not saved."
9. In the same chat, paste: File a rejection in KEY for the Apple store, rule A5, version 2.4.0. Quote: "does not say what the camera is for". Pasted text: "Your camera message does not say what the camera is for."
   Expect: It asks you to confirm, then files it under A5. The same with rule 9.9.9 answers "Not saved."

## Admin

1. Fair use, nothing to do here: the app stops itself at 500 GB seconds of its own server time a month on a site. Past it the screens and the agent say "Monthly fair use reached. The app works again next month."
2. Optional. The Settings tab has the stores checked and the "Presentation view" switch.
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then the app, and switch on the external tools. A client then connects to the address shown there.

## Remove the sample

Settings tab, "Remove the starter data", then confirm. Expect: the app says it removed 2 versions and 32 work items and touched nothing else. A project the app made is removed too when it holds nothing else.
