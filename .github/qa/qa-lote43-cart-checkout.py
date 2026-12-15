"""QA lot 43: run-owned physical stock and browser-only quote; no orders or payments."""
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
from pathlib import Path
from qa_catalog_recovery import BACKEND, PROXY, GUARDS, api, equivalent, identity
from qa_ui01_live_identity import git, require
from qa_lote43_transport import post_context
# Reuse exact previously certified DB identity, transport and owner resolvers.
from qa_lote43_transport import public, sql, read, number, db_identity, owner_id, products, await_categories

PARENT = 'd7b81bc9920a9fb86ac4cafade87a31fa0b81ab9'
FIRST_LIVE = '50e603f775c193f1049718ec6a42d808f9440882'
SOURCE = 'e49a3cff88367869d3d3bc7999f33486e8d18878'
WORKFLOW = 'QA - Lote 43 carrito y checkout LIVE'
TABLES = ('ExistenciasVariante','ProductoVariantes','Productos','Almacenes','Sucursales','Categorias')


def predicates(prefix, owner):
    require(type(owner) is int and owner > 0, 'Invalid QA owner')
    require(re.fullmatch(r'QA43TEST[0-9]{1,14}[a-f0-9]{12}', prefix) is not None, 'Invalid fixture marker')
    product = f"EmpresaId={owner} AND BINARY Nombre='{prefix} Producto' AND BINARY CreadoPorNombreUsuario='{prefix}'"
    branch = f"EmpresaId={owner} AND BINARY Codigo='{prefix}S' AND BINARY Nombre='{prefix} Sucursal' AND BINARY CreadoPorNombreUsuario='{prefix}'"
    warehouse = f"BINARY Codigo='{prefix}W' AND BINARY Nombre='{prefix} Almacen' AND BINARY CreadoPorNombreUsuario='{prefix}' AND SucursalId IN (SELECT Id FROM Sucursales WHERE {branch})"
    variant = f"EmpresaId={owner} AND BINARY Sku='{prefix}V' AND ProductoId IN (SELECT Id FROM Productos WHERE {product})"
    return {
        'Categorias': f"EmpresaId={owner} AND BINARY Nombre='{prefix} Categoria' AND BINARY CreadoPorNombreUsuario='{prefix}'",
        'Productos': product, 'ProductoVariantes': variant,
        'Sucursales': branch, 'Almacenes': warehouse,
        'ExistenciasVariante': f"EmpresaId={owner} AND BINARY CreadoPorNombreUsuario='{prefix}' AND ProductoVarianteId IN (SELECT Id FROM ProductoVariantes WHERE {variant}) AND AlmacenId IN (SELECT Id FROM Almacenes WHERE {warehouse})"
    }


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
            count = (count+1 if pair == prev else 1) if pair[1] in (head,PARENT,FIRST_LIVE,SOURCE) else 0
            prev = pair
            if count == 3:
                return pair
        except (RuntimeError, subprocess.SubprocessError, OSError, ValueError):
            prev, count = None, 0
        time.sleep(10)
    raise RuntimeError('Equivalent stable QA deployment unavailable')


def guard_preflight():
    require(number("SELECT COUNT(*) FROM information_schema.ENGINES WHERE ENGINE='InnoDB' AND SUPPORT IN ('YES','DEFAULT');",'InnoDB support')==1,'InnoDB unavailable')
    ddl='CREATE TEMPORARY TABLE qa43_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa43_guard VALUES(0);\n'
    require(sql(ddl+'SELECT COUNT(*) FROM qa43_guard;\nDROP TEMPORARY TABLE qa43_guard;','temporary guard')=='1','Temporary guard unavailable')
    try:
        sql(ddl+'START TRANSACTION;\nINSERT INTO qa43_guard SELECT 0 WHERE EXISTS (SELECT 1);\nCOMMIT;','guard negative probe')
    except RuntimeError as exc:
        require('code=1062 state=23000' in str(exc),'Guard failed closed for unexpected reason')
    else:
        raise RuntimeError('Guard did not reject duplicate')
    print('QA_LOTE43_INNODB_GUARD=PASS',flush=True)



def snapshot():
    # Only catalogue, stock and location rows; commercial tables counted without reading personal data.
    statements = ['START TRANSACTION WITH CONSISTENT SNAPSHOT;',
        'SELECT Id,HEX(Nombre),Activa FROM Empresas ORDER BY Id;',
        'SELECT Id,HEX(NombreComercial),HEX(NombreVisibleSistema),Activa FROM EmpresaConfiguraciones ORDER BY Id;']
    statements += [f'SELECT * FROM {t} ORDER BY Id;' for t in
        ('Categorias','Productos','ProductoVariantes','Sucursales','Almacenes','ExistenciasVariante','Descuentos','DescuentoProductos')]
    statements += [f'SELECT COUNT(*) FROM {t};' for t in
        ('PedidosVenta','PedidoVentaDetalles','ReservasInventario','MovimientosInventario')]
    statements += ['COMMIT;']
    return hashlib.sha256(read('\n'.join(statements),'baseline fingerprint').encode()).hexdigest()


def fixture_ids(preds, table):
    rows=read(f'SELECT Id FROM {table} WHERE {preds[table]};','fixture readback').splitlines()
    require(len(rows)<=1 and all(x.isdigit() and int(x)>0 for x in rows),'Unexpected fixture cardinality')
    return {int(x) for x in rows}


def cleanup(prefix, owner):
    preds=predicates(prefix,owner)
    ids={t:fixture_ids(preds,t) for t in TABLES}
    # Retire first, even if an unexpected external QA reference prevents deletion.
    sql('START TRANSACTION;\n' +
        f"UPDATE Productos SET Activo=0 WHERE {preds['Productos']};\n"+
        f"UPDATE ProductoVariantes SET Activo=0 WHERE {preds['ProductoVariantes']};\n"+
        f"UPDATE Almacenes SET Activo=0 WHERE {preds['Almacenes']};\n"+
        f"UPDATE Sucursales SET Activa=0 WHERE {preds['Sucursales']};\n"+
        f"UPDATE Categorias SET Activa=0 WHERE {preds['Categorias']};\nCOMMIT;",'retire exact fixture')
    parts=['CREATE TEMPORARY TABLE qa43_guard (id INT PRIMARY KEY) ENGINE=InnoDB;',
           'INSERT INTO qa43_guard VALUES(0);','START TRANSACTION;']
    for table in TABLES:
        parts.append(f'SELECT Id FROM {table} WHERE {preds[table]} FOR UPDATE;')
    for table in TABLES:
        refs=read(f"SELECT DISTINCT TABLE_NAME,COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{table}' AND REFERENCED_COLUMN_NAME='Id';",'FK cleanup contract').splitlines()
        for row in refs:
            child,col=row.split('\t')
            require(all(re.fullmatch(r'[A-Za-z0-9_]+',v) for v in (child,col)),'Unsafe FK identifier')
            parts.append(f'INSERT INTO qa43_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM {child} WHERE {col} IN (SELECT Id FROM {table} WHERE {preds[table]}));')
        parts.append(f'DELETE FROM {table} WHERE {preds[table]};')
    parts.append('COMMIT;')
    sql('\n'.join(parts),'remove unreferenced exact fixtures')
    require(all(not fixture_ids(preds,t) for t in TABLES),'Fixture residue')
    print('QA_LOTE43_FIXTURE_DB_CLEANUP=PASS',flush=True)
    return ids


def verify_cleanup(journal, j):
    ids=cleanup(j['prefix'],j['owner'])
    cids=ids['Categorias'] | set(j.get('categoryIds',[]))
    pids=ids['Productos'] | set(j.get('productIds',[]))
    j.update(categoryIds=sorted(cids),productIds=sorted(pids))
    journal.write_text(json.dumps(j))
    require(snapshot()==j['baseline'],'Preexisting QA data changed')
    if cids:
        await_categories(cids,False)
    for base in (BACKEND,PROXY):
        if pids:
            require(post_context(base,sorted(pids))==[],'Public fixture context residue')
        end=time.monotonic()+120
        while products(base,j['prefix'])['totalCount']!=0:
            require(time.monotonic()<end,'Public catalogue cache residue')
            time.sleep(10)
    require(snapshot()==j['baseline'],'Preexisting QA data changed during cleanup')
    j.update(cleaned=True)
    journal.write_text(json.dumps(j))
    print('QA_LOTE43_PUBLIC_CLEANUP=PASS',flush=True)


def main():
    caller()
    run=os.environ['GITHUB_RUN_ID']
    require(re.fullmatch(r'[0-9]{1,14}',run),'Invalid run ID')
    journal=Path(os.environ['RUNNER_TEMP'])/('qa43-'+run+'.started.json')
    if sys.argv[1:]==['--cleanup']:
        if journal.exists():
            db_identity()
            j=json.loads(journal.read_text())
            require(j['prefix'].startswith('QA43TEST'+run),'Journal run mismatch')
            if not j.get('cleaned'):
                verify_cleanup(journal,j)
        return
    require(not sys.argv[1:] and not journal.exists(),'Unexpected invocation')
    head=scope(); pair=stable(head); db_identity(); owner=owner_id(); guard_preflight()
    require(number("SELECT COALESCE(MAX(Id),0) FROM Productos;",'missing ID range')<2147483500,'Reserved negative-probe IDs overlap')
    require(number(f"SELECT COUNT(*) FROM Descuentos d WHERE d.EmpresaId={owner} AND d.Activo=1 AND d.Eliminado=0 AND (d.FechaInicio IS NULL OR d.FechaInicio<=UTC_TIMESTAMP(6)) AND (d.FechaFin IS NULL OR d.FechaFin>=UTC_TIMESTAMP(6)) AND NOT EXISTS (SELECT 1 FROM DescuentoProductos dp WHERE dp.DescuentoId=d.Id) AND NOT EXISTS (SELECT 1 FROM DescuentoCategorias dc WHERE dc.DescuentoId=d.Id);",'unscoped promotions')==0,'Existing global promotion: independent price oracle required')
    prefix='QA43TEST'+run+secrets.token_hex(6)
    preds=predicates(prefix,owner)
    for table in TABLES:
        require(not fixture_ids(preds,table),'Fixture collision')
    for table,col,value in (('Sucursales','Codigo',prefix+'S'),('Almacenes','Codigo',prefix+'W'),('ProductoVariantes','Sku',prefix+'V')):
        require(number(f"SELECT COUNT(*) FROM {table} WHERE {col}='{value}';",'unique collision')==0,'Fixture key collision')
    require(scope()==head and deployed(head)==pair and owner_id()==owner,'Identity changed before fixture insert')
    j={'prefix':prefix,'owner':owner,'baseline':snapshot()}
    journal.write_text(json.dumps(j))
    done=False
    try:
        raw=sql(f"""START TRANSACTION;
INSERT INTO Categorias (EmpresaId,Nombre,Descripcion,Activa,Eliminada,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},'{prefix} Categoria','QA temporal no comercial',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @c=LAST_INSERT_ID();
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},'{prefix}S','{prefix} Sucursal',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@s,'{prefix}W','{prefix} Almacen',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @w=LAST_INSERT_ID();
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},@c,'{prefix} Producto','','','QA sintético temporal; no comercial',1,3,30,100,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES ({owner},@p,'{prefix}V',3,1,30,100,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},@v,@w,3,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @e=LAST_INSERT_ID();
COMMIT;
SELECT @c,@s,@w,@p,@v,@e;""",'create isolated checkout fixture').split('\t')
        require(len(raw)==6 and all(x.isdigit() and int(x)>0 for x in raw),'Fixture IDs missing')
        cid,sid,wid,pid,vid,eid=map(int,raw)
        j.update(categoryIds=[cid],productIds=[pid])
        journal.write_text(json.dumps(j))
        expected={'Categorias':cid,'Sucursales':sid,'Almacenes':wid,'Productos':pid,'ProductoVariantes':vid,'ExistenciasVariante':eid}
        require(all(fixture_ids(preds,t)=={i} for t,i in expected.items()),'Fixture ownership mismatch')
        def stock():
            return number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE {preds['ExistenciasVariante']} AND Id={eid} AND StockFisico=3 AND StockReservado=0 AND StockTransito=0 AND StockDisponible=3;",'authoritative stock')==1
        require(stock(),'Authoritative stock not established')
        for base in (BACKEND,PROXY):
            items=post_context(base,[pid])
            require(len(items)==1 and items[0]['id']==pid and items[0]['nombre'].startswith(prefix),'Public product identity')
            item=items[0]
            require(item['cantidadDisponible']==3 and item['precio']==100 and item.get('ofertaActiva') is not True and len(item['modelos'])==1,'Public fixture price or stock')
            model=item['modelos'][0]
            require(model['productoVarianteId']==vid and model['cantidadDisponible']==3 and model['precio']==100,'Public variant oracle')
        print('QA_LOTE43_FIXTURE_CREATED=PASS',flush=True)
        require(owner_id()==owner and deployed(head)==pair,'Identity drift')
        child_env={k:v for k,v in os.environ.items() if k not in ('DB_PASSWORD','MYSQL_PWD','GH_TOKEN')}
        child_env.update(QA43_PREFIX=prefix,QA43_PRODUCT=str(pid),QA43_VARIANT=str(vid))
        subprocess.run(['node','.github/qa/qa-lote43-cart-checkout.mjs'],env=child_env,timeout=300,check=True)
        require(stock() and owner_id()==owner and deployed(head)==pair,'Stock or identity changed during quote')
        require(number(f'SELECT COUNT(*) FROM PedidoVentaDetalles WHERE ProductoId={pid} OR ProductoVarianteId={vid};','no order details')==0,'Unexpected fixture order')
        print('QA_LOTE43_STOCK_PRESERVED=PASS',flush=True)
        done=True
    finally:
        verify_cleanup(journal,j)
    require(done and deployed(head)==pair,'LIVE incomplete')
    path=Path(os.environ['RUNNER_TEMP'])/'qa43-residual.json'
    ev=json.loads(path.read_text())
    require(ev.get('browser')=='PASS' and ev.get('writes')==0 and ev.get('widths')==16,'Browser evidence incomplete')
    ev.update(result='PASS',backend=pair[0],frontend=pair[1],cleanup='PASS',causalCi=49432071419,preInsertFingerprint=j['baseline'],nonFixturePreservation='PASS')
    path.write_text(json.dumps(ev,indent=2))
    print('QA_LOTE43_LIVE_CERTIFICATION=PASS',flush=True)


def selftest():
    p='QA43TEST123abcdef012345'
    a=predicates(p,7)
    assert set(a)==set(TABLES) and 'EmpresaId=7' in a['Productos'] and 'CreadoPorNombreUsuario' in a['ExistenciasVariante']
    for bad in ("QA43TEST1';DROP",'QA43TESTxabcdef012345',''):
        try: predicates(bad,7)
        except RuntimeError: pass
        else: raise AssertionError('Unsafe fixture marker accepted')
    print('QA_LOTE43_FIXTURE_SCOPE_SELFTEST=PASS')


if __name__=='__main__':
    if sys.argv[1:]==['--self-test']: selftest()
    else:
        def stopped(*_): raise RuntimeError('QA probe interrupted')
        signal.signal(signal.SIGTERM,stopped); signal.signal(signal.SIGINT,stopped)
        main()
