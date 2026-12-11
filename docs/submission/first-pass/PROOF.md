# Proof for judges, in full

The long form of the "Proof for judges" lines of the write-up, as they were before they were cut to one line each.

### The readers, and what they were held against

The readers read ZIP and ZIP64, the Android binary manifest, property lists, privacy manifests, compiled code and the program headers of native libraries. 25 of the 55 rules read the build. The others check your answers against each store's rules. We read 150 Android builds from F-Droid (open source apps, not Play builds) and 25 iPhone archives from GitHub, each against a second reader. 1,035 of 1,050 Android readings and all 150 iPhone readings agree, and the faults found were mended. 14 of the 73 builds with native libraries are not aligned for 16 KB pages. TEST-RUN.md holds the counts and the output of each real run.

### A rejection reason, on stand-in text, and how far the word rules can be trusted

A developer [posted on Apple's forum](https://developer.apple.com/forums/thread/671725) what App Review wrote: their camera text "doesn't sufficiently explain the use of the camera". That is rule A5. The post does not show the text, so three stand-ins ran through the real rule. The Xcode template text and "The app needs access to your camera." are blockers. A text that says what the camera is for passes.

11 of the 55 rules judge from words and say so on screen. Only A5 has a measured figure, and it has two. We read 98 usage texts from the 25 archives and labelled 16 as weak by hand. A5 blocks 15 of the 16 and no other text, but we mended the rule on that set. So we made a second set the rule had never seen: the first 120 permission texts of public projects that a code search gave, labelled and committed before the rule ran on them (a5-heldout.json). There A5 blocked 13 texts and 8 of them were weak (precision 0.62), and it caught 8 of the 25 weak texts (recall 0.32). 10 of the 17 it missed are one project's template line, "A process launched by (app name) wants access to your camera" and its siblings. So A5 catches default and very short texts and misses many blanket ones: a pass from it is not proof that a store will accept the text. The labels are ours and not a store reviewer's. We found no public set of labelled store rejection texts, and G3 has no such figure. The other word rules have no figure. We have no set of real data form answers to hold them against. Rule G3 compares the data form with the build. In 2023 [Mozilla found](https://www.mozillafoundation.org/en/blog/mozilla-study-data-privacy-labels-for-most-top-apps-in-google-play-store-are-false-or-misleading/) Google Play data safety labels disagreeing with the apps' own privacy policies in nearly 80% of 40 popular apps. That is the same kind of disagreement, measured against a policy and not a build.

### One release, from Friday to sent

In the sample the stamp reads "Do not send. 3 things would fail review." The camera text is still the framework's default, and the desk says the team failed this rule once before, with the reviewer's words and the work item that fixed it. The privacy file lists 2 tracking domains while saying tracking is off. The data form says no advertising data while the build holds an advertising kit, and the desk names the finished work item that made the answer old, with both dates. The lead answers, drops the fixed build, and the stamp turns. A sign off can be copied for whoever asks why it was sent.

Finish a work item tagged "ads" and the data form answer goes stale. Finish one tagged "purchases" and the subscription answer does. The agent can propose the tags from the words of a work item (stale-chain.json). Takeaway: on our 32 starter items it finds 7 of 13 right tags and names 1 wrong, so a person confirms the tags.

The agent (picture stills/20-rovo-chat.png) has its own actions and skills (counted below). Every verdict comes from the same rules, on facts saved from your build and your answers. The screens run them in your browser. For the chat, the app's own server function runs them. The agent cannot change a verdict. A rejection filed under a rule that is not in the packs is "Not saved". The app never sends a reply: you copy it. Other agents get 4 read tools through the Model Context Protocol, and the desk reads linked pull requests and deployments from the Teamwork Graph, as the person looking.

### Limits and privacy

First Pass cannot promise a store will accept a build. Each rule shows the day it was read and its source. The note length limits are those of Apple and Google (4,000 and 500, read on the stores' own pages). For the PC, desktop and indie stores it checks your answers only. A build is added in the browser by a person. A build machine can read the build itself with `apps/first-pass/tools/read-build.mjs` (a real 12.7 MB Android build gives a 2.3 KB facts file) and a ready GitHub Actions step is in `apps/first-pass/templates`. The desk takes that file by drop, so nothing posts to Jira by itself. Only the facts of a build are saved, because a build can hold secrets. Changing which stores are checked needs a project administrator.

### The closest usual ways

A checklist, fastlane precheck and the Play pre-launch report each look at one build or one form. None holds the answers and the finished work together. The comparison table is in SOURCES.md.

## The counts

- 55 rules in a separate engine, for 8 stores. The desk runs only the rules of the stores that are switched on.
- A build can fill in 4 of the 71 questions: the ads, analytics and login kits it holds.
- The Rovo agent has 8 actions and 3 skills.
- 672 tests pass (TEST-RUN.md).

## Blockers that come from a word guess

Ten of the 55 rules block a release and judge from words, which the screen marks "judged from words": A1 (a login that reviewers can get in to), A3 (twin bundle ids), A4 (the store's own login beside a third party login), A5 (permission texts), A6 (account deletion), A11 (required reason categories), G3 (the data form against the kits in the build), M1 (title padding), I3 (the AI tag in the description) and K2 (a name that carries a mark). An eleventh, K6, only warns. They block on purpose: a question with no answer, or an answer that cannot be told from words, must not pass quietly. Only A5 has a measured figure, and it is a fit to a set we also mended it on (15 of 16 weak texts among 98), not an accuracy on new texts. We found no public set of labelled rejection texts to hold A5 or G3 against.

## Where the tags come from

Staleness needs a tag on the finished work item (such as "ads" or "purchases"). A team gets them in two ways: a person adds the label, or the Rovo agent proposes one from the words of the work item and a person confirms it. On our 32 starter work items the tag reader finds 7 of 13 right tags and names 1 wrong, so the proposal is a help and not a decision.

## Why the live site and the starter pictures differ

The pictures made from the starter data show 2 warnings and 2 stale answers. The real project FPDEMO on the developer site holds 31 of the 32 starter work items: it was loaded on 8 December, before the monthly subscription item and the microphone warning were added to the starter data. Its desk showed 1 warning and 1 stale answer before it was used by hand, and its panel picture (still 10) shows 1 warning. The rules are the same code on both. Loading the starter data again into a new project gives the 32 and the same numbers as the pictures. The live pictures were taken after one more work item was finished there, so they show 9 stale answers.

