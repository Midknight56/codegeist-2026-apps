# First Pass: where each number on the page comes from

Plan = the written plan made before the build. It is not part of this repository; the facts it holds are named here with their own sources where they have one.

| Number | Source |
| --- | --- |
| Nearly 80% of 40 popular apps: data safety form and privacy policy disagree | Mozilla, 23 Feb 2023, https://www.mozillafoundation.org/en/blog/mozilla-study-data-privacy-labels-for-most-top-apps-in-google-play-store-are-false-or-misleading/ read 8 Dec |
| 32 days, five rejections | Plan 01 section 4, fact 132 (forum thread 858754) |
| 7 apps rejected at once | Plan 01 section 4, our own record (facts 1, 32) |
| 55 rules, 8 stores | `packages/engines/first-pass/src/rules.ts`, `types.ts` |
| The three public files and what was read | `npx vite-node apps/first-pass/tools/read-builds.ts <file>`; f-droid.org/F-Droid.apk 2.0.3 (sha256 dac55a0d…); pocket-casts-android release 8.27-rc-1 app-8.27-rc-1.aab (sha256 c0cc8982…); AltStore release v2.3 AltStore_Classic_Notarized_2_3.ipa (sha256 3cffaf30…) |
| 32 work items, 2 versions, 34 records | `docs/reports/first-pass/PHASE-A.md` |
| "3 things would fail review. 2 warnings.", "Send it. 0 blockers", "2 of 2 checked again" | `packages/engines/first-pass/test/sample.test.ts` |
| 8 actions, 3 skills, 4 read tools | `apps/first-pass/manifest.yml` |
| The quoted App Review message about a camera text | https://developer.apple.com/forums/thread/671725 (posted January 2021) read 8 Dec |
| 10 of 12 Apple rules carry a guideline number or error code; 11 rules judge from words | `apps/first-pass/test/plain-and-ordered.test.ts` |
| 672 tests | `npx vitest run apps/first-pass packages/engines/first-pass`; TEST-RUN.md gives the day of the run (UTC) |
| 150 real F-Droid Android builds: 55 below target level 36, 14 of 73 not 16 KB aligned, 1,035 of 1,050 readings agree, 150 of 150 with a second ELF reader | `apps/first-pass/tools/fdroid-fetch.mjs`, `fdroid-read.ts`, `elf-crosscheck.py` over the F-Droid index (https://f-droid.org/repo/index-v2.json), 9 Dec; REAL-BUILDS.md, real-builds.json |
| 25 real iPhone archives: 150 of 150 readings agree, 21 without a privacy manifest | `apps/first-pass/tools/ipa-fetch.mjs`, `ipa-read.ts`, `ipa-crosscheck.py` over the newest GitHub release files of 25 iOS projects; REAL-BUILDS.md |
| 2,093,244 of 9,100,620 submissions rejected; 1,354,418 Performance, 495,673 Legal, 415,532 Design, 283,820 Business, 151,159 Safety | Apple, 2025 App Store Transparency Report, https://www.apple.com/legal/app-store/transparency/2025/, read 9 Dec (SHA-256 in REAL-BUILDS.md); rules per section from `apps/first-pass/tools/apple-coverage.ts` |
| 98 real usage texts, 16 labelled weak by hand, A5 blocks 15 of them and no other | `a5-labelled.json` (texts read from the Info.plist of the 25 archives, labels by the author), `a5-result.json`, `apps/first-pass/tools/a5-labelled.ts`; the rule was mended on the same set |
| Held out: 120 texts, 25 labelled weak, A5 blocked 13, 8 of them weak, 8 of 25 caught | `a5-heldout.json` (labels committed before the run), `a5-heldout-result.json`, `npx vite-node apps/first-pass/tools/a5-labelled.ts heldout` |
| The forum A5 case | https://developer.apple.com/forums/thread/671725 read 9 Dec 2026: the rejection message is quoted there, the poster's own text is not; `apps/first-pass/tools/forum-case.ts` |
| The sign in chain, 9 answers asked again | `stale-chain.json`, made by `apps/first-pass/tools/stale-chain.ts` with the app's own agent action code |

## The closest usual ways (moved out of the write-up)

| The usual way | What it does | What First Pass adds |
| --- | --- | --- |
| A checklist in a document | A person reads the guidelines | Rules run by code on this build and these answers |
| [fastlane precheck](https://docs.fastlane.tools/actions/precheck/) | Scans your app's details in App Store Connect | Opens the build, and remembers your rejections |
| [Play pre-launch report](https://support.google.com/googleplay/android-developer/answer/9842757) | Taps through an uploaded build on test devices | Answers before any upload, and asks an old answer again when finished work touched it |
| [MobSF, reads APK, AAB and IPA files (README, Supported files)](https://github.com/MobSF/Mobile-Security-Framework-MobSF) |
| [APK Analyzer in Android Studio](https://developer.android.com/studio/debug/apk-analyzer) |
| CountAway 1.2.7, Apache-2.0, 615,472 bytes, SHA-256 5278c630...: F-Droid page and index, records/real-build-countaway.txt |

## Outside sources and their terms (read 10 December 2026)

- F-Droid (f-droid.org): "F-Droid apps are all free software." Each app keeps its own licence. We read 150 builds and keep what the reader found, not the files.
- CountAway 1.2.7, shipped with the app as the real build to try: Apache License 2.0, with the licence file beside it.
- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
- Install role: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due to the organization-wide data access these scopes provide." (developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/, read 10 December 2026)
