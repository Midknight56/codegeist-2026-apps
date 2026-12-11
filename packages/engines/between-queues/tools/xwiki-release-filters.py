"""How often a real team's own split loses tickets: every XWiki release filter, run today by Jira's own search.

XWiki keeps one public dashboard per release (jira.xwiki.org). Most hold a saved filter "Issues fixed in XWiki <release>"
that is the release notes queue: `component != "Development Issues only"` on the release's fixed tickets. The other
queue is the plain opposite. Nobody here picked these pairs: the project made one per release. For each filter this
asks Jira for four totals (the filter, its scope without the component clause, the developers-only queue, and the
tickets with no component) and checks that the first three and the last add up to the scope.
It also counts the project's fixed tickets with no component, all time and since its written rule of 4 March 2025.
Read only, anonymous, stdlib only, 3 requests at a time with a pause. Writes
docs/reports/between-queues/real/xwiki-release-filters.json.
  python tools/xwiki-release-filters.py
"""
import os
import json,re,urllib.request,urllib.parse,time,sys
from concurrent.futures import ThreadPoolExecutor
H={'User-Agent':'between-queues-research','Accept':'application/json'}
def raw(u):
    for t in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read().decode('utf-8','replace')
        except Exception as e: err=e; time.sleep(2)
    raise err
B='https://jira.xwiki.org/'
dl=json.loads(raw(B+'rest/api/2/dashboard?maxResults=1000'))['dashboards']
dl=[b for b in dl if re.match(r'XWiki \d',b['name'])]
def dash(b):
    s=raw(B+'secure/Dashboard.jspa?selectPageId='+b['id']); time.sleep(0.2)
    return b['name'],b['id'],sorted(set(re.findall(r'filterId&quot;:&quot;(\d+)&quot;',s)))
with ThreadPoolExecutor(3) as ex: D=list(ex.map(dash,dl))
fids=sorted({f for _,_,fs in D for f in fs})
def filt(f):
    try: d=json.loads(raw(B+'rest/api/2/filter/'+f)); time.sleep(0.2); return f,d.get('name'),d.get('jql')
    except Exception: return f,None,None
with ThreadPoolExecutor(3) as ex: F={f:(n,j) for f,n,j in ex.map(filt,fids)}
def total(j):
    d=json.loads(raw(B+'rest/api/2/search?'+urllib.parse.urlencode({'jql':j,'maxResults':0}))); time.sleep(0.2); return d['total']
NEG=re.compile(r'\s*AND\s+component\s*!=\s*"Development Issues only"',re.I)
rows=[]
def run(item):
    name,did,fs=item
    for f in fs:
        n,j=F.get(f,(None,None))
        if not j or 'Issues fixed in' not in (n or '') or not NEG.search(j): continue
        base=re.sub(r'\s+ORDER BY.*$','',j,flags=re.I)
        scope=NEG.sub('',base)
        try: r={'dashboard':name,'filter':f,'filterName':n,'jql':j,'counted':total(base),'scope':total(scope),'empty':total(f'({scope}) AND component is EMPTY'),'dev':total(f'({scope}) AND component = "Development Issues only"')}
        except Exception as e: r={'dashboard':name,'filter':f,'error':str(e)}
        return r
with ThreadPoolExecutor(3) as ex: rows=[r for r in ex.map(run,D) if r]
P='project in (XCOMMONS, XRENDERING, XWIKI)'
facts={'fixedNoComponent':total(f'resolution = Fixed AND component is EMPTY AND {P}'),'fixedNoComponentSinceRule':total(f'resolution = Fixed AND component is EMPTY AND {P} AND resolved >= 2025-03-05'),'fixedSinceRule':total(f'resolution = Fixed AND {P} AND resolved >= 2025-03-05'),'rule':'https://forum.xwiki.org/t/jira-components-must-be-set/16623'}
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..','..','docs','reports','between-queues','real','xwiki-release-filters.json')
json.dump({'facts':facts,'read':time.strftime('%Y-%m-%d %H:%M'),'dashboards':len(dl),'rows':rows,'noFilter':[n for n,_,fs in D if not any('Issues fixed in' in (F.get(f,(None,))[0] or '') for f in fs)]},open(OUT,'w',encoding='utf-8'),indent=1)
ok=[r for r in rows if 'error' not in r]
print('dashboards',len(dl),'filters run',len(ok),'errors',len(rows)-len(ok))
print('filters that drop now',sum(1 for r in ok if r['empty']>0),'tickets dropped now',sum(r['empty'] for r in ok))
print('facts',facts)
print('check: counted+dev+empty==scope for',sum(1 for r in ok if r['counted']+r['dev']+r['empty']==r['scope']),'of',len(ok))
