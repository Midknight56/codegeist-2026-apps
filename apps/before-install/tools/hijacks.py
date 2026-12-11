"""Counts, in the public advisory list for npm (OSV), the packages where only some releases are listed as malicious,
and asks the registry how often each is downloaded. Text records only: no package file is fetched and nothing is run.

Usage: python -I hijacks.py <npm all.zip from OSV> <cache folder> <out.json>
The zip: https://osv-vulnerabilities.storage.googleapis.com/npm/all.zip
"""
import collections
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

dump, cache, out = sys.argv[1:4]
TITLE = re.compile(r'^Malicious Package in |\bis malware$|\bcontaining malware\b|^Embedded Malicious Code')


def labelled(v):
    cwe = (v.get('database_specific') or {}).get('cwe_ids') or []
    return v['id'].startswith('MAL-') or 'CWE-506' in cwe or bool(TITLE.search(v.get('summary', '')))


records = collections.defaultdict(list)  # package -> [(record, affected)]
z = zipfile.ZipFile(dump)
total = 0
for name in z.namelist():
    v = json.loads(z.read(name))
    total += 1
    for a in v.get('affected', []):
        if a.get('package', {}).get('ecosystem') == 'npm':
            records[a['package']['name']].append((v, a))

some = {}  # package -> releases listed, where the whole package is not
for pkg, rows in records.items():
    releases, ids, years, whole = set(), set(), [], False
    for v, a in rows:
        if v.get('withdrawn') or not labelled(v):
            continue
        events = [e for r in a.get('ranges', []) for e in r.get('events', [])]
        if any(e.get('introduced') == '0' for e in events) and not any('fixed' in e or 'last_affected' in e for e in events):
            whole = True
            continue
        listed = a.get('versions') or [e['introduced'] for e in events if e.get('introduced') not in (None, '0')]
        if listed:
            releases.update(listed)
            ids.add(v['id'])
            years.append(v.get('published', '')[:4])
    if releases and not whole:
        some[pkg] = {'releases': sorted(releases), 'ids': sorted(ids), 'year': min(years)}

downloads_file = os.path.join(cache, 'downloads.json')
downloads = json.load(open(downloads_file)) if os.path.exists(downloads_file) else {}


def ask(path):
    for attempt in range(6):
        try:
            request = urllib.request.Request('https://api.npmjs.org/downloads/point/last-week/' + path, headers={'user-agent': 'advisory-count'})
            with urllib.request.urlopen(request, timeout=40) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {}
            time.sleep(5 * (attempt + 1))
        except OSError:
            time.sleep(5 * (attempt + 1))
    return None


plain = [p for p in sorted(some) if not p.startswith('@') and p not in downloads]
for i in range(0, len(plain), 100):
    batch = plain[i:i + 100]
    answer = ask(','.join(urllib.parse.quote(p) for p in batch))
    if answer is None:
        continue
    if len(batch) == 1:
        answer = {batch[0]: answer}
    for p in batch:
        downloads[p] = (answer.get(p) or {}).get('downloads', 0)
    time.sleep(1)
json.dump(downloads, open(downloads_file, 'w'))
scoped = [p for p in sorted(some) if p.startswith('@') and p not in downloads]
for i, p in enumerate(scoped):
    answer = ask(urllib.parse.quote(p, safe='@/'))
    if answer is not None:
        downloads[p] = answer.get('downloads', 0)
    time.sleep(0.4)
    if i % 200 == 199:
        json.dump(downloads, open(downloads_file, 'w'))
        print(i + 1, 'of', len(scoped), flush=True)
json.dump(downloads, open(downloads_file, 'w'))

# advisories of packages that have a title-only record, so the app's own rule can be run over them
title_only = []
for pkg, rows in records.items():
    for v, a in rows:
        cwe = (v.get('database_specific') or {}).get('cwe_ids') or []
        if v.get('withdrawn') or v['id'].startswith('MAL-') or 'CWE-506' in cwe or not TITLE.search(v.get('summary', '')):
            continue
        title_only.append({'package': pkg, 'id': v['id'], 'advisories': [{'id': w['id'], 'summary': w.get('summary', ''), 'database_specific': {'cwe_ids': (w.get('database_specific') or {}).get('cwe_ids') or []}} for w, _ in rows if not w.get('withdrawn')]})

used = sorted(({'package': p, 'weeklyDownloads': downloads.get(p, 0), **some[p]} for p in some if downloads.get(p, 0) >= 10000), key=lambda x: -x['weeklyDownloads'])
result = {
    'readOn': time.strftime('%Y-%m-%d'),
    'dumpSha256': hashlib.sha256(open(dump, 'rb').read()).hexdigest(),
    'records': total,
    'maliciousRecordsById': sum(1 for n in z.namelist() if n.startswith('MAL-')),
    'packagesWithSomeReleasesListed': len(some),
    'downloadsAnswered': sum(1 for p in some if p in downloads),
    'atLeast10k': len(used),
    'atLeast100k': sum(1 for x in used if x['weeklyDownloads'] >= 100000),
    'atLeast1m': sum(1 for x in used if x['weeklyDownloads'] >= 1000000),
    'byYearAtLeast10k': dict(sorted(collections.Counter(x['year'] for x in used).items())),
    'used': used,
    'titleOnly': title_only,
}
json.dump(result, open(out, 'w'), indent=1)
print({k: v for k, v in result.items() if k not in ('used', 'titleOnly')})
print('title only records', len(title_only))
for x in used[:60]:
    print(x['weeklyDownloads'], x['package'], x['year'], x['releases'][:4])
