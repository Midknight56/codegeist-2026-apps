"""Counts what real US labels ask of a refrigerated product that leaves the fridge.

Input: label-sample.jsonl (120 labels from openFDA, CC0) and label-sort.json (the same 120, sorted by hand).
Run:   python -I docs/evidence/cold-verdict/count-labels.py
The kept sample is the one of 8 December 2026. openFDA changes daily, so a new fetch draws other labels.
Draw again from a new fetch (writes label-sample-again.jsonl, leaves the kept sample alone): python -I count-labels.py --from labels.jsonl
"""
import json, os, random, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FRIDGE = re.compile(r'2\s*(°|º|˚|degrees)?\s*C?\s*(to|and|-|–)\s*8\s*(°|º|˚|degrees)|36\s*(°|º|˚|degrees)?\s*F?\s*(to|and|-|–)\s*46', re.I)
TIME = re.compile(r'\b(\d+|one|two|three|four|five|six|seven|ten|fourteen|thirty|sixty|ninety)[\s-]*(consecutive\s+)?(hours?|days?|weeks?|months?)\b', re.I)
ROOM = re.compile(r'room temp|25\s*(°|º|˚|degrees)|30\s*(°|º|˚|degrees)|77\s*(°|º|˚|degrees)|86\s*(°|º|˚|degrees)|out of (the )?refrigerat|outside (of )?(the )?refrigerat|unrefrigerated|without refrigeration', re.I)
PREPARED = re.compile(r'dilut|reconstitut|infusion bag|prepared (solution|syringe|dose)|admixture|compounded|punctur|after first (use|opening|puncture)|once opened|first opened|after opening|in-use|in use|needle|syringe is filled|withdrawn', re.I)
# "do not return it to the refrigerator", "cannot be returned", "do not place back"
NO_RETURN = re.compile(r'[^.]*\b(do not|should not|must not|cannot|can not|may not|never)\b[^.]{0,40}\b(return(ed)?|placed? back|put back|re-?refrigerat|back (in|into|to) the refrigerat)[^.]*\.', re.I)
# "more than once" is only about time out when it is not about freezing ("discard if frozen more than once") and not
# Curosurf's own rule (it may go back to the fridge once), which is counted apart
RETURN_ONCE = {'curosurf'}
MORE_THAN_ONCE = re.compile(r'(?<!frozen )more than once', re.I)


def text_of(r):
    return ' '.join(r[k] for k in ('how_supplied', 'storage_and_handling', 'dosage_and_administration'))


def sample_from(path):
    rows = [json.loads(l) for l in open(path, encoding='utf-8')]
    def key(r):
        k = (r['generic'] or r['brand'] or r['name_line']).lower()
        return re.sub(r'\s+', ' ', re.sub(r'[^a-z ]', ' ', k)).strip()[:60]
    products, seen = {}, set()
    for r in sorted(rows, key=lambda r: r['effective_time'] or '', reverse=True):
        if not FRIDGE.search(r['how_supplied'] + ' ' + r['storage_and_handling']):
            continue
        k = key(r)
        if k in seen:
            continue
        seen.add(k)
        sentences = [s.strip() for s in re.split(r'(?<=[.;])\s+(?=[A-Z•])', text_of(r))]
        hit = any(TIME.search(s) and ROOM.search(s) and not PREPARED.search(s) and len(s) < 700 for s in sentences)
        products[k] = r if hit else None
    keys = sorted(k for k, r in products.items() if r)
    random.Random(20261208).shuffle(keys)
    print('labels read: %d. Products kept at 2 to 8 C: %d. With a time outside the fridge: %d.' % (len(rows), len(seen), len(keys)))
    with open(os.path.join(HERE, 'label-sample-again.jsonl'), 'w', encoding='utf-8', newline='\n') as f:
        for k in keys[:120]:
            f.write(json.dumps(products[k], ensure_ascii=False) + '\n')


def count():
    sort = {s['set_id']: s for s in json.load(open(os.path.join(HERE, 'label-sort.json'), encoding='utf-8'))}
    rows = [json.loads(l) for l in open(os.path.join(HERE, 'label-sample.jsonl'), encoding='utf-8')]
    assert len(rows) == len(sort) == 120
    products = {}
    for r in rows:
        s = sort[r['set_id']]
        if s['sort'] == 'X':
            continue
        brand = re.findall(r'[a-z]+', s['name'].lower())[0]
        t = text_of(r)
        once = s['sort'] == 'C'
        m = NO_RETURN.search(t)
        no_return = bool(m) and not MORE_THAN_ONCE.search(m.group(0)) and 'more than once' not in m.group(0).lower()
        clock = s['sort'] == 'D' and not no_return
        # a label that also caps the time by its expiry date ("whichever occurs first"): the app does not know dates
        dated = bool(re.search(r'expir[a-z]* date|whichever', s['sentence'], re.I))
        # Curosurf may go back to the fridge once within 24 hours; the engine has "not back" or nothing, so a person holds that part
        if brand in RETURN_ONCE:
            dated = True
        products.setdefault(brand, {'name': s['name'], 'once': once, 'noReturn': no_return, 'fromRemoval': clock,
                                    'total': s['sort'] == 'B', 'dated': dated})
    n = len(products)
    more = [p for p in products.values() if p['once'] or p['noReturn'] or p['fromRemoval']]
    print('read by hand: %d. About the stored product: %d. Distinct products among them: %d.'
          % (len(rows), sum(1 for s in sort.values() if s['sort'] != 'X'), n))
    for name, key in (('allow one period only', 'once'), ('say do not put it back in the fridge', 'noReturn'),
                      ('count the days from the day it was removed', 'fromRemoval'), ('give a total over several periods', 'total')):
        k = sum(1 for p in products.values() if p[key])
        print('  %s: %d of %d (%d%%)' % (name, k, n, round(100 * k / n)))
    print('  need a person for a part the app does not hold (the printed expiry date, or the one return of Curosurf): %d of %d' % (sum(1 for p in products.values() if p['dated']), n))
    held_before = sum(1 for p in products.values() if not (p['once'] or p['noReturn'] or p['fromRemoval']) and not p['dated'])
    held_now = sum(1 for p in products.values() if not p['dated'])
    print('whole rule held, before the handling rules: %d of %d (%d%%); with them: %d of %d (%d%%)'
          % (held_before, n, round(100 * held_before / n), held_now, n, round(100 * held_now / n)))
    print('hours at a temperature are enough: %d of %d (%d%%)' % (n - len(more), n, round(100 * (n - len(more)) / n)))
    print('a handling rule is needed too: %d of %d (%d%%)' % (len(more), n, round(100 * len(more) / n)))


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--from':
        sample_from(sys.argv[2])
    count()
