# Test run

Run on 2026-12-10 (UTC) with `npx vitest run apps/first-pass packages/engines/first-pass`: 672 passed, 0 not passed, in 46 files.

| Folder | Files | Passed | Not passed |
| --- | --- | --- | --- |
| apps/first-pass | 33 | 280 | 0 |
| packages/engines/first-pass | 13 | 392 | 0 |

| File | Passed |
| --- | --- |
| apps/first-pass/test/build-intake.test.ts | 5 |
| apps/first-pass/test/build-size-limit.test.ts | 3 |
| apps/first-pass/test/desk-key-and-folds.test.ts | 6 |
| apps/first-pass/test/desk.test.ts | 11 |
| apps/first-pass/test/doc-counts.test.ts | 9 |
| apps/first-pass/test/fair-use.test.ts | 5 |
| apps/first-pass/test/forge-deps.test.ts | 1 |
| apps/first-pass/test/forget.test.ts | 1 |
| apps/first-pass/test/guide-and-first-screen.test.ts | 9 |
| apps/first-pass/test/guide-order-and-three-stamps.test.ts | 4 |
| apps/first-pass/test/implied-and-first-action.test.ts | 11 |
| apps/first-pass/test/no-film-tools.test.ts | 1 |
| apps/first-pass/test/open.test.ts | 2 |
| apps/first-pass/test/panel-and-desk.test.ts | 13 |
| apps/first-pass/test/panel.test.ts | 4 |
| apps/first-pass/test/per-version-and-sign-off.test.ts | 8 |
| apps/first-pass/test/plain-and-ordered.test.ts | 6 |
| apps/first-pass/test/plain-screen.test.ts | 11 |
| apps/first-pass/test/pulls.test.ts | 3 |
| apps/first-pass/test/read-at-a-glance.test.ts | 6 |
| apps/first-pass/test/real-public-build.test.ts | 11 |
| apps/first-pass/test/rovo.test.ts | 32 |
| apps/first-pass/test/rule-codes.test.ts | 3 |
| apps/first-pass/test/scopes.test.ts | 6 |
| apps/first-pass/test/server.test.ts | 60 |
| apps/first-pass/test/stale-once.test.ts | 2 |
| apps/first-pass/test/store-impact-work-item.test.ts | 8 |
| apps/first-pass/test/strip-and-definitions.test.ts | 5 |
| apps/first-pass/test/styles.test.ts | 1 |
| apps/first-pass/test/text.test.ts | 13 |
| apps/first-pass/test/unknown-project-key.test.ts | 4 |
| apps/first-pass/test/versions-and-rights.test.ts | 14 |
| apps/first-pass/test/way-back.test.ts | 2 |
| packages/engines/first-pass/test/a5-measured.test.ts | 11 |
| packages/engines/first-pass/test/cannot-tell-and-purposes.test.ts | 53 |
| packages/engines/first-pass/test/implied-answers.test.ts | 7 |
| packages/engines/first-pass/test/large-binaries.test.ts | 4 |
| packages/engines/first-pass/test/picker-is-not-camera.test.ts | 3 |
| packages/engines/first-pass/test/presentation.test.ts | 6 |
| packages/engines/first-pass/test/readers.test.ts | 27 |
| packages/engines/first-pass/test/rules.test.ts | 247 |
| packages/engines/first-pass/test/sample.test.ts | 19 |
| packages/engines/first-pass/test/stale-in-the-stamp.test.ts | 4 |
| packages/engines/first-pass/test/version-name-reference.test.ts | 2 |
| packages/engines/first-pass/test/warnings-and-stores.test.ts | 5 |
| packages/engines/first-pass/test/zip64-and-frameworks.test.ts | 4 |

## What ran where

Every test above runs in Node with Vitest, against a fake Jira and a fake Forge: they are mocks. The sections called "Real run" below are not: they read real files and texts (98 usage texts of 25 public iPhone archives, a public forum post, the facts of real builds). No test here ran on a real Jira site. The Rovo chat picture and the starter project were made by hand on a real Jira site.

## Real run: A5 on 98 real usage texts from 25 public iPhone archives, against hand labels (a5-labelled.json, a5-result.json)

Command: `npx vite-node apps/first-pass/tools/a5-labelled.ts`, run on 2026-12-10.

```text
{"texts":98,"labelledWeak":16,"blockers":15,"blockersLabelledWeak":15,"blockerPrecision":1,"blockerRecall":0.94,"hints":78,"hintsLabelledWeak":1}
not a blocker, labelled weak: Biometric authentication is required.
```

## Real run: How well the words of the 32 starter work items name their store impact tags (tag-accuracy.ts)

Command: `npx vite-node apps/first-pass/tools/tag-accuracy.ts`, run on 2026-12-10.

```text
Work items: 32. Exactly the right tags: 25. Tags found: 8, right 7, wrong 1. Tags missed: 6.
Precision 0.88, recall 0.54.
PG-118 "Seed shop prices": tags purchases; read none
PG-143 "Keep background audio only for the music player": tags permissions; read none
PG-150 "Friend list": tags user-content; read none
PG-219 "Voice note on a plant": tags permissions; read none
PG-226 "Add a tracking domain list for the ad kit": tags tracking; read ads, tracking
PG-229 "Trade plants with a friend": tags user-content; read none
PG-231 "Backup to the cloud": tags sign-in; read none
```

## Real run: The App Review message of a public forum post, run through rule A5 (stand-in texts, the post does not show the poster's text)

Command: `npx vite-node apps/first-pass/tools/forum-case.ts`, run on 2026-12-10.

```text
Rejection text on the forum: "...requests the user's consent to access the camera, but doesn't sufficiently explain the use of the camera in the purpose string."
stand-in 1: the template: "Allow $(PRODUCT_NAME) to access your camera" -> A5 MUST: The camera text is a default.
stand-in 2: the permission restated: "The app needs access to your camera." -> A5 MUST: The camera text is a default.
stand-in 3: with a purpose: "The app uses the camera so you can scan the barcode on a package, for example a plant label." -> A5 passes
```

## A real run on a real Jira site

Done by hand on a free developer site. A record names its picture where there is one.

Not done on the live site: a file chosen in the browser's own file window, because the recording could not drive that window. A file you drop or choose is read by readApk (or readIpa), and the bundled real public app is read by the same readApk.

### The record live-run-2026-12-09-public-app.txt

```text
First Pass on a real Jira Cloud site (free developer site, production install, build from main d43a0d22), done by hand. 10 Dec 2026 UTC.
Project FPDEMO, Build check tab. Pressed "CountAway 1.2.7, a real public app, not ours".
Heading: "A public app, read here". Under it: "CountAway 1.2.7 is not your app. It is not added to your release and changes no stamp."
Result line: "com.santiagorodriguez.countaway 1.2.7: target level 36, 2 permissions, 0 kits."
Table: package com.santiagorodriguez.countaway; version 1.2.7 (code 16); target level 36; 2 permissions; no native libraries; 16 KB pages n/a; classes.dex 2,351 methods; kits found none; could not read nothing.
Picture: stills/26-real-site-countaway.png
```

### The record live-run-2026-12-09-rovo.txt

```text
First Pass, the agent in the Rovo chat on a real Jira Cloud site (production install), 9 Dec 2026 about 21:33 to 21:37 UTC, asked by hand once from the First Pass page of project FPDEMO.
Question: "What does FPDEMO-24 change for the store answers?"
Action called: store-impact-for-change with {"issueKey": "FPDEMO-24"}. Its answer begins: "FPDEMO-24 "Backup to the cloud" may touch 9 store answers (sign-in). Tagged on the work item: sign-in."
Reply: "FPDEMO-24 "Backup to the cloud" is tagged with sign-in and may touch 9 store answers. A person should check each of the following:" followed by 6 questions of one store (a login, a demo login for the reviewer, a third party login, the store's own login, creating an account, deleting it) and 3 of the other (creating an account, starting its deletion, the web link to ask for deletion).
The work item already carried the tag, so the agent did not offer to write one.
Also on that site, the same day: Build check, "pocket-garden-2.4.0.apk" pressed once. It read "net.pocketgarden.app 2.4.0: target level 36, 1 permission, 1 kit." and "G3 The build holds an ads kit. The data form says no ad data. from pocket-garden-2.4.0.apk".
```

### The record live-run-2026-12-09.txt

```text
First Pass on a real Jira Cloud site (free developer site, production install), done by hand. Dates and times are UTC.
Project: FPDEMO (First Pass starter), version 2.4.0.

The change, 9 Dec 2026: in Jira, work item FPDEMO-24 "Backup to the cloud" (label si-sign-in, fix version 2.4.0) was moved from To Do to Done.
Jira REST read back: status Done, resolved 2026-12-09T18:30:20Z. Then on Answers, "Does the app have a login?" was answered again (Yes kept).

The pictures, 10 Dec 2026 about 2:30 AM, build from main d43a0d22:
Release desk: "DO NOT SEND. 3 things would fail review. 1 warning." Chips: 3 blockers, 1 warning, 9 stale answers, 2 past rejections.
"9 stale answers do not change this stamp yet, because 3 things block it. With nothing blocking, an old answer turns it to CHECK FIRST."
Under STALE ANSWERS: "FPDEMO-24 (sign in) was finished after these 8 answers were given:" with the eight questions and "Answer again".
Picture: stills/23-real-site-finished-work-item-makes-answers-stale.png
Answers: "25 of 25 answered, 9 stale", filter "Stale (9)". "Does the app have a login?" reads "answered 2026-12-09" with no stale mark.
Picture: stills/24-real-site-answered-again-not-stale.png
The First Pass panel on FPDEMO-3 (the ads work item, Done): "DO NOT SEND 2.4.0 3 things would fail review. 1 warning.", ads ticked, and
"This work item is done, so these store answers are asked again:" "Does the data form declare ad data?"
Picture: stills/10-on-a-work-item.png

Not done live: dropping a real public build on Build check. The file picker is a native window inside the app frame, which the browser tool cannot drive.
The stamp did not change: stale answers are listed, not counted as blockers.
```

## Three public release files

Read on 2026-12-09 with `tools/read-builds.ts`. Each file is named by the start of its SHA-256. Rules that only ask for a person's answer are left out.

| File | Rule | Result | What it said |
| --- | --- | --- | --- |
| Android package dac55a0d17b1edf7 | G1 | pass | Target level 37 meets the 36 needed. |
| Android package dac55a0d17b1edf7 | G2 | pass | 2 libraries aligned for 16 KB pages. |
| Android package dac55a0d17b1edf7 | Z1 | pass | The file is an APK. |
| Android package dac55a0d17b1edf7 | Z3 | pass | 64 bit is present and 32 bit is kept. |
| Android package dac55a0d17b1edf7 | Z5 | pass | The code is split over 3 files, each under the 65,536 method limit of one file. |
| Android app bundle c0cc89829d26ef3f | G1 | pass | Target level 36 meets the 36 needed. |
| Android app bundle c0cc89829d26ef3f | G2 | pass | 10 libraries aligned for 16 KB pages. |
| Android app bundle c0cc89829d26ef3f | Z1 | pass | The file is an app bundle (AAB). |
| Android app bundle c0cc89829d26ef3f | Z3 | pass | 64 bit is present and 32 bit is kept. |
| Android app bundle c0cc89829d26ef3f | Z5 | pass | The code is split over 3 files, each under the 65,536 method limit of one file. |
| iPhone archive 3cffaf3045f34a67 | A5 (judged from words) | fail | The local network text is short or gives no example. |
| iPhone archive 3cffaf3045f34a67 | A9 | pass | The privacy file is at the root and parses, and so do the 3 files inside frameworks. |
| iPhone archive 3cffaf3045f34a67 | A10 | pass | The tracking flag and the domains agree. |
| iPhone archive 3cffaf3045f34a67 | A11 (judged from words) | fail | The build uses FileTimestamp but the privacy file does not declare it. |

Rules that judge from words or program text: A1, A3, A4, A5, A6, A11, G3, I3, K2, K6, M1. Every other rule reads an exact value or compares your answers.
