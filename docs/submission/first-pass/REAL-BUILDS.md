# First Pass on real builds

## 1. Real Android builds: 150 read

Source: the public F-Droid repository index (https://f-droid.org/repo/index-v2.json, 5,103 apps). The newest build of each app was listed, those over 30 MB left out, and 150 were drawn with a fixed shuffle (seed 20261208). Each file was downloaded from f-droid.org and its SHA-256 matched the index before it was read. Nothing was run. Every file, with its size and SHA-256, is in real-builds.json.

### The reader against the index

The app's APK reader was held against what the F-Droid index says about the same file.

| Field | Files | The same |
| --- | --- | --- |
| package | 150 | 150 |
| versionCode | 150 | 150 |
| versionName | 150 | 149 |
| minSdk | 150 | 150 |
| targetSdk | 150 | 150 |
| permissions | 150 | 136 |
| abis | 150 | 150 |

1035 of 1050 readings agree. The 15 that do not:

- 14 files (permissions): the index lists READ_EXTERNAL_STORAGE and the manifest does not. All 14 declare WRITE_EXTERNAL_STORAGE, and Android grants the read permission with it, so the index lists an implied permission. The reader reports what the manifest says.
- 1 file (version name): the manifest gives the name as a reference to a string in the app's resources, and the reader showed "@0x7f0a0024". This was a fault. It is fixed: the screen now says the name was not read.

### The 16 KB rule against a second reader

Google's rule: every LOAD segment of every library in the 64 bit folders must be aligned to 16 KB. A separate script (tools/elf-crosscheck.py, Python's own struct reading, not the app's) read the same libraries. **150 of 150 builds agree** on whether the build passes. The first run had one difference: the separate script skipped a 32 bit file inside a 64 bit folder, which the app read. After it read both file classes they agree on all 150.

### What the rules said about 150 real builds

| Rule | Passed | Failed | Meaning |
| --- | --- | --- | --- |
| G1 | 72 | **55 (37%)** | Target level below the 36 that Google Play asks of new updates |
| G2 | 136 | **14** (14 of the 73 that carry native libraries, 19%) | A library not aligned for 16 KB pages |
| Z3 | 136 | 14 | No 64 bit libraries (Amazon) |
| Z5 | 150 | 0 | One code file with 65,000 methods or more |

These are the apps of an open repository, not of Google Play, so the numbers say how often a real build meets these rules, not how often a store refused one.

One rule was wrong on real files, and was mended. Z5 flagged 22 builds, every one of them split over several code files, where the first file is filled to the limit by design. 22 of 46 split builds were flagged. Z5 now fails only a build with a single code file at the limit.

## 2. Real iPhone archives: 25 read

Source: the newest release of well starred iOS projects on GitHub that carries an .ipa file (tools/ipa-fetch.mjs). The files are unsigned or ad hoc builds; nothing was run. Each repository, release, file and link is in real-builds.json.

### The reader against Python's own readers

Python's zip and property list readers (tools/ipa-crosscheck.py) read the same files. The bundle id, the version, the build, the usage description keys, the background modes and the privacy file: **150 of 150 readings agree.**

### What the Apple rules said

| Rule | Passed | Failed | Says | Reads |
| --- | --- | --- | --- | --- |
| A5 | 2 | 27 | The words of a usage text (a default or too short) | program text or words (a guess) |
| A9 | 4 | 21 | No privacy manifest at the root of the app | an exact value |
| A10 | 4 | 0 | The tracking flag and the tracking domains agree | an exact value |
| A11 | 0 | 4 | The build uses a required reason programming interface that the privacy file does not declare | program text or words (a guess) |

21 of 25 archives have no privacy manifest at the root. A5 gives one result for each usage text, so its count is higher than the number of archives. A5 and A11 judge from words and program text, so their counts show what the heuristics say, not what a reviewer would.

## 3. What App Review says it rejects

Source: Apple's 2025 App Store Transparency Report, https://www.apple.com/legal/app-store/transparency/2025/ (page read 9 December 2026, SHA-256 13416cf414336d7d...). Apple reviewed 9,100,620 app submissions and rejected 2,093,244 (23%). A rejected submission can cite several guideline sections.

| Section | Rejected submissions citing it | Of all rejected | First Pass rules that cite it |
| --- | --- | --- | --- |
| Performance | 1,354,418 | 65% | 3 (A1, A2, A7) |
| Legal | 495,673 | 24% | 2 (A5, A6) |
| Design | 415,532 | 20% | 2 (A3, A4) |
| Business | 283,820 | 14% | 1 (A12) |
| Safety | 151,159 | 7% | 1 (A8) |

First Pass has 12 Apple rules; every section has at least one. Most citations are for Performance (completeness, accurate information and technical requirements), and a build reader can see only part of that. The rules take the parts a build file can show: a demo account, the privacy manifest, usage texts, screenshots, sign in options.

## Files

real-builds.json holds every build, its size and SHA-256, and what each reader said. Run again: tools/fdroid-fetch.mjs and fdroid-read.ts, ipa-fetch.mjs and ipa-read.ts, then the two cross-check scripts.
