import hashlib,json,subprocess,zipfile,io,pathlib,xml.etree.ElementTree as ET
def gh(path):return subprocess.check_output(['gh','api','repos/solqaryn/Solqaryn/'+path])
def git(*args):return subprocess.check_output(['git',*args],text=True).strip()
def job(i,r,state='success'):
 j=json.loads(gh(f'actions/jobs/{i}'));assert j['run_id']==r and j['conclusion']==state,(i,r)
 return j
def artifact(i,sha):
 data=gh(f'actions/artifacts/{i}/zip');assert hashlib.sha256(data).hexdigest()==sha,i
 return zipfile.ZipFile(io.BytesIO(data))
p=json.load(open('docs/evidencias/QA_AUD_05_CONCILIACION_CIERRE_2026-12-29.json'))
assert p['point']=='AUD-05' and p['scope']['branch']=='qa' and p['scope']['repo']=='solqaryn/Solqaryn'
assert all(p['scope'][k]==0 for k in ['production','dev','purchases_real','payments_real']) and p['scope']['public_frontend_changed'] is False
for i,r in [(155669061280,50451059461),(155774449100,50484820379),(162972485437,52662038113),(162980299753,52664391282),(162990223621,52667416632),(162991745898,52667416632),(162992849835,52668227720),(162993711236,52668489162),(162996085621,52669206796),(163029950513,52678405336),(163036138509,52681415920)]:job(i,r)
job(163026272033,52678405336,'failure')
l=p['live']
with artifact(l['first_artifact'],l['first_artifact_sha256']) as z:
 a=json.loads(z.read('result.json'));assert a['auth']==3 and a['drafts']==a['uploads']==0 and a['docs']==a['purchases']==[]
with artifact(l['artifact'],l['artifact_sha256']) as z:
 raw=z.read('result.json');assert hashlib.sha256(raw).hexdigest()==l['result_sha256'];a=json.loads(raw)
 assert all(a[k] for k in ('preflight','postflight','stockUnchanged','readerReadOnly','readerOwnedDraft'))
 assert [a[k] for k in ('auth','drafts','uploads','uploadReplay','downloads','privateDelivery','negatives','parentDeleteDenied','retired','retirementRepeat','visual')]==[3,2,2,1,3,2,23,2,2,2,6]
 assert [d['compra'] for d in a['docs']]==[45,46] and [d['id'] for d in a['docs']]==[2,3]
 assert [d['mime'] for d in a['docs']]==['application/pdf','image/png']
 assert [d['size'] for d in a['docs']]==[602,79]
 assert [d['empresa'] for d in a['purchases']]==[279,280] and all(d['commercial']=={'subtotal':20.26,'descuento':0,'impuesto':0,'total':20.26} for d in a['purchases'])
 assert len([n for n in z.namelist() if n.endswith('.png')])==6
q=p['readback']
for phase in ['after_live','after_cleanup']:
 assert q[phase]=={'A':'PASS','B':'PASS','phase':phase,'tenants':2,'actors':3,'stock_preserved':True,'payments_and_journals_zero':True,'R2_objects':0}
assert [q[k] for k in ('actors_revoked','tenants_archived','active_temporary_grants','active_temporary_memberships')]==[3,2,0,0]
assert q['history_preserved'] and q['secret_removed'] and q['other_secrets_unchanged'] and q['timer']=='inactive'
s=p['sql'];assert [s[k] for k in ('tables','migrations','triggers','historic_hashes','fks','orphan_fk')]==[207,161,181,206,698,0];assert s['acl_read_only']==['ReglasImpuestoPerfilFiscal','ReglasDocumentoPerfilFiscal'] and s['grantable'] is False
v=p['visual']
with artifact(v['artifact'],v['sha256']) as z:
 j=ET.fromstring(z.read(next(n for n in z.namelist() if n.endswith('aud05-visual-junit.xml'))));cs=list(j.iter('testcase'));assert len(cs)==2 and all(not any(list(c.iter(k)) for k in ('failure','error','skipped')) for c in cs)
 metric_files=[n for n in z.namelist() if n.endswith('geometry.json')];assert len(metric_files)==2
 for n in metric_files:
  data=json.loads(z.read(n));assert len(data)==4 and {m['width'] for m in data}=={320,390,768,1280}
  editor=n.find('editor')>=0
  for m in data:
   assert m['scopeNoOverflow'] and m['inside'] and len(m['cards'])==(3 if editor else 0)
   assert all(c=={'display':'grid','lineSeparated':True,'noOverflow':True} for c in m['cards'])
 assert len([n for n in z.namelist() if n.endswith('.png')])==8
assert git('rev-parse','HEAD:frontend/src/app/features/compras/compra-detail.component.scss')=='9892be46e25dbe3854d9bc781431cd445f03c60c'
assert git('diff','--name-only',p['runtime']['backend_sha'],'HEAD','--','backend','frontend/src','frontend/server','frontend/package.json','frontend/package-lock.json','frontend/angular.json')=='frontend/src/app/features/compras/compra-detail.component.scss'
assert p['continuity']=={'previous':66,'certified':67,'deferred':9,'active':7,'next':'AUD-06','aud11':'pendiente canónico HTTP 502'}
print('AUD05_HISTORICAL=PASS; CANDIDATE=PASS; DDL=PASS; LIVE=PASS; SECURITY=23; CLEAN=PASS; VISUAL=8; SCOPE_QA_ONLY=PASS')
