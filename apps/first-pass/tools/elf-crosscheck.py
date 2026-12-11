"""A second, separate reading of the native libraries in the same builds, to hold the app's 16 KB page rule (G2) against.
It parses the ELF program headers with its own code (struct), not the app's reader, and asks Google's question: does every
LOAD segment of every library in the 64 bit ABI folders (arm64-v8a, x86_64) have an alignment of 16 KB or more.

Usage: python -I elf-crosscheck.py <cache folder with picked.json and apk/> <play-builds.json from fdroid-read.ts> <out.json>
"""
import json
import struct
import sys
import zipfile

cache, builds, out = sys.argv[1:4]
picked = json.load(open(f'{cache}/picked.json', encoding='utf-8'))
rows = {r['package']: r for r in json.load(open(builds, encoding='utf-8'))['rows']}


def loads(data):
    """The p_align of each LOAD segment of a little endian ELF file (either class), or None when it is not one."""
    if len(data) < 64 or data[:4] != b'\x7fELF' or data[5] != 1 or data[4] not in (1, 2):
        return None
    wide = data[4] == 2
    phoff = struct.unpack_from('<Q', data, 0x20)[0] if wide else struct.unpack_from('<I', data, 0x1c)[0]
    phentsize, phnum = struct.unpack_from('<HH', data, 0x36 if wide else 0x2a)
    aligns = []
    for i in range(phnum):
        at = phoff + i * phentsize
        if at + (56 if wide else 32) > len(data):
            return None
        if struct.unpack_from('<I', data, at)[0] == 1:
            aligns.append(struct.unpack_from('<Q', data, at + 48)[0] if wide else struct.unpack_from('<I', data, at + 28)[0])
    return aligns


result = []
agree = disagree = 0
for p in picked:
    z = zipfile.ZipFile(f"{cache}/apk/{p['file']}")
    bad, total32, total64 = [], 0, 0
    for name in z.namelist():
        if not (name.startswith('lib/') and name.endswith('.so')):
            continue
        # Google asks this of the 64 bit ABIs only
        if not name.startswith(('lib/arm64-v8a/', 'lib/x86_64/')):
            total32 += 1
            continue
        aligns = loads(z.read(name))
        if aligns is None:
            continue
        total64 += 1
        if not aligns or min(aligns) < 0x4000:
            bad.append(name)
    mine = 'fail' if bad else ('pass' if total64 or True else 'pass')
    theirs = rows[p['package']].get('G2')
    if mine == theirs:
        agree += 1
    else:
        disagree += 1
    result.append({'package': p['package'], 'libraries64': total64, 'libraries32': total32, 'notAligned': bad, 'crossCheck': mine, 'app': theirs})

summary = {'builds': len(result), 'agree': agree, 'disagree': disagree, 'withLibraries': sum(1 for r in result if r['libraries64'] or r['libraries32']), 'notAlignedBuilds': sum(1 for r in result if r['notAligned'])}
json.dump({'summary': summary, 'rows': result}, open(out, 'w'), indent=1)
print(summary)
for r in result:
    if r['crossCheck'] != r['app']:
        print('DISAGREE', r['package'], r['crossCheck'], r['app'], r['notAligned'][:3])
