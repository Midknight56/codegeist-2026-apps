"""Counts the loans out of Leeds Museums and Galleries in the four published loan lists.

Source: "Museums loans", Leeds City Council / Leeds Museums and Galleries, on Data Mill North,
https://datamillnorth.org (Open Government Licence v3.0). The four files here are the published files, unchanged.
Run:  python -I docs/evidence/loan-home/leeds/count-loans.py
"""
import csv, os, re, statistics

HERE = os.path.dirname(os.path.abspath(__file__))
for name in ('short-2016', 'short-2017', 'long-2016', 'long-2017'):
    rows = list(csv.reader(open(os.path.join(HERE, name + '.csv'), encoding='utf-8-sig', errors='replace')))
    head = rows[0]
    count_col = [i for i, h in enumerate(head) if re.search(r'No of (Objects|Items)', h, re.I)][0]
    data = [r for r in rows[1:] if r and r[0].strip()]
    counts = [int(r[count_col].replace(',', '')) for r in data if len(r) > count_col and re.fullmatch(r'[\d,]+', r[count_col].strip())]
    print('%s: %d loans listed, %d with a number of objects, %d objects, median %s per loan, %d loans of one object, largest %d'
          % (name, len(data), len(counts), sum(counts), statistics.median(counts), sum(1 for c in counts if c == 1), max(counts)))
    print('   columns: ' + ', '.join(h for h in head if h.strip() and not re.fullmatch(r'\w{3}-\d\d|\d{4}', h.strip())))
