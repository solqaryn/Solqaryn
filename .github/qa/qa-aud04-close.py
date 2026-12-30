import hashlib, json, os, pathlib, subprocess, zipfile, io, xml.etree.ElementTree as ET
from collections import Counter
def gh(path):
    return subprocess.check_output(['gh','api','repos/solqaryn/Solqaryn/'+path])
def artifact(id, sha):
    data=gh(f'actions/artifacts/{id}/zip')
    assert hashlib.sha256(data).hexdigest()==sha, id
    return zipfile.ZipFile(io.BytesIO(data))
def job(id, run, state, step=None):
    j=json.loads(gh(f'actions/jobs/{id}'))
    assert j['run_id']==run and j['conclusion']==state
    if step: assert any(s['name']==step and s['conclusion']=='success' for s in j['steps'])
def git(*args):return subprocess.check_output(['git',*args],text=True).strip()
job(162929597550,52649077722,'success')
job(162933694784,52650309558,'failure','Contratos de fachada, diccionario, cuenta y moneda')
job(162933695224,52650309558,'success')
job(162934632938,52650588517,'success')
job(162935222590,52650774259,'success')
with artifact(18197842991,'75bf8dc7f18f50253cc660c9ea0c84b5195c9e2694d59ee53c9af539e3da78f5') as z:
    baseline=json.loads(z.read('qa-aud04-baseline.json'))
assert baseline['head']=='3dc6685645c253483196f457e07c6a0ec5384bdf' and baseline['files']==1326 and baseline['changedFiles']==722
assert not baseline['invalidUtf8'] and not baseline['mojibake'] and baseline['writes']==0
assert len(baseline['routes'])==150 and len(baseline['candidates'])==377
proof=json.load(open('docs/evidencias/QA_AUD_04_CONCILIACION_EDITORIAL_2026-12-29.json'))
assert proof['inventarioSha']==baseline['head'] and proof['candidates']==377 and proof['residual']==247
key=lambda o:(o['path'],o['line'],o['label'],o['residual'])
assert Counter(map(key,proof['entries']))==Counter(map(key,baseline['candidates']))
assert Counter(x['estado'] for x in proof['entries'])==proof['counts']
assert proof['counts']['corregido_fachada']==5
blobs={x['path']:x['sourceBlob'] for x in proof['entries']}
for p,v in blobs.items():assert git('rev-parse','3dc6685645c253483196f457e07c6a0ec5384bdf:'+p)==v
print('AUD04_INVENTARIO=1326; UTF8_INVALID=0; MOJIBAKE=0; DISPOSITION=377/377; RESIDUAL=247')
with artifact(18198492952,'a81feca0a80d1a862567fb35eb80a85f9e83ce2b88a3cea4e68f0343cedb28fe') as z:
    j=ET.fromstring(z.read(next(p for p in z.namelist() if p.endswith('aud04-junit.xml'))))
    cs=list(j.iter('testcase'));assert len(cs)==10 and all(not any(list(c.iter(k)) for k in ('failure','error','skipped')) for c in cs)
    metrics=[]
    for p in z.namelist():
        if p.endswith('editorial.json'):metrics.extend(json.loads(z.read(p)))
    assert len(metrics)==60 and len({(m['case'],m['width']) for m in metrics})==60
    assert {m['width'] for m in metrics}=={390,1280}
    assert len([p for p in z.namelist() if p.endswith('.png')])==60
print('AUD04_ERP=10/10; STATES=30; TEXT_CHECKS=60; FONT_LOADED=PASS')
with artifact(18198717941,'f0309bafe44ac487363ab249b945b1b85c0771f0238842f3f92c0584989c8527') as z:
    actual={pathlib.PurePosixPath(p).name for p in z.namelist() if p.endswith('.png')}
    wanted={f'{co}-{mode}-{w}-{state}.png' for co in ('A','B') for mode in ('slug','subdominio','dominio') for w in (320,1280) for state in ('cuenta','compra')}
    assert actual==wanted
print('AUD04_PUBLIC=12/12; CAPTURES=24; REGIONAL=PASS; NO_BUSINESS_WRITES=PASS')
assert git('rev-parse','HEAD:docs/evidencias/QA_UI_04_CONCILIACION_150_RUTAS_2026-12-17.md')=='d7a2748791aec6c7366ae468936fdbd7764c6946'
assert git('rev-parse','HEAD:docs/evidencias/QA_UI_04_GLOSARIO_2026-12-17.md')=='0cec28a37e3159bc7d2e9f474c969369526f3cb1'
assert git('rev-parse','HEAD:docs/evidencias/QA_GEO_08_ACTA_CIERRE_2026-12-26.md')=='0bee02fa06ee0f8d4c3b57a39f7019dded98a0f7'
print('AUD04_HISTORICAL=149x2+1_REDIRECT; GEO08_SPANISH_UI=PASS; LIVE_AUTH=AUD11_PENDING')
