"""Keep only the lines of rules-in-the-wild.json that read as JQL, drop the same line seen in several repositories
(forks and mirrors), and count how many leave the empty value out.

A line reads as JQL when it has an upper case AND or OR and at least one JQL word: a project clause, ORDER BY,
currentUser(), issuetype, statusCategory, resolution, sprint in, or the word jql. The status field is a control:
Jira requires a status, so a status rule never meets an empty status and is not a leak.

  python tools/rules-in-the-wild-jql.py <rules-in-the-wild.json> <out.json> [sample_size]
The first pass kept 400 characters of each line; the kept lines are read again in full from GitHub (gh, read only).
Prints the counts and a random sample (seed 7) for a hand check.
"""
import json, re, sys, random, subprocess, base64

src, out = sys.argv[1], sys.argv[2]
k = int(sys.argv[3]) if len(sys.argv) > 3 else 30
d = json.load(open(src, encoding='utf-8'))
JQL_WORD = re.compile(r'(\bproject\s*(=|in\b)|ORDER BY|currentUser\(\)|\bissuetype\b|statusCategory|\bresolution\s*(=|is\b)|\bsprint\s+in\b|\bjql\b)', re.I)
CONNECT = re.compile(r'\b(AND|OR)\b')
seen, kept = set(), []
for r in d['rules']:
    t = r['text']
    if not (CONNECT.search(t) and JQL_WORD.search(t)):
        continue
    key = (r['field'], re.sub(r'\s+', ' ', t))
    if key in seen:
        continue
    seen.add(key)
    kept.append(r)
blobs = {}
for r in kept:
    if r['blob'] not in blobs:
        g = subprocess.run(['gh', 'api', f"repos/{r['repo']}/git/blobs/{r['blob']}"], capture_output=True, text=True, encoding='utf-8', timeout=90)
        blobs[r['blob']] = base64.b64decode(json.loads(g.stdout)['content']).decode('utf-8', 'replace').splitlines() if g.returncode == 0 else None
    lines = blobs[r['blob']]
    if lines and r['line'] <= len(lines):
        r['text'] = lines[r['line'] - 1].strip()
summary = {}
for r in kept:
    s = summary.setdefault(r['field'], {'rules': 0, 'repaired': 0, 'repos': set()})
    s['rules'] += 1
    s['repaired'] += r['repaired']
    s['repos'].add(r['repo'])
summary = {f: {'rules': v['rules'], 'with_empty_clause': v['repaired'], 'without': v['rules'] - v['repaired'], 'repos': len(v['repos'])} for f, v in summary.items()}
random.seed(7)
sample = random.sample(kept, min(k, len(kept)))
json.dump({'from': src, 'read': d['read'], 'summary': summary, 'rules': kept, 'hand_check_sample': sample}, open(out, 'w', encoding='utf-8'), indent=1)
print(json.dumps(summary, indent=1))
for i, r in enumerate(sample):
    print(i, r['field'], 'EMPTY' if r['repaired'] else 'no-empty', r['repo'], '|', r['text'][:170])
