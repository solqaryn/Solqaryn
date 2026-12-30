import hashlib,json,os,subprocess,sys,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
if os.environ.get('GITHUB_REPOSITORY')!='solqaryn/Solqaryn' or os.environ.get('GITHUB_REF')!='refs/heads/qa': raise SystemExit('QA only')
record=json.loads(Path('docs/evidencias/QA_AUD_02_AUDITORIA_FINAL_2026-12-29.json').read_text())
out=Path(os.environ['RUNNER_TEMP'])/'aud02-close';out.mkdir(exist_ok=True)
def gh(path): return subprocess.check_output(['gh','api','repos/solqaryn/Solqaryn/'+path])
def acquire(x):
    data=gh('actions/artifacts/'+str(x['artifact'])+'/zip')
    assert hashlib.sha256(data).hexdigest()==x['sha']
    (out/(str(x['artifact'])+'.zip')).write_bytes(data)
    return zipfile.ZipFile(out/(str(x['artifact'])+'.zip'))
def job(x,expected=None):
    j=json.loads(gh('actions/jobs/'+str(x['job'])))
    assert j['run_id']==x['run'] and j['status']=='completed'
    if expected: assert j['conclusion']==expected
    return j
def one_path(z,suffix):
    a=[p for p in z.namelist() if p.endswith(suffix)];assert len(a)==1,(suffix,a)
    return a[0]
def case_ok(root,fragment):
    cs=[c for c in root.iter('testcase') if fragment in c.attrib.get('name','')]
    assert len(cs)==1 and all(not list(cs[0].iter(k)) for k in ('failure','error','skipped')),fragment
widths=set(record['widths'])
assert len(widths)==16
seen=set()
for x in record['geometry']:
    job(x)
    with acquire(x) as z:
        root=ET.fromstring(z.read(one_path(z,'/aud02-junit.xml')))
        for name in x['junit']: case_ok(root,name)
        metrics=[m for p in z.namelist() if p.endswith('/geometry.json') for m in json.loads(z.read(p)) if m['case'].startswith(tuple(x['selected']))]
        assert len(metrics)==x['counts']
        for m in metrics:
            k=(m['case'],m['width']);assert k not in seen and m['width'] in widths
            r=m['result'];assert r['bounds'] and r['rootOverflow']<=2 and r['contentOverflow']<=2 and not r['outside'] and not r['targets'] and not r['clipped']
            seen.add(k)
assert len(seen)==480 and len({x[0] for x in seen})==30
for name in {x[0] for x in seen}: assert {w for n,w in seen if n==name}==widths
print('QA_AUD02_GEOMETRY=480/480')
for x in record['native']:
    job(x)
    with acquire(x) as z:
        root=ET.fromstring(z.read(one_path(z,'/aud02-native-junit.xml')))
        case_ok(root,x['title'])
        proof=json.loads(z.read(one_path(z,x['proof'])))
        assert proof['after']['dpr']==2*proof['before']['dpr'] and 2*proof['after']['w']==proof['before']['w']
        assert proof['after']['outerW']==proof['before']['outerW'] and proof['after']['outerH']==proof['before']['outerH']
        for nm in x['captures']: assert z.getinfo(one_path(z,nm)).file_size>0
assert len(record['native'])==3
print('QA_AUD02_NATIVE_ZOOM_KEYBOARD=3/3')
for x in record['historical']['groups']:
    x={**x,'run':record['historical']['run']}
    job(x,'success')
    # Capture logs in Python, never emit untrusted terminal escapes. The CLI
    # requires explicit permission for raw ANSI bytes even when stdout is a pipe.
    logs=subprocess.check_output(['gh','api','--allow-escape-sequences','repos/solqaryn/Solqaryn/actions/jobs/'+str(x['job'])+'/logs']).decode(errors='replace')
    assert '153 passed' in logs
    with acquire(x) as z: assert z.namelist()
assert len(record['historical']['groups'])==4
print('QA_AUD02_HISTORICAL_612=PASS')
job(record['aud01'],'success')
for x in record['regressions']: job(x,'success')
assert record['scope']['runtimeChanges']==1 and record['scope']['prod']==record['scope']['db']==record['scope']['secret']==0
assert not record['scope']['realLogin']
print('QA_AUD02_EVIDENCE_RECONCILED=PASS; LIVE_AUTH=AUD11_PENDING')
