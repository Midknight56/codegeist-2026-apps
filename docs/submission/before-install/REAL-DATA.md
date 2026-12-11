# Before Install on real data

Everything here was read from public sources on 2026-12-08 to 2026-12-09. No package file that the public list calls malicious was downloaded or read. The scripts are in the app's source (tools/hijacks.py, tools/updates-top.ts, tools/title-only-check.ts).

Personal npm account names in the saved records and in `real-data.json` are replaced by labels ("account A"), the same label for the same account, and emails are removed.

## 1. How often an update is the problem

Source: the public advisory list for npm (OSV), one file of 234,257 text records (SHA-256 9f6a5f42ea0a5034...), https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip.

- 15,890 npm packages have only some releases listed as malicious: the package itself was real, and one release was not.
- Asked of the registry's own download counts for the last week: **505 of them have 10,000 downloads a week or more, 219 have 100,000 or more, and 111 have a million or more.**
- By year the package was first listed (10,000 a week or more): 2018: 3, 2021: 3, 2022: 1, 2023: 1, 2024: 4, 2025: 167, 2026: 326.

The download figure is for the package, all releases together. It says how many people depend on the package, not how many took the bad release.

The 40 most downloaded:

| Package | Downloads a week | First listed | Releases listed | Entry |
| --- | --- | --- | --- | --- |
| debug | 1,026,272,787 | 2025 | 4.4.2 | GHSA-4x49-vf9v-38px |
| ansi-styles | 1,000,269,422 | 2025 | 6.2.2 | MAL-2025-46967 |
| strip-ansi | 752,655,295 | 2025 | 7.1.1 | MAL-2025-46980 |
| ansi-regex | 742,610,218 | 2025 | 6.2.1 | MAL-2025-46966 |
| supports-color | 715,728,352 | 2025 | 10.2.1 | MAL-2025-46981 |
| chalk | 698,525,073 | 2025 | 5.6.1 | MAL-2025-46969 |
| wrap-ansi | 649,637,072 | 2025 | 9.0.1 | MAL-2025-46983 |
| color-name | 495,870,201 | 2025 | 2.0.1 | GHSA-5fvm-p68v-5wmh |
| color-convert | 480,687,778 | 2025 | 3.1.1 | GHSA-pxx3-g568-hxr4 |
| eslint-scope | 289,005,121 | 2018 | 3.7.2 | GHSA-hxxf-q3w9-4xgw |
| keyv | 244,391,911 | 2026 | 6.0.0 | MAL-2026-11524 |
| flat-cache | 223,772,364 | 2026 | 6.1.24 | MAL-2026-11971 |
| file-entry-cache | 220,840,381 | 2026 | 11.1.6 | MAL-2026-11970 |
| is-arrayish | 182,506,707 | 2025 | 0.3.3 | GHSA-frh7-2f84-v9mw |
| slice-ansi | 166,277,160 | 2025 | 7.1.1 | MAL-2025-46979 |
| axios | 155,706,652 | 2026 | 0.30.4, 1.14.1 | MAL-2026-2307 |
| error-ex | 142,132,468 | 2025 | 1.3.3 | GHSA-6jp5-hh4c-8c5h |
| napi-postinstall | 85,008,910 | 2025 | 0.3.1 | GHSA-f29h-pxvx-f335 |
| color-string | 82,286,585 | 2025 | 2.1.1 | GHSA-286p-vc9p-p5qv |
| color | 75,314,511 | 2025 | 5.0.1 | GHSA-qrmh-qg46-72pp |
| eslint-config-prettier | 73,994,332 | 2025 | 10.1.6, 10.1.7, 8.10.1... | GHSA-f29h-pxvx-f335 |
| react-hook-form | 70,673,218 | 2026 | 7.73.0 | MAL-2026-2853 |
| synckit | 69,031,390 | 2025 | 0.11.9 | GHSA-f29h-pxvx-f335 |
| @pkgr/core | 64,665,741 | 2025 | 0.2.8 | GHSA-f29h-pxvx-f335 |
| supports-hyperlinks | 62,797,641 | 2025 | 4.1.1 | MAL-2025-46982 |
| rc | 61,533,958 | 2021 | 1.2.9, 1.3.9, 2.3.9 | GHSA-g2q5-5433-rhrf |
| @cacheable/utils | 59,870,160 | 2026 | 2.5.1 | MAL-2026-11561 |
| cacheable | 58,163,289 | 2026 | 2.5.1 | MAL-2026-11963 |
| @cacheable/memory | 57,348,072 | 2026 | 2.2.1 | MAL-2026-11558 |
| @keyv/bigmap | 57,169,190 | 2026 | 6.0.0 | MAL-2026-12007 |
| ua-parser-js | 51,071,569 | 2021 | 0.7.29, 0.8.0, 1.0.0 | GHSA-pjwm-rvh2-c87w |
| cacheable-request | 50,502,495 | 2026 | 13.0.20 | MAL-2026-11964 |
| @posthog/core | 45,270,915 | 2025 | 1.5.6 | MAL-2025-190645 |
| simple-swizzle | 42,881,754 | 2025 | 0.2.3 | GHSA-9g9j-rggx-7fmg |
| fsevents | 40,185,232 | 2023 | 1.0.0 to 1.2.10 | MAL-2023-462 |
| eslint-plugin-prettier | 39,719,288 | 2025 | 4.2.2, 4.2.3 | GHSA-f29h-pxvx-f335 |
| @tanstack/router-core | 35,167,231 | 2026 | 1.169.5, 1.169.8 | GHSA-g7cv-rxg3-hmpx |
| @tanstack/history | 34,803,589 | 2026 | 1.161.12, 1.161.9 | GHSA-g7cv-rxg3-hmpx |
| @tanstack/react-router | 33,987,541 | 2026 | 1.169.5, 1.169.8 | GHSA-g7cv-rxg3-hmpx |
| posthog-js | 28,310,612 | 2025 | 1.297.3 | MAL-2025-191402 |

## 2. What the app does with them

The app asks the same list for the exact version. A release it lists as malware is blocked and cannot be approved. Two ways the list says it were missed at first:

- Six well known hijacked releases were listed only with the tag for embedded malicious code, not as a malicious package entry. The app now counts both.
- Reading all 47 advisories that carry no tag and only say it in the title ("Malicious Package in ...", "... is malware"): **41 would have been let through before, 0 are now.** The app reads those titles too.

The limit: the app blocks what the list holds. A release that is bad and not yet listed is not blocked by this, and no malicious file was run through the 16 rules, because none was downloaded.

## 3. Real updates

The last 8 updates of each of the 100 most downloaded npm packages (list: https://packages.ecosyste.ms, sorted by downloads, read 9 December 2026), each read with the version before it. No release of these was on the malicious list.

| | Updates |
| --- | --- |
| Updates read | 772 |
| Findings in the whole packages | 1,857 |
| Findings new in the update | **210** |
| Updates with nothing new | **655 (85%)** |
| Updates with three new or fewer | 763 (99%) |
| Updates of a package that has an install script | 16 (2 of the 100 packages: esbuild and pnpm) |
| New findings in a file the install script runs | 0 (in none of those 16 did the script or its files gain a finding) |

So a reviewer who reads whole packages faces 1,857 findings. One who reads the change faces 210, and most updates need one button. This set shows the narrowing, not a catch: no update in it adds a script at install, so the catch shown is the built in example and the real update of esbuild (TEST-RUN.md).

New findings by rule: hidden code (a very long line, or invisible characters) 66, a different publisher 62, a new dependency 41, runs commands 16, reads the whole environment 9, names an outside host 7, a program file inside 8, reads a private file 1.

## 4. How far to trust a finding

100 new findings were drawn at random (seed 20261208) and each was read against its line by the developers of the app, one reader, no outside reviewer. They are in real-data.json.

- **98 of 100 say something true of the line**: a different publisher, a new dependency, a long line, a program file, a call. 2 do not: a link inside a comment in a TypeScript source file, which the app cannot tell from code.
- True does not mean worth a minute. Many are routine: a long table of Unicode ranges, a platform build of a compiler, a package that starts a program because that is its job. The rules say what is there. A person decides what it means.
- 32 of the first 100 drawn, before the fixes below, named a line that cannot run.

Fixes made from reading those lines: a comment and a type file are no longer read as code (found with a JavaScript parser, so a package cannot hide a line this way); one named variable is not "the whole environment"; a dependency that is a name for another package is looked up by the package it points to; a policy asking people not to report in public is not "talking to the reviewer"; a test file is read only when code loads it; a web address in a shell comment line is not a call to a host; documentation and type files are not named as added or removed. Whole packages gave 7,661 findings before and 1,857 after (re-run on 9 December after the last two fixes; the 100 hand read findings were drawn before them).

## 5. Per package

| Package | Updates | Findings in whole packages | New |
| --- | --- | --- | --- |
| semver | 8 | 16 | 0 |
| minimatch | 8 | 1 | 1 |
| debug | 8 | 8 | 0 |
| ansi-styles | 8 | 0 | 0 |
| brace-expansion | 8 | 0 | 0 |
| lru-cache | 8 | 1 | 1 |
| commander | 8 | 16 | 1 |
| ms | 8 | 2 | 2 |
| picomatch | 8 | 3 | 3 |
| string-width | 8 | 0 | 0 |
| ansi-regex | 8 | 2 | 2 |
| strip-ansi | 8 | 0 | 0 |
| supports-color | 8 | 0 | 0 |
| tslib | 8 | 1 | 1 |
| @types/node | 8 | 8 | 0 |
| chalk | 8 | 0 | 0 |
| wrap-ansi | 8 | 8 | 1 |
| emoji-regex | 8 | 14 | 11 |
| balanced-match | 8 | 1 | 1 |
| glob | 8 | 16 | 0 |
| type-fest | 8 | 0 | 0 |
| ajv | 8 | 83 | 3 |
| undici-types | 8 | 0 | 0 |
| eslint-visitor-keys | 8 | 1 | 1 |
| escape-string-regexp | 8 | 3 | 3 |
| readable-stream | 8 | 1 | 1 |
| source-map | 8 | 4 | 4 |
| which | 8 | 3 | 3 |
| react-is | 8 | 1 | 1 |
| entities | 8 | 31 | 5 |
| json-schema-traverse | 8 | 0 | 0 |
| p-limit | 8 | 0 | 0 |
| color-name | 8 | 1 | 1 |
| zod | 8 | 352 | 0 |
| safe-buffer | 8 | 0 | 0 |
| color-convert | 8 | 0 | 0 |
| ignore | 8 | 52 | 0 |
| typescript | 8 | 203 | 28 |
| iconv-lite | 8 | 33 | 1 |
| esbuild | 8 | 88 | 0 |
| yallist | 8 | 0 | 0 |
| isexe | 8 | 6 | 3 |
| mime-db | 8 | 1 | 1 |
| postcss | 8 | 16 | 0 |
| glob-parent | 8 | 1 | 1 |
| ws | 8 | 0 | 0 |
| p-locate | 7 | 1 | 1 |
| find-up | 8 | 2 | 2 |
| locate-path | 8 | 0 | 0 |
| path-key | 6 | 6 | 3 |
| has-flag | 5 | 0 | 0 |
| mime-types | 8 | 2 | 2 |
| signal-exit | 8 | 0 | 0 |
| @babel/types | 8 | 8 | 1 |
| uuid | 8 | 3 | 3 |
| nanoid | 8 | 1 | 1 |
| js-yaml | 8 | 0 | 0 |
| magic-string | 8 | 0 | 0 |
| @babel/parser | 8 | 0 | 0 |
| @esbuild/linux-x64 | 8 | 8 | 8 |
| agent-base | 8 | 1 | 1 |
| https-proxy-agent | 8 | 2 | 2 |
| yargs-parser | 8 | 30 | 0 |
| yargs | 8 | 28 | 5 |
| @jridgewell/trace-mapping | 8 | 0 | 0 |
| string_decoder | 8 | 4 | 4 |
| argparse | 8 | 0 | 0 |
| content-type | 8 | 2 | 2 |
| cross-spawn | 8 | 16 | 3 |
| js-tokens | 8 | 0 | 0 |
| isarray | 8 | 0 | 0 |
| @babel/helper-validator-identifier | 8 | 22 | 13 |
| cliui | 8 | 2 | 2 |
| is-fullwidth-code-point | 5 | 1 | 1 |
| @babel/code-frame | 8 | 1 | 1 |
| @jridgewell/sourcemap-codec | 8 | 0 | 0 |
| whatwg-url | 8 | 10 | 2 |
| shebang-regex | 3 | 0 | 0 |
| picocolors | 8 | 2 | 1 |
| shebang-command | 3 | 0 | 0 |
| pnpm | 8 | 532 | 10 |
| undici | 8 | 48 | 0 |
| cookie | 8 | 1 | 1 |
| acorn | 8 | 0 | 0 |
| hasown | 5 | 2 | 2 |
| webidl-conversions | 8 | 3 | 3 |
| tr46 | 8 | 66 | 37 |
| detect-libc | 8 | 9 | 2 |
| @babel/helper-string-parser | 8 | 0 | 0 |
| yaml | 8 | 8 | 0 |
| globals | 8 | 0 | 0 |
| @types/estree | 8 | 0 | 0 |
| path-to-regexp | 8 | 9 | 3 |
| resolve-from | 5 | 0 | 0 |
| json5 | 8 | 40 | 4 |
| minipass | 8 | 0 | 0 |
| @babel/generator | 8 | 0 | 0 |
| function-bind | 5 | 1 | 1 |
| negotiator | 8 | 4 | 4 |
| pretty-format | 8 | 5 | 5 |

## 5. A real listed incident whose files are still on the registry

We asked the registry for the first listed release of the 21 most downloaded packages in the table above, and of fsevents, read on 9 December 2026 (22 releases in all). 21 answered 404: npm removed their files, so no rule can read them (axios 0.30.4 and 1.14.1, debug 4.4.2, chalk 5.6.1 and ansi-styles 6.2.2 among them). One release is still there: fsevents 1.0.0 to 1.2.10, listed as MAL-2023-462 (advisory GHSA-xv2f-5jw4-v95m), which downloaded binary programs from a cloud storage address that had expired and could be taken over. 1.2.11 fixed it.

The same engine as the app read fsevents 1.2.10 and 1.2.11 from the live registry, in memory, nothing run (TEST-RUN.md has the output). For 1.2.10 it puts the public list entry in front of the reviewer as a new finding ("MAL-2023-462: Malicious code in fsevents"), the script that runs at install (`"install": "node install"`) and the lines of install.js that start a program (`spawn(require.resolve('node-pre-gyp/bin/node-pre-gyp'), args, options)`). For the fix, 1.2.11, it shows the install script changed to `"install": "node-gyp rebuild"`: the download is gone and a local build takes its place.

The package also bundles 36 older findings in its node_modules, which a reviewer of an update does not see because they are not new.

### The decision the evidence changes

A reviewer who reads the evidence above decides differently for the two releases, and the engine shows why. For fsevents 1.2.10 it puts in front of them a public list entry and an install script that starts a program: they would refuse it, with the entry as the reason. For fsevents 1.2.11 the same install script is replaced by a local build and the download is gone: they would approve it, with the change as the reason. A change log that says "fixes" for 1.2.11 does not show either. This is how the evidence reads; it is not a decision anyone recorded for fsevents.
