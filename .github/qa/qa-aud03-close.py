import hashlib,json,os,subprocess,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
assert os.environ.get('GITHUB_REPOSITORY')=='solqaryn/Solqaryn' and os.environ.get('GITHUB_REF')=='refs/heads/qa'
record=json.loads(Path('docs/evidencias/QA_AUD_03_AUDITORIA_FINAL_2026-12-29.json').read_text())
out=Path(os.environ['RUNNER_TEMP'])/'aud03-close';out.mkdir(exist_ok=True)
def gh(path):return subprocess.check_output(['gh','api','repos/solqaryn/Solqaryn/'+path])
def job(x,expected):
    j=json.loads(gh('actions/jobs/'+str(x['job'])))
    assert j['run_id']==x['run'] and j['status']=='completed' and j['conclusion']==expected
    return j
def acquire(x):
    data=gh('actions/artifacts/'+str(x['artifact'])+'/zip')
    assert hashlib.sha256(data).hexdigest()==x['sha']
    p=out/(str(x['artifact'])+'.zip');p.write_bytes(data);return zipfile.ZipFile(p)
def one(z,suffix):
    paths=[p for p in z.namelist() if p.endswith(suffix)];assert len(paths)==1,(suffix,paths);return paths[0]
def cases(z):
    return list(ET.fromstring(z.read(one(z,'/aud03-junit.xml'))).iter('testcase'))
def passed(c):
    return not any(list(c.iter(k)) for k in ('failure','error','skipped'))
def metrics(z):
    return [json.loads(z.read(p)) for p in z.namelist() if p.endswith('/contrast.json')]
def row_ok(x):
    assert x['ratio']+1e-6>=x['min'],x
def result_ok(x):
    assert x['rows'] and not x.get('bad',[])
    for r in x['rows']:row_ok(r)
job(record['baseline'],'failure')
with acquire(record['baseline']) as z:
    c=cases(z);assert len(c)==17 and sum(passed(x) for x in c)==5
j=job(record['recovery'],'failure')
assert any(x['name']=='Compilar candidato QA' and x['conclusion']=='success' for x in j['steps'])
with acquire(record['recovery']) as z:
    c=cases(z);assert len(c)==18 and sum(passed(x) for x in c)==16
    green=[x.attrib['name'] for x in c if passed(x)]
    assert sum('paletas renderizadas' in n for n in green)==4 and sum('runtime' in n for n in green)==12
    pre=[];ret=[]
    for data in metrics(z):
        if not isinstance(data,list) or not data:continue
        if 'surface' in data[0]:pre.extend(data)
        elif 'state' in data[0] and not data[0]['state'].startswith('geo-'):ret.append(data)
    assert len(pre)==76 and len({(x['name'],x['width'],x['surface']) for x in pre})==76
    assert len({x['name'] for x in pre})==19
    assert len(ret)==12 and sorted(len(x) for x in ret)==[11]*6+[13]*6
    for result in pre+[x for group in ret for x in group]:result_ok(result)
    preview_min=min(r['ratio'] for x in pre for r in x['rows'])
    runtime_min=min(r['ratio'] for group in ret for x in group for r in x['rows'])
    print('QA_AUD03_PREVIEW=76/76; PALETTES=19; MIN_RATIO=%.4f'%preview_min)
    print('QA_AUD03_RUNTIME=12/12; SURFACES=144; MIN_RATIO=%.4f'%runtime_min)
job(record['final'],'success')
with acquire(record['final']) as z:
    c=cases(z);assert len(c)==2 and all(passed(x) for x in c)
    data=metrics(z);assert len(data)==2
    neg=next(x for x in data if isinstance(x,dict));geo=next(x for x in data if isinstance(x,list))
    assert neg['insuf']>0 and neg['writes']==0 and neg['motion']['name']=='none' and neg['guardado']
    for r in neg['guardado']:row_ok(r)
    assert len(geo)==8 and len({(x['state'],x['width']) for x in geo})==8
    for result in geo:result_ok(result)
    print('QA_AUD03_NEGATIVE_REDUCED_MOTION=PASS; GEO=8/8')
job(record['tabs'],'success')
with acquire(record['tabs']) as z:
    c=cases(z);assert len(c)==1 and passed(c[0])
    data=metrics(z);assert len(data)==1 and len(data[0])==4
    for x in data[0]:
        assert x['style']['background']=='rgb(250, 204, 21)'
        result_ok(x)
    print('QA_AUD03_DISTINCT_BUTTONS=4/4')
job(record['previous'],'success')
for doc in record['priorDocs']:
    assert subprocess.check_output(['git','rev-parse','HEAD:'+doc['path']]).decode().strip()==doc['sha']
assert record['scope']['prod']==record['scope']['db']==record['scope']['secret']==record['scope']['themeWrites']==0 and not record['scope']['authReal']
print('QA_AUD03_RECONCILIATION=19/19; HISTORICAL_PRESERVED=PASS; LIVE_AUTH=AUD11_PENDING')
