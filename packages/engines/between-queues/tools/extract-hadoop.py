# Makes src/fixtures/hadoop-week.json: one week of open Apache Hadoop tickets from The Public Jira Dataset.
#   1. Download "2025-06-23 ThePublicJiraDataset.zip" from https://doi.org/10.5281/zenodo.15719919 (CC BY 4.0, 5.8 GB).
#   2. python -I tools/extract-hadoop.py extract <zip> hadoop.jsonl      (streams the mongodump archive; about 15 minutes)
#   3. python -I tools/extract-hadoop.py week hadoop.jsonl 2019-19 > src/fixtures/hadoop-week.json
# Step 2 needs pymongo (for bson). It keeps, for each HADOOP ticket: key, made, resolution, status, work type and components.
# Step 3 keeps only the tickets made in that ISO week and still unresolved in the dataset's copy (January 2022), and
# for each only its key, the day it was made, its work type and its components.
import sys, io, json, gzip, struct, zipfile, datetime

def extract(zpath, out):
    import bson
    z = zipfile.ZipFile(zpath)
    g = io.BufferedReader(gzip.GzipFile(fileobj=z.open('ThePublicJiraDataset/3. DataDump/mongodump-JiraReposAnon.archive')), 1 << 22)
    def rd(n):
        b = g.read(n)
        if len(b) != n: raise EOFError
        return b
    def doc():
        l = struct.unpack('<i', rd(4))[0]
        return None if l == -1 else struct.pack('<i', l) + rd(l - 4)
    assert struct.unpack('<I', rd(4))[0] == 0x8199e26d, 'not a mongodump archive'
    doc()                      # archive header
    while doc() is not None:   # one metadata block per collection, then a terminator
        pass
    n = 0
    with open(out, 'w', encoding='utf-8') as f:
        while True:
            try: h = doc()
            except EOFError: break
            if h is None: continue
            hdr = bson.decode(h)
            if hdr.get('EOF'): continue
            while True:
                b = doc()
                if b is None: break
                if hdr.get('collection') != 'Apache': continue
                x = bson.decode(b)
                if not str(x.get('key', '')).startswith('HADOOP-'): continue
                fl = x.get('fields', {})
                f.write(json.dumps({'key': x['key'], 'created': fl.get('created'), 'resolution': (fl.get('resolution') or {}).get('name'),
                                    'status': (fl.get('status') or {}).get('name'),
                                    'type': (fl.get('issuetype') or {}).get('name'),
                                    'components': [c.get('name') for c in (fl.get('components') or [])]}, default=str) + '\n')
                n += 1
    print('kept', n, file=sys.stderr)

def week(jsonl, yw):
    y, w = map(int, yw.split('-'))
    rows = [json.loads(l) for l in open(jsonl, encoding='utf-8')]
    keep = [r for r in rows if not r['resolution'] and datetime.date.fromisoformat(str(r['created'])[:10]).isocalendar()[:2] == (y, w)]
    keep.sort(key=lambda r: int(r['key'].split('-')[1]))
    days = sorted(str(r['created'])[:10] for r in keep)
    json.dump({'id': 'hadoop', 'project': 'HADOOP', 'from': days[0], 'to': days[-1], 'snapshot': '2022-01',
               'tickets': [{'key': r['key'], 'created': str(r['created'])[:10], 'type': r['type'], 'components': r['components']} for r in keep]}, sys.stdout, indent=1)

if __name__ == '__main__':
    {'extract': lambda: extract(sys.argv[2], sys.argv[3]), 'week': lambda: week(sys.argv[2], sys.argv[3])}[sys.argv[1]]()
