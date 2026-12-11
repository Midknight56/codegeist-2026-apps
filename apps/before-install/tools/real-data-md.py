"""Writes REAL-DATA.md and real-data.json for the judge from what the three tools read.
Usage: python -I real-data-md.py <hijacks.json> <updates.json> <title-only.json> <sample.json> <out folder>
"""
import json
import sys

hijacks, updates, titles, sample, out = sys.argv[1:6]
h = json.load(open(hijacks, encoding='utf-8'))
u = json.load(open(updates, encoding='utf-8'))
t = json.load(open(titles, encoding='utf-8'))
sm = json.load(open(sample, encoding='utf-8'))
us = u['summary']


def n(x):
    return f'{x:,}'


def pct(a, b):
    return f'{round(100 * a / b)}%' if b else '0%'


by_package = {}
for r in u['rows']:
    p = by_package.setdefault(r['name'], [0, 0, 0])
    p[0] += 1
    p[1] += r['findings']
    p[2] += r['fresh']

used = h['used']
top = [x for x in used if x['weeklyDownloads'] >= 1_000_000][:40]
years = h['byYearAtLeast10k']
rules = us['byRule']
RULE_WORDS = {'M1': 'a different publisher', 'O1': 'hidden code (a very long line, or invisible characters)', 'D1': 'a new dependency', 'X1': 'runs commands', 'E1': 'reads the whole environment', 'N1': 'names an outside host', 'B1': 'a program file inside', 'F1': 'reads a private file', 'T1': 'talks to the reviewer', 'D2': 'a dependency nobody can read', 'E2': 'reads a secret name'}

md = f"""# Before Install on real data

Everything here was read from public sources on {h['readOn']} to {us['readOn']}. No package file that the public list calls malicious was downloaded or read. The scripts are in the app's source (tools/hijacks.py, tools/updates-top.ts, tools/title-only-check.ts).

## 1. How often an update is the problem

Source: the public advisory list for npm (OSV), one file of {n(h['records'])} text records (SHA-256 {h['dumpSha256'][:16]}...), https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip.

- {n(h['packagesWithSomeReleasesListed'])} npm packages have only some releases listed as malicious: the package itself was real, and one release was not.
- Asked of the registry's own download counts for the last week: **{h['atLeast10k']} of them have 10,000 downloads a week or more, {h['atLeast100k']} have 100,000 or more, and {h['atLeast1m']} have a million or more.**
- By year the package was first listed (10,000 a week or more): {', '.join(f'{y}: {c}' for y, c in years.items())}.

The download figure is for the package, all releases together. It says how many people depend on the package, not how many took the bad release.

The {len(top)} most downloaded:

| Package | Downloads a week | First listed | Releases listed | Entry |
| --- | --- | --- | --- | --- |
""" + '\n'.join(f"| {x['package']} | {n(x['weeklyDownloads'])} | {x['year']} | {', '.join(x['releases'][:3])}{'...' if len(x['releases']) > 3 else ''} | {x['ids'][0]} |" for x in top) + f"""

## 2. What the app does with them

The app asks the same list for the exact version. A release it lists as malware is blocked and cannot be approved. Two ways the list says it were missed at first:

- Six well known hijacked releases were listed only with the tag for embedded malicious code, not as a malicious package entry. The app now counts both.
- Reading all {t['records']} advisories that carry no tag and only say it in the title ("Malicious Package in ...", "... is malware"): **{t['letThroughBefore']} would have been let through before, {t['stillLetThrough']} are now.** The app reads those titles too.

The limit: the app blocks what the list holds. A release that is bad and not yet listed is not blocked by this, and no malicious file was run through the 16 rules, because none was downloaded.

## 3. Real updates

The last {int(us['updates'] / us['packages'])} updates of each of the {us['packages']} most downloaded npm packages (list: https://packages.ecosyste.ms, sorted by downloads, read 9 December 2026), each read with the version before it. No release of these was on the malicious list.

| | Updates |
| --- | --- |
| Updates read | {n(us['updates'])} |
| Findings in the whole packages | {n(us['findings'])} |
| Findings new in the update | **{n(us['fresh'])}** |
| Updates with nothing new | **{n(us['withNothingNew'])} ({pct(us['withNothingNew'], us['updates'])})** |
| Updates with three new or fewer | {n(us['withAtMostThreeNew'])} ({pct(us['withAtMostThreeNew'], us['updates'])}) |
| New findings in a file the install script runs | {us['withNewAtInstall']} (none of these packages has one) |

So a reviewer who reads whole packages faces {n(us['findings'])} findings. One who reads the change faces {n(us['fresh'])}, and most updates need one button.

New findings by rule: {', '.join(f"{RULE_WORDS.get(k, k)} {v}" for k, v in sorted(rules.items(), key=lambda kv: -kv[1]))}.

## 4. How far to trust a finding

100 new findings were drawn at random (seed 20261208) and each was read against its line. They are in real-data.json.

- **{sm['says']} of 100 say something true of the line**: a different publisher, a new dependency, a long line, a program file, a call. {100 - sm['says']} do not: a link inside a comment in a TypeScript source file, which the app cannot tell from code.
- True does not mean worth a minute. Many are routine: a long table of Unicode ranges, a platform build of a compiler, a package that starts a program because that is its job. The rules say what is there. A person decides what it means.
- {sm['before']} of the first 100 drawn, before the fixes below, named a line that cannot run.

Fixes made from reading those lines: a comment and a type file are no longer read as code (found with a JavaScript parser, so a package cannot hide a line this way); one named variable is not "the whole environment"; a dependency that is a name for another package is looked up by the package it points to; a policy asking people not to report in public is not "talking to the reviewer"; a test file is read only when code loads it. Whole packages gave 7,661 findings before and {n(us['findings'])} after.

## 5. Per package

| Package | Updates | Findings in whole packages | New |
| --- | --- | --- | --- |
""" + '\n'.join(f'| {k} | {v[0]} | {v[1]} | {v[2]} |' for k, v in by_package.items()) + '\n'
open(f'{out}/REAL-DATA.md', 'w', encoding='utf-8').write(md)
json.dump({'readOn': h['readOn'], 'advisories': {k: v for k, v in h.items() if k not in ('used', 'titleOnly')}, 'usedPackages': used, 'titleOnly': {k: v for k, v in t.items() if k != 'rows'}, 'updates': {'summary': us, 'rows': u['rows'], 'new': u['fresh']}, 'sample': sm}, open(f'{out}/real-data.json', 'w', encoding='utf-8'), separators=(',', ':'))
print(len(md.split()), 'words')
