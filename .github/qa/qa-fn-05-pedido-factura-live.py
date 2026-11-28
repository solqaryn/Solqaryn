"""Point 10 only: authentic QA order conversion, isolated synthetic companies; no payment."""
import struct
import zlib
import json
import csv
import io
import tempfile
import pathlib
import zipfile
import xml.etree.ElementTree as ET
import datetime
import time
import os
import re
import secrets
import signal
import subprocess
import urllib.error
import urllib.parse
import urllib.request

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def stopped(*_):
    raise RuntimeError("QA probe interrupted")
signal.signal(signal.SIGTERM, stopped)
signal.signal(signal.SIGINT, stopped)
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa", "QA scope required")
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
expected_sha = os.environ.get("EXPECTED_DEPLOYED_SHA", "")
require(re.fullmatch(r"[0-9a-f]{40}", expected_sha) is not None, "Expected deployment SHA required")
# The caller must independently verify this SHA via Render deploy metadata
# before and after the run. This is not a server-reported revision.
print("EXPECTED_RENDER_SHA=" + expected_sha, flush=True)
print("RENDER_SHA_REQUIRES_EXTERNAL_ATTESTATION", flush=True)


require(expected_sha == "0a44f4ec66a9db97609203b8f5896e5697e3dc04", "Unexpected deployed SHA")
from decimal import Decimal
prefix = "qa10" + secrets.token_hex(5)
a,b=(prefix+"A",prefix+"B")
names="('"+a+"','"+b+"')"
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","fixture collision")=="0","Fixture collision")
def grant(code):
    require(re.fullmatch(r"[A-Z.]+",code) is not None,"Unexpected grant")
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","shipping grant")
    require(value.isdigit(),"Missing unique active shipping permission")
    return int(value)

grants=tuple(grant(x) for x in ("CATEGORIAS.CREAR","METODOSPAGO.CREAR","VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.APROBAR","FACTURACION.VER","FACTURACION.CREAR","MOVIMIENTOSINVENTARIO.CONFIRMAR"))
def new_password():
    return "Qa!7" + secrets.token_urlsafe(32)
passwords={n:new_password() for n in (a,b)}
def bcrypt(name, password):
    r = subprocess.run(["htpasswd","-niBC","12",name], input=password+"\n", text=True,capture_output=True,timeout=20)
    require(r.returncode == 0, "BCrypt generation failed")
    h = r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}", h) is not None, "Invalid BCrypt")
    return h
hashes = {n: bcrypt(n, p) for n, p in passwords.items()}

proxy = "https://solqarynqa-nu.vercel.app/api"
backend = "https://solqaryn.onrender.com"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener = urllib.request.build_opener(NoRedirect())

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
def call(path, label, expected=200, token=None, tenant=None, body=None, method=None, base=proxy, form=False, idem=None):
    headers = {"Accept":"application/json"}
    if token: headers["Authorization"] = "Bearer " + token
    if tenant: headers["X-Empresa-Id"] = str(tenant)
    if idem is not None: headers["Idempotency-Key"] = idem
    encoded = None
    if body is not None and form:
        # Mirror Angular FormData exactly; Vercel can parse urlencoded bodies
        # into objects which the proxy serializes as JSON under the old MIME.
        boundary = "qa-fn05-" + secrets.token_hex(24)
        chunks = []
        for key, value in body.items():
            require(re.fullmatch(r"[A-Za-z0-9_.\[\]]+", key) is not None, "Invalid form field")
            chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode("utf-8"))
        encoded = b"".join(chunks) + f"--{boundary}--\r\n".encode("ascii")
        headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
    elif body is not None:
        headers["Content-Type"] = "application/json"
        encoded = json.dumps(body).encode()
    req = urllib.request.Request(base+path, data=encoded, headers=headers, method=method)
    try:
        r = opener.open(req, timeout=40)
    except urllib.error.HTTPError as error:
        r = error
    with r:
        statuses = (expected,) if isinstance(expected,int) else expected
        if r.status not in statuses:
            # Report status and validation field names only. No response values,
            # request data, tokens, credentials, SQL or user content in logs.
            diagnostic = {}
            try:
                diagnostic = json.loads(r.read(65536))
            except (ValueError, UnicodeError):
                pass
            fields = diagnostic.get("errors", {}) if isinstance(diagnostic, dict) else {}
            if isinstance(fields, dict):
                known = {"nombre","marca","modelo","tipoinventario","cantidad","costo","precio","umbralstockbajo","categoriaid","variantes","tipoclienteid","documento","identidadortn","direccion","moneda","zonahoraria","impuestosjson","emisionjson","version"}
                safe_fields = sorted(k for k in fields if isinstance(k,str) and k.lower() in known)
                print(f"{label}_VALIDATION_FIELDS={','.join(safe_fields)};TOTAL={len(fields)}",flush=True)
            raise RuntimeError(f"{label}: expected HTTP {statuses}, got {r.status}")
        if base == proxy:
            require(r.headers.get("X-Solqaryn-Environment") == "QA", label+": wrong proxy environment")
        raw = r.read() if r.status in (200, 201) else b""
        data = json.loads(raw) if raw else None
    print(label+"=PASS", flush=True)
    return data

def data(j):
    require(isinstance(j,dict) and j.get("success") is True, "Missing success envelope")
    return j.get("data")

def login(name, password, label, expected=200):
    j = call("/auth/login",label,expected=expected,body={"nombreUsuario":name,"password":password})
    if expected == 200:
        token = data(j).get("token")
        require(isinstance(token,str) and len(token)>20, "JWT missing")
        return token
    return None





def ident(obj):
    require(isinstance(obj,dict) and type(obj.get("id")) is int and obj["id"]>0,"Missing persisted identity")
    return obj["id"]
def amount(obj,key,value):
    require(key in obj and Decimal(str(obj[key]))==Decimal(str(value)),"Incorrect "+key)
def check(query,stage,want="1"):
    require(sql(query,stage)==want,stage+" mismatch")
created=False
try:
    wait_ready(backend,"QA10_RENDER_READY")
    wait_ready(proxy,"QA10_PROXY_READY")
    call("/pedidos-venta","QA10_ANONYMOUS_DENIED",401)
    check("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6';","V6 applied")
    statements=["START TRANSACTION;"]
    for suffix,n in (("a",a),("b",b)):
        statements.extend([f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{n}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",f"SET @e{suffix}=LAST_INSERT_ID();",f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{n}','{n.upper()}','Fixture QA punto 10',0,1,1,@e{suffix},1,0,UTC_TIMESTAMP(6));",f"SET @r{suffix}=LAST_INSERT_ID();",f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{n}','{n}','{hashes[n]}',@r{suffix},1,0,0,UTC_TIMESTAMP(6));",f"SET @u{suffix}=LAST_INSERT_ID();",f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{suffix},@r{suffix},1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"])
        statements.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{suffix},{p});" for p in grants)
    statements.extend(["COMMIT;","SELECT @ea,@eb;"])
    created=True
    ids=sql("\n".join(statements),"isolated QA10 companies").split("\t")
    require(len(ids)==2 and all(x.isdigit() and int(x)>0 for x in ids),"Missing fixture identities")
    ea,eb=map(int,ids)
    require(ea!=eb,"Tenant collision")
    for eid,name in ((ea,a),(eb,b)):
        check(f"SELECT COUNT(*) FROM Empresas WHERE Id={eid} AND Nombre='{name}' AND Activa=1;","tenant identity")
        for table in ("Categorias","Productos","Clientes","PedidosVenta","Ventas","Facturas"):
            check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={eid};","isolated empty "+table,"0")
    ta=login(a,passwords[a],"QA10_LOGIN_A")
    tb=login(b,passwords[b],"QA10_LOGIN_B")
    def invoke(path,label,body=None,expected=200,method="POST",token=ta,eid=ea):
        return call(path,"QA10_"+label,expected,token=token,tenant=eid,body=body,method=method)
    category=ident(data(invoke("/categorias","CATEGORY",{"nombre":a,"activa":True},201)))
    code=prefix.upper()
    pay=ident(data(invoke("/metodos-pago","METHOD",{"nombre":a,"codigo":code,"tipo":"Efectivo","activo":True},201)))
    check(f"SELECT COUNT(*) FROM Categorias WHERE Id={category} AND EmpresaId={ea};","category owner")
    check(f"SELECT COUNT(*) FROM MetodosPago WHERE Id={pay} AND EmpresaId={ea};","method owner")
    vals=sql(f"""START TRANSACTION;
UPDATE Empresas SET Rtn='{a.upper()}',Direccion='Direccion sintetica {a}' WHERE Id={ea} AND Nombre='{a}';
INSERT INTO ConfigEmpresas (EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion) VALUES ({ea},'HNL','America/Tegucigalpa','{{}}','{{}}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
INSERT INTO TipoClientes (EmpresaId,Codigo,Nombre,NombreNormalizado,ColorHex,EsSistema,Activo,Eliminado,Orden,EsPredeterminado,FechaCreacion,FechaActualizacion) VALUES ({ea},'{a}','{a}','{a.upper()}','#FFFFFF',0,1,0,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tipo=LAST_INSERT_ID();
INSERT INTO Clientes (EmpresaId,TipoClienteId,Nombre,Activo,FechaCreacion,FechaActualizacion) VALUES ({ea},@tipo,'{a}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @c=LAST_INSERT_ID();
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion) VALUES ({ea},'{a}','{a}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES (@s,'{a}','{a}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @w=LAST_INSERT_ID();
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion) VALUES ({ea},{category},'{a}','','',1,8,30,100,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES ({ea},@p,'{a}',8,1,30,100,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion) VALUES ({ea},@v,@w,8,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;
SELECT @c,@p,@v,@w;""","seed isolated ERP stock and customer").split("\t")
    require(len(vals)==4 and all(x.isdigit() and int(x)>0 for x in vals),"Fixture identities")
    client,product,variant,warehouse=map(int,vals)
    check(f"SELECT COUNT(*) FROM Productos p JOIN ProductoVariantes v ON v.ProductoId=p.Id JOIN ExistenciasVariante e ON e.ProductoVarianteId=v.Id JOIN Almacenes w ON w.Id=e.AlmacenId JOIN Sucursales s ON s.Id=w.SucursalId WHERE p.Id={product} AND p.EmpresaId={ea} AND v.Id={variant} AND v.EmpresaId={ea} AND e.EmpresaId={ea} AND s.EmpresaId={ea} AND w.Id={warehouse} AND e.StockFisico=8 AND e.StockReservado=0;","existencias fisicas de la empresa")
    quote={"clienteId":client,"observaciones":"Fixture QA punto 10 "+prefix,"detalles":[{"productoId":product,"productoVarianteId":variant,"cantidad":2,"precioUnitario":100}]}
    qid=ident(data(invoke("/cotizaciones","QUOTE",quote,201)))
    invoke(f"/cotizaciones/{qid}/enviar","QUOTE_SEND")
    invoke(f"/cotizaciones/{qid}/aceptar","QUOTE_ACCEPT")
    invoke(f"/cotizaciones/{qid}/convertir","QUOTE_TO_ORDER")
    raw=sql(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={ea} AND CotizacionId={qid} AND ClienteId={client};","order identity")
    require(raw.isdigit() and int(raw)>0,"Unique order missing")
    oid=int(raw)
    path=f"/pedidos-venta/{oid}"
    req={"metodoPago":code,"totalEsperado":200}
    amount(data(invoke(path,"ORDER_READ",method="GET")),"total",200)
    invoke(path+"/facturar","DRAFT_REJECTED",req,(400,409,422))
    invoke(path+"/facturar","FOREIGN_REJECTED",req,(403,404),token=tb,eid=eb)
    invoke(path+"/confirmar","CONFIRM_RESERVE",{"asignaciones":[{"productoVarianteId":variant,"almacenId":warehouse,"cantidad":2}]})
    check(f"SELECT COUNT(*) FROM ReservasInventario r JOIN ReservaInventarioDetalles d ON d.ReservaInventarioId=r.Id WHERE r.PedidoVentaId={oid} AND r.Estado=1 AND r.VentaId IS NULL AND d.ProductoVarianteId={variant} AND d.AlmacenId={warehouse} AND d.CantidadReservada=2 AND d.CantidadConsumida=0;","active reservation")
    check(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={ea} AND ProductoVarianteId={variant} AND AlmacenId={warehouse} AND StockFisico=8 AND StockReservado=2;","reserved stock")
    invoke(path+"/facturar","WRONG_TOTAL_REJECTED",dict(req,totalEsperado=201),(400,409,422))
    check(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId={ea};","no sale before browser","0")
    check(f"SELECT COUNT(*) FROM Facturas WHERE EmpresaId={ea};","no invoice before browser","0")
    spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":ea,"order":oid,"methodName":a,"methodCode":code,"total":200}
    browser=subprocess.run(["node",".github/qa/qa-fn-05-pedido-factura-ui.mjs"],input=json.dumps(spec),text=True,timeout=180)
    require(browser.returncode==0,"Authenticated browser conversion failed")
    order=data(invoke(path,"ORDER_FACTURADO",method="GET"))
    vid,fid=order.get("ventaId"),order.get("facturaId")
    require(order.get("facturado") is True and type(vid) is int and vid>0 and type(fid) is int and fid>0,"Missing order-sale-invoice link")
    replay=data(invoke(path+"/facturar","REPLAY",req))
    require(replay.get("id")==vid and replay.get("facturaId")==fid,"Duplicate or inconsistent replay")
    invoke(path+"/facturar","FOREIGN_CONFIRMED_DENIED",req,(403,404),token=tb,eid=eb)
    invoke(path+"/facturar","TENANT_SPOOF_DENIED",req,403,token=tb,eid=ea)
    invoice=data(invoke(f"/facturas/{fid}","INVOICE_READ",method="GET"))
    amount(invoice,"total",200)
    amount(invoice,"saldoPendiente",200)
    amount(invoice,"totalPagado",0)
    invoke(f"/facturas/{fid}","FOREIGN_INVOICE_DENIED",expected=(403,404),method="GET",token=tb,eid=eb)
    check(f"SELECT COUNT(*) FROM PedidosVenta WHERE Id={oid} AND EmpresaId={ea} AND Estado=2 AND Total=200;","confirmed order")
    check(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId={ea} AND Id={vid} AND Total=200 AND EstadoPago=1;","linked sale")
    check(f"SELECT COUNT(*) FROM Facturas WHERE EmpresaId={ea} AND Id={fid} AND VentaId={vid} AND Total=200 AND SaldoPendiente=200 AND TotalPagado=0 AND Estado=1 AND Moneda='HNL' AND Referencia='PED-{oid}';","linked invoice")
    check(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId={ea};","unique sale")
    check(f"SELECT COUNT(*) FROM Facturas WHERE EmpresaId={ea};","unique invoice")
    check(f"SELECT COUNT(*) FROM ReservasInventario r JOIN ReservaInventarioDetalles d ON d.ReservaInventarioId=r.Id WHERE r.PedidoVentaId={oid} AND r.VentaId={vid} AND r.Estado=2 AND d.ProductoVarianteId={variant} AND d.AlmacenId={warehouse} AND d.CantidadReservada=2 AND d.CantidadConsumida=2;","consumed reservation")
    check(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={ea} AND ProductoVarianteId={variant} AND AlmacenId={warehouse} AND StockFisico=6 AND StockReservado=0;","stock consumed exactly once")
    check(f"SELECT COUNT(*) FROM Productos p JOIN ProductoVariantes v ON v.ProductoId=p.Id WHERE p.Id={product} AND p.EmpresaId={ea} AND v.Id={variant} AND v.EmpresaId={ea} AND p.Cantidad=6 AND v.Cantidad=6;","aggregate stock")
    check(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={vid} AND ProductoId={product} AND AlmacenId={warehouse} AND Tipo=2 AND Cantidad=2;","one physical exit")
    check(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid} AND Estado=1 AND Monto=200;","pending receivable")
    check(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid};","unique financial movement")
    check(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};","no payment","0")
    check(f"SELECT (SELECT COUNT(*) FROM Ventas WHERE EmpresaId={eb})+(SELECT COUNT(*) FROM Facturas WHERE EmpresaId={eb});","foreign tenant untouched","0")
    print(f"QA10_AIVEN_CONVERSION=PASS order={oid} sale={vid} invoice={fid} total=200 reserve=2 stock=6 payments=0 replay=PASS isolation=PASS",flush=True)
finally:
    if created:
        sql(f"""START TRANSACTION;
UPDATE Usuarios SET Activo=0 WHERE NombreUsuario IN {names};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id SET ue.Activa=0 WHERE u.NombreUsuario IN {names};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {names} AND e.Nombre IN {names};
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre IN {names};
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke exact synthetic IAM and retain audit records")
        check(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1);""","revocation readback","0")
        print("QA10_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS",flush=True)
print("QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS",flush=True)
