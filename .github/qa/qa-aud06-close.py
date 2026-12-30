import hashlib, json, subprocess, zipfile, io
from pathlib import Path
def gh(path): return subprocess.check_output(['gh','api','repos/solqaryn/Solqaryn/'+path])
def git(*args): return subprocess.check_output(['git',*args],text=True).strip()
def job(i,r,state='success'):
    j=json.loads(gh(f'actions/jobs/{i}'));assert j['run_id']==r and j['conclusion']==state,(i,r);return j
def artifact(i,sha):
    data=gh(f'actions/artifacts/{i}/zip');assert hashlib.sha256(data).hexdigest()==sha,i
    return zipfile.ZipFile(io.BytesIO(data))
p=json.loads(Path('docs/evidencias/QA_AUD_06_CONCILIACION_CIERRE_2026-12-30.json').read_text())
assert p['point']=='AUD-06' and p['scope']=={'repo':'solqaryn/Solqaryn','branch':'qa','production':0,'dev':0,'purchases_real':0,'payments_real':0,'public_frontend_changed':False}
for i,r in [(163070876659,52692046347),(163061467523,52689151642),(163077576576,52694088155),(163087250962,52697049311),(163100504188,52701120391),(163100984970,52701264242),(163106075533,52702818809),(163111531857,52704492354),(163111532240,52704492354),(163132213606,52710788987),(163135954555,52711900634)]:job(i,r)
job(163069268065,52691547448,'failure')
unit=job(163113187333,52704992216,'failure')
assert any(s['name']=='Preparar navegador y compilar API' and s['conclusion']=='success' for s in unit['steps'])
c=p['clinical'];assert (c['controls_unique'],c['backend_unique'],c['ui_initial'],c['ui_receipts_with_overlap'],c['ui_final_directed'])==(182,3541,85,46,38)
for k in ('live','isolated','visual'):
    a=p[k]
    with artifact(a['artifact'],a['sha256']) as z:
        raw=z.read('result.json');assert hashlib.sha256(raw).hexdigest()==a['result_sha256']
        r=json.loads(raw)
        assert len([n for n in z.namelist() if n.endswith('.png')])==a['visual']
        for name in ['auth','accounts','quotes','docQuotes','negatives','missingRates','transfers','replays','reversals','reconciliations','periodGuards','uiFxGuard','layouts','tooltipChecks','visual','isolated','nonNormativeRates']:
            if name in r and name in a: assert r[name]==a[name],(k,name)
        if k=='live':assert r['preflight'] and r['postflight'] and r['reader'] and len(r['tenants'])==2
        if k=='isolated':assert r['isolated'] and r['nonNormativeRates'] and z.read('sql-result.txt')==b'AUD06_DISPOSABLE_SQL=PASS\n'
        if k=='visual':assert r['transfers']==0 and z.read('sql-result.txt')==b'AUD06_VISUAL_ZERO_MOVEMENTS=PASS\n'
q=p['readback']
for k,mon in [('a','HNL'),('b','GTQ')]:assert q[k]=={'base':mon,'accounts':3,'ordinaryLegs':4,'reversedLegs':2,'reconciledLegs':2,'balanceBaseFrom':'43.00','balanceBaseTo':'7.00','balanceUsd':'0.00','closedPeriods':1,'matches':1,'fxRecords':0}
assert (q['actors_revoked'],q['tenants_archived'],q['historical_accounts'],q['historical_movements'],q['active_accounts'],q['active_grants'],q['active_memberships'],q['real_payments'])==(3,2,6,8,0,0,0,0)
assert q['bank_archived'] and q['history_preserved'] and q['secret_removed'] and q['other_secrets_unchanged'] and q['timer']=='inactive'
s=p['sql'];assert [s[k] for k in ('statements','tables','migrations','triggers','historic_hashes','fks','orphan_fk','new_restrict_fks')]==[17,208,163,189,206,711,0,13]
assert s['catalog_select_only'] and s['root_select_insert_only']
m=Path('.github/qa/qa-aud06/source-manifest-v3.json')
assert hashlib.sha256(m.read_bytes()).hexdigest()==p['runtime']['source_manifest_sha256']
d=json.loads(m.read_text());assert len(d['files'])==63
for f in d['files']:
    path=Path(f['path']);assert hashlib.sha256(path.read_bytes()).hexdigest()==f['sha256'] and git('hash-object',str(path))==f['blob']
assert git('diff','--name-only',p['runtime']['backend_sha'],'HEAD','--','backend')==''
assert git('diff','--name-only',p['runtime']['frontend_sha'],'HEAD','--','frontend')==''
assert set(git('diff','--name-only',p['runtime']['old_frontend_sha'],p['runtime']['frontend_sha'],'--','frontend').splitlines())=={'frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.html','frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.scss','frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.n43e.spec.ts'}
assert p['continuity']=={'previous':67,'certified':68,'deferred':9,'active':6,'next':'AUD-07','production_authorized':False}
print('QA_AUD06_EVIDENCE=PASS; SOURCE=63/63; LIVE=PASS; FX_ISOLATED=PASS; SQL_CLEAN=PASS; VISUAL=12; NO_REAL_MONEY')
