"""Turns the published household fridge workbook into one logger file per sensor.

The workbook: "IoT fridge 1-32 temps FULL.xlsx", University of Lincoln and partners, figshare 10.6084/m9.figshare.4135554.v1,
https://ndownloader.figshare.com/files/6747012 (10,176,856 bytes, SHA-256 140eecdbac144069898d59a9ecb0df974ffd589ed6013908c32e72e237fa83ad).
The record states no licence, so the workbook is not kept here. Fridges 1 to 22 give only a weekday and a time, so their dates
are counted from Tuesday 2016-01-05; fridges 23 to 32 carry their own dates.
Run:  python -I fridges-to-csv.py <workbook> <empty folder>
"""
import datetime, os, re, sys, zipfile
from xml.etree.ElementTree import iterparse

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'


def shared(z):
    out = []
    for _, el in iterparse(z.open('xl/sharedStrings.xml')):
        if el.tag == NS + 'si':
            out.append(''.join(t.text or '' for t in el.iter(NS + 't')))
            el.clear()
    return out


def sheets(z):
    wb = z.read('xl/workbook.xml').decode('utf8')
    rels = z.read('xl/_rels/workbook.xml.rels').decode('utf8')
    ids = {}
    for tag in re.findall(r'<Relationship [^>]*>', rels):
        ids[re.search(r'Id="([^"]+)"', tag).group(1)] = re.search(r'Target="([^"]+)"', tag).group(1).lstrip('/')
    for m in re.finditer(r'<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"', wb):
        t = ids[m.group(2)]
        yield m.group(1), t if t.startswith('xl/') else 'xl/' + t


def rows(z, path, ss):
    for _, el in iterparse(z.open(path)):
        if el.tag != NS + 'row':
            continue
        r = {}
        for c in el.findall(NS + 'c'):
            v = c.find(NS + 'v')
            if v is None:
                continue
            col = 0
            for ch in re.match(r'[A-Z]+', c.get('r')).group(0):
                col = col * 26 + ord(ch) - 64
            r[col - 1] = ss[int(v.text)] if c.get('t') == 's' else v.text
        yield [r.get(i, '') for i in range(max(r) + 1)] if r else []
        el.clear()


def main(book, out):
    z = zipfile.ZipFile(book)
    ss = shared(z)
    written = 0
    for name, path in sheets(z):
        m = re.match(r'(?:logger (\d+)(?: Data)?|Fridge (\d+) Data)$', name)
        if not m:
            continue
        fridge = int(m.group(1) or m.group(2))
        table = list(rows(z, path, ss))
        header = [h.strip() for h in table[0]]
        columns = {p: i for i, h in enumerate(header) for p in ('Top', 'Bottom', 'Door') if h.endswith(p)}
        dated = header[1:3] == ['Date', 'Time']
        for position, col in columns.items():
            lines, when = ['Date,Time,Temperature (C)'], datetime.datetime(2016, 1, 5)
            for k, r in enumerate(table[1:]):
                if len(r) <= col or r[col] == '':
                    continue
                if dated:
                    if r[1] == '' or r[2] == '':
                        continue
                    when_k = datetime.datetime(1899, 12, 30) + datetime.timedelta(days=int(float(r[1])) + float(r[2]) % 1)
                    when_k = (when_k + datetime.timedelta(seconds=30)).replace(second=0, microsecond=0)
                else:
                    when_k = when + datetime.timedelta(minutes=2 * k)
                lines.append('%s,%s,%.1f' % (when_k.strftime('%Y-%m-%d'), when_k.strftime('%H:%M'), float(r[col])))
            with open(os.path.join(out, 'fridge-%02d-%s.csv' % (fridge, position.lower())), 'w', newline='\n') as f:
                f.write('\n'.join(lines) + '\n')
            written += 1
    print('%d logger files written' % written)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
