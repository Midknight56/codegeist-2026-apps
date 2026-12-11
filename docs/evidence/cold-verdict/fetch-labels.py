"""Reads every US drug label in openFDA that names a refrigerator in its storage text.
openFDA data is released under CC0 (https://open.fda.gov/license/). No key is needed.
Run:  python -I docs/evidence/cold-verdict/fetch-labels.py <out.jsonl>
"""
import json, sys, time, urllib.parse, urllib.request

FIELDS = ('how_supplied', 'storage_and_handling', 'dosage_and_administration')
QUERY = 'how_supplied:"refrigerator"+storage_and_handling:"refrigerator"'


def page(skip):
    url = ('https://api.fda.gov/drug/label.json?limit=100&skip=%d&sort=set_id:asc&search=%s'
           % (skip, urllib.parse.quote(QUERY, safe=':+"')))
    req = urllib.request.Request(url, headers={'User-Agent': 'research-script/1.0'})
    for attempt in range(5):
        try:
            return json.load(urllib.request.urlopen(req, timeout=180))
        except Exception:
            if attempt == 4:
                raise
            time.sleep(10 * (attempt + 1))


def main(out):
    skip, total, kept = 0, None, 0
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        while total is None or skip < total:
            d = page(skip)
            total = d['meta']['results']['total']
            for r in d['results']:
                o = r.get('openfda', {})
                f.write(json.dumps({
                    'set_id': r.get('set_id'), 'version': r.get('version'), 'effective_time': r.get('effective_time'),
                    'brand': (o.get('brand_name') or [''])[0], 'generic': (o.get('generic_name') or [''])[0],
                    'type': (o.get('product_type') or [''])[0],
                    'name_line': ' '.join(r.get('spl_product_data_elements', []))[:160],
                    **{k: ' '.join(r.get(k, [])) for k in FIELDS},
                }, ensure_ascii=False) + '\n')
                kept += 1
            skip += 100
            time.sleep(0.4)
    print('read %d of %d labels, openFDA last updated %s' % (kept, total, d['meta']['last_updated']))


if __name__ == '__main__':
    main(sys.argv[1])
