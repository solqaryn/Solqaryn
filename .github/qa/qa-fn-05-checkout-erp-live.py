"""QA FN05 integral: one authorized public-company synthetic chain, no external charges."""
import hashlib
import uuid
import threading
from concurrent.futures import ThreadPoolExecutor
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
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "QA one-shot scope required")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(os.environ.get("DB_HOST") == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT") == "14402" and bool(os.environ.get("DB_PASSWORD")), "QA database binding mismatch")
require(os.environ["DB_PORT"].isdigit(), "Invalid port")
env = {k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN","GITHUB_TOKEN")}
env["MYSQL_PWD"]=os.environ["DB_PASSWORD"]
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--connect-timeout=12","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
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


require(expected_sha == "85752167993bdaca54b9c0d40dbcd56ca0eeab5a", "Unexpected deployed SHA")
from decimal import Decimal
prefix="qaint"+secrets.token_hex(5)
a,b=prefix+"A",prefix+"B"
names=f"('{a}','{b}')"
def grant(code):
    require(re.fullmatch(r"[A-Z.]+",code) is not None,"Unexpected grant")
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","shipping grant")
    require(value.isdigit(),"Missing unique active shipping permission")
    return int(value)

grants=tuple(grant(x) for x in ("METODOSPAGO.CREAR","METODOSPAGO.VER","VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.APROBAR","FACTURACION.VER","FACTURACION.CREAR","FACTURACION.APLICAR","MOVIMIENTOSINVENTARIO.CONFIRMAR"))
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
def call(path, label, expected=200, token=None, tenant=None, body=None, method=None, base=proxy, form=False, idem=None, order_key=None):
    headers = {"Accept":"application/json"}
    if token: headers["Authorization"] = "Bearer " + token
    if tenant: headers["X-Empresa-Id"] = str(tenant)
    if idem is not None: headers["Idempotency-Key"] = idem
    if order_key is not None: headers["X-Storefront-Order-Key"] = order_key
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

def read_only(statement, stage):
    return sql("START TRANSACTION READ ONLY;\n"+statement+"\nCOMMIT;",stage)

def physical_preflight():
    required={
        "Facturas":{"Id","EmpresaId","VentaId","Total","TotalPagado","SaldoPendiente","Estado"},
        "FacturaPagos":{"Id","EmpresaId","FacturaId","ClaveIdempotenciaHash","HuellaSolicitud","Monto","MontoRecibido","Cambio","MetodoPagoId","Anulado","Referencia","BancoId"},
        "Ventas":{"Id","EmpresaId","Estado","EstadoPago","Total"},
        "MovimientosFinancieros":{"Id","EmpresaId","VentaId","ModuloOrigen","Estado","Monto","EsAutomatico","Tipo","Categoria"},
        "RegistrosAuditoria":{"EmpresaId","Modulo","Accion","Entidad","ReferenciaId","Resultado","ValoresNuevos"}
    }
    missing=[]
    for table,columns in required.items():
        actual=set(read_only(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='{table}';","physical column contract").splitlines())
        missing.extend(table+"."+c for c in sorted(columns-actual))
    require(not missing,"Physical contract mismatch: "+",".join(missing))
    require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="116","Unexpected migration history")
    require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128211500_QaFacturaPagoIdempotenciaV7';","V7 applied")=="1","V7 absent")
    require(read_only("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia' ORDER BY SEQ_IN_INDEX;","unique index")=="1:FacturaId:0\n2:ClaveIdempotenciaHash:0","V7 index mismatch")
    print("QA12_PHYSICAL_SCHEMA=PASS",flush=True)

def state(doc, paid, count, active, stage):
    eid,vid,fid,method,code=doc
    invoice_state="Pagada" if paid==244.25 else ("ParcialmentePagada" if paid else "Emitida")
    sale_state="Pagado" if paid==244.25 else ("Parcial" if paid else "Pendiente")
    ledger_state="Pagado" if paid==244.25 else "Pendiente"
    # Collect all independent physical checks before failing. No mutation.
    queries={
        "invoice":(f"SELECT COUNT(*) FROM Facturas WHERE Id={fid} AND EmpresaId={eid} AND VentaId={vid} AND Estado='{invoice_state}' AND Total=244.25 AND TotalPagado={paid} AND SaldoPendiente={244.25-paid};","1"),
        "sale":(f"SELECT COUNT(*) FROM Ventas WHERE Id={vid} AND EmpresaId={eid} AND Estado='Confirmada' AND EstadoPago='{sale_state}' AND Total=244.25;","1"),
        "one_ledger":(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid};","1"),
        "ledger_state":(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE EmpresaId={eid} AND VentaId={vid} AND ModuloOrigen='Venta' AND Estado='{ledger_state}' AND Monto=244.25 AND EsAutomatico=1;","1"),
        "payment_count":(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};",str(count)),
        "payment_identity":(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid} AND EmpresaId={eid} AND MetodoPagoId={method} AND BancoId IS NULL AND ClaveIdempotenciaHash REGEXP '^[0-9a-f]{{64}}$' AND HuellaSolicitud REGEXP '^[0-9a-f]{{64}}$' AND Monto>0 AND MontoRecibido=Monto AND Cambio=0;",str(count)),
        "unique_keys":(f"SELECT COUNT(DISTINCT ClaveIdempotenciaHash) FROM FacturaPagos WHERE FacturaId={fid};",str(count)),
        "active_payments":(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid} AND Anulado=0;",str(active)),
        "applied_sum":(f"SELECT CAST(COALESCE(SUM(Monto),0) AS DECIMAL(18,2)) FROM FacturaPagos WHERE FacturaId={fid} AND Anulado=0;",f"{paid:.2f}"),
        "one_audit_per_payment":(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={eid} AND Modulo='Facturacion' AND Accion='Aplicar' AND Entidad='FacturaPago' AND ReferenciaId={fid} AND Resultado='Exito';",str(count)),
        "audit_payment_identity":(f"SELECT COUNT(DISTINCT p.Id) FROM FacturaPagos p JOIN RegistrosAuditoria a ON a.EmpresaId=p.EmpresaId AND a.ReferenciaId=p.FacturaId AND a.Modulo='Facturacion' AND a.Accion='Aplicar' AND a.Entidad='FacturaPago' AND a.Resultado='Exito' AND JSON_UNQUOTE(JSON_EXTRACT(a.ValoresNuevos,'$.PagoId'))=CAST(p.Id AS CHAR) WHERE p.FacturaId={fid};",str(count))
    }
    actual=read_only("\n".join(q for q,want in queries.values()),"physical state "+stage).splitlines()
    require(len(actual)==len(queries),"Physical result count mismatch")
    failures=[name for (name,(_,want)),got in zip(queries.items(),actual) if want!=got]
    require(not failures,stage+": physical mismatches "+",".join(failures))
    print(f"QA_INT_PHYSICAL_{stage}=PASS paid={paid} balance={244.25-paid} rows={count} active={active} audits={count}",flush=True)

def key_hash(key):
    return hashlib.sha256(str(uuid.UUID(key)).encode("ascii")).hexdigest()

def payment_id(doc,key):
    eid,vid,fid,method,code=doc
    digest=key_hash(key)
    v=read_only(f"SELECT Id FROM FacturaPagos WHERE EmpresaId={eid} AND FacturaId={fid} AND ClaveIdempotenciaHash='{digest}';","payment identity")
    require(v.isdigit() and int(v)>0,"Missing unique persisted payment")
    return int(v)

def invoice_state(payload, doc, paid):
    require(payload.get("id")==doc[2] and payload.get("ventaId")==doc[1] and payload.get("cobroIdempotente") is True,"Wrong invoice or capability")
    amount(payload,"total",244.25)
    amount(payload,"totalPagado",paid)
    amount(payload,"saldoPendiente",244.25-paid)
    require(payload.get("estado")==("Pagada" if paid==244.25 else "ParcialmentePagada" if paid else "Emitida"),"Incorrect invoice status")

def payload_for(doc,monto,balance=None,key=None,tag=None):
    result={"claveIdempotencia":key or str(uuid.uuid4()),"monto":monto,"metodoPago":doc[4],"referencia":tag or prefix+"-P","observaciones":"Cobro interno sintetico QA; sin cargo externo"}
    if balance is not None: result["saldoEsperado"]=balance
    return result

def submit(token,tenant,doc,payload,base=proxy):
    req=urllib.request.Request(base+f"/facturas/{doc[2]}/pagos",data=json.dumps(payload).encode(),headers={"Accept":"application/json","Content-Type":"application/json","Authorization":"Bearer "+token,"X-Empresa-Id":str(tenant)},method="POST")
    started=time.monotonic()
    try:
        res=urllib.request.build_opener(NoRedirect()).open(req,timeout=45)
    except urllib.error.HTTPError as error:
        res=error
    with res:
        status=res.status
        if base==proxy:
            require(res.headers.get("X-Solqaryn-Environment")=="QA","Concurrent request escaped QA proxy")
        result=data(json.load(res)) if status==200 else None
    return status,result,started,time.monotonic()

def race(token,doc,first,second,label,bases=(proxy,proxy)):
    # Two independent HTTP requests start at a barrier. No automatic resend.
    barrier=threading.Barrier(2,timeout=10)
    def work(request,base):
        barrier.wait()
        return submit(token,doc[0],doc,request,base)
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures=[pool.submit(work,p,b) for p,b in zip((first,second),bases)]
        result=[f.result(timeout=65) for f in futures]
    require(max(x[2] for x in result)<min(x[3] for x in result),label+": requests did not overlap")
    print(f"QA_INT_{label}_OVERLAP=PASS status={result[0][0]},{result[1][0]}",flush=True)
    return result

def n(query,label):
    value=sql(query,label)
    require(value.isdigit(),label+": expected numeric scalar")
    return int(value)
def store():
    matches=sql("""SELECT DISTINCT e.Id FROM Empresas e
WHERE e.Activa=1 AND EXISTS (SELECT 1 FROM EmpresaConfiguraciones c WHERE c.Activa=1
AND (BINARY LOWER(TRIM(e.Nombre))=BINARY LOWER(TRIM(c.NombreComercial))
OR BINARY LOWER(TRIM(e.Nombre))=BINARY LOWER(TRIM(c.NombreVisibleSistema)))) ORDER BY e.Id;""","configured storefront match").splitlines()
    active=sql("SELECT Id FROM Empresas WHERE Activa=1 ORDER BY Id;","active storefront owners").splitlines()
    require(all(i.isdigit() and int(i)>0 for i in matches+active),"Invalid storefront identity")
    if len(matches)==1: return int(matches[0]),True
    if len(active)==1: return int(active[0]),False
    raise RuntimeError("Public storefront owner not uniquely established; no fixtures created")
def product(e,name):
    return f"""INSERT INTO Productos (EmpresaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion)
VALUES ({e},'{name}','','',1,8,30,100,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"""
def variant(e,p,name):
    return f"""INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
VALUES ({e},{p},'{name}',8,1,30,100,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"""
def tariff(e,name,city,money):
    return f"""INSERT INTO CostosEnvio (EmpresaId,Nombre,Departamento,Ciudad,Zona,Modalidad,Monto,Prioridad,EsPredeterminado,Activo,Eliminado,FechaCreacion,FechaActualizacion)
VALUES ({e},'{name}','{d}','{city}','{z}','{mode}',{money},0,0,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"""


require(os.environ.get("AUTHORIZED_QA_OWNER")=="1","Explicit company 1 authority required")
require(not os.sys.argv[1:],"Unexpected argument")
wait_ready(backend,"QA_INT_RENDER_READY")
wait_ready(proxy,"QA_INT_PROXY_READY")
physical_preflight()
owner,matched=store()
require(owner==1 and matched,"Public owner must be exactly authorized QA company 1")
require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6';","V6")=="1","V6 absent")
require(read_only("SELECT COUNT(*) FROM ConfigEmpresas e JOIN EmpresaConfiguraciones c ON c.Activa=1 AND c.Moneda=e.Moneda WHERE e.EmpresaId=1 AND c.Moneda='HNL';","currency identity")=="1","Public fiscal currency mismatch")
currency="HNL"
for table in ("PedidosVenta","Ventas","Facturas","FacturaPagos"):
    require(read_only(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId=1;","authorized empty baseline")=="0","Company 1 commercial baseline changed: "+table)
for table in ("Descuentos","Impuestos"):
    require(read_only(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId=1 AND Activo=1 AND Eliminado=0;","active fiscal baseline")=="0","Existing active rule: "+table)
pa=prefix+"-A"; pb=prefix+"-B"; branch=prefix+"-S"; warehouse=prefix+"-W"
t0=prefix+"-ZERO"; t1=prefix+"-PAID"; tb_tariff=prefix+"-FOREIGN"
tb=tb_tariff
d=prefix+"-D"; c0=prefix+"-C0"; c1=prefix+"-C1"; z=prefix+"-Z"; mode=prefix+"-M"
guest=prefix+"-INV"; email=prefix+"@example.invalid"
key=secrets.token_hex(32); badkey=secrets.token_hex(32); wrongkey=secrets.token_hex(32)
def digest(k): return "checkout-"+hashlib.sha256(("invitado:"+k).encode()).hexdigest()
scoped=digest(key); rejected=digest(badkey); keys="'"+scoped+"','"+rejected+"'"
for table,field,values in (("Empresas","Nombre",[pb]),("Roles","Nombre",[a,b]),("Usuarios","NombreUsuario",[a,b]),("Sucursales","Codigo",[branch]),("Almacenes","Codigo",[warehouse]),("Productos","Nombre",[pa,pb]),("ProductoVariantes","Sku",[pa,pb]),("CostosEnvio","Nombre",[t0,t1,tb]),("Descuentos","Nombre",[prefix+"-DISC",prefix+"-B-DISC"]),("Impuestos","Codigo",[prefix+"-ADD",prefix+"-INC",prefix+"-B-TAX"]),("MetodosPago","Codigo",[prefix.upper()])):
    literal=",".join("'"+x+"'" for x in values)
    require(n(f"SELECT COUNT(*) FROM {table} WHERE {field} IN ({literal});","fixture collision "+table)==0,"Fixture collision")
require(n(f"SELECT COUNT(*) FROM Clientes WHERE Nombre='{guest}' OR Correo='{email}';","guest collision")==0,"Guest collision")
require(n(f"SELECT COUNT(*) FROM PedidosVenta WHERE IdempotencyKey IN ({keys});","order collision")==0,"Order collision")
print(f"QA_INT_AUTHORIZED_OWNER_PREFLIGHT=PASS owner={owner} prefix={prefix} run={os.environ['GITHUB_RUN_ID']}",flush=True)
created=False
try:
    created=True
    values=sql(f"""START TRANSACTION;
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{pb}',{1 if matched else 0},UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @eb=LAST_INSERT_ID();
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion)
VALUES ({owner},'{branch}','{branch}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion)
VALUES (@s,'{warehouse}','{warehouse}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @w=LAST_INSERT_ID();
{product(owner,pa)}
SET @pa=LAST_INSERT_ID();
{variant(owner,"@pa",pa)}
SET @va=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
VALUES ({owner},@va,@w,8,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
{product("@eb",pb)}
SET @pb=LAST_INSERT_ID();
{variant("@eb","@pb",pb)}
SET @vb=LAST_INSERT_ID();
{tariff(owner,t0,c0,0)}
{tariff(owner,t1,c1,37.25)}
{tariff("@eb",tb,c0,999)}
INSERT INTO Descuentos (EmpresaId,Nombre,Tipo,Valor,RequiereAprobacion,Acumulable,Prioridad,UsosRealizados,Activo,Eliminado,FechaCreacion) VALUES ({owner},'{prefix}-DISC',1,10,0,0,1,0,1,0,UTC_TIMESTAMP(6));
SET @disc=LAST_INSERT_ID();
INSERT INTO DescuentoProductos (EmpresaId,DescuentoId,ProductoId) VALUES ({owner},@disc,@pa);
INSERT INTO Descuentos (EmpresaId,Nombre,Tipo,Valor,RequiereAprobacion,Acumulable,Prioridad,UsosRealizados,Activo,Eliminado,FechaCreacion) VALUES (@eb,'{prefix}-B-DISC',1,50,0,0,0,0,1,0,UTC_TIMESTAMP(6));
INSERT INTO Impuestos (EmpresaId,Nombre,Codigo,Tipo,Tasa,IncluidoEnPrecio,SeCalculaAntesDescuento,Acumulativo,Prioridad,RequiereRetencion,Activo,Eliminado,FechaCreacion) VALUES ({owner},'{prefix}-ADD','{prefix}-ADD',1,15,0,0,1,1,0,1,0,UTC_TIMESTAMP(6));
SET @add=LAST_INSERT_ID();
INSERT INTO ImpuestoProductos (EmpresaId,ImpuestoId,ProductoId) VALUES ({owner},@add,@pa);
INSERT INTO ImpuestoOperaciones (EmpresaId,ImpuestoId,Operacion) VALUES ({owner},@add,1);
INSERT INTO Impuestos (EmpresaId,Nombre,Codigo,Tipo,Tasa,IncluidoEnPrecio,SeCalculaAntesDescuento,Acumulativo,Prioridad,RequiereRetencion,Activo,Eliminado,FechaCreacion) VALUES ({owner},'{prefix}-INC','{prefix}-INC',1,10,1,0,1,2,0,1,0,UTC_TIMESTAMP(6));
SET @inc=LAST_INSERT_ID();
INSERT INTO ImpuestoProductos (EmpresaId,ImpuestoId,ProductoId) VALUES ({owner},@inc,@pa);
INSERT INTO ImpuestoOperaciones (EmpresaId,ImpuestoId,Operacion) VALUES ({owner},@inc,1);
INSERT INTO Impuestos (EmpresaId,Nombre,Codigo,Tipo,Tasa,IncluidoEnPrecio,SeCalculaAntesDescuento,Acumulativo,Prioridad,RequiereRetencion,Activo,Eliminado,FechaCreacion) VALUES (@eb,'{prefix}-B-TAX','{prefix}-B-TAX',1,99,0,0,1,0,0,1,0,UTC_TIMESTAMP(6));
SET @bt=LAST_INSERT_ID();
INSERT INTO ImpuestoOperaciones (EmpresaId,ImpuestoId,Operacion) VALUES (@eb,@bt,1);
COMMIT;
SELECT @eb,@pa,@va,@pb,@vb,@disc,@add,@inc,@bt,@w;""","create checkout fixtures").split("\t")
    require(len(values)==10 and all(v.isdigit() and int(v)>0 for v in values),"Invalid fixture IDs")
    eb,pid,vid,foreign_pid,foreign_vid,discount_id,tax_add,tax_inc,tax_foreign,wid=map(int,values)
    require(eb!=owner and pid!=foreign_pid and vid!=foreign_vid,"Fixture scope collision")
    require(store()[0]==owner,"Public storefront authority changed")

    checkout={"items":[{"productoId":pid,"productoVarianteId":vid,"unidades":2}],"envio":{"departamento":d,"ciudad":c1,"zona":z,"modalidad":mode}}
    q=data(call("/tienda/checkout/validar","QA_ORDER_QUOTE",body=checkout,method="POST"))
    money=lambda x: Decimal(str(x))
    require(money(q["subtotal"])==180 and money(q["costoEnvio"])==Decimal("37.25") and money(q["total"])==Decimal("244.25") and q["tarifaEnvio"]==t1,"Quote totals mismatch")
    require(len(q["lineas"])==1 and q["lineas"][0]["productoId"]==pid and q["lineas"][0]["productoVarianteId"]==vid and money(q["lineas"][0]["precioUnitario"])==90 and q["lineas"][0]["unidades"]==2,"Quote line mismatch")
    def verify_fiscal(f,extra=27,rate=15):
        require(isinstance(f,dict) and f["version"]==1 and money(f["importeProductos"])==200 and money(f["subtotal"])==180 and money(f["totalDescuento"])==20 and money(f["impuestoIncluido"])==Decimal("18.18") and money(f["impuestoAdicional"])==extra,"Fiscal breakdown mismatch")
        tax={x["impuestoId"]:x for x in f["impuestos"]}
        require(set(tax)=={tax_add,tax_inc},"Unexpected or foreign tax rule")
        require(tax[tax_add]["incluidoEnPrecio"] is False and money(tax[tax_add]["tasa"])==rate and money(tax[tax_add]["baseImponible"])==180 and money(tax[tax_add]["monto"])==extra,"Additional tax mismatch")
        require(tax[tax_inc]["incluidoEnPrecio"] is True and money(tax[tax_inc]["tasa"])==10 and money(tax[tax_inc]["baseImponible"])==Decimal("181.82") and money(tax[tax_inc]["monto"])==Decimal("18.18"),"Included tax mismatch")
        require(len(f["lineas"])==1 and f["lineas"][0]["productoId"]==pid and f["lineas"][0]["productoVarianteId"]==vid and f["lineas"][0]["unidades"]==2 and money(f["lineas"][0]["precioBase"])==100 and money(f["lineas"][0]["precioUnitario"])==90,"Fiscal line mismatch")
    verify_fiscal(q.get("fiscal"))
    require(re.fullmatch(r"[0-9a-f]{64}",q.get("huellaFiscal") or "") is not None,"Missing fiscal fingerprint")
    print("QA_FISCAL_QUOTE_DISCOUNT_INCLUDED_ADDITIONAL=PASS",flush=True)
    print("QA_ORDER_SERVER_PRICES=PASS",flush=True)
    foreign={"items":[{"productoId":foreign_pid,"productoVarianteId":foreign_vid,"unidades":1}],"envio":checkout["envio"]}
    call("/tienda/checkout/validar","QA_ORDER_FOREIGN_PRODUCT_DENIED",409,body=foreign,method="POST")
    order={"nombre":guest,"telefono":"00000000","correo":email,"notas":prefix+" synthetic QA; no fulfillment","checkout":checkout,"subtotalEsperado":180,"envioEsperado":37.25,"monedaEsperada":currency,"huellaFiscalEsperada":q["huellaFiscal"],"totalEsperado":244.25,"lineasEsperadas":[{"productoId":pid,"productoVarianteId":vid,"unidades":2,"precioUnitario":90}]}
    path="/tienda/cuenta/pedidos/checkout"
    altered=dict(order,totalEsperado=180)
    call(path,"QA_ORDER_TAMPER_REJECTED",409,body=altered,method="POST",order_key=badkey)
    require(n(f"SELECT COUNT(*) FROM PedidosVenta WHERE IdempotencyKey='{rejected}';","rejected order")==0 and n(f"SELECT COUNT(*) FROM Clientes WHERE Nombre='{guest}' OR Correo='{email}';","rejected guest")==0,"Rejected request mutated data")
    receipt=data(call(path,"QA_ORDER_CREATE",201,body=order,method="POST",order_key=key))
    oid=receipt.get("id")
    require(isinstance(oid,int) and oid>0,"Missing order identifier")
    def verify_receipt(v):
        require(v["id"]==oid and v["estado"]=="Borrador" and money(v["subtotal"])==180 and money(v["costoEnvio"])==Decimal("37.25") and money(v["total"])==Decimal("244.25") and v["moneda"]==currency and v["tarifaEnvio"]==t1,"Receipt values mismatch")
        verify_fiscal(v.get("fiscal"))
        line=v["lineas"]
        require(len(line)==1 and line[0]["productoId"]==pid and line[0]["productoVarianteId"]==vid and money(line[0]["cantidad"])==2 and money(line[0]["precioUnitario"])==90 and money(line[0]["total"])==180,"Receipt line mismatch")
    verify_receipt(receipt)
    verify_receipt(data(call(path,"QA_ORDER_REPLAY",body=order,method="POST",order_key=key)))
    call(path,"QA_ORDER_KEY_CONFLICT",409,body=altered,method="POST",order_key=key)
    # AuthLogin has a minimum limit of 5/min; never retry a mutation.
    time.sleep(65)
    verify_receipt(data(call(path+"/"+str(oid),"QA_ORDER_RECEIPT",order_key=key)))
    call(path+"/"+str(oid),"QA_ORDER_NO_KEY_DENIED",401)
    call(path+"/"+str(oid),"QA_ORDER_WRONG_KEY_DENIED",404,order_key=wrongkey)
    row=sql(f"""SELECT p.Id,p.ClienteId,p.Estado,p.CostoEnvio,p.MonedaCheckout,p.TarifaEnvioCheckout
FROM PedidosVenta p JOIN Clientes c ON c.Id=p.ClienteId
WHERE p.EmpresaId={owner} AND p.IdempotencyKey='{scoped}' AND p.CotizacionId IS NULL
AND CHAR_LENGTH(p.IdempotencyFingerprint)=64 AND JSON_VALID(p.EntregaCheckoutJson)=1
AND p.CreadoPorNombreUsuario='storefront-invitado' AND p.ClienteNombreSnapshot='{guest}'
AND c.EmpresaId={owner} AND c.Nombre='{guest}' AND c.Correo='{email}' AND c.Activo=1;""","durable order").split("\t")
    require(len(row)==6 and row[0]==str(oid) and row[1].isdigit() and row[2]=="1" and money(row[3])==Decimal("37.25") and row[4]==currency and row[5]==t1,"Persistent order mismatch")
    cid=int(row[1])
    persisted_fiscal=sql(f"SELECT JSON_EXTRACT(EntregaCheckoutJson,'$.Fiscal') FROM PedidosVenta WHERE Id={oid} AND EmpresaId={owner} AND IdempotencyKey='{scoped}';","stored fiscal")
    stored=json.loads(persisted_fiscal)
    require(stored["Version"]==1 and money(stored["ImporteProductos"])==200 and money(stored["TotalDescuento"])==20 and money(stored["ImpuestoIncluido"])==Decimal("18.18") and money(stored["ImpuestoAdicional"])==27,"Persisted fiscal snapshot mismatch")
    require(n(f"SELECT COUNT(*) FROM Descuentos WHERE Id={discount_id} AND EmpresaId={owner} AND UsosRealizados=0;","discount not consumed")==1,"Draft consumed a promotion")
    require(n(f"SELECT COUNT(*) FROM PedidosVenta WHERE IdempotencyKey IN ({keys});","order uniqueness")==1,"Duplicate order")
    require(n(f"SELECT COUNT(*) FROM Clientes WHERE Nombre='{guest}' OR Correo='{email}';","client uniqueness")==1,"Duplicate guest")
    require(n(f"SELECT COUNT(*) FROM PedidoVentaDetalles WHERE PedidoVentaId={oid};","line cardinality")==1,"Duplicate detail")
    require(n(f"SELECT COUNT(*) FROM PedidoVentaDetalles WHERE PedidoVentaId={oid} AND ProductoId={pid} AND ProductoVarianteId={vid} AND Cantidad=2 AND PrecioUnitario=90 AND ProductoSkuSnapshot='{pa}';","durable detail")==1,"Persistent detail mismatch")
    require(n(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={owner} AND ProductoVarianteId={vid} AND StockFisico=8 AND StockReservado=0 AND StockTransito=0;","stock preservation")==1,"Draft modified stock")
    # No linked reservations, preparations, invoices, cash or other downstream rows.
    for parent,ident,allowed in (("PedidosVenta",oid,{"PedidoVentaDetalles"}),("Clientes",cid,{"PedidosVenta"})):
        refs=sql(f"""SELECT DISTINCT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{parent}' AND REFERENCED_COLUMN_NAME='Id';""","downstream reference catalog").splitlines()
        require(bool(refs),"Missing FK metadata")
        for refrow in refs:
            table,column=refrow.split("\t")
            require(re.fullmatch(r"[A-Za-z0-9_]+",table) and re.fullmatch(r"[A-Za-z0-9_]+",column),"Invalid catalog identifier")
            if table not in allowed:
                require(n(f"SELECT COUNT(*) FROM {table} WHERE {column}={ident};","downstream "+table)==0,"Unexpected linked effect: "+table)
    print(f"QA_ORDER_PERSISTENCE=PASS order_id={oid} detail_count=1 stock_unchanged=YES",flush=True)

    # Only temporary, tenant-scoped non-administrator roles with explicit grants.
    # The actor creates the invoice and can read its own documents.
    statements=["START TRANSACTION;"]
    for name,company in ((a,owner),(b,eb)):
        statements.extend([f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{name}','{name.upper()}','QA integral temporal',0,0,1,{company},1,0,UTC_TIMESTAMP(6));",
            "SET @r=LAST_INSERT_ID();",
            f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{hashes[name]}',@r,1,0,0,UTC_TIMESTAMP(6));",
            "SET @u=LAST_INSERT_ID();",
            f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u,{company},@r,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"])
        statements.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r,{p});" for p in grants)
    statements.append("COMMIT;")
    sql("\n".join(statements),"create exact temporary IAM")
    time.sleep(65)
    ta=login(a,passwords[a],"QA_INT_LOGIN_A")
    token_b=login(b,passwords[b],"QA_INT_LOGIN_B")
    def invoke(path,label,body=None,expected=200,method="POST",token=ta,tenant=owner):
        return call(path,"QA_INT_"+label,expected,token=token,tenant=tenant,body=body,method=method)
    opath=f"/pedidos-venta/{oid}"
    got=data(invoke(opath,"ORDER_ERP_READ",method="GET"))
    require(got.get("id")==oid and got.get("clienteId")==cid and got.get("cotizacionId") is None and money(got["total"])==money("244.25"),"ERP order identity mismatch")
    verify_fiscal(got.get("fiscalCheckout"))
    invoke(opath,"ORDER_FOREIGN_DENIED",expected=(403,404),method="GET",token=token_b,tenant=eb)
    invoke(opath,"ORDER_SPOOF_DENIED",expected=403,method="GET",token=token_b,tenant=owner)
    call(opath,"QA_INT_ORDER_ANONYMOUS_DENIED",401)
    code=prefix.upper()
    method_id=ident(data(invoke("/metodos-pago","METHOD",{"nombre":a,"codigo":code,"tipo":"Efectivo","activo":True},201)))
    check(f"SELECT COUNT(*) FROM MetodosPago WHERE Id={method_id} AND EmpresaId={owner} AND Codigo='{code}';","payment method owner")
    request={"metodoPago":code,"totalEsperado":244.25}
    invoke(opath+"/facturar","DRAFT_DENIED",request,(400,409,422))
    invoke(opath+"/facturar","FOREIGN_CONVERSION_DENIED",request,(403,404),token=token_b,tenant=eb)
    invoke(opath+"/confirmar","CONFIRM_RESERVE",{"asignaciones":[{"productoVarianteId":vid,"almacenId":wid,"cantidad":2}]})
    check(f"SELECT COUNT(*) FROM ReservasInventario r JOIN ReservaInventarioDetalles d ON d.ReservaInventarioId=r.Id WHERE r.PedidoVentaId={oid} AND r.Estado=1 AND r.VentaId IS NULL AND d.ProductoVarianteId={vid} AND d.AlmacenId={wid} AND d.CantidadReservada=2 AND d.CantidadConsumida=0;","active reservation")
    check(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={owner} AND ProductoVarianteId={vid} AND AlmacenId={wid} AND StockFisico=8 AND StockReservado=2;","reserved physical stock")
    check(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId={owner};","no premature sale","0")
    check(f"SELECT COUNT(*) FROM Facturas WHERE EmpresaId={owner};","no premature invoice","0")
    invoke(opath+"/facturar","WRONG_TOTAL_DENIED",dict(request,totalEsperado=253.25),(400,409,422))
    require(store()==(owner,True),"Public owner changed")
    # Only change our product-bound test tax, proving historical fiscal pricing.
    check(f"SELECT COUNT(*) FROM Impuestos WHERE Id={tax_add} AND EmpresaId={owner} AND Codigo='{prefix}-ADD' AND Tasa=15;","exact test tax")
    sql(f"UPDATE Impuestos SET Tasa=20 WHERE Id={tax_add} AND EmpresaId={owner} AND Codigo='{prefix}-ADD' AND Tasa=15;","test tax only")
    time.sleep(65)
    safe_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN","GITHUB_TOKEN")}
    browser_spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":owner,"order":oid,"methodName":a,"methodCode":code,"total":244.25}
    browser=subprocess.run(["node",".github/qa/qa-fn-05-checkout-erp-conversion-ui.mjs"],input=json.dumps(browser_spec),text=True,capture_output=True,timeout=220,env=safe_env)
    if browser.returncode:
        stage=re.search(r"QA_INT_CONVERSION_FAILED_STAGE=([a-z_]+)",browser.stderr)
        raise RuntimeError("Browser conversion failed at "+(stage.group(1) if stage else "unknown"))
    require(browser.stdout.strip()=="QA_INT_BROWSER_CONVERSION=PASS","Conversion evidence missing")
    print(browser.stdout.strip(),flush=True)
    converted=data(invoke(opath,"ORDER_CONVERTED",method="GET"))
    sale_id,invoice_id=converted.get("ventaId"),converted.get("facturaId")
    require(converted.get("facturado") is True and type(sale_id) is int and sale_id>0 and type(invoice_id) is int and invoice_id>0,"Missing order sale invoice relation")
    replay=data(invoke(opath+"/facturar","CONVERSION_REPLAY",request))
    require(replay.get("id")==sale_id and replay.get("facturaId")==invoice_id,"Conversion replay changed identity")
    invoice_path=f"/facturas/{invoice_id}"
    A=(owner,sale_id,invoice_id,method_id,code)
    def linked():
        check(f"SELECT COUNT(*) FROM PedidosVenta WHERE Id={oid} AND EmpresaId={owner} AND ClienteId={cid} AND Estado=2 AND CotizacionId IS NULL AND IdempotencyKey='{scoped}' AND CostoEnvio=37.25 AND MonedaCheckout='HNL' AND TarifaEnvioCheckout='{t1}';","original checkout order")
        require(sql(f"SELECT JSON_EXTRACT(EntregaCheckoutJson,'$.Fiscal') FROM PedidosVenta WHERE Id={oid} AND EmpresaId={owner};","historical fiscal")==persisted_fiscal,"Historical fiscal snapshot changed")
        check(f"SELECT COUNT(*) FROM PedidoVentaDetalles WHERE PedidoVentaId={oid} AND EmpresaId={owner} AND ProductoId={pid} AND ProductoVarianteId={vid} AND Cantidad=2 AND PrecioUnitario=90;","order line")
        check(f"SELECT COUNT(*) FROM Ventas WHERE Id={sale_id} AND EmpresaId={owner} AND ClienteId={cid};","sale client")
        check(f"SELECT COUNT(*) FROM Facturas WHERE Id={invoice_id} AND EmpresaId={owner} AND VentaId={sale_id} AND Referencia='PED-{oid}' AND Moneda='HNL' AND Descuento=20 AND Impuesto=45.18 AND CostoEnvio=37.25 AND Total=244.25;","fiscal invoice")
        check(f"SELECT COUNT(*) FROM FacturaDetalles WHERE FacturaId={invoice_id} AND ProductoId={pid} AND ProductoVarianteId={vid} AND Cantidad=2 AND PrecioUnitario=100;","invoice line")
        check(f"SELECT COUNT(*) FROM FacturaDetalles WHERE FacturaId={invoice_id};","single invoice line")
        require(money(read_only(f"SELECT SUM(TotalLinea) FROM FacturaDetalles WHERE FacturaId={invoice_id};","line total"))==money("207.00"),"Invoice line total plus shipping mismatch")
        check(f"SELECT COUNT(*) FROM VentaImpuestos WHERE VentaId={sale_id} AND ((ImpuestoId={tax_add} AND TasaSnapshot=15 AND MontoAplicado=27) OR (ImpuestoId={tax_inc} AND TasaSnapshot=10 AND MontoAplicado=18.18));","historical tax rates","2")
        check(f"SELECT COUNT(*) FROM ReservasInventario r JOIN ReservaInventarioDetalles d ON d.ReservaInventarioId=r.Id WHERE r.PedidoVentaId={oid} AND r.VentaId={sale_id} AND r.Estado=2 AND d.ProductoVarianteId={vid} AND d.AlmacenId={wid} AND d.CantidadReservada=2 AND d.CantidadConsumida=2;","consumed reservation")
        check(f"SELECT COUNT(*) FROM ReservasInventario WHERE PedidoVentaId={oid};","unique reservation")
        check(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={owner} AND ProductoVarianteId={vid} AND AlmacenId={wid} AND StockFisico=6 AND StockReservado=0;","physical final stock")
        check(f"SELECT COUNT(*) FROM Productos p JOIN ProductoVariantes v ON v.ProductoId=p.Id WHERE p.Id={pid} AND p.EmpresaId={owner} AND v.Id={vid} AND v.EmpresaId={owner} AND p.Cantidad=6 AND v.Cantidad=6;","aggregate stock")
        check(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={sale_id} AND ProductoId={pid} AND AlmacenId={wid} AND Tipo='Salida' AND Cantidad=2 AND ProductoVarianteId={vid} AND StockAnterior=8 AND StockNuevo=6;","exact physical exit")
        check(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={sale_id};","one physical exit")
        check(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={owner} AND Modulo='Ventas' AND Accion='Confirmar' AND Entidad='PedidoVenta' AND ReferenciaId={oid} AND Resultado='Exito' AND JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.FacturaId'))='{invoice_id}' AND JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.VentaId'))='{sale_id}';","conversion audit")
        check(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={owner} AND Modulo='Facturacion' AND Accion='Crear' AND Entidad='Factura' AND ReferenciaId={invoice_id} AND Resultado='Exito' AND JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.PedidoVentaId'))='{oid}';","invoice audit")
        for table in ("PedidosVenta","Ventas","Facturas"):
            check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={owner};","one commercial document "+table)
        for table in ("PedidosVenta","Ventas","Facturas","FacturaPagos"):
            check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={eb};","B unchanged "+table,"0")
        print(f"QA_INT_LINKED_PHYSICAL=PASS order={oid} sale={sale_id} invoice={invoice_id} total=244.25 existencias=6",flush=True)
    invoice_state(data(invoke(invoice_path,"INVOICE_READ",method="GET")),A,0)
    invoke(invoice_path,"FOREIGN_INVOICE_DENIED",expected=(403,404),method="GET",token=token_b,tenant=eb)
    linked()
    state(A,0,0,0,"INVOICED_UNPAID")
    print(f"QA_INT_DOCUMENTS=PASS company={owner} order={oid} sale={sale_id} invoice={invoice_id}",flush=True)
    # Browser writes exactly one real partial payment and loses only the response.
    time.sleep(65)
    browser_spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":owner,"invoice":invoice_id,"methodName":a,"methodCode":code,"reference":prefix+"-BROWSER","amount":100,"before":0,"balance":244.25}
    browser=subprocess.run(["node",".github/qa/qa-fn-05-checkout-erp-payment-ui.mjs"],input=json.dumps(browser_spec),text=True,capture_output=True,timeout=220,env=safe_env)
    if browser.returncode:
        stage=re.search(r"QA_INT_PAYMENT_FAILED_STAGE=([a-z_]+)",browser.stderr)
        raise RuntimeError("Browser payment failed at "+(stage.group(1) if stage else "unknown"))
    line=re.fullmatch(r"QA_INT_BROWSER_RECOVERY=PASS hash=([0-9a-f]{64}) payment=([1-9][0-9]*)",browser.stdout.strip())
    require(line is not None,"Missing browser payment evidence")
    bh,bpid=line.group(1),int(line.group(2))
    check(f"SELECT COUNT(*) FROM FacturaPagos WHERE Id={bpid} AND EmpresaId={owner} AND FacturaId={invoice_id} AND ClaveIdempotenciaHash='{bh}' AND Monto=100 AND Referencia='{prefix}-BROWSER' AND Anulado=0;","browser payment identity")
    print(browser.stdout.strip(),flush=True)
    state(A,100,1,1,"PARTIAL")
    linked()
    final=payload_for(A,144.25,144.25,tag=prefix+"-FINAL")
    paypath=invoice_path+"/pagos"
    invoke(paypath,"FOREIGN_PAYMENT_DENIED",final,(403,404),token=token_b,tenant=eb)
    invoke(paypath,"PAYMENT_SPOOF_DENIED",final,403,token=token_b,tenant=owner)
    state(A,100,1,1,"FOREIGN_DENIED")
    result=race(ta,A,final,dict(final),"FINAL_SAME_KEY",(proxy,backend))
    require([v[0] for v in result]==[200,200],"Concurrent final status mismatch")
    for v in result: invoice_state(v[1],A,244.25)
    final_id=payment_id(A,final["claveIdempotencia"])
    require(final_id!=bpid and all({p["id"] for p in v[1]["pagos"]}=={bpid,final_id} for v in result),"Payment identity mismatch")
    invoice_state(data(invoke(paypath,"FINAL_REPLAY",final)),A,244.25)
    recovered=data(invoke(paypath+"/recuperar","FINAL_RECOVER",{"claveIdempotencia":final["claveIdempotencia"]}))
    invoice_state(recovered,A,244.25)
    invoke(paypath,"FINAL_CONFLICT",dict(final,referencia=prefix+"-DIFFERENT"),409)
    invoke(paypath,"OVERPAYMENT_DENIED",payload_for(A,1,0),400)
    state(A,244.25,2,2,"PAID")
    linked()
    require(store()==(owner,True),"Storefront authority changed")
    print(f"QA_INT_AIVEN_CHAIN=PASS order={oid} sale={sale_id} invoice={invoice_id} paid=244.25 balance=0 payments=2 existencias=6",flush=True)
finally:
    if created:
        # Revoke exact new identities, deactivate exact new catalog records,
        # retain all commercial, financial and audit evidence. Never disable owner 1.
        sql(f"""START TRANSACTION;
UPDATE Usuarios SET Activo=0,Bloqueado=1 WHERE NombreUsuario IN {names};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id SET ue.Activa=0 WHERE u.NombreUsuario IN {names};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names};
UPDATE Roles SET Activo=0 WHERE Nombre IN {names};
UPDATE Descuentos SET Activo=0 WHERE EmpresaId=1 AND Nombre='{prefix}-DISC';
UPDATE Impuestos SET Activo=0 WHERE EmpresaId=1 AND Codigo IN ('{prefix}-ADD','{prefix}-INC');
UPDATE CostosEnvio SET Activo=0 WHERE EmpresaId=1 AND Nombre IN ('{t0}','{t1}');
UPDATE MetodosPago SET Activo=0 WHERE EmpresaId=1 AND Codigo='{prefix.upper()}' AND Nombre='{a}';
UPDATE Productos SET Activo=0 WHERE EmpresaId=1 AND Nombre='{pa}';
UPDATE ProductoVariantes v JOIN Productos p ON p.Id=v.ProductoId AND p.EmpresaId=v.EmpresaId SET v.Activo=0 WHERE v.EmpresaId=1 AND v.Sku='{pa}' AND p.Nombre='{pa}';
UPDATE Clientes SET Activo=0 WHERE EmpresaId=1 AND Nombre='{guest}' AND Correo='{email}' AND CreadoPorNombreUsuario='storefront-invitado';
UPDATE Almacenes w JOIN Sucursales s ON w.SucursalId=s.Id SET w.Activo=0 WHERE s.EmpresaId=1 AND s.Codigo='{branch}' AND s.Nombre='{branch}' AND w.Codigo='{warehouse}' AND w.Nombre='{warehouse}';
UPDATE Sucursales SET Activa=0 WHERE EmpresaId=1 AND Codigo='{branch}' AND Nombre='{branch}';
UPDATE Empresas SET Activa=0 WHERE Nombre='{pb}' AND Id<>1;
COMMIT;""","revoke exact temporary IAM and public fixtures; retain accounting")
        check(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM Empresas WHERE Nombre='{pb}' AND Activa=1)
+(SELECT COUNT(*) FROM Productos WHERE EmpresaId=1 AND Nombre='{pa}' AND Activo=1)
+(SELECT COUNT(*) FROM ProductoVariantes WHERE EmpresaId=1 AND Sku='{pa}' AND Activo=1)
+(SELECT COUNT(*) FROM Impuestos WHERE EmpresaId=1 AND Codigo IN ('{prefix}-ADD','{prefix}-INC') AND Activo=1)
+(SELECT COUNT(*) FROM Descuentos WHERE EmpresaId=1 AND Nombre='{prefix}-DISC' AND Activo=1)
+(SELECT COUNT(*) FROM CostosEnvio WHERE EmpresaId=1 AND Nombre IN ('{t0}','{t1}') AND Activo=1)
+(SELECT COUNT(*) FROM MetodosPago WHERE EmpresaId=1 AND Codigo='{prefix.upper()}' AND Nombre='{a}' AND Activo=1)
+(SELECT COUNT(*) FROM Clientes WHERE EmpresaId=1 AND Nombre='{guest}' AND Correo='{email}' AND Activo=1)
+(SELECT COUNT(*) FROM Almacenes w JOIN Sucursales s ON w.SucursalId=s.Id WHERE s.EmpresaId=1 AND s.Codigo='{branch}' AND w.Codigo='{warehouse}' AND w.Activo=1)
+(SELECT COUNT(*) FROM Sucursales WHERE EmpresaId=1 AND Codigo='{branch}' AND Activa=1);""","revocation readback","0")
        require(store()==(1,True),"Public owner changed during cleanup")
        print("QA_INT_FIXTURES_REVOKED_AUDIT_RETAINED=PASS",flush=True)
# Post-revocation independent readback must still retain the exact chain.
linked()
state(A,244.25,2,2,"RETAINED_PAID")
print("QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS",flush=True)
