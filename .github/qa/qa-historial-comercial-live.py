"""QA point 14: exact deployed history read model, synthetic tenants only."""
import json
import os
import pathlib
import re
import secrets
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from qa_v9_transport import opener, request_open

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def stopped(*_):
    raise RuntimeError("QA probe interrupted")
signal.signal(signal.SIGTERM, stopped)
signal.signal(signal.SIGINT, stopped)
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "QA scope required")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT") == "14402" and bool(os.environ.get("DB_PASSWORD")), "QA database binding mismatch")
require(os.environ["DB_PORT"].isdigit(), "Invalid port")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    if result.returncode != 0:
        # Do not print raw SQL, error text or connection details.
        diagnostic = re.search(r"ERROR ([0-9]{4})(?: \(([A-Z0-9]{5})\))?", result.stderr)
        code = diagnostic.group(1) if diagnostic else "unknown"
        state = diagnostic.group(2) if diagnostic and diagnostic.group(2) else "unknown"
        raise RuntimeError(f"SQL stage failed: {stage}; MySQL code={code}; SQLSTATE={state}")
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")

expected_sha = os.environ.get("EXPECTED_DEPLOYED_SHA")
require(expected_sha == "a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e", "Uncertified deployment SHA")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","migration count")=="118","Unexpected migration history")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","table count")=="142","Unexpected table count")
run=os.environ["GITHUB_RUN_ID"]
require(run.isdigit() and 1<=len(run)<=14,"Invalid run identity")
prefix="qh"+run
a,b,limited=(prefix+x for x in ("A","B","L"))
names=f"('{a}','{b}','{limited}')"
companies=f"('{a}','{b}')"
journal=pathlib.Path(os.environ["RUNNER_TEMP"])/("qa-historial-"+run+".started")
proxy="https://solqarynqa-nu.vercel.app/api"
backend="https://solqaryn.onrender.com"
sources={"sucursales":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","recepciones","devoluciones-proveedor","preparaciones","ventas","facturas","devoluciones-cliente"],"almacenes":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","recepciones","devoluciones-proveedor","preparaciones","ventas","facturas","devoluciones-cliente"],"ubicaciones-almacen":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","recepciones","devoluciones-proveedor","preparaciones","ventas","facturas","devoluciones-cliente"],"productos":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","solicitudes","ordenes","recepciones","facturas-proveedor","devoluciones-proveedor","cotizaciones","pedidos","preparaciones","ventas","facturas","devoluciones-cliente"],"variantes":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","solicitudes","ordenes","recepciones","facturas-proveedor","devoluciones-proveedor","cotizaciones","pedidos","preparaciones","ventas","facturas","devoluciones-cliente"],"categorias":["existencias","movimientos","transferencias","reservas","conteos","ajustes","consumos","compras","solicitudes","ordenes","recepciones","facturas-proveedor","devoluciones-proveedor","cotizaciones","pedidos","preparaciones","ventas","facturas","devoluciones-cliente"],"proveedores":["compras","solicitudes","ordenes","recepciones","facturas-proveedor","devoluciones-proveedor","notas-credito-proveedor","cuentas-por-pagar","aplicaciones-proveedor","evaluaciones-proveedor"],"clientes":["reservas","cotizaciones","pedidos","preparaciones","ventas","facturas","pagos-factura","devoluciones-cliente","notas-credito-cliente","credito-cliente"]}
def wait_ready(base, label, budget=180):
    # Only idempotent health GETs may be retried. Never retry mutations.
    deadline = time.monotonic() + budget
    attempts = 0
    while time.monotonic() < deadline:
        attempts += 1
        status = "transport"
        try:
            req = urllib.request.Request(base + "/health/ready", headers={"Accept":"application/json"}, method="GET")
            try:
                response = opener.open(req, timeout=min(45, max(1, deadline-time.monotonic())))
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status = response.status
                if status == 200:
                    if base == proxy:
                        require(response.headers.get("X-Solqaryn-Environment") == "QA", label+": wrong proxy environment")
                    payload = json.load(response)
                    require(payload.get("status") == "ready" and payload.get("database") == "connected", label+": unexpected readiness payload")
                    print(label+"=PASS", flush=True)
                    return
                require(status in (502, 503, 504), f"{label}: unexpected HTTP {status}")
        except (urllib.error.URLError, TimeoutError):
            pass
        print(f"{label}_READINESS_RETRY attempt={attempts} status={status}",flush=True)
        remaining = deadline-time.monotonic()
        if remaining > 0:
            time.sleep(min(8,remaining))
    raise RuntimeError(f"{label}: readiness budget exhausted")

def call(path,stage,token=None,tenant=None,status=200,body=None,base=proxy):
    headers={"Accept":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    if tenant: headers["X-Empresa-Id"]=str(tenant)
    if body is not None:
        require(path=="/auth/login" and token is None,"Only authentication may POST")
        headers["Content-Type"]="application/json"
    req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers=headers)
    try:
        r=request_open(req,timeout=40)
    except urllib.error.HTTPError as exc:
        r=exc
    with r:
        require(r.status==status,f"{stage}: expected HTTP {status}, got {r.status}")
        if base==proxy:
            require(r.headers.get("X-Solqaryn-Environment")=="QA",stage+": proxy binding")
        if status!=200: return None
        if path.startswith("/historial-comercial/"):
            require("no-store" in (r.headers.get("Cache-Control") or "").lower(),stage+": private cache policy")
        payload=json.load(r)
    if path.startswith("/health/"): return payload
    require(payload.get("success") is True,stage+": envelope")
    return payload["data"]

def revoke():
    if not journal.exists(): return
    require(journal.read_text()==prefix,"Unexpected cleanup journal")
    sql(f"""START TRANSACTION;
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId
 SET u.Activo=0 WHERE u.NombreUsuario IN {names} AND r.Nombre IN {names} AND e.Nombre IN {companies};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId
 SET ue.Activa=0 WHERE u.NombreUsuario IN {names} AND e.Nombre IN {companies};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId JOIN Empresas e ON e.Id=r.EmpresaId
 WHERE r.Nombre IN {names} AND e.Nombre IN {companies};
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre IN {companies};
UPDATE Empresas SET Activa=0 WHERE Nombre IN {companies};
COMMIT;""","revoke synthetic authorities")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
 +(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
 +(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies} AND Activa=1)
 +(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
 +(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names});""","revocation readback")=="0","Authority remains active")
    print("QA_H14_AUTHORITIES_REVOKED=PASS",flush=True)
    # Retain synthetic historical rows for audit; close drafts and masters.
    # Exact generated names plus company ownership on every operation.
    for key in (a,b):
        sql(f"""START TRANSACTION;
UPDATE Compras x JOIN Empresas e ON e.Id=x.EmpresaId SET x.Eliminado=1,x.FechaEliminacion=UTC_TIMESTAMP(6)
 WHERE e.Nombre='{key}' AND x.NumeroCompra IN ('{key}C1','{key}C2') AND x.Estado='Borrador' AND x.Eliminado=0;
UPDATE Ventas x JOIN Empresas e ON e.Id=x.EmpresaId SET x.Eliminado=1,x.FechaEliminacion=UTC_TIMESTAMP(6)
 WHERE e.Nombre='{key}' AND x.NumeroVenta='{key}V' AND x.Estado='Borrador' AND x.Eliminado=0;
DELETE x FROM ExistenciasVariante x JOIN Empresas e ON e.Id=x.EmpresaId JOIN ProductoVariantes v ON v.Id=x.ProductoVarianteId AND v.EmpresaId=e.Id
 JOIN Almacenes w ON w.Id=x.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId AND s.EmpresaId=e.Id
 JOIN UbicacionesAlmacen u ON u.Id=x.UbicacionAlmacenId AND u.AlmacenId=w.Id
 WHERE e.Nombre='{key}' AND v.Sku='{key}' AND s.Codigo='{key}' AND w.Codigo='{key}' AND u.Codigo='{key}';
UPDATE ProductoVariantes v JOIN Empresas e ON e.Id=v.EmpresaId SET v.Activo=0,v.Eliminado=1,v.Cantidad=0 WHERE e.Nombre='{key}' AND v.Sku='{key}';
UPDATE Productos p JOIN Empresas e ON e.Id=p.EmpresaId SET p.Activo=0,p.Eliminado=1,p.Cantidad=0 WHERE e.Nombre='{key}' AND p.Nombre='{key}';
UPDATE Categorias c JOIN Empresas e ON e.Id=c.EmpresaId SET c.Activa=0,c.Eliminada=1 WHERE e.Nombre='{key}' AND c.Nombre='{key}';
UPDATE Proveedores p JOIN Empresas e ON e.Id=p.EmpresaId SET p.Activo=0 WHERE e.Nombre='{key}' AND p.Nombre='{key}';
UPDATE Clientes c JOIN Empresas e ON e.Id=c.EmpresaId SET c.Activo=0 WHERE e.Nombre='{key}' AND c.Nombre='{key}';
UPDATE TipoClientes t JOIN Empresas e ON e.Id=t.EmpresaId SET t.Activo=0,t.Eliminado=1 WHERE e.Nombre='{key}' AND t.Codigo='{key}';
UPDATE UbicacionesAlmacen u JOIN Almacenes w ON w.Id=u.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId
 SET u.Activa=0,u.Eliminado=1 WHERE e.Nombre='{key}' AND s.Codigo='{key}' AND w.Codigo='{key}' AND u.Codigo='{key}';
UPDATE Almacenes w JOIN Sucursales s ON s.Id=w.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId
 SET w.Activo=0,w.Eliminado=1 WHERE e.Nombre='{key}' AND s.Codigo='{key}' AND w.Codigo='{key}';
UPDATE Sucursales s JOIN Empresas e ON e.Id=s.EmpresaId SET s.Activa=0,s.Eliminado=1 WHERE e.Nombre='{key}' AND s.Codigo='{key}';
COMMIT;""","close exact synthetic records")
        require(sql(f"""SELECT
 (SELECT COUNT(*) FROM Compras x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND x.Eliminado=0)
 +(SELECT COUNT(*) FROM Ventas x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND x.Eliminado=0)
 +(SELECT COUNT(*) FROM ExistenciasVariante x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}')
 +(SELECT COUNT(*) FROM Productos x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND (x.Activo=1 OR x.Eliminado=0))
 +(SELECT COUNT(*) FROM ProductoVariantes x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND (x.Activo=1 OR x.Eliminado=0))
 +(SELECT COUNT(*) FROM Categorias x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND (x.Activa=1 OR x.Eliminada=0))
 +(SELECT COUNT(*) FROM Clientes x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND x.Activo=1)
 +(SELECT COUNT(*) FROM Proveedores x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND x.Activo=1)
 +(SELECT COUNT(*) FROM TipoClientes x JOIN Empresas e ON e.Id=x.EmpresaId WHERE e.Nombre='{key}' AND x.Activo=1)
 +(SELECT COUNT(*) FROM Sucursales s JOIN Empresas e ON e.Id=s.EmpresaId WHERE e.Nombre='{key}' AND (s.Activa=1 OR s.Eliminado=0))
 +(SELECT COUNT(*) FROM Almacenes w JOIN Sucursales s ON s.Id=w.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId WHERE e.Nombre='{key}' AND (w.Activo=1 OR w.Eliminado=0))
 +(SELECT COUNT(*) FROM UbicacionesAlmacen u JOIN Almacenes w ON w.Id=u.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId JOIN Empresas e ON e.Id=s.EmpresaId WHERE e.Nombre='{key}' AND (u.Activa=1 OR u.Eliminado=0));""","fixture closure readback")=="0","Fixture business state remains active")
    print("QA_H14_FIXTURES_CLOSED=PASS",flush=True)

if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)
require(not sys.argv[1:],"Unexpected argument")
require(not journal.exists(),"Prior fixture journal requires reconciliation")
for table,col in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {col} IN {names};","collision")=="0","Fixture name collision")
# Use exact enterprise-scoped permission definitions. Neither test role is administrator.
modules=("DASHBOARD","SUCURSALES","ALMACENES","UBICACIONESALMACEN","PROVEEDORES","CLIENTES","PRODUCTOS","CATEGORIAS","INVENTARIO","MOVIMIENTOSINVENTARIO","INSUMOSADMINISTRATIVOS","COMPRAS","VENTAS","FACTURACION","FINANZAS","TIPOSCLIENTES","MARCAS","MODELOS","COLORES","TALLAS")
def grant(code):
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission definition")
    require(value.isdigit(),"Missing unique grant "+code)
    return int(value)
grants=[grant(m+".VER") for m in modules]+[grant("PRODUCTOS.EDITAR")]
limited_grant=grant("PROVEEDORES.VER")
passwords={n:"Qa!7"+secrets.token_urlsafe(32) for n in (a,b,limited)}
def bcrypt(n):
    proc=subprocess.run(["htpasswd","-niBC","12",n],input=passwords[n]+"\n",text=True,capture_output=True,timeout=20)
    require(proc.returncode==0,"BCrypt failed")
    h=proc.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes={n:bcrypt(n) for n in passwords}
def login(n,e,label):
    token=call("/auth/login",label,body={"nombreUsuario":n,"password":passwords[n]})["token"]
    require(isinstance(token,str) and len(token)>50,"Missing JWT")
    context=call(f"/tenant-context/{e}",label+"_CONTEXT",token,e)
    require(context["empresaId"]==e and context["esAdministrador"] is False,"Context mismatch")
    return token

def fixture(key,suffix):
    e="@e"+suffix
    # These are unconfirmed synthetic drafts, not real financial operations.
    # Dates fixed to make the inclusive interval and pagination deterministic.
    return f"""
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion) VALUES ({e},'{key}','{key}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES (@s,'{key}','{key}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @w=LAST_INSERT_ID();
INSERT INTO UbicacionesAlmacen (AlmacenId,Codigo,Nombre,Tipo,Activa,Eliminado,FechaCreacion,FechaActualizacion) VALUES (@w,'{key}','{key}',2,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @u=LAST_INSERT_ID();
INSERT INTO Categorias (EmpresaId,Nombre,Activa,Eliminada,FechaCreacion,FechaActualizacion) VALUES ({e},'{key}',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @cat=LAST_INSERT_ID();
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion) VALUES ({e},@cat,'{key}','','',1,3,5,9,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES ({e},@p,'{key}',3,1,5,9,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,UbicacionAlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion) VALUES ({e},@v,@w,@u,3,0,0,1,'2026-11-15 12:00:00','2026-11-15 12:00:00');
SET @stock=LAST_INSERT_ID();
INSERT INTO Proveedores (EmpresaId,Nombre,Activo,FechaCreacion,FechaActualizacion) VALUES ({e},'{key}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @r=LAST_INSERT_ID();
INSERT INTO TipoClientes (EmpresaId,Codigo,EsSistema,Nombre,NombreNormalizado,ColorHex,Activo,Orden,EsPredeterminado,Eliminado,FechaCreacion,FechaActualizacion) VALUES ({e},'{key}',0,'{key}','{key.upper()}','#9E9E9E',1,0,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tc=LAST_INSERT_ID();
INSERT INTO Clientes (EmpresaId,TipoClienteId,Nombre,Activo,FechaCreacion,FechaActualizacion) VALUES ({e},@tc,'{key}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @c=LAST_INSERT_ID();
INSERT INTO Compras (EmpresaId,NumeroCompra,ProveedorId,ProveedorNombre,Fecha,Estado,EstadoPago,MetodoPago,Subtotal,Descuento,Impuesto,Total,Eliminado,FechaCreacion,FechaActualizacion) VALUES
 ({e},'{key}C1',@r,'{key}','2026-11-15 12:00:00','Borrador','Pendiente','Efectivo',10,0,0,10,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @c1=LAST_INSERT_ID();
INSERT INTO Compras (EmpresaId,NumeroCompra,ProveedorId,ProveedorNombre,Fecha,Estado,EstadoPago,MetodoPago,Subtotal,Descuento,Impuesto,Total,Eliminado,FechaCreacion,FechaActualizacion) VALUES
 ({e},'{key}C2',@r,'{key}','2026-11-15 12:00:00','Borrador','Pendiente','Efectivo',5,0,0,5,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @c2=LAST_INSERT_ID();
INSERT INTO CompraDetalles (EmpresaId,CompraId,ProductoId,ProductoVarianteId,AlmacenId,UbicacionAlmacenId,Cantidad,CostoUnitario,Subtotal,ProductoNombreSnapshot,ProductoMarcaSnapshot,ProductoModeloSnapshot,ProductoSkuSnapshot) VALUES
 ({e},@c1,@p,@v,@w,@u,1,5,5,'{key}','','','{key}'),({e},@c1,@p,@v,@w,@u,1,5,5,'{key}','','','{key}'),({e},@c2,@p,@v,@w,@u,1,5,5,'{key}','','','{key}');
INSERT INTO Ventas (EmpresaId,NumeroVenta,ClienteId,ClienteNombre,Fecha,Estado,EstadoPago,MetodoPago,ImporteBruto,ImporteProductos,Subtotal,Descuento,Impuesto,CostoEnvio,EnvioExonerado,Total,CostoTotal,UtilidadBruta,Eliminado,FechaCreacion,FechaActualizacion) VALUES
 ({e},'{key}V',@c,'{key}','2026-11-15 12:00:00','Borrador','Pendiente','Efectivo',9,9,9,0,0,0,0,9,5,4,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @sale=LAST_INSERT_ID();
INSERT INTO VentaDetalles (EmpresaId,VentaId,ProductoId,ProductoVarianteId,AlmacenId,UbicacionAlmacenId,Cantidad,PrecioUnitario,CostoUnitarioSnapshot,Subtotal,UtilidadBruta,ProductoNombreSnapshot,ProductoMarcaSnapshot,ProductoModeloSnapshot,ProductoSkuSnapshot) VALUES
 ({e},@sale,@p,@v,@w,@u,1,9,5,9,4,'{key}','','','{key}');
SET @result{suffix}=CONCAT_WS(',',{e},@s,@w,@u,@r,@c,@p,@v,@cat,@stock,@c1,@c2,@sale);
"""
def snapshot(e):
    return sql(f"""SELECT CONCAT_WS('|',
 (SELECT COUNT(*) FROM Compras WHERE EmpresaId={e} AND Eliminado=0),
 (SELECT COUNT(*) FROM CompraDetalles WHERE EmpresaId={e}),
 (SELECT COUNT(*) FROM Ventas WHERE EmpresaId={e} AND Eliminado=0),
 (SELECT COUNT(*) FROM VentaDetalles WHERE EmpresaId={e}),
 (SELECT COALESCE(SUM(StockFisico),0) FROM ExistenciasVariante WHERE EmpresaId={e}),
 (SELECT COALESCE(SUM(Total),0) FROM Compras WHERE EmpresaId={e}),
 (SELECT COALESCE(SUM(Total),0) FROM Ventas WHERE EmpresaId={e}));""","synthetic readback")
try:
    wait_ready(backend,"QA_H14_RENDER_READY")
    wait_ready(proxy,"QA_H14_PROXY_READY")
    statements=["START TRANSACTION;"]
    for suffix,key in (("a",a),("b",b)):
        statements += [f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{key}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",f"SET @e{suffix}=LAST_INSERT_ID();"]
    for suffix,key,owner,allowed in (("a",a,"a",grants),("b",b,"b",grants),("l",limited,"a",[limited_grant])):
        statements += [f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{key}','{key.upper()}','QA historial 14',0,0,1,@e{owner},1,0,UTC_TIMESTAMP(6));",f"SET @role{suffix}=LAST_INSERT_ID();",f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{key}','{key}','{hashes[key]}',@role{suffix},1,0,0,UTC_TIMESTAMP(6));",f"SET @user{suffix}=LAST_INSERT_ID();",f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@user{suffix},@e{owner},@role{suffix},1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"]
        statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@role{suffix},{g});" for g in allowed]
    statements += [fixture(a,"a"),fixture(b,"b"),"COMMIT;","SELECT @resulta,@resultb;"]
    journal.write_text(prefix)
    print("QA_H14_FIXTURE_PREFIX="+prefix,flush=True)
    results=sql("\n".join(statements),"atomic synthetic seed").split("\t")
    require(len(results)==2,"Missing fixture IDs")
    fixtures={}
    kinds=("sucursales","almacenes","ubicaciones-almacen","proveedores","clientes","productos","variantes","categorias")
    for side,key,raw in zip(("A","B"),(a,b),results):
        parts=raw.split(",")
        require(len(parts)==13 and all(x.isdigit() and int(x)>0 for x in parts),"Fixture IDs invalid")
        vals=list(map(int,parts)); e=vals[0]
        require(sql(f"SELECT COUNT(*) FROM Empresas WHERE Id={e} AND Nombre='{key}' AND Activa=1;","owner")=="1","Wrong company")
        require(snapshot(e)=="2|3|1|1|3|15.00|9.00","Unexpected fixture data")
        fixtures[side]={"e":e,"key":key,"records":dict(zip(kinds,vals[1:9])),"stock":vals[9],"c1":vals[10],"c2":vals[11],"sale":vals[12],"token":login(key,e,"QA_H14_LOGIN_"+side)}
    require(fixtures["A"]["e"]!=fixtures["B"]["e"],"Tenant collision")
    x,y=fixtures["A"],fixtures["B"]
    def root(f,k,id=None): return f"/historial-comercial/{k}/{f['records'][k] if id is None else id}/empresas/{f['e']}"
    call(root(x,"proveedores"),"anonymous",status=401)
    for side,other in (("A","B"),("B","A")):
        f,g=fixtures[side],fixtures[other]; t,e=f["token"],f["e"]
        for k,rid in f["records"].items():
            stage="QA_H14_"+side+"_"+k.upper().replace("-","_")
            path=root(f,k)
            catalog=call(path,stage+"_CATALOG",t,e)
            require([s["codigo"] for s in catalog["fuentes"]]==sources[k],stage+": catalog mismatch")
            call(root(f,k,g["records"][k]),stage+"_FOREIGN_ID",t,e,404)
            call(root(g,k),stage+"_FOREIGN_TENANT",t,g["e"],403)
            for src in sources[k]:
                test=stage+"_"+src.upper().replace("-","_")
                page=call(path+"/"+src+"?pagina=1&tamanoPagina=20",test,t,e)
                rows=page["items"]
                require(page["pagina"]==1 and page["tamanoPagina"]==20 and page["hayMas"] is False,test+": pagination")
                expected=[f["c2"],f["c1"]] if src=="compras" else [f["sale"]] if src=="ventas" else [f["stock"]] if src=="existencias" else []
                require([r["id"] for r in rows]==expected,test+": unexpected fixture results")
                if src=="existencias":
                    require(rows[0]["cantidad"]==3 and rows[0]["disponible"]==3 and rows[0]["varianteId"]==f["records"]["variantes"],test+": wrong stock")
                elif src=="compras":
                    require(all(r["estado"]=="Borrador" for r in rows) and [r["importe"] for r in rows]==([5,10] if k=="proveedores" else [None,None]),test+": document amounts")
                elif src=="ventas":
                    require(rows[0]["estado"]=="Borrador" and rows[0]["importe"]==(9 if k=="clientes" else None),test+": document amount")
                print(test+"=PASS",flush=True)
            print(stage+"_CATALOG_AND_ISOLATION=PASS",flush=True)
        pp=root(f,"proveedores")+"/compras"
        first=call(pp+"?pagina=1&tamanoPagina=1&desde=2026-11-15&hasta=2026-11-15","page1",t,e)
        second=call(pp+"?pagina=2&tamanoPagina=1","page2",t,e)
        empty=call(pp+"?desde=2026-11-16","empty date",t,e)
        require(first["hayMas"] is True and first["items"][0]["id"]==f["c2"] and second["hayMas"] is False and second["items"][0]["id"]==f["c1"] and empty["items"]==[],"Pagination/date contract")
        call(root(g,"proveedores"),"route/header mismatch",t,e,403)
        call(pp+"?tamanoPagina=101","invalid size",t,e,400)
        direct=call(pp+"?pagina=1&tamanoPagina=1&desde=2026-11-15&hasta=2026-11-15","Render direct",t,e,base=backend)
        require(direct==first,"Render/proxy mismatch")
        print("QA_H14_PAGINATION_DATES_PROXY_"+side+"=PASS",flush=True)
    lt=login(limited,x["e"],"QA_H14_LIMITED")
    require(call(root(x,"proveedores"),"restricted catalog",lt,x["e"])["fuentes"]==[],"Unauthorized sources exposed")
    call(root(x,"proveedores")+"/compras","restricted compras",lt,x["e"],403)
    call(root(x,"proveedores")+"/cuentas-por-pagar","restricted finance",lt,x["e"],403)
    call(root(x,"clientes"),"restricted master",lt,x["e"],403)
    print("QA_H14_RBAC=PASS",flush=True)
    browser_errors=0
    for side,f in fixtures.items():
        records=[{"kind":kind,"id":rid,"name":f["key"],"source":"ventas" if kind=="clientes" else "compras","reference":f["key"]+("V" if kind=="clientes" else "C2"),"document":f["sale"] if kind=="clientes" else f["c2"]} for kind,rid in f["records"].items()]
        spec={"side":side,"tenant":f["e"],"user":f["key"],"password":passwords[f["key"]],"product":f["records"]["productos"],"records":records}
        try:
            p=subprocess.run(["node",".github/qa/qa-historial-comercial-browser.mjs"],input=json.dumps(spec),text=True,capture_output=True,timeout=720)
            lines=p.stdout.splitlines()
            for line in lines:
                if re.fullmatch(r"QA_H14_UI_[A-Z0-9_]+=(?:PASS|FAIL)",line): print(line,flush=True)
            require(p.returncode==0 and lines.count("QA_H14_UI_"+side+"_COMPLETE=PASS")==1,"Browser certificate missing "+side)
        except Exception as exc:
            browser_errors+=1
            print("QA_H14_UI_"+side+"_PROCESS=FAIL",flush=True)
    require(browser_errors==0,"Visual scenarios incomplete")
    for f in fixtures.values():
        require(snapshot(f["e"])=="2|3|1|1|3|15.00|9.00","Read model mutated fixture data")
    print("QA_H14_READONLY_READBACK=PASS",flush=True)
finally:
    revoke()
print("QA_H14_LIVE_CERTIFICATE=PASS",flush=True)
