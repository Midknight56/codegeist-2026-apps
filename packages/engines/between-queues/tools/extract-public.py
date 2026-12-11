# Makes src/fixtures/public-sprints.json from the public sprint records.
#   1. Download train.parquet of https://huggingface.co/datasets/ma-pmo/jira-sprint-delivery at revision
#      8f00be06725ea5d017223bd88e66c2cd5298c97b (CC BY 4.0).
#   2. python -I tools/extract-public.py <path to train.parquet> > src/fixtures/public-sprints.json
# Keeps only: sprint id, sprint start and end, ticket key, whether the ticket had an owner, its story points.
# The five sprints are every complete JSWSERVER sprint in the first 100 rows of the file.
import json, sys
import pandas as pd

d = pd.read_parquet(sys.argv[1])
first = d.head(100)
ids = sorted(first[first.issue_key.str.startswith('JSWSERVER-')].sprint_id.unique().tolist())
j = d[d.issue_key.str.startswith('JSWSERVER-')]
out = []
for sid in ids:
    s = j[j.sprint_id == sid].sort_values('issue_key')
    out.append({'sprintId': int(sid), 'start': str(s.sprint_start.iloc[0])[:10], 'end': str(s.sprint_end.iloc[0])[:10],
                'tickets': [{'key': r.issue_key, 'assigned': bool(r.has_assignee),
                             'points': (None if r.story_points < 0 else float(r.story_points))} for r in s.itertuples()]})
json.dump(out, sys.stdout, indent=1)
