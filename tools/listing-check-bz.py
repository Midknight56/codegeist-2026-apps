"""Counts every Marketplace limit of docs/lanes/MARKETPLACE-LISTING.md and checks the scope list against the manifest.
Run from the repo root:  python tools/listing-check-bz.py"""
import io, re, sys

bad = []
for app in ['in-good-order', 'my-year', 'step-out']:
    text = io.open(f'docs/submission/{app}/listing/listing.md', encoding='utf-8').read().replace('\r\n', '\n')
    part = dict((h.strip(), b.strip()) for h, b in re.findall(r'^## (.+)\n((?:(?!^## ).*\n?)*)', text, re.M))
    counts = [('name', part['Name'], 60), ('tagline', part['Tagline'], 130), ('summary', part['Summary'], 250), ('more details', part['More details'], 1000), ('release summary', part['Release summary'], 80)]
    for n in (1, 2, 3):
        block = part[f'Highlight {n}']
        for label, limit in [('Title', 50), ('Summary', 220), ('Caption', 220)]:
            counts.append((f'highlight {n} {label.lower()}', re.search(rf'^{label}: (.+)$', block, re.M).group(1), limit))
    print(app + ': ' + ', '.join(f'{k} {len(v)}/{m}' for k, v, m in counts))
    bad += [f'{app}: {k} is {len(v)}, over {m}' for k, v, m in counts if len(v) > m]
    if re.search(r'\bapp\b|atlassian', part['Name'], re.I):
        bad.append(f'{app}: the name holds "app" or "Atlassian"')
    prose = re.sub(r'`[^`]*`', '', '\n'.join(v for k, v, m in counts) + '\n' + part['Permissions and why'] + part['Outside connections'])
    prose = re.sub(r'^\|[ -|]+\|$', '', prose, flags=re.M)
    bad += [f'{app}: dash in "{d}"' for d in re.findall(r'\S*\w[-–—]\w\S*|\S*[–—]\S*', prose)]
    manifest = io.open(f'apps/{app}/manifest.yml', encoding='utf-8').read().replace('\r\n', '\n')
    if app == 'my-year':  # the listing copy has no Confluence scope (tools/listing-manifest-bz.mjs)
        manifest = re.sub(r'^ *- (?:search:confluence|read:space:confluence|write:page:confluence)\n', '', manifest, flags=re.M)
    scopes = set(re.findall(r'^    - ([a-z][a-z:-]+)$', manifest.split('  scopes:\n', 1)[1].split('\napp:')[0], re.M))
    listed = set(re.findall(r'^\| `([^`]+)` \|', part['Permissions and why'], re.M))
    print(f'{app}: scopes in the manifest {len(scopes)}, listed {len(listed)}')
    if scopes != listed:
        bad.append(f'{app}: scopes differ, missing {sorted(scopes - listed)}, extra {sorted(listed - scopes)}')
    if re.search(r'^  external:|^remotes:', manifest, re.M):
        bad.append(f'{app}: the manifest has an outside connection')
print('\n'.join(bad) if bad else 'all limits met, no dashes, scopes match')
sys.exit(1 if bad else 0)
