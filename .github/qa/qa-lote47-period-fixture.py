"""QA47: authentic audited API creation; exact synthetic period cleanup only."""
import hashlib
import json
import os
import re
import secrets
import sys
from pathlib import Path

from qa_catalog_recovery import identity
from qa_lote43_transport import db_identity, number, read, sql
from qa_ui01_live_identity import require

START = '1901-01-01 00:00:00.000000'
END = '1901-01-01 23:59:59.999999'
WORKFLOW = 'QA - Lote 47 estados financieros LIVE'
COLUMNS = {'Id','EmpresaId','EmpresaUnicidad','FechaInicio','FechaFin','Estado',
           'CerradoEnUtc','CreadoPorUsuarioId','CreadoPorNombreUsuario',
           'ActualizadoPorUsuarioId','ActualizadoPorNombreUsuario',
           'FechaCreacion','FechaActualizacion'}
GUARD = 'CREATE TEMPORARY TABLE qa47_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa47_guard VALUES(0);\nSTART TRANSACTION;\n'


def caller():
    e = os.environ
    require(e.get('CI') == 'true' and e.get('GITHUB_REPOSITORY') == 'solqaryn/Solqaryn'
            and e.get('GITHUB_REF') == 'refs/heads/qa' and e.get('GITHUB_EVENT_NAME') == 'push'
            and e.get('GITHUB_RUN_ATTEMPT') == '1' and e.get('GITHUB_WORKFLOW') == WORKFLOW,
            'QA47 caller')
    run, head, tenant = e.get('GITHUB_RUN_ID',''), e.get('GITHUB_SHA',''), e.get('QA_LIVE_TENANT','')
    require(re.fullmatch(r'[1-9][0-9]{0,13}',run) and re.fullmatch(r'[a-f0-9]{40}',head)
            and re.fullmatch(r'[1-9][0-9]{0,9}',tenant) and int(tenant)<=2147483647, 'QA47 run identity')
    return run,head,int(tenant)


def correlations(j):
    run,tenant,marker=j['run'],j['tenant'],j['marker']
    require(re.fullmatch(r'[1-9][0-9]{0,13}',run) and type(tenant) is int and
            0<tenant<=2147483647 and re.fullmatch('QA47TEST'+run+r'[a-f0-9]{24}',marker),
            'QA47 fixture marker')
    create,close=marker+'-create',marker+'-close'
    require(j['createCorrelation']==create and j['closeCorrelation']==close and
            len(create)<=64 and len(close)<=64,'QA47 correlation binding')
    return create,close


def audit_predicate(j, action):
    create,close=correlations(j)
    require(action in ('Crear','Cerrar'),'QA47 audit action')
    corr=create if action=='Crear' else close
    pred=(f"EmpresaId={j['tenant']} AND Entidad='PeriodoContable' AND Modulo='Configuracion'"
          +f" AND Accion='{action}' AND Resultado='Exito' AND AmbitoAutoridad=1 AND OrigenAutorizacion=1"
          +f" AND BINARY CorrelationId='{corr}' AND UsuarioId>0 AND ReferenciaId>0")
    if action=='Crear':
        pred+=" AND Motivo='Titularidad contable de creacion confirmada'"
    return pred


def schema():
    db_identity()
    require(number("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';",'accounting ownership')==1,'Accounting migration missing')
    require(number("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PeriodosContables' AND ENGINE='InnoDB';",'period engine')==1,'Period engine mismatch')
    require(set(read("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PeriodosContables';",'period columns').splitlines())==COLUMNS,'Period column mismatch')
    require(number("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PeriodosContables' AND COLUMN_NAME='EmpresaUnicidad' AND EXTRA LIKE '%STORED GENERATED%';",'scoped uniqueness')==1,'Period ownership mismatch')
    require(number("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='PeriodosContables';",'period triggers')==0,'Unexpected period trigger')
    require(number("SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='PeriodosContables';",'period incoming references')==0,'Unexpected period dependency')


def fingerprint():
    return hashlib.sha256(read('SELECT * FROM PeriodosContables ORDER BY Id;','period fingerprint').encode()).hexdigest()


def write_journal(path,j):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(j),encoding='utf-8')
    tmp.replace(path)


def prepare(path,run,head,tenant):
    require(not path.exists(),'QA47 duplicate fixture journal')
    pair=json.loads((path.parent/'qa47-pair.json').read_text())
    require(pair['head']==head and (pair['back'],pair['front'])==identity(head) and pair['front']==head,'QA47 live identity changed')
    schema()
    require(number(f'SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND Activa=1;','authorized QA tenant')==1,'QA47 tenant inactive')
    before=fingerprint()
    j={'run':run,'head':head,'tenant':tenant,'baseline':before,'mode':'existing'}
    if number(f'SELECT COUNT(*) FROM PeriodosContables WHERE EmpresaId={tenant};','tenant periods')>0:
        j['cleaned']=False
        write_journal(path,j)
        print('QA_LOTE47_PERIOD_FIXTURE=EXISTING_ONLY',flush=True)
        return
    marker='QA47TEST'+run+secrets.token_hex(12)
    j.update(mode='fixture',marker=marker,createCorrelation=marker+'-create',
             closeCorrelation=marker+'-close',cleaned=False)
    create,close=correlations(j)
    require(number(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE BINARY CorrelationId IN ('{create}','{close}');",'correlation collision')==0,'QA47 correlation collision')
    require(number(f"SELECT COUNT(*) FROM AsientosContables WHERE EmpresaId={tenant} AND Fecha>='{START}' AND Fecha<='{END}';",'historical interval')==0,'QA47 historical interval not empty')
    require(fingerprint()==before,'Periods changed before preparation')
    write_journal(path,j)
    print('QA_LOTE47_PERIOD_FIXTURE=API_PREPARED',flush=True)


def audit_rows(j,action):
    rows=read(f'SELECT ReferenciaId,UsuarioId FROM RegistrosAuditoria WHERE {audit_predicate(j,action)};','exact audit readback').splitlines()
    require(len(rows)<=1,'QA47 ambiguous audit evidence')
    if not rows:
        return None
    values=rows[0].split('\t')
    require(len(values)==2 and all(v.isdigit() and 0<int(v)<=2147483647 for v in values),'QA47 audit identifiers')
    return tuple(map(int,values))


def cleanup(path,run,head,tenant):
    if not path.exists():
        return
    j=json.loads(path.read_text())
    require(j['run']==run and j['head']==head and j['tenant']==tenant and
            re.fullmatch(r'[a-f0-9]{64}',j['baseline']),'QA47 journal identity')
    schema()
    if j['mode']=='existing':
        require(fingerprint()==j['baseline'],'Existing periods changed')
        j.update(cleaned=True,auditPreserved=True)
        write_journal(path,j)
        print('QA_LOTE47_PERIOD_CLEANUP=NO_MUTATION',flush=True)
        return
    require(j['mode']=='fixture','QA47 journal mode')
    create,close=correlations(j)
    # The API serializes accounting writes on this same tenant row. Wait for
    # the preceding transaction, without changing any business record.
    if j.get('createAttempted'):
        require(sql(f'START TRANSACTION;\nSELECT Id FROM Empresas WHERE Id={tenant} AND Activa=1 FOR UPDATE;\nCOMMIT;','accounting transaction barrier')==str(tenant),'QA47 tenant barrier')
    created=audit_rows(j,'Crear')
    closed=audit_rows(j,'Cerrar')
    if created is None:
        require(closed is None and fingerprint()==j['baseline'],'QA47 no authenticated creation evidence; no deletion')
        j.update(cleaned=True,auditPreserved=True,createAudit=0,closeAudit=0)
        write_journal(path,j)
        print('QA_LOTE47_PERIOD_CLEANUP=NO_AUTHENTICATED_MUTATION',flush=True)
        return
    pid,actor=created
    require(type(j.get('actor')) is int and actor==j['actor'],'QA47 authenticated actor mismatch')
    require('id' not in j or type(j['id']) is int and j['id']==pid,'QA47 response/audit ID mismatch')
    require(closed is None or closed==created,'QA47 close audit mismatch')
    state=2 if closed else 1
    p=(f"Id={pid} AND EmpresaId={tenant} AND EmpresaUnicidad={tenant}"
       +f" AND FechaInicio='{START}' AND FechaFin='{END}' AND Estado={state}"
       +" AND "+("CerradoEnUtc IS NOT NULL" if closed else "CerradoEnUtc IS NULL")
       +f" AND (CreadoPorUsuarioId IS NULL OR CreadoPorUsuarioId={actor})"
       +f" AND (ActualizadoPorUsuarioId IS NULL OR ActualizadoPorUsuarioId={actor})")
    a=audit_predicate(j,'Crear')+f' AND ReferenciaId={pid} AND UsuarioId={actor}'
    b=audit_predicate(j,'Cerrar')+f' AND ReferenciaId={pid} AND UsuarioId={actor}'
    owner=f"Entidad='PeriodoContable' AND ReferenciaId={pid} AND Modulo='Configuracion' AND Accion='Crear' AND Motivo='Titularidad contable de creacion confirmada' AND Resultado='Exito'"
    audit_sql=f"SELECT * FROM RegistrosAuditoria WHERE BINARY CorrelationId IN ('{create}','{close}') ORDER BY Id;"
    audit_before=hashlib.sha256(read(audit_sql,'authenticated audit fingerprint').encode()).hexdigest()
    sql(GUARD+f"""SELECT Id FROM Empresas WHERE Id={tenant} AND Activa=1 FOR UPDATE;
SELECT Id FROM PeriodosContables WHERE Id={pid} FOR UPDATE;
INSERT INTO qa47_guard SELECT 0 WHERE (SELECT COUNT(*) FROM RegistrosAuditoria WHERE {a})<>1;
INSERT INTO qa47_guard SELECT 0 WHERE (SELECT COUNT(*) FROM RegistrosAuditoria WHERE {owner})<>1;
INSERT INTO qa47_guard SELECT 0 WHERE (SELECT COUNT(*) FROM RegistrosAuditoria WHERE {b})<>{1 if closed else 0};
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM RegistrosAuditoria WHERE Entidad='PeriodoContable' AND ReferenciaId={pid} AND Modulo='Configuracion' AND Resultado='Exito' AND Accion IN ('Crear','Cerrar') AND COALESCE(BINARY CorrelationId,'') NOT IN ('{create}','{close}'));
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM PeriodosContables WHERE Id={pid} AND COALESCE(({p}),0)=0);
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM AsientosContables WHERE EmpresaId={tenant} AND Fecha>='{START}' AND Fecha<='{END}');
DELETE FROM PeriodosContables WHERE {p};
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM PeriodosContables WHERE Id={pid});
COMMIT;""",'remove only authenticated synthetic period')
    require(number(f'SELECT COUNT(*) FROM PeriodosContables WHERE Id={pid};','cleanup readback')==0,'QA47 period residue')
    require(fingerprint()==j['baseline'],'Preexisting period rows changed')
    require(hashlib.sha256(read(audit_sql,'audit preservation').encode()).hexdigest()==audit_before,'QA47 audit evidence changed')
    j.update(id=pid,cleaned=True,auditPreserved=True,createAudit=1,closeAudit=1 if closed else 0,auditFingerprint=audit_before)
    write_journal(path,j)
    print('QA_LOTE47_PERIOD_AUTHENTICATED_AUDIT=PASS',flush=True)
    print('QA_LOTE47_PERIOD_CLEANUP=PASS',flush=True)


def self_test():
    marker='QA47TEST123'+'a'*24
    j={'run':'123','tenant':7,'marker':marker,'createCorrelation':marker+'-create','closeCorrelation':marker+'-close'}
    p=audit_predicate(j,'Crear')
    require('EmpresaId=7' in p and "Accion='Crear'" in p and 'AmbitoAutoridad=1' in p and 'Motivo=' in p,'QA47 scope selftest')
    for bad in ({**j,'marker':"QA47TEST123';DROP"},{**j,'tenant':0},{**j,'createCorrelation':'invalid'}):
        try:
            correlations(bad)
        except (RuntimeError,ValueError):
            pass
        else:
            raise RuntimeError('QA47 invalid correlation accepted')
    print('QA_LOTE47_FIXTURE_SCOPE_SELFTEST=PASS')


if __name__=='__main__':
    if sys.argv[1:]==['--self-test']:
        self_test()
    else:
        run,head,tenant=caller()
        journal=Path(os.environ['RUNNER_TEMP'])/'qa47-period.json'
        if sys.argv[1:]==['--cleanup']:
            cleanup(journal,run,head,tenant)
        else:
            require(not sys.argv[1:],'QA47 unexpected arguments')
            prepare(journal,run,head,tenant)
