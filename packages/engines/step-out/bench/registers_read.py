"""Reads an NHS body's public register of declared interests.

These are Civica Declare pages that need no sign in, and their robots.txt allows reading. The reader presses the page's own
buttons, one slow request at a time. THE PERSON'S NAME IS NEVER KEPT: the field is dropped before anything is written.
Only interests are opened: nil declarations ("I have nothing to declare"), gifts, hospitality and sponsored events are counted
and left shut, because Step Out matches interests, not presents.

Run: python -I registers_read.py <folder to keep the answers in> <register subdomain> [<subdomain> ...]
Keep the folder out of the repository: the free text of a declaration can still say something about a person.
"""
import datetime
import html
import http.cookiejar
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

GRID = 'ctl00$body$GridViewDeclarations'
NAME_LABELS = re.compile(r'^(full name|first name|surname|forename|name|staff name|email|e-mail)$', re.I)
PAUSE = 0.7
NOT_AN_INTEREST = re.compile(r'nil declaration|gift|hospitality|sponsored event|general sponsorship|donation', re.I)


def opener():
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    op.addheaders = [('User-Agent', 'Mozilla/5.0 (register reader)')]
    return op


def ask(op, url, form=None):
    for tries in range(5):
        try:
            body = urllib.parse.urlencode(form).encode() if form else None
            page = op.open(url, body, timeout=90).read().decode('utf-8', 'replace')
            time.sleep(PAUSE)
            return page
        except Exception as error:  # a slow or busy server: wait longer each time, then give up
            print(f'  try {tries + 1}: {error}', flush=True)
            if tries == 4:
                raise
            time.sleep(15 * (tries + 1))


def attr(tag, name):
    found = re.search(r'\s%s="([^"]*)"' % name, tag)
    return html.unescape(found.group(1)) if found else None


def form_of(page):
    """The fields a browser would send back."""
    out = {}
    for tag in re.findall(r'<input[^>]*>', page):
        name, kind = attr(tag, 'name'), attr(tag, 'type')
        if name and kind in ('hidden', 'text'):
            out[name] = attr(tag, 'value') or ''
    for found in re.finditer(r'(?s)<select[^>]*\sname="([^"]*)".*?</select>', page):
        chosen = re.search(r'<option[^>]*selected[^>]*value="([^"]*)"', found.group(0)) or re.search(r'<option[^>]*value="([^"]*)"', found.group(0))
        out[found.group(1)] = html.unescape(chosen.group(1)) if chosen else ''
    out['__EVENTTARGET'] = ''
    out['__EVENTARGUMENT'] = ''
    return out


def words(fragment):
    return [line.strip() for line in html.unescape(re.sub(r'<[^>]*>', '\n', fragment)).split('\n') if line.strip() and line.strip() != 'more »']


def rows_of(page):
    """Each listed declaration: its button, date, job role and kind. The name in the same cell is not taken."""
    out = []
    for row in re.findall(r'(?s)<tr[^>]*>(?:(?!<tr).)*?</tr>', page):
        button = re.search(r'name="(ctl00\$body\$GridViewDeclarations\$ctl\d+\$lbtForm)"', row)
        if not button:
            continue
        lines = words(row)
        at = next((i for i, line in enumerate(lines) if re.match(r'\d{2}/\d{2}/\d{4}', line)), None)
        if at is None:
            continue
        out.append({'button': button.group(1), 'date': lines[at][:10], 'role': lines[at + 1] if at + 1 < len(lines) else '', 'type': lines[at + 2] if at + 2 < len(lines) else ''})
    return out


def fields_of(page):
    """The labelled fields of one declaration, without the person's name."""
    out = {}
    labels = list(re.finditer(r'(?s)<span id="body_lab_\w+"[^>]*>(.*?)</span>', page))
    for i, found in enumerate(labels):
        label = ' '.join(words(found.group(1)))
        if not label or NAME_LABELS.match(label):
            continue
        chunk = page[found.end(): labels[i + 1].start() if i + 1 < len(labels) else found.end() + 4000]
        area = re.search(r'(?s)<textarea[^>]*>(.*?)</textarea>', chunk)
        select = re.search(r'(?s)<select.*?</select>', chunk)
        chosen = re.search(r'<option selected="selected" value="[^"]*">([^<]*)<', select.group(0)) if select else None
        entry = re.search(r'<input[^>]*type="text"[^>]*>', chunk)
        value = area.group(1) if area else chosen.group(1) if chosen else (attr(entry.group(0), 'value') or '') if entry and not select else ''
        value = html.unescape(value).strip()
        if value and value != 'Select:-':
            out[label] = value
    return out


def read(host, folder):
    url = f'https://{host}.mydeclarations.co.uk/declarations'
    at = os.path.join(folder, f'{host}.json')
    kept = json.load(open(at, encoding='utf-8')) if os.path.exists(at) else {'host': host, 'read': datetime.date.today().isoformat(), 'total': 0, 'shut': 0, 'done': [], 'declarations': []}
    if kept.get('finished'):
        print(f'{host}: already read', flush=True)
        return
    op = opener()
    page = ask(op, url)
    page = ask(op, url, {**form_of(page), '__EVENTTARGET': 'ctl00$body$DropDownListPaging', 'ctl00$body$DropDownListPaging': '20'})
    total = re.search(r'Total Records:(?:\s|<[^>]*>)*(\d+)', page)
    kept['total'] = int(total.group(1)) if total else 0
    number = 1
    while True:
        rows = rows_of(page)
        if number not in kept['done']:
            form = form_of(page)
            found = []
            for row in rows:
                if NOT_AN_INTEREST.search(row['type']):
                    kept['shut'] = kept.get('shut', 0) + 1
                    continue
                detail = ask(op, url, {**form, row['button']: 'more »'})
                found.append({'date': row['date'], 'role': row['role'], 'type': row['type'], 'fields': fields_of(detail)})
            kept['declarations'].extend(found)
            kept['done'].append(number)
            json.dump(kept, open(at, 'w', encoding='utf-8'))
            if number % 5 == 1:
                print(f"{host}: list page {number}, {len(kept['declarations'])} read, {kept.get('shut', 0)} left shut, of {kept['total']}", flush=True)
        if "Page$Next" not in page:
            break
        page = ask(op, url, {**form_of(page), '__EVENTTARGET': GRID, '__EVENTARGUMENT': 'Page$Next'})
        number += 1
    kept['finished'] = True
    json.dump(kept, open(at, 'w', encoding='utf-8'))
    print(f"{host}: finished, {len(kept['declarations'])} read, {kept.get('shut', 0)} left shut, of {kept['total']}", flush=True)


if __name__ == '__main__':
    out_folder = sys.argv[1]
    os.makedirs(out_folder, exist_ok=True)
    for name in sys.argv[2:]:
        read(name, out_folder)
