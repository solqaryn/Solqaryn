"""QA47: one closed, tenant-scoped historical period; no commercial records."""
import hashlib
import json
import os
import re
import secrets
import sys
from datetime import datetime, timezone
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


def predicate(j):
    run, tenant, marker, stamp = j['run'], j['tenant'], j['marker'], j['stamp']
    require(type(tenant) is int and 0 < tenant <= 2147483647 and
            re.fullmatch(r'[1-9][0-9]{0,13}',run) and
            re.fullmatch('QA47TEST'+run+r'[a-f0-9]{24}',marker) and
            re.fullmatch(r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}',stamp), 'QA47 fixture marker')
    require(datetime.strptime(stamp,'%Y-%m-%d %H:%M:%S.%f').year>=2026, 'QA47 fixture time')
    m = f"EmpresaId={tenant} AND BINARY CreadoPorNombreUsuario='{marker}'"
    p = (m+f" AND EmpresaUnicidad={tenant} AND FechaInicio='{START}' AND FechaFin='{END}' AND Estado=2"
         + f" AND CerradoEnUtc='{stamp}' AND FechaCreacion='{stamp}' AND FechaActualizacion='{stamp}'"
         + " AND CreadoPorUsuarioId IS NULL AND ActualizadoPorUsuarioId IS NULL AND ActualizadoPorNombreUsuario IS NULL")
    if 'id' in j:
        require(type(j['id']) is int and 0<j['id']<=2147483647,'QA47 fixture ID')
        p += f" AND Id={j['id']}"
    return m,p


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


def setup(path,run,head,tenant):
    require(not path.exists(),'QA47 duplicate fixture journal')
    pair=json.loads((path.parent/'qa47-pair.json').read_text())
    require(pair['head']==head and tuple((pair['back'],pair['front']))==identity(head) and pair['front']==head,'QA47 live identity changed')
    schema()
    require(number(f'SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND Activa=1;','authorized QA tenant')==1,'QA47 tenant inactive')
    before=fingerprint()
    j={'run':run,'head':head,'tenant':tenant,'baseline':before,'mode':'existing'}
    if number(f'SELECT COUNT(*) FROM PeriodosContables WHERE EmpresaId={tenant};','tenant periods')>0:
        j['cleaned']=True
        write_journal(path,j)
        print('QA_LOTE47_PERIOD_FIXTURE=EXISTING_ONLY',flush=True)
        return
    j.update(mode='fixture',marker='QA47TEST'+run+secrets.token_hex(12),
             stamp=datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S.%f'),cleaned=False)
    marker,pred=predicate(j)
    require(number(f'SELECT COUNT(*) FROM PeriodosContables WHERE {marker};','marker collision')==0,'QA47 marker collision')
    require(fingerprint()==before,'Periods changed before insert')
    write_journal(path,j)
    raw=sql(GUARD+f"""SELECT Id FROM PeriodosContables WHERE EmpresaId={tenant} FOR UPDATE;
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM PeriodosContables WHERE EmpresaId={tenant});
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM AsientosContables WHERE EmpresaId={tenant} AND Fecha>='{START}' AND Fecha<='{END}');
INSERT INTO PeriodosContables (EmpresaId,FechaInicio,FechaFin,Estado,CerradoEnUtc,CreadoPorNombreUsuario,FechaCreacion,FechaActualizacion)
VALUES ({tenant},'{START}','{END}',2,'{j['stamp']}','{j['marker']}','{j['stamp']}','{j['stamp']}');
SET @fixture=LAST_INSERT_ID();
INSERT INTO qa47_guard SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM PeriodosContables WHERE Id=@fixture AND {pred});
COMMIT;
SELECT @fixture;""",'create one closed historical QA period')
    require(raw.isdigit() and 0<int(raw)<=2147483647,'QA47 fixture ID missing')
    j['id']=int(raw)
    j['fechaInicio']=START.replace(' ','T')
    j['fechaFin']=END.replace(' ','T')
    marker,pred=predicate(j)
    require(number(f'SELECT COUNT(*) FROM PeriodosContables WHERE {pred};','fixture readback')==1,'QA47 fixture readback')
    write_journal(path,j)
    print('QA_LOTE47_PERIOD_FIXTURE=CREATED',flush=True)


def cleanup(path,run,head,tenant):
    if not path.exists():
        return
    j=json.loads(path.read_text())
    require(j['run']==run and j['head']==head and j['tenant']==tenant and
            re.fullmatch(r'[a-f0-9]{64}',j['baseline']),'QA47 journal identity')
    schema()
    if j['mode']=='existing':
        require(j.get('cleaned') is True and fingerprint()==j['baseline'],'Existing periods changed')
        print('QA_LOTE47_PERIOD_CLEANUP=NO_MUTATION',flush=True)
        return
    require(j['mode']=='fixture','QA47 journal mode')
    marker,pred=predicate(j)
    require(number(f'SELECT COUNT(*) FROM PeriodosContables WHERE {marker};','cleanup cardinality')<=1,'QA47 ambiguous marker')
    sql(GUARD+f"""SELECT Id FROM PeriodosContables WHERE {marker} FOR UPDATE;
INSERT INTO qa47_guard SELECT 0 WHERE (SELECT COUNT(*) FROM PeriodosContables WHERE {marker})>1;
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM PeriodosContables WHERE {marker} AND NOT ({pred}));
DELETE FROM PeriodosContables WHERE {pred};
INSERT INTO qa47_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM PeriodosContables WHERE {marker});
COMMIT;""",'remove only exact QA47 fixture')
    require(number(f'SELECT COUNT(*) FROM PeriodosContables WHERE {marker};','cleanup readback')==0,'QA47 period residue')
    require(fingerprint()==j['baseline'],'Preexisting period rows changed')
    j['cleaned']=True
    write_journal(path,j)
    print('QA_LOTE47_PERIOD_CLEANUP=PASS',flush=True)


def self_test():
    j={'run':'123','tenant':7,'marker':'QA47TEST123'+'a'*24,'stamp':'2026-12-15 14:00:00.123456','id':9}
    m,p=predicate(j)
    require('EmpresaId=7' in m and 'Estado=2' in p and 'Id=9' in p and START in p and END in p,'QA47 scope selftest')
    for bad in ({**j,'marker':"QA47TEST123';DROP"},{**j,'tenant':0},{**j,'stamp':'invalid'},{**j,'id':-1}):
        try:
            predicate(bad)
        except (RuntimeError,ValueError):
            pass
        else:
            raise RuntimeError('QA47 invalid fixture accepted')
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
            setup(journal,run,head,tenant)
