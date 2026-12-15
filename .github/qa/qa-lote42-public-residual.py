"""QA public catalogue residual: temporary, zero-stock, run-owned fixtures only."""
import hashlib
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from qa_catalog_recovery import BACKEND, PROXY, GUARDS, api, equivalent, identity
from qa_ui01_live_identity import git, require
from qa_v9_transport import request_open

PARENT = '9d8e20f5d49f01ae2eda6f0e469efd84a6339051'
SOURCE = '9d8e20f5d49f01ae2eda6f0e469efd84a6339051'
WORKFLOW = 'QA - Lote 42 portada y detalle LIVE'
TABLES = ('Categorias', 'Productos', 'Descuentos')


def names(prefix):
    return {'Categorias': [prefix+' Categoria', prefix+' Vacia'],
            'Productos': [prefix+' Oferta', prefix+' Regular'],
            'Descuentos': [prefix+' Promocion']}


def predicate(table, prefix, owner):
    require(table in TABLES and type(owner) is int and owner > 0, 'Invalid fixture owner/table')
    require(re.fullmatch(r'QA42TEST[0-9]{1,14}[a-f0-9]{12}', prefix) is not None, 'Invalid fixture marker')
    values = ','.join("'"+x+"'" for x in names(prefix)[table])
    marker = 'Descripcion' if table == 'Descuentos' else 'CreadoPorNombreUsuario'
    return f"EmpresaId={owner} AND BINARY Nombre IN ({values}) AND BINARY {marker}='{prefix}'"


def caller():
    require(os.environ.get('CI') == 'true' and os.environ.get('GITHUB_REPOSITORY') == 'solqaryn/Solqaryn'
            and os.environ.get('GITHUB_REF') == 'refs/heads/qa' and os.environ.get('GITHUB_EVENT_NAME') == 'push'
            and os.environ.get('GITHUB_RUN_ATTEMPT') == '1' and os.environ.get('GITHUB_WORKFLOW') == WORKFLOW,
            'Exact QA run required')


def scope():
    caller()
    head = os.environ['GITHUB_SHA']
    require(re.fullmatch(r'[a-f0-9]{40}', head) and git('rev-parse','HEAD') == head
            and git('rev-parse','HEAD^') == PARENT, 'Exact source chain required')
    require(api('branches/qa')['commit']['sha'] == head, 'QA HEAD changed')
    equivalent(SOURCE, head, ('backend','frontend',*GUARDS))
    return head


def deployed(head):
    pair = identity(head)
    equivalent(pair[1], head, ('frontend',*GUARDS))
    require(any(s.get('context') == 'Vercel \u2013 solqaryn_qa' and s.get('state') == 'success'
                for s in api(f'commits/{pair[1]}/status').get('statuses', [])), 'Vercel QA status')
    return pair


def stable(head):
    prev, count = None, 0
    for _ in range(24):
        try:
            pair = deployed(head)
            count = (count+1 if pair == prev else 1) if pair[1] in (head,SOURCE) else 0
            prev = pair
            if count == 3:
                return pair
        except (RuntimeError, subprocess.SubprocessError, OSError, ValueError):
            prev, count = None, 0
        time.sleep(10)
    raise RuntimeError('Equivalent stable QA deployment unavailable')


def sql(statement, stage):
    require(os.environ.get('DB_NAME') == 'solqaryn_qa' and os.environ.get('DB_USER') == 'solqaryn_qa_user'
            and os.environ.get('DB_HOST') == 'solqaryn-mysql-solqaryn.h.aivencloud.com'
            and os.environ.get('DB_PORT') == '14402' and bool(os.environ.get('DB_PASSWORD')), 'QA DB binding')
    env = dict(os.environ, MYSQL_PWD=os.environ['DB_PASSWORD'])
    args = ['mysql','--protocol=TCP','--ssl-mode=REQUIRED','--default-character-set=utf8mb4','--connect-timeout=12',
            '-h',os.environ['DB_HOST'],'-P',os.environ['DB_PORT'],'-u',os.environ['DB_USER'],os.environ['DB_NAME'],
            '--batch','--skip-column-names','--raw']
    r = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    if r.returncode:
        code = re.search(r'\bERROR ([0-9]{4}) \(([A-Z0-9]{5})\)',r.stderr)
        raise RuntimeError('SQL '+stage+' failed'+(' code='+code.group(1)+' state='+code.group(2) if code else ''))
    return r.stdout.strip()


def read(statement, stage):
    return sql('SET SESSION TRANSACTION READ ONLY;\n'+statement,stage)


def number(statement, stage):
    s = read(statement,stage)
    require(s.isdigit(), 'Expected numeric result: '+stage)
    return int(s)


def db_identity():
    require(read("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);",'identity') == 'solqaryn_qa\tsolqaryn_qa_user', 'QA DB identity')
    require(number("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId IN ('20261126223000_QaCommercialOwnershipV3','20261214140000_QaCosteoOwnership');",'schema') == 2, 'QA schema markers absent')


def owner_id():
    active = read('SELECT Id FROM Empresas WHERE Activa=1 ORDER BY Id;','active owners').splitlines()
    require(active and all(x.isdigit() and int(x)>0 for x in active), 'No active company')
    if len(active)==1:
        return int(active[0])
    require(number('SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE Activa=1;','configuration cardinality')==1, 'Public configuration ambiguous')
    matches = read("""SELECT DISTINCT e.Id FROM Empresas e JOIN EmpresaConfiguraciones c ON c.Activa=1
AND (BINARY LOWER(TRIM(e.Nombre))=BINARY LOWER(TRIM(c.NombreComercial)) OR BINARY LOWER(TRIM(e.Nombre))=BINARY LOWER(TRIM(c.NombreVisibleSistema))) WHERE e.Activa=1 ORDER BY e.Id;""",'public owner match').splitlines()
    require(len(matches)==1 and matches[0] in active,'Public store owner not unique; no mutation')
    return int(matches[0])


def guard_preflight():
    require(number("SELECT COUNT(*) FROM information_schema.ENGINES WHERE ENGINE='InnoDB' AND SUPPORT IN ('YES','DEFAULT');",'InnoDB support')==1,'InnoDB unavailable')
    ddl='CREATE TEMPORARY TABLE qa42_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa42_guard VALUES(0);\n'
    require(sql(ddl+'SELECT COUNT(*) FROM qa42_guard;\nDROP TEMPORARY TABLE qa42_guard;','temporary guard')=='1','Temporary guard unavailable')
    try:
        sql(ddl+'START TRANSACTION;\nINSERT INTO qa42_guard SELECT 0 WHERE EXISTS (SELECT 1);\nCOMMIT;','guard negative probe')
    except RuntimeError as exc:
        require('code=1062 state=23000' in str(exc),'Guard failed closed for unexpected reason')
    else:
        raise RuntimeError('Guard did not reject duplicate')
    print('QA_LOTE42_INNODB_GUARD=PASS',flush=True)


def snapshot(owner):
    # Hash only the relevant persisted catalogue fields and public ownership configuration.
    statements = ['START TRANSACTION WITH CONSISTENT SNAPSHOT;',
                  "SELECT Id,HEX(Nombre),Activa FROM Empresas ORDER BY Id;",
                  "SELECT Id,HEX(NombreComercial),HEX(NombreVisibleSistema),Activa FROM EmpresaConfiguraciones ORDER BY Id;",
                  "SELECT * FROM Categorias ORDER BY Id;", "SELECT * FROM Productos ORDER BY Id;",
                  "SELECT * FROM Descuentos ORDER BY Id;", "SELECT * FROM DescuentoProductos ORDER BY Id;", 'COMMIT;']
    return hashlib.sha256(read('\n'.join(statements),'baseline fingerprint').encode()).hexdigest()


def public(base, path, headers=None):
    req = urllib.request.Request(base+path,headers={'Accept':'application/json','Cache-Control':'no-cache',**(headers or {})})
    with request_open(req,30) as response:
        require(response.status==200 and (base!=PROXY or response.headers.get('X-Solqaryn-Environment')=='QA'),'Public response identity')
        body=json.load(response)
    require(body.get('success') is True and body.get('data') is not None,'Public response envelope')
    return body['data']


def products(base, prefix, offers=False, headers=None):
    params = {'page':1,'pageSize':12,'search':prefix,'sortBy':'Nombre','sortDirection':'asc'}
    if offers: params['soloOfertas']='true'
    return public(base,'/tienda/productos?'+urllib.parse.urlencode(params),headers)


def await_categories(ids, present):
    end=time.monotonic()+430
    while True:
        actual = [{c['id'] for c in public(base,'/tienda/categorias')} for base in (BACKEND,PROXY)]
        if all((ids <= value) if present else not(ids & value) for value in actual):
            return
        require(time.monotonic()<end,'Category cache convergence not proven')
        time.sleep(15)


def cleanup(prefix, owner):
    # Retire only exact run markers before any physical cleanup; no global discount window.
    preds={t:predicate(t,prefix,owner) for t in TABLES}
    category_rows=read(f"SELECT Id FROM Categorias WHERE {preds['Categorias']};",'cleanup category IDs').splitlines()
    require(all(x.isdigit() and int(x)>0 for x in category_rows),'Invalid cleanup category IDs')
    category_ids={int(x) for x in category_rows}
    sql('START TRANSACTION;\n'+
        f"UPDATE Descuentos SET Activo=0,Eliminado=1 WHERE {preds['Descuentos']};\n"+
        f"UPDATE Productos SET Activo=0,Eliminado=1 WHERE {preds['Productos']};\n"+
        f"UPDATE Categorias SET Activa=0,Eliminada=1 WHERE {preds['Categorias']};\nCOMMIT;",'retire exact fixtures')
    parts=['CREATE TEMPORARY TABLE qa42_guard (id INT PRIMARY KEY) ENGINE=InnoDB;','INSERT INTO qa42_guard VALUES(0);','START TRANSACTION;']
    for table in TABLES:
        parts.append(f'SELECT Id FROM {table} WHERE {preds[table]} FOR UPDATE;')
    parts.append(f"DELETE dp FROM DescuentoProductos dp WHERE dp.EmpresaId={owner} AND dp.DescuentoId IN (SELECT Id FROM Descuentos WHERE {preds['Descuentos']}) AND dp.ProductoId IN (SELECT Id FROM Productos WHERE {preds['Productos']});")
    for table in ('Descuentos','Productos','Categorias'):
        refs=read(f"SELECT DISTINCT TABLE_NAME,COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{table}' AND REFERENCED_COLUMN_NAME='Id';",'FK cleanup contract').splitlines()
        for row in refs:
            child,col=row.split('\t')
            require(all(re.fullmatch(r'[A-Za-z0-9_]+',v) for v in (child,col)),'Unsafe FK identifier')
            parts.append(f'INSERT INTO qa42_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM `{child}` WHERE `{col}` IN (SELECT Id FROM `{table}` WHERE {preds[table]}));')
        parts.append(f'DELETE FROM {table} WHERE {preds[table]};')
    parts.append('COMMIT;')
    sql('\n'.join(parts),'remove unreferenced exact fixtures')
    require(all(number(f'SELECT COUNT(*) FROM {table} WHERE {preds[table]};','cleanup readback')==0 for table in TABLES),'Fixture residue')
    print('QA_LOTE42_FIXTURE_DB_CLEANUP=PASS',flush=True)
    return category_ids


def verify_public_absence(ids,prefix):
    if ids: await_categories(ids,False)
    end=time.monotonic()+90
    while any(products(base,prefix)['totalCount']!=0 for base in (BACKEND,PROXY)):
        require(time.monotonic()<end,'Product cache cleanup not proven'); time.sleep(10)


def featured_convergence(prefix, present):
    end=time.monotonic()+430
    while True:
        sets=[]
        for base in (BACKEND,PROXY):
            data=public(base,'/tienda/bootstrap')
            sets.append(any(str(p.get('nombre','')).startswith(prefix) for p in data['destacados']))
        if (all(sets) if present else not any(sets)):
            return
        require(time.monotonic()<end,'Bootstrap featured cache convergence not proven')
        time.sleep(15)


def main():
    caller()
    run=os.environ['GITHUB_RUN_ID']
    require(re.fullmatch(r'[0-9]{1,14}',run),'Invalid run ID')
    journal=Path(os.environ['RUNNER_TEMP'])/('qa42-'+run+'.started.json')
    # Cleanup is allowed only for a journal created by this exact one-shot QA run.
    if sys.argv[1:]==['--cleanup']:
        if journal.exists():
            db_identity()
            j=json.loads(journal.read_text()); require(j['prefix'].startswith('QA42TEST'+run),'Journal run mismatch')
            if not j.get('cleaned'):
                ids=cleanup(j['prefix'],j['owner']) | set(j.get('categoryIds',[]))
                verify_public_absence(ids,j['prefix'])
                featured_convergence(j['prefix'],False)
                require(snapshot(j['owner'])==j['baseline'],'Non-fixture data changed during recovery')
                j.update(cleaned=True,categoryIds=sorted(ids)); journal.write_text(json.dumps(j))
                print('QA_LOTE42_ALWAYS_CLEANUP=PASS',flush=True)
        return
    head=scope(); pair=stable(head); db_identity(); owner=owner_id(); guard_preflight(); baseline=snapshot(owner)
    require(number(f"SELECT COUNT(*) FROM Descuentos d WHERE d.EmpresaId={owner} AND d.Activo=1 AND d.Eliminado=0 AND (d.FechaInicio IS NULL OR d.FechaInicio<=UTC_TIMESTAMP(6)) AND (d.FechaFin IS NULL OR d.FechaFin>=UTC_TIMESTAMP(6)) AND NOT EXISTS (SELECT 1 FROM DescuentoProductos dp WHERE dp.DescuentoId=d.Id) AND NOT EXISTS (SELECT 1 FROM DescuentoCategorias dc WHERE dc.DescuentoId=d.Id);",'unscoped promotions')==0,'Existing global promotion: independent price oracle required')
    prefix='QA42TEST'+run+secrets.token_hex(6); ns=names(prefix)
    for table in TABLES:
        vals=','.join("'"+v+"'" for v in ns[table]); require(number(f'SELECT COUNT(*) FROM {table} WHERE BINARY Nombre IN ({vals});','collision')==0,'Fixture collision')
    require(scope()==head and deployed(head)==pair and owner_id()==owner,'Identity changed before fixture insert')
    journal.write_text(json.dumps({'prefix':prefix,'owner':owner,'baseline':baseline})); ids=set(); done=False
    try:
        c1,c2=ns['Categorias']; p1,p2=ns['Productos']; d=ns['Descuentos'][0]
        def cat(n):
            return f"INSERT INTO Categorias (EmpresaId,Nombre,Descripcion,Activa,Eliminada,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},'{n}','QA temporal no comercial',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');"
        def prod(n):
            return f"INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},@c1,'{n}','','','QA temporal sin existencias; no comprable',1,0,0,100,1,1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');"
        raw=sql('\n'.join(['START TRANSACTION;',cat(c1),'SET @c1=LAST_INSERT_ID();',cat(c2),'SET @c2=LAST_INSERT_ID();',prod(p1),'SET @p1=LAST_INSERT_ID();',prod(p2),'SET @p2=LAST_INSERT_ID();',
            f"INSERT INTO Descuentos (EmpresaId,Nombre,Descripcion,Tipo,Valor,FechaInicio,FechaFin,RequiereAprobacion,Acumulable,Prioridad,UsosRealizados,Activo,Eliminado,FechaCreacion) VALUES ({owner},'{d}','{prefix}',1,20,UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 20 MINUTE),0,0,0,0,1,0,UTC_TIMESTAMP(6));",
            'SET @d=LAST_INSERT_ID();',f'INSERT INTO DescuentoProductos (EmpresaId,DescuentoId,ProductoId) VALUES ({owner},@d,@p1);','COMMIT;','SELECT @c1,@c2,@p1,@p2,@d;']),'create isolated fixtures').split('\t')
        require(len(raw)==5 and all(x.isdigit() and int(x)>0 for x in raw),'Fixture IDs missing')
        cid,eid,pid,rid,did=map(int,raw); ids={cid,eid}
        journal.write_text(json.dumps({'prefix':prefix,'owner':owner,'baseline':baseline,'categoryIds':sorted(ids)}))
        require(cid!=eid and pid!=rid,'Fixture ID collision')
        require(number(f'SELECT COUNT(*) FROM Productos WHERE EmpresaId={owner} AND Id IN ({pid},{rid}) AND Cantidad=0 AND CategoriaId={cid};','zero stock')==2,'Nonzero stock or owner mismatch')
        require(number(f'SELECT COUNT(*) FROM DescuentoProductos WHERE EmpresaId={owner} AND DescuentoId={did} AND ProductoId={pid};','promotion scope')==1,'Promotion scope')
        print('QA_LOTE42_FIXTURE_CREATED=PASS',flush=True)
        await_categories(ids,True)
        featured_convergence(prefix,True)
        for base in (BACKEND,PROXY):
            all_items=products(base,prefix); offer_items=products(base,prefix,True)
            require(all_items['totalCount']==2 and {p['id'] for p in all_items['items']}=={pid,rid},'Public catalogue exact fixture set')
            require(offer_items['totalCount']==1 and [p['id'] for p in offer_items['items']]==[pid],'Offer exact fixture set')
            a=offer_items['items'][0]; require(a['precio']==100 and a['precioOferta']==80 and a['ofertaActiva'] is True,'Offer price oracle')
            require(all(p['cantidadDisponible']==0 and p['estaAgotado'] is True for p in all_items['items']),'Public stock safety')
            changed=products(base,prefix,headers={'X-Empresa-Id':'2147483647'})
            require({p['id'] for p in changed['items']}=={pid,rid},'Request overrides public tenant')
        require(owner_id()==owner and deployed(head)==pair,'Identity drift')
        child_env={k:v for k,v in os.environ.items() if k not in ('DB_PASSWORD','MYSQL_PWD','GH_TOKEN')}
        child_env.update(QA42_PREFIX=prefix,QA42_CATEGORY=str(cid),QA42_EMPTY=str(eid),QA42_OFFER=str(pid),QA42_REGULAR=str(rid))
        subprocess.run(['node','.github/qa/qa-lote42-public-residual.mjs'],env=child_env,timeout=240,check=True)
        require(deployed(head)==pair and owner_id()==owner,'Identity changed during tests')
        done=True
    finally:
        ids |= cleanup(prefix,owner)
        journal.write_text(json.dumps({'prefix':prefix,'owner':owner,'baseline':baseline,'categoryIds':sorted(ids)}))
        verify_public_absence(ids,prefix)
        featured_convergence(prefix,False)
        journal.write_text(json.dumps({'prefix':prefix,'owner':owner,'baseline':baseline,'categoryIds':sorted(ids),'cleaned':True}))
        require(snapshot(owner)==baseline,'Existing catalogue/identity changed')
        print('QA_LOTE42_PUBLIC_CLEANUP=PASS',flush=True)
    require(done and deployed(head)==pair,'Residual LIVE incomplete')
    result_path=Path(os.environ['RUNNER_TEMP'])/'qa42-residual.json'; result=json.loads(result_path.read_text())
    require(result.get('browser')=='PASS' and result.get('writes')==0,'Browser evidence incomplete')
    result.update(result='PASS',backend=pair[0],frontend=pair[1],cleanup='PASS',causalCi=49424791584,preInsertFingerprint=baseline,nonFixturePreservation='PASS')
    result_path.write_text(json.dumps(result,indent=2)); print('QA_LOTE42_LIVE_CERTIFICATION=PASS',flush=True)


def selftest():
    p='QA42TEST123abcdef012345'
    assert 'EmpresaId=7' in predicate('Productos',p,7) and 'Regular' in predicate('Productos',p,7)
    for bad in ("QA42TEST1';DROP",'QA42TESTxabcdef012345',''):
        try: predicate('Productos',bad,7)
        except RuntimeError: pass
        else: raise AssertionError('Unsafe fixture marker accepted')
    print('QA_LOTE42_FIXTURE_SCOPE_SELFTEST=PASS')


if __name__=='__main__':
    if sys.argv[1:]==['--self-test']: selftest()
    else:
        def stopped(*_): raise RuntimeError('QA probe interrupted')
        signal.signal(signal.SIGTERM,stopped); signal.signal(signal.SIGINT,stopped)
        main()
