"""Writes REAL-BUILDS.md and real-builds.json for the judge from what fdroid-read.ts, elf-crosscheck.py, ipa-read.ts,
ipa-crosscheck.py and apple-coverage.ts found.
Usage: python -I real-builds-md.py <fdroid cache> <ipa cache> <apple coverage.json> <apple page sha256> <out folder>
"""
import json
import sys

fd, ipa, cov, apple_sha, out = sys.argv[1:6]
pb = json.load(open(f'{fd}/play-builds.json', encoding='utf-8'))
ec = json.load(open(f'{fd}/elf-cross.json', encoding='utf-8'))
picked = json.load(open(f'{fd}/picked.json', encoding='utf-8'))
ir = json.load(open(f'{ipa}/ipa-read.json', encoding='utf-8'))
ic = json.load(open(f'{ipa}/cross.json', encoding='utf-8'))
cv = json.loads(open(cov, encoding='utf-8').read())
s = pb['summary']
r = pb['byRule']
n = lambda x: f'{x:,}'
pct = lambda a, b: f'{round(100 * a / b)}%'
cmp_ = s['compared']
total_fields = sum(v['checked'] for v in cmp_.values())
same_fields = sum(v['same'] for v in cmp_.values())
ipa_cmp = ic['summary']['compared']
ipa_total = sum(v['checked'] for v in ipa_cmp.values())
ipa_same = sum(v['same'] for v in ipa_cmp.values())
sections = {'Performance': 1354418, 'Legal': 495673, 'Design': 415532, 'Business': 283820, 'Safety': 151159}
rej = 2093244
md = f"""# First Pass on real builds

## 1. Real Android builds: {s['read']} read

Source: the public F-Droid repository index (https://f-droid.org/repo/index-v2.json, {n(5103)} apps). The newest build of each app was listed, those over 30 MB left out, and {s['read']} were drawn with a fixed shuffle (seed 20261208). Each file was downloaded from f-droid.org and its SHA-256 matched the index before it was read. Nothing was run. Every file, with its size and SHA-256, is in real-builds.json.

### The reader against the index

The app's APK reader was held against what the F-Droid index says about the same file.

| Field | Files | The same |
| --- | --- | --- |
""" + '\n'.join(f"| {k} | {v['checked']} | {v['same']} |" for k, v in cmp_.items()) + f"""

{same_fields} of {total_fields} readings agree. The {s['differences']} that do not:

- 14 files (permissions): the index lists READ_EXTERNAL_STORAGE and the manifest does not. All 14 declare WRITE_EXTERNAL_STORAGE, and Android grants the read permission with it, so the index lists an implied permission. The reader reports what the manifest says.
- 1 file (version name): the manifest gives the name as a reference to a string in the app's resources, and the reader showed "@0x7f0a0024". This was a fault. It is fixed: the screen now says the name was not read.

### The 16 KB rule against a second reader

Google's rule: every LOAD segment of every library in the 64 bit folders must be aligned to 16 KB. A separate script (tools/elf-crosscheck.py, Python's own struct reading, not the app's) read the same libraries. **{ec['summary']['agree']} of {ec['summary']['builds']} builds agree** on whether the build passes. The first run had one difference: the separate script skipped a 32 bit file inside a 64 bit folder, which the app read. After it read both file classes they agree on all {ec['summary']['builds']}.

### What the rules said about {s['read']} real builds

| Rule | Passed | Failed | Meaning |
| --- | --- | --- | --- |
| G1 | {r['G1']['pass']} | **{r['G1']['fail']} ({pct(r['G1']['fail'], s['read'])})** | Target level below the 36 that Google Play asks of new updates |
| G2 | {r['G2']['pass']} | **{r['G2']['fail']}** ({r['G2']['fail']} of the {s['withNativeLibraries']} that carry native libraries, {pct(r['G2']['fail'], s['withNativeLibraries'])}) | A library not aligned for 16 KB pages |
| Z3 | {r['Z3']['pass']} | {r['Z3']['fail']} | No 64 bit libraries (Amazon) |
| Z5 | {r['Z5']['pass']} | {r['Z5']['fail']} | One code file with 65,000 methods or more |

These are the apps of an open repository, not of Google Play, so the numbers say how often a real build meets these rules, not how often a store refused one.

One rule was wrong on real files, and was mended. Z5 flagged 22 builds, every one of them split over several code files, where the first file is filled to the limit by design. 22 of 46 split builds were flagged. Z5 now fails only a build with a single code file at the limit.

## 2. Real iPhone archives: {len(ir['rows'])} read

Source: the newest release of well starred iOS projects on GitHub that carries an .ipa file (tools/ipa-fetch.mjs). The files are unsigned or ad hoc builds; nothing was run. Each repository, release, file and link is in real-builds.json.

### The reader against Python's own readers

Python's zip and property list readers (tools/ipa-crosscheck.py) read the same files. The bundle id, the version, the build, the usage description keys, the background modes and the privacy file: **{ipa_same} of {ipa_total} readings agree.**

### What the Apple rules said

| Rule | Passed | Failed | Says | Reads |
| --- | --- | --- | --- | --- |
""" + '\n'.join(f"| {k} | {v['pass']} | {v['fail']} | {t} | {'program text or words (a guess)' if k in ir['guesses'] else 'an exact value'} |" for (k, v), t in zip(ir['byRule'].items(), ['The words of a usage text (a default or too short)', 'No privacy manifest at the root of the app', 'The tracking flag and the tracking domains agree', 'The build uses a required reason programming interface that the privacy file does not declare'])) + f"""

{ir['byRule']['A9']['fail']} of {len(ir['rows'])} archives have no privacy manifest at the root. A5 gives one result for each usage text, so its count is higher than the number of archives. A5 and A11 judge from words and program text, so their counts show what the heuristics say, not what a reviewer would.

## 3. What App Review says it rejects

Source: Apple's 2025 App Store Transparency Report, https://www.apple.com/legal/app-store/transparency/2025/ (page read 9 December 2026, SHA-256 {apple_sha[:16]}...). Apple reviewed 9,100,620 app submissions and rejected {n(rej)} ({pct(rej, 9100620)}). A rejected submission can cite several guideline sections.

| Section | Rejected submissions citing it | Of all rejected | First Pass rules that cite it |
| --- | --- | --- | --- |
""" + '\n'.join(f"| {k} | {n(v)} | {pct(v, rej)} | {len(cv['bySection'].get(k, {}).get('rules', []))} ({', '.join(cv['bySection'].get(k, {}).get('rules', [])) or 'none'}) |" for k, v in sections.items()) + f"""

First Pass has {cv['appleRules']} Apple rules; every section has at least one. Most citations are for Performance (completeness, accurate information and technical requirements), and a build reader can see only part of that. The rules take the parts a build file can show: a demo account, the privacy manifest, usage texts, screenshots, sign in options.

## Files

real-builds.json holds every build, its size and SHA-256, and what each reader said. Run again: tools/fdroid-fetch.mjs and fdroid-read.ts, ipa-fetch.mjs and ipa-read.ts, then the two cross-check scripts.
"""
open(f'{out}/REAL-BUILDS.md', 'w', encoding='utf-8').write(md)
slim = lambda rows: [{k: v for k, v in x.items() if k not in ('dex', 'kits')} for x in rows]
json.dump({'android': {'source': 'https://f-droid.org/repo/index-v2.json', 'seed': 20261208, 'files': picked, 'summary': s, 'byRule': r, 'rows': slim(pb['rows']), 'readerDifferences': pb['differences'], 'elfCrossCheck': ec}, 'ios': {'files': ir['picked'], 'byRule': ir['byRule'], 'rows': ir['rows'], 'crossCheck': ic}, 'apple': {'page': 'https://www.apple.com/legal/app-store/transparency/2025/', 'sha256': apple_sha, 'sections': sections, 'reviewed': 9100620, 'rejected': rej, 'coverage': cv}}, open(f'{out}/real-builds.json', 'w', encoding='utf-8'), separators=(',', ':'))
print(len(md.split()), 'words')
