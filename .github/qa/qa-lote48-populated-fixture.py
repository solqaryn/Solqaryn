"""QA48: run-owned zero-balance fixture, exact guarded cleanup, no ledger writes."""
import hashlib
import json
import os
import re
import secrets
import sys
from pathlib import Path

WORKFLOW = 'QA - Lote 48 cobertura poblada LIVE'
GUARD = 'CREATE TEMPORARY TABLE qa48_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa48_guard VALUES(0);\nSTART TRANSACTION;\n'


def need(ok, stage):
    if not ok:
        raise RuntimeError(stage)


def binding(j):
    need(re.fullmatch(r'[1-9][0-9]{0,13}', j['run']) and re.fullmatch(r'[a-f0-9]{40}', j['head']) and type(j['tenant']) is int and 0 < j['tenant'] <= 2147483647, 'fixture identity')
    need(re.fullmatch('QA48LIVE'+j['run']+r'[a-f0-9]{16}', j['marker']) is not None, 'fixture marker')
    names = [j['marker']+f'{i:02d}' for i in range(1, 12)]
    need(j['names']==names and all(len(x+'-create')<=64 for x in names), 'fixture name binding')
    need(len(set(j['attempted']))==len(j['attempted']) and set(j['attempted'])<=set(names), 'fixture attempt binding')
    return names


def write(path, j):
    tmp=path.with_suffix('.tmp'); tmp.write_text(json.dumps(j),encoding='utf-8'); tmp.replace(path)


def quoted_names(names):
    need(names and all(re.fullmatch(r'QA48LIVE[0-9]{1,14}[a-f0-9]{16}(?:0[1-9]|1[01])', x) for x in names), 'fixture list')
    return ','.join("'"+x+"'" for x in names)


def ident(s):
    need(re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*',s) is not None, 'schema identifier'); return '`'+s+'`'


def self_test():
    j={'run':'123','head':'a'*40,'tenant':7,'marker':'QA48LIVE123'+'b'*16,'attempted':[]}
    j['names']=[j['marker']+f'{i:02d}' for i in range(1,12)]
    need(len(binding(j))==11 and len(quoted_names(j['names']).split(','))==11,'positive fixture binding')
    for bad in ({**j,'tenant':0},{**j,'marker':"QA48LIVE123'bad"},{**j,'attempted':['unrelated']},{**j,'names':j['names'][:-1]}):
        try: binding(bad)
        except RuntimeError: pass
        else: raise RuntimeError('invalid fixture accepted')
    for bad in ('a`b','a; DROP','a b'):
        try: ident(bad)
        except RuntimeError: pass
        else: raise RuntimeError('invalid identifier accepted')
    print('QA48_FIXTURE_SELF_TEST=PASS')


if sys.argv[1:]==['--self-test']:
    self_test(); sys.exit(0)

from qa_lote43_transport import db_identity, number, read, sql
from qa_catalog_recovery import identity

E=os.environ
need(E.get('CI')=='true' and E.get('GITHUB_REPOSITORY')=='solqaryn/Solqaryn' and E.get('GITHUB_REF')=='refs/heads/qa' and E.get('GITHUB_EVENT_NAME')=='push' and E.get('GITHUB_RUN_ATTEMPT')=='1' and E.get('GITHUB_WORKFLOW')==WORKFLOW,'QA caller')
run,head,tenant=E['GITHUB_RUN_ID'],E['GITHUB_SHA'],E['QA_LIVE_TENANT']
need(re.fullmatch(r'[1-9][0-9]{0,13}',run) and re.fullmatch(r'[a-f0-9]{40}',head) and re.fullmatch(r'[1-9][0-9]{0,9}',tenant) and int(tenant)<=2147483647,'QA run binding')
tenant=int(tenant); path=Path(E['RUNNER_TEMP'])/'qa48-populated-journal.json'


def references(table):
    condition=f"REFERENCED_TABLE_SCHEMA=DATABASE() AND TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{table}'"
    need(not read(f"SELECT TABLE_NAME,CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE {condition} GROUP BY TABLE_NAME,CONSTRAINT_NAME HAVING SUM(REFERENCED_COLUMN_NAME='Id')=0;",'reference shape'),'unexpected alternate referenced key')
    raw=read(f"SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE {condition} AND REFERENCED_COLUMN_NAME='Id' ORDER BY TABLE_NAME,COLUMN_NAME;",'incoming references')
    result=[]
    for line in raw.splitlines():
        t,c,k=line.split('\t'); need(k=='Id','unexpected referenced key'); result.append((ident(t),ident(c)))
    return result


def schema():
    db_identity()
    need(number("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('Bancos','CuentasBancarias') AND ENGINE='InnoDB';",'fixture engines')==2,'fixture engines')
    need(number("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('Bancos','CuentasBancarias');",'fixture triggers')==0,'unexpected triggers')
    for table, cols in [('CuentasBancarias',{'Id','EmpresaId','BancoId','Nombre','NumeroCuenta','Moneda','SaldoInicial','Estado','CreadoPorUsuarioId','ActualizadoPorUsuarioId'}),('Bancos',{'Id','Codigo','Nombre','Activo','Eliminado','FechaCreacion','FechaActualizacion'})]:
        actual=set(read(f"SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}';",'fixture columns').splitlines()); need(cols<=actual,'fixture columns')
    references('CuentasBancarias'); references('Bancos')


def bank_fingerprint(marker):
    return hashlib.sha256(read(f"SELECT * FROM Bancos WHERE BINARY Codigo<>'{marker}-BANK' ORDER BY Id;",'preserve bank catalogue').encode()).hexdigest()


def prepare():
    need(not path.exists(),'prior journal'); pair=json.loads((path.parent/'qa48-identity.json').read_text()); need(pair['head']==head and pair['front']==head and identity(head)==(pair['back'],pair['front']),'QA identity')
    schema()
    probe=GUARD+'INSERT INTO qa48_guard SELECT 0 WHERE 1=1;\nCOMMIT;'
    try: sql(probe,'negative transaction guard')
    except RuntimeError as ex: need('code=1062 state=23000' in str(ex),'guard negative probe')
    else: raise RuntimeError('transaction guard did not fail closed')
    need(number(f'SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND Activa=1;','authorized QA company')==1,'company authority')
    need(number(f'SELECT COUNT(*) FROM CuentasBancarias WHERE EmpresaId={tenant};','empty test company')==0,'test company not empty; no fixture mutation')
    marker='QA48LIVE'+run+secrets.token_hex(8); names=[marker+f'{i:02d}' for i in range(1,12)]
    j={'run':run,'head':head,'tenant':tenant,'marker':marker,'names':names,'attempted':[],'created':[],'bankId':None,'bankMode':'existing','cleaned':False,'bankBaseline':bank_fingerprint(marker)}; binding(j)
    need(number(f"SELECT COUNT(*) FROM CuentasBancarias WHERE BINARY NumeroCuenta IN ({quoted_names(names)});",'fixture collision')==0,'account marker collision')
    need(number(f"SELECT COUNT(*) FROM Bancos WHERE BINARY Codigo='{marker}-BANK';",'bank collision')==0,'bank marker collision')
    active=read('SELECT Id FROM Bancos WHERE Activo=1 AND Eliminado=0 ORDER BY Id LIMIT 1;','eligible catalogue')
    if active:
        need(active.isdigit() and 0<int(active)<=2147483647,'eligible bank identifier'); j['bankId']=int(active); write(path,j)
    else:
        j['bankMode']='fixture'; write(path,j)
        value=sql(GUARD+f"""INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM Bancos WHERE Activo=1 AND Eliminado=0);
INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM Bancos WHERE BINARY Codigo='{marker}-BANK');
INSERT INTO Bancos (Codigo,Nombre,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES ('{marker}-BANK','{marker}-BANK',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @bank=LAST_INSERT_ID();
COMMIT;
SELECT @bank;""",'create only run-owned QA bank')
        need(value.isdigit() and 0<int(value)<=2147483647,'synthetic bank identifier'); j['bankId']=int(value); write(path,j)
    need(number(f"SELECT COUNT(*) FROM Bancos WHERE Id={j['bankId']} AND Activo=1 AND Eliminado=0;",'bank eligibility')==1,'bank eligibility')
    print('QA48_POPULATED_FIXTURE_PREPARED=PASS',flush=True)


def cleanup():
    if not path.exists(): return
    j=json.loads(path.read_text()); names=binding(j); need((j['run'],j['head'],j['tenant'])==(run,head,tenant),'journal scope'); schema()
    marker=j['marker']; q=quoted_names(names); bank=j['bankId']; mode=j['bankMode']; need(mode in ('fixture','existing'),'bank mode')
    if mode=='fixture' and bank is None:
        raw=read(f"SELECT Id FROM Bancos WHERE BINARY Codigo='{marker}-BANK' AND BINARY Nombre='{marker}-BANK' AND Activo=1 AND Eliminado=0;",'recover synthetic bank')
        need(not raw or raw.isdigit(),'bank recovery ambiguous'); bank=int(raw) if raw else None
    if bank is not None: need(type(bank) is int and 0<bank<=2147483647,'bank identity')
    raw=read(f"SELECT Id,NumeroCuenta FROM CuentasBancarias WHERE BINARY NumeroCuenta IN ({q}) ORDER BY Id;",'exact fixture rows')
    rows=[]
    for line in raw.splitlines():
        a,n=line.split('\t'); need(a.isdigit() and 0<int(a)<=2147483647 and n in j['attempted'],'unattributed account'); rows.append((int(a),n))
    need(len({a for a,n in rows})==len(rows) and len({n for a,n in rows})==len(rows),'duplicate fixture')
    actor=j.get('actor'); audits=0; audit_complete=True; edit_audit=0
    known=j['created']; need(isinstance(known,list) and all(type(x.get('id')) is int and (x['id'],x['name']) in rows for x in known),'confirmed fixture identity')
    if rows:
        need(type(actor) is int and 0<actor<=2147483647 and bank is not None,'fixture actor/bank')
    for a,n in rows:
        pred=f"EmpresaId={tenant} AND Entidad='CuentaBancaria' AND Modulo='Finanzas' AND Accion='Crear' AND Resultado='Exito' AND AmbitoAutoridad=1 AND OrigenAutorizacion=1 AND UsuarioId={actor} AND ReferenciaId={a} AND BINARY CorrelationId='{n}-create'"
        count=number(f'SELECT COUNT(*) FROM RegistrosAuditoria WHERE {pred};','authenticated creation audit'); audits+=count; audit_complete=audit_complete and count==1
    if j.get('editAttempted'):
        eid=j['editId']; need(type(eid) is int and (eid,names[0]) in rows,'edit ownership')
        edit_audit=number(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={tenant} AND Entidad='CuentaBancaria' AND Modulo='Finanzas' AND Accion='Editar' AND Resultado='Exito' AND AmbitoAutoridad=1 AND OrigenAutorizacion=1 AND UsuarioId={actor} AND ReferenciaId={eid} AND BINARY CorrelationId='{names[0]}-edit';",'authenticated edit audit')
    audit_pred="BINARY CorrelationId IN ("+','.join("'"+n+"-create'" for n in names)+",'"+names[0]+"-edit')"
    audit_before=hashlib.sha256(read(f'SELECT * FROM RegistrosAuditoria WHERE {audit_pred} ORDER BY Id;','audit fingerprint').encode()).hexdigest()
    parts=[GUARD]
    if rows:
        ids=','.join(str(a) for a,n in rows); pair=' OR '.join(f"(Id={a} AND BINARY NumeroCuenta='{n}' AND BINARY Nombre IN ('{n}','{n}-EDIT'))" if n==names[0] and j.get('editAttempted') else f"(Id={a} AND BINARY NumeroCuenta='{n}' AND BINARY Nombre='{n}')" for a,n in rows)
        pred=f"EmpresaId={tenant} AND BancoId={bank} AND Moneda='HNL' AND SaldoInicial=0 AND Estado=1 AND (CreadoPorUsuarioId IS NULL OR CreadoPorUsuarioId={actor}) AND (ActualizadoPorUsuarioId IS NULL OR ActualizadoPorUsuarioId={actor}) AND ({pair})"
        parts.append(f'SELECT Id FROM CuentasBancarias WHERE Id IN ({ids}) FOR UPDATE;')
        parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE (SELECT COUNT(*) FROM CuentasBancarias WHERE {pred})<>{len(rows)};')
        for t,c in references('CuentasBancarias'):
            parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM {t} WHERE {c} IN ({ids}));')
        parts.append(f"INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM MovimientosFinancieros WHERE ModuloOrigen='Bancos' AND ReferenciaId IN ({ids}));")
        parts.append(f'DELETE FROM CuentasBancarias WHERE {pred};')
        parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM CuentasBancarias WHERE Id IN ({ids}));')
    if mode=='fixture' and bank is not None:
        bp=f"Id={bank} AND BINARY Codigo='{marker}-BANK' AND BINARY Nombre='{marker}-BANK' AND Activo=1 AND Eliminado=0"
        parts.append(f'SELECT Id FROM Bancos WHERE Id={bank} FOR UPDATE;')
        parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE (SELECT COUNT(*) FROM Bancos WHERE {bp})<>1;')
        for t,c in references('Bancos'):
            parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM {t} WHERE {c}={bank});')
        parts.append(f'DELETE FROM Bancos WHERE {bp};')
        parts.append(f'INSERT INTO qa48_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM Bancos WHERE Id={bank});')
    parts.append('COMMIT;'); sql('\n'.join(parts),'remove exact run-owned zero-balance fixtures only')
    need(number(f"SELECT COUNT(*) FROM CuentasBancarias WHERE BINARY NumeroCuenta IN ({q});",'no fixture residue')==0,'fixture residue')
    need(number(f"SELECT COUNT(*) FROM Bancos WHERE BINARY Codigo='{marker}-BANK';",'no synthetic bank residue')==0,'bank residue')
    j.update(cleaned=True,creationAudits=audits,auditComplete=audit_complete,editAudit=edit_audit,removed=len(rows),auditPreserved=hashlib.sha256(read(f'SELECT * FROM RegistrosAuditoria WHERE {audit_pred} ORDER BY Id;','audit preservation').encode()).hexdigest()==audit_before,preexistingPreserved=bank_fingerprint(marker)==j['bankBaseline'] and number(f'SELECT COUNT(*) FROM CuentasBancarias WHERE EmpresaId={tenant};','test company restored')==0)
    write(path,j); need(j['auditPreserved'] and j['preexistingPreserved'],'preservation failure'); print('QA48_POPULATED_CLEANUP=PASS',flush=True)


if sys.argv[1:]==['--cleanup']: cleanup()
elif not sys.argv[1:]: prepare()
else: raise RuntimeError('unexpected arguments')
