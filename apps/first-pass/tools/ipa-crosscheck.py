"""A second, separate reading of the same iPhone archives: Python's own zip and property list readers, not the app's.
It holds the app's reading of the bundle id, the version, the build, the usage description keys, the background modes and
whether a privacy file sits in the app, against what the standard library finds in the same files.

Usage: python -I ipa-crosscheck.py <cache folder with ipa/> <ipa-read.json from ipa-read.ts> <out.json>
"""
import json
import plistlib
import sys
import zipfile

cache, read, out = sys.argv[1:4]
data = json.load(open(read, encoding='utf-8'))
fields = ['bundleId', 'version', 'build', 'usage', 'modes', 'privacyFile']
same = {f: 0 for f in fields}
checked = {f: 0 for f in fields}
differences = []
for row, pick in zip(data['rows'], data['picked']):
    if row.get('notRead'):
        continue
    z = zipfile.ZipFile(f"{cache}/ipa/{pick['file']}")
    apps = sorted({n.split('/')[1] for n in z.namelist() if n.startswith('Payload/') and n.split('/')[1].endswith('.app')})
    if not apps:
        differences.append({'repo': row['repo'], 'field': 'app folder', 'reader': row.get('bundleId'), 'other': None})
        continue
    root = f'Payload/{apps[0]}/'
    info = plistlib.loads(z.read(root + 'Info.plist'))
    other = {
        'bundleId': info.get('CFBundleIdentifier'),
        'version': info.get('CFBundleShortVersionString'),
        'build': info.get('CFBundleVersion'),
        'usage': sorted(k for k in info if k.endswith('UsageDescription')),
        'modes': sorted(info.get('UIBackgroundModes', [])),
        'privacyFile': root + 'PrivacyInfo.xcprivacy' in z.namelist(),
    }
    for f in fields:
        checked[f] += 1
        mine = row.get(f)
        if f in ('usage', 'modes'):
            mine = sorted(mine or [])
        if mine == other[f]:
            same[f] += 1
        else:
            differences.append({'repo': row['repo'], 'field': f, 'reader': mine, 'other': other[f]})
summary = {'compared': {f: {'checked': checked[f], 'same': same[f]} for f in fields}, 'differences': len(differences)}
json.dump({'summary': summary, 'differences': differences}, open(out, 'w'), indent=1)
print(json.dumps(summary))
for d in differences:
    print(d)
