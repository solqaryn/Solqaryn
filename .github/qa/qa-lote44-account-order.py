"""QA44: temporary synthetic accounts, historical draft and read-only browser reorder."""
import hashlib
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from qa_v9_transport import request_open
from pathlib import Path
from qa_catalog_recovery import BACKEND, PROXY, GUARDS, api, equivalent, identity
from qa_ui01_live_identity import git, require
from qa_lote43_transport import post_context
# Reuse exact previously certified DB identity, transport and owner resolvers.
from qa_lote43_transport import public, sql, read, number, db_identity, owner_id, products, await_categories

PARENT = '4e14fe01d2693d5d88140afed8b6e58f9beb5968'
FIRST_LIVE = '4e14fe01d2693d5d88140afed8b6e58f9beb5968'
SOURCE = '4e14fe01d2693d5d88140afed8b6e58f9beb5968'
WORKFLOW = 'QA - Lote 44 cuenta y pedido LIVE'
TABLES = ('TiendaSesionesCliente','PedidoVentaDetalles','PedidosVenta','TiendaCuentasCliente','Clientes','ExistenciasVariante','ProductoVariantes','Productos','Almacenes','Sucursales','Categorias')


def predicates(prefix, owner):
    require(type(owner) is int and owner > 0, 'Invalid QA owner')
    require(re.fullmatch(r'QA44TEST[0-9]{1,14}[a-f0-9]{12}', prefix) is not None, 'Invalid fixture marker')
    product = f"EmpresaId={owner} AND BINARY Nombre='{prefix} Producto' AND BINARY CreadoPorNombreUsuario='{prefix}'"
    branch = f"EmpresaId={owner} AND BINARY Codigo='{prefix}S' AND BINARY Nombre='{prefix} Sucursal' AND BINARY CreadoPorNombreUsuario='{prefix}'"
    warehouse = f"BINARY Codigo='{prefix}W' AND BINARY Nombre='{prefix} Almacen' AND BINARY CreadoPorNombreUsuario='{prefix}' AND SucursalId IN (SELECT Id FROM Sucursales WHERE {branch})"
    variant = f"EmpresaId={owner} AND BINARY Sku='{prefix}V' AND ProductoId IN (SELECT Id FROM Productos WHERE {product})"
    names = ','.join("'"+prefix+' '+c+"'" for c in ('A','B'))
    mails = ','.join("'"+prefix.lower()+c+"@example.invalid'" for c in ('a','b'))
    customer = f"EmpresaId={owner} AND BINARY Nombre IN ({names}) AND BINARY Correo IN ({mails}) AND BINARY CreadoPorNombreUsuario='{prefix}'"
    account = f"BINARY Nombre IN ({names}) AND BINARY Correo IN ({mails}) AND BINARY CorreoNormalizado=BINARY Correo AND ClienteId IN (SELECT Id FROM Clientes WHERE {customer})"
    order = f"EmpresaId={owner} AND BINARY Observaciones='{prefix} synthetic QA draft' AND BINARY CreadoPorNombreUsuario='{prefix}' AND ClienteId IN (SELECT Id FROM Clientes WHERE {customer}) AND Estado=1 AND CotizacionId IS NULL"
    return {
        'TiendaSesionesCliente':f"CuentaClienteId IN (SELECT Id FROM TiendaCuentasCliente WHERE {account})",
        'PedidoVentaDetalles':f"EmpresaId={owner} AND BINARY CreadoPorNombreUsuario='{prefix}' AND PedidoVentaId IN (SELECT Id FROM PedidosVenta WHERE {order}) AND ProductoId IN (SELECT Id FROM Productos WHERE {product}) AND ProductoVarianteId IN (SELECT Id FROM ProductoVariantes WHERE {variant})",
        'PedidosVenta':order, 'TiendaCuentasCliente':account, 'Clientes':customer,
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
    tables=','.join("'"+t+"'" for t in TABLES)
    require(number(f"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND ENGINE='InnoDB' AND TABLE_NAME IN ({tables});",'fixture table engines')==len(TABLES),'Nontransactional fixture table')
    ddl='CREATE TEMPORARY TABLE qa44_guard (id INT PRIMARY KEY) ENGINE=InnoDB;\nINSERT INTO qa44_guard VALUES(0);\n'
    require(sql(ddl+'SELECT COUNT(*) FROM qa44_guard;\nDROP TEMPORARY TABLE qa44_guard;','temporary guard')=='1','Temporary guard unavailable')
    try:
        sql(ddl+'START TRANSACTION;\nINSERT INTO qa44_guard SELECT 0 WHERE EXISTS (SELECT 1);\nCOMMIT;','guard negative probe')
    except RuntimeError as exc:
        require('code=1062 state=23000' in str(exc),'Guard failed closed for unexpected reason')
    else:
        raise RuntimeError('Guard did not reject duplicate')
    print('QA_LOTE44_INNODB_GUARD=PASS',flush=True)



def snapshot():
    # Only catalogue, stock and location rows; commercial tables counted without reading personal data.
    statements = ['START TRANSACTION WITH CONSISTENT SNAPSHOT;',
        'SELECT Id,HEX(Nombre),Activa FROM Empresas ORDER BY Id;',
        'SELECT Id,HEX(NombreComercial),HEX(NombreVisibleSistema),Activa FROM EmpresaConfiguraciones ORDER BY Id;']
    statements += [f'SELECT * FROM {t} ORDER BY Id;' for t in
        ('Categorias','Productos','ProductoVariantes','Sucursales','Almacenes','ExistenciasVariante','Descuentos','DescuentoProductos','Clientes','TiendaCuentasCliente','TiendaSesionesCliente','PedidosVenta','PedidoVentaDetalles','TiendaDireccionesCliente','TiendaFavoritosCliente')]
    statements += [f'SELECT COUNT(*) FROM {t};' for t in
        ('PedidosVenta','PedidoVentaDetalles','ReservasInventario','MovimientosInventario')]
    statements += ['COMMIT;']
    return hashlib.sha256(read('\n'.join(statements),'baseline fingerprint').encode()).hexdigest()


def fixture_ids(preds, table):
    rows=read(f'SELECT Id FROM {table} WHERE {preds[table]};','fixture readback').splitlines()
    require(len(rows)<=(4 if table=='TiendaSesionesCliente' else 2 if table in ('Clientes','TiendaCuentasCliente') else 1) and all(x.isdigit() and int(x)>0 for x in rows),'Unexpected fixture cardinality')
    return {int(x) for x in rows}


def cleanup(prefix, owner):
    preds=predicates(prefix,owner)
    ids={t:fixture_ids(preds,t) for t in TABLES}
    # Retire first, even if an unexpected external QA reference prevents deletion.
    sql('START TRANSACTION;\n' +
        f"UPDATE TiendaSesionesCliente SET RevocadaUtc=UTC_TIMESTAMP(6) WHERE {preds['TiendaSesionesCliente']};\n"+
        f"UPDATE TiendaCuentasCliente SET Activa=0 WHERE {preds['TiendaCuentasCliente']};\n"+
        f"UPDATE Productos SET Activo=0 WHERE {preds['Productos']};\n"+
        f"UPDATE ProductoVariantes SET Activo=0 WHERE {preds['ProductoVariantes']};\n"+
        f"UPDATE Almacenes SET Activo=0 WHERE {preds['Almacenes']};\n"+
        f"UPDATE Sucursales SET Activa=0 WHERE {preds['Sucursales']};\n"+
        f"UPDATE Categorias SET Activa=0 WHERE {preds['Categorias']};\nCOMMIT;",'retire exact fixture')
    parts=['CREATE TEMPORARY TABLE qa44_guard (id INT PRIMARY KEY) ENGINE=InnoDB;',
           'INSERT INTO qa44_guard VALUES(0);','START TRANSACTION;']
    for table in TABLES:
        parts.append(f'SELECT Id FROM {table} WHERE {preds[table]} FOR UPDATE;')
    for table in TABLES:
        refs=read(f"SELECT DISTINCT TABLE_NAME,COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{table}' AND REFERENCED_COLUMN_NAME='Id';",'FK cleanup contract').splitlines()
        for row in refs:
            child,col=row.split('\t')
            require(all(re.fullmatch(r'[A-Za-z0-9_]+',v) for v in (child,col)),'Unsafe FK identifier')
            parts.append(f'INSERT INTO qa44_guard SELECT 0 WHERE EXISTS (SELECT 1 FROM {child} WHERE {col} IN (SELECT Id FROM {table} WHERE {preds[table]}));')
        parts.append(f'DELETE FROM {table} WHERE {preds[table]};')
    parts.append('COMMIT;')
    sql('\n'.join(parts),'remove unreferenced exact fixtures')
    require(all(not fixture_ids(preds,t) for t in TABLES),'Fixture residue')
    print('QA_LOTE44_FIXTURE_DB_CLEANUP=PASS',flush=True)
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
    print('QA_LOTE44_PUBLIC_CLEANUP=PASS',flush=True)


def bcrypt(name, password):
    r=subprocess.run(['htpasswd','-niBC','12',name],input=password+'\n',text=True,capture_output=True,timeout=30)
    require(r.returncode==0 and ':' in r.stdout,'BCrypt generation')
    value=r.stdout.strip().split(':',1)[1]
    require(re.fullmatch(r'\$2[aby]\$12\$[./A-Za-z0-9]{53}',value),'BCrypt format')
    return value

def call(base, path, expected, token=None, body=None):
    require(base in (BACKEND,PROXY) and re.fullmatch(r'/tienda/cuenta(?:/(?:login|pedidos|direcciones|favoritos|notificaciones|pedidos/(?:checkout/)?[1-9][0-9]{0,9}))?',path),'Account API scope')
    require(body is None or (path=='/tienda/cuenta/login' and set(body)=={'correo','clave'}),'Only synthetic login can write')
    headers={'Accept':'application/json','Cache-Control':'no-cache'}
    if token:
        require(re.fullmatch(r'[A-Za-z0-9_-]{32,128}',token),'Session format')
        headers['X-Storefront-Session']=token
    if body is not None:
        headers['Content-Type']='application/json'
    req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers,method='POST' if body is not None else 'GET')
    try:
        response=request_open(req,30)
    except urllib.error.HTTPError as exc:
        response=exc
    with response:
        require(response.status==expected,f'Account API {path}: expected {expected}, got {response.status}')
        require(base!=PROXY or response.headers.get('X-Solqaryn-Environment')=='QA','QA response identity')
        envelope=json.load(response)
    require(envelope.get('success') is (expected==200),'Account envelope')
    return envelope.get('data')

def main():
    caller()
    run=os.environ['GITHUB_RUN_ID']
    require(re.fullmatch(r'[0-9]{1,14}',run),'Invalid run ID')
    journal=Path(os.environ['RUNNER_TEMP'])/('qa44-'+run+'.started.json')
    if sys.argv[1:]==['--cleanup']:
        if journal.exists():
            db_identity()
            j=json.loads(journal.read_text())
            require(j['prefix'].startswith('QA44TEST'+run),'Journal run mismatch')
            if not j.get('cleaned'):
                verify_cleanup(journal,j)
        return
    require(not sys.argv[1:] and not journal.exists(),'Unexpected invocation')
    head=scope(); pair=stable(head); db_identity(); owner=owner_id(); guard_preflight()
    require(number("SELECT COALESCE(MAX(Id),0) FROM Productos;",'missing ID range')<2147483500,'Reserved negative-probe IDs overlap')
    require(number(f"SELECT COUNT(*) FROM Descuentos d WHERE d.EmpresaId={owner} AND d.Activo=1 AND d.Eliminado=0 AND (d.FechaInicio IS NULL OR d.FechaInicio<=UTC_TIMESTAMP(6)) AND (d.FechaFin IS NULL OR d.FechaFin>=UTC_TIMESTAMP(6)) AND NOT EXISTS (SELECT 1 FROM DescuentoProductos dp WHERE dp.DescuentoId=d.Id) AND NOT EXISTS (SELECT 1 FROM DescuentoCategorias dc WHERE dc.DescuentoId=d.Id);",'unscoped promotions')==0,'Existing global promotion: independent price oracle required')
    prefix='QA44TEST'+run+secrets.token_hex(6)
    preds=predicates(prefix,owner)
    for table in TABLES:
        require(not fixture_ids(preds,table),'Fixture collision')
    for table,col,value in (('Sucursales','Codigo',prefix+'S'),('Almacenes','Codigo',prefix+'W'),('ProductoVariantes','Sku',prefix+'V')):
        require(number(f"SELECT COUNT(*) FROM {table} WHERE {col}='{value}';",'unique collision')==0,'Fixture key collision')
    require(scope()==head and deployed(head)==pair and owner_id()==owner,'Identity changed before fixture insert')
    kinds=read(f"SELECT Id FROM TipoClientes WHERE EmpresaId={owner} AND Activo=1 AND Eliminado=0 AND EsPredeterminado=1;",'default type').splitlines()
    if not kinds:
        kinds=read(f"SELECT Id FROM TipoClientes WHERE EmpresaId={owner} AND Activo=1 AND Eliminado=0 AND Codigo='SIN_CLASIFICAR';",'fallback type').splitlines()
    require(len(kinds)==1 and kinds[0].isdigit() and int(kinds[0])>0,'Unique tenant customer type')
    kind=int(kinds[0])
    maila,mailb=(prefix.lower()+c+'@example.invalid' for c in ('a','b'))
    require(number(f"SELECT COUNT(*) FROM Clientes WHERE Correo IN ('{maila}','{mailb}');",'client collision')==0,'Client collision')
    require(number(f"SELECT COUNT(*) FROM TiendaCuentasCliente WHERE CorreoNormalizado IN ('{maila}','{mailb}');",'account collision')==0,'Account collision')
    pwa,pwb=('Qa!7'+secrets.token_urlsafe(32) for _ in range(2))
    ha,hb=bcrypt(prefix+'A',pwa),bcrypt(prefix+'B',pwb)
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
INSERT INTO Clientes (EmpresaId,Nombre,Correo,Activo,TipoClienteId,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},'{prefix} A','{maila}',1,{kind},UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @ca=LAST_INSERT_ID();
INSERT INTO Clientes (EmpresaId,Nombre,Correo,Activo,TipoClienteId,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},'{prefix} B','{mailb}',1,{kind},UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @cb=LAST_INSERT_ID();
INSERT INTO TiendaCuentasCliente (ClienteId,Nombre,Correo,CorreoNormalizado,PasswordHash,Activa,FechaCreacion,FechaActualizacion) VALUES (@ca,'{prefix} A','{maila}','{maila}','{ha}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @aa=LAST_INSERT_ID();
INSERT INTO TiendaCuentasCliente (ClienteId,Nombre,Correo,CorreoNormalizado,PasswordHash,Activa,FechaCreacion,FechaActualizacion) VALUES (@cb,'{prefix} B','{mailb}','{mailb}','{hb}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @ab=LAST_INSERT_ID();
INSERT INTO PedidosVenta (EmpresaId,ClienteId,ClienteNombreSnapshot,Observaciones,CostoEnvio,MonedaCheckout,TarifaEnvioCheckout,EntregaCheckoutJson,Estado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},@ca,'{prefix} A','{prefix} synthetic QA draft',7.25,'HNL','QA synthetic noncommercial',JSON_OBJECT('Fiscal',JSON_OBJECT('Version',1,'Lineas',JSON_ARRAY(JSON_OBJECT('ProductoId',@p,'ProductoVarianteId',@v,'Unidades',2,'PrecioBase',50,'PrecioUnitario',50)),'Impuestos',JSON_ARRAY())),1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @o=LAST_INSERT_ID();
INSERT INTO PedidoVentaDetalles (EmpresaId,PedidoVentaId,ProductoId,ProductoVarianteId,ProductoSkuSnapshot,ProductoNombreSnapshot,Cantidad,PrecioUnitario,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES ({owner},@o,@p,@v,'{prefix}V','{prefix} historico',2,50,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'{prefix}');
SET @d=LAST_INSERT_ID();
COMMIT;
SELECT @c,@s,@w,@p,@v,@e,@ca,@cb,@aa,@ab,@o,@d;""",'create isolated checkout fixture').split('\t')
        require(len(raw)==12 and all(x.isdigit() and int(x)>0 for x in raw),'Fixture IDs missing')
        cid,sid,wid,pid,vid,eid,ca,cb,aa,ab,oid,did=map(int,raw)
        j.update(categoryIds=[cid],productIds=[pid])
        journal.write_text(json.dumps(j))
        expected={'Categorias':{cid},'Sucursales':{sid},'Almacenes':{wid},'Productos':{pid},'ProductoVariantes':{vid},'ExistenciasVariante':{eid},'Clientes':{ca,cb},'TiendaCuentasCliente':{aa,ab},'PedidosVenta':{oid},'PedidoVentaDetalles':{did},'TiendaSesionesCliente':set()}
        require(all(fixture_ids(preds,t)==v for t,v in expected.items()),'Fixture ownership mismatch')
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
        print('QA_LOTE44_FIXTURE_CREATED=PASS',flush=True)
        require(owner_id()==owner and deployed(head)==pair,'Identity drift')
        tokens=[]
        for mail,pw,aid in ((maila,pwa,aa),(mailb,pwb,ab)):
            session=call(PROXY,'/tienda/cuenta/login',200,body={'correo':mail,'clave':pw})
            require(session['perfil']['id']==aid and re.fullmatch(r'[A-Za-z0-9_-]{32,128}',session['token']),'Real account session')
            tokens.append(session['token'])
        ta,tb=tokens
        require(ta!=tb,'Distinct account sessions')
        for base in (BACKEND,PROXY):
            call(base,'/tienda/cuenta',401)
            require(call(base,'/tienda/cuenta',200,ta)['id']==aa,'A profile')
            require(call(base,'/tienda/cuenta',200,tb)['id']==ab,'B profile')
            for route in ('direcciones','favoritos'):
                for token in (ta,tb):
                    require(call(base,'/tienda/cuenta/'+route,200,token)==[],'Synthetic account panel list')
            notifications=call(base,'/tienda/cuenta/notificaciones',200,ta)
            require(len(notifications)==1 and notifications[0]['pedidoId']==oid,'A notification history')
            require(call(base,'/tienda/cuenta/notificaciones',200,tb)==[],'B notifications isolation')
            history=call(base,'/tienda/cuenta/pedidos',200,ta)
            require(len(history)==1 and history[0]['id']==oid and history[0]['lineas'][0]['nombre']==prefix+' historico','Historical order')
            require(call(base,'/tienda/cuenta/pedidos',200,tb)==[],'Cross-account history')
            for path in (f'/tienda/cuenta/pedidos/{oid}',f'/tienda/cuenta/pedidos/checkout/{oid}'):
                own=call(base,path,200,ta)
                require(own['id']==oid and own['estado']=='Borrador' and own['total']==107.25,'Synthetic receipt')
                call(base,path,404,tb)
                call(base,path,401)
        print('QA_LOTE44_AUTHENTICATED_ISOLATION=PASS',flush=True)
        child_env={k:v for k,v in os.environ.items() if k not in ('DB_PASSWORD','MYSQL_PWD','GH_TOKEN')}
        payload={'prefix':prefix,'pid':pid,'vid':vid,'oid':oid,'tokenA':ta,'tokenB':tb}
        r=subprocess.run(['node','.github/qa/qa-lote44-account-order.mjs'],input=json.dumps(payload),text=True,capture_output=True,env=child_env,timeout=360)
        for line in r.stdout.splitlines():
            if re.fullmatch(r'QA_LOTE44_[A-Z_]+=PASS(?: [A-Za-z0-9_= ]+)?',line):
                print(line,flush=True)
        require(r.returncode==0,'Browser validation failed: inspect sanitized stage evidence')
        require(stock() and owner_id()==owner and deployed(head)==pair,'Stock or identity changed')
        call(PROXY,'/tienda/cuenta',401,ta)
        require(call(PROXY,'/tienda/cuenta',200,tb)['id']==ab,'Logout isolation')
        require(fixture_ids(preds,'PedidosVenta')=={oid} and fixture_ids(preds,'PedidoVentaDetalles')=={did},'Synthetic order changed')
        print('QA_LOTE44_STOCK_AND_LOGOUT=PASS',flush=True)
        done=True
    finally:
        verify_cleanup(journal,j)
    require(done and deployed(head)==pair,'LIVE incomplete')
    path=Path(os.environ['RUNNER_TEMP'])/'qa44-residual.json'
    ev=json.loads(path.read_text())
    require(ev.get('browser')=='PASS' and ev.get('writes')==0 and ev.get('widths')==16,'Browser evidence incomplete')
    ev.update(result='PASS',backend=pair[0],frontend=pair[1],cleanup='PASS',causalCi=49448535097,preInsertFingerprint=j['baseline'],nonFixturePreservation='PASS')
    path.write_text(json.dumps(ev,indent=2))
    print('QA_LOTE44_LIVE_CERTIFICATION=PASS',flush=True)


def selftest():
    p='QA44TEST123abcdef012345'
    a=predicates(p,7)
    assert set(a)==set(TABLES) and 'EmpresaId=7' in a['Productos'] and 'CreadoPorNombreUsuario' in a['ExistenciasVariante']
    for bad in ("QA44TEST1';DROP",'QA44TESTxabcdef012345',''):
        try: predicates(bad,7)
        except RuntimeError: pass
        else: raise AssertionError('Unsafe fixture marker accepted')
    print('QA_LOTE44_FIXTURE_SCOPE_SELFTEST=PASS')


if __name__=='__main__':
    if sys.argv[1:]==['--self-test']: selftest()
    else:
        def stopped(*_): raise RuntimeError('QA probe interrupted')
        signal.signal(signal.SIGTERM,stopped); signal.signal(signal.SIGINT,stopped)
        main()
