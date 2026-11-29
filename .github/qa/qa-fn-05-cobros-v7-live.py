"""QA point 12: real authenticated internal payments, no external charges."""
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
prefix = "qa12" + secrets.token_hex(5)
a,b,operator=(prefix+x for x in ("A","B","O"))
fixture_names=(a,b,operator)
names="("+",".join("'"+x+"'" for x in fixture_names)+")"
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","fixture collision")=="0","Fixture collision")
def grant(code):
    require(re.fullmatch(r"[A-Z.]+",code) is not None,"Unexpected grant")
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","shipping grant")
    require(value.isdigit(),"Missing unique active shipping permission")
    return int(value)

grants=tuple(grant(x) for x in ("CATEGORIAS.CREAR","METODOSPAGO.CREAR","METODOSPAGO.VER","VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.APROBAR","FACTURACION.VER","FACTURACION.CREAR","FACTURACION.APLICAR","FACTURACION.ANULAR","MOVIMIENTOSINVENTARIO.CONFIRMAR"))
def new_password():
    return "Qa!7" + secrets.token_urlsafe(32)
passwords={n:new_password() for n in fixture_names}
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
    invoice_state="Pagada" if paid==300 else ("ParcialmentePagada" if paid else "Emitida")
    sale_state="Pagado" if paid==300 else ("Parcial" if paid else "Pendiente")
    ledger_state="Pagado" if paid==300 else "Pendiente"
    # Collect all independent physical checks before failing. No mutation.
    queries={
        "invoice":(f"SELECT COUNT(*) FROM Facturas WHERE Id={fid} AND EmpresaId={eid} AND VentaId={vid} AND Estado='{invoice_state}' AND Total=300 AND TotalPagado={paid} AND SaldoPendiente={300-paid};","1"),
        "sale":(f"SELECT COUNT(*) FROM Ventas WHERE Id={vid} AND EmpresaId={eid} AND Estado='Confirmada' AND EstadoPago='{sale_state}' AND Total=300;","1"),
        "one_ledger":(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid};","1"),
        "ledger_state":(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE EmpresaId={eid} AND VentaId={vid} AND ModuloOrigen='Venta' AND Estado='{ledger_state}' AND Monto=300 AND EsAutomatico=1;","1"),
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
    print(f"QA12_PHYSICAL_{stage}=PASS paid={paid} balance={300-paid} rows={count} active={active} audits={count}",flush=True)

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
    amount(payload,"total",300)
    amount(payload,"totalPagado",paid)
    amount(payload,"saldoPendiente",300-paid)
    require(payload.get("estado")==("Pagada" if paid==300 else "ParcialmentePagada" if paid else "Emitida"),"Incorrect invoice status")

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
    print(f"QA12_{label}_OVERLAP=PASS status={result[0][0]},{result[1][0]}",flush=True)
    return result

created=False
try:
    wait_ready(backend,"QA12_RENDER_READY")
    wait_ready(proxy,"QA12_PROXY_READY")
    call("/facturas","QA12_ANONYMOUS_RENDER_DENIED",401,base=backend)
    call("/facturas","QA12_ANONYMOUS_PROXY_DENIED",401)
    physical_preflight()
    statements=["START TRANSACTION;"]
    for suffix,n in (("a",a),("b",b)):
        statements.extend([f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{n}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",f"SET @e{suffix}=LAST_INSERT_ID();"])
    for suffix,n,company,admin in (("a",a,"a",1),("b",b,"b",1),("o",operator,"b",0)):
        statements.extend([f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{n}','{n.upper()}','Fixture QA punto 12',0,{admin},1,@e{company},1,0,UTC_TIMESTAMP(6));",f"SET @r{suffix}=LAST_INSERT_ID();",f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{n}','{n}','{hashes[n]}',@r{suffix},1,0,0,UTC_TIMESTAMP(6));",f"SET @u{suffix}=LAST_INSERT_ID();",f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{company},@r{suffix},1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"])
        if admin:
            statements.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{suffix},{p});" for p in grants)
    statements.extend(["COMMIT;","SELECT @ea,@eb;"])
    created=True
    ids=sql("\n".join(statements),"create isolated QA12 fixtures").split("\t")
    require(len(ids)==2 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture identities")
    ea,eb=map(int,ids)
    require(ea!=eb,"Tenant collision")
    for eid,name in ((ea,a),(eb,b)):
        check(f"SELECT COUNT(*) FROM Empresas WHERE Id={eid} AND Nombre='{name}' AND Activa=1;","fixture owner")
        for table in ("Categorias","Productos","Clientes","Ventas","Facturas","FacturaPagos"):
            check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={eid};","isolated empty "+table,"0")
    ta=login(a,passwords[a],"QA12_LOGIN_A")
    tb=login(b,passwords[b],"QA12_LOGIN_B")
    to=login(operator,passwords[operator],"QA12_LOGIN_OPERATOR")
    print(f"QA12_FIXTURE_IDENTITIES=PASS run={os.environ['GITHUB_RUN_ID']} prefix={prefix} empresaA={ea} empresaB={eb}",flush=True)

    def seed(token,eid,name,side):
        def invoke(path,label,body=None,expected=200,method="POST"):
            return call(path,"QA12_"+label+"_"+side,expected,token=token,tenant=eid,body=body,method=method)
        category=ident(data(invoke("/categorias","CATEGORY",{"nombre":name,"activa":True},201)))
        code=name.upper()
        method=ident(data(invoke("/metodos-pago","METHOD",{"nombre":name,"codigo":code,"tipo":"Efectivo","activo":True},201)))
        check(f"SELECT COUNT(*) FROM Categorias WHERE Id={category} AND EmpresaId={eid};","category owner")
        check(f"SELECT COUNT(*) FROM MetodosPago WHERE Id={method} AND EmpresaId={eid};","method owner")
        values=sql(f"""START TRANSACTION;
UPDATE Empresas SET Rtn='{name.upper()}',Direccion='Direccion sintetica {name}' WHERE Id={eid} AND Nombre='{name}';
INSERT INTO ConfigEmpresas (EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion) VALUES ({eid},'HNL','America/Tegucigalpa','{{}}','{{}}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
INSERT INTO TipoClientes (EmpresaId,Codigo,Nombre,NombreNormalizado,ColorHex,EsSistema,Activo,Eliminado,Orden,EsPredeterminado,FechaCreacion,FechaActualizacion) VALUES ({eid},'{name}','{name}','{name.upper()}','#FFFFFF',0,1,0,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tipo=LAST_INSERT_ID();
INSERT INTO Clientes (EmpresaId,TipoClienteId,Nombre,Activo,FechaCreacion,FechaActualizacion) VALUES ({eid},@tipo,'{name}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @c=LAST_INSERT_ID();
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion) VALUES ({eid},'{name}','{name}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES (@s,'{name}','{name}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @w=LAST_INSERT_ID();
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion) VALUES ({eid},{category},'{name}','','',1,8,30,100,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES ({eid},@p,'{name}',8,1,30,100,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion) VALUES ({eid},@v,@w,8,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;
SELECT @c,@p,@v,@w;""","seed isolated customer and stock").split("\t")
        require(len(values)==4 and all(x.isdigit() and int(x)>0 for x in values),"Fixture identity mismatch")
        client,product,variant,warehouse=map(int,values)
        sale={"clienteId":client,"clienteNombre":name,"metodoPago":code,"estadoPago":"Pendiente","envioExonerado":True,"motivoExoneracionEnvio":"Fixture QA punto 12","detalles":[{"productoId":product,"productoVarianteId":variant,"cantidad":3,"precioUnitario":100}]}
        amount(data(invoke("/ventas/calcular","SALE_PREVIEW",sale)),"total",300)
        vid=ident(data(invoke("/ventas","SALE_DRAFT",sale,201)))
        check(f"SELECT COUNT(*) FROM Ventas WHERE Id={vid} AND EmpresaId={eid};","sale owner")
        sold=data(invoke(f"/ventas/{vid}/confirmar","SALE_CONFIRM"))
        fid=sold.get("facturaId")
        require(type(fid) is int and fid>0,"Invoice missing")
        doc=(eid,vid,fid,method,code)
        invoice_state(data(invoke(f"/facturas/{fid}","INVOICE",method="GET")),doc,0)
        state(doc,0,0,0,"NEW_"+side)
        print(f"QA12_SYNTHETIC_DOCUMENT_{side}=PASS company={eid} sale={vid} invoice={fid} method={method}",flush=True)
        return doc

    A=seed(ta,ea,a,"A")
    B=seed(tb,eb,b,"B")
    require(A[2]!=B[2],"Invoice identity collision")
    pa=f"/facturas/{A[2]}/pagos"
    pb=f"/facturas/{B[2]}/pagos"
    first=payload_for(A,100,300,tag=prefix+"-FIRST")
    same=race(ta,A,first,dict(first),"SAME_PARTIAL",(proxy,backend))
    require([v[0] for v in same]==[200,200],"Same key concurrent status mismatch")
    for v in same: invoice_state(v[1],A,100)
    p1=payment_id(A,first["claveIdempotencia"])
    require(all([p["id"] for p in v[1]["pagos"]]==[p1] for v in same),"Replay returned another payment identity")
    state(A,100,1,1,"SAME_PARTIAL")
    replay=data(call(pa,"QA12_SEQUENTIAL_REPLAY",token=ta,tenant=ea,body=first,method="POST"))
    invoice_state(replay,A,100)
    require([p["id"] for p in replay["pagos"]]==[p1],"Sequential replay identity mismatch")
    for field,value in (("monto",101),("referencia",prefix+"-DIFFERENT"),("observaciones","Diferente")):
        call(pa,"QA12_CONFLICT_"+field.upper(),409,token=ta,tenant=ea,body=dict(first,**{field:value}),method="POST")
    recover=data(call(pa+"/recuperar","QA12_RECOVERY_EXISTING",token=ta,tenant=ea,body={"claveIdempotencia":first["claveIdempotencia"]},method="POST"))
    invoice_state(recover,A,100)
    require([p["id"] for p in recover["pagos"]]==[p1],"Recovery identity mismatch")
    call(pa+"/recuperar","QA12_RECOVERY_UNKNOWN",404,token=ta,tenant=ea,body={"claveIdempotencia":str(uuid.uuid4())},method="POST")
    missing=dict(first)
    missing.pop("claveIdempotencia")
    call(pa,"QA12_MISSING_KEY_DENIED",400,token=ta,tenant=ea,body=missing,method="POST")
    call(pa,"QA12_INVALID_KEY_DENIED",400,token=ta,tenant=ea,body=dict(first,claveIdempotencia="invalid"),method="POST")
    call(pa,"QA12_FOREIGN_PAYMENT_DENIED",(403,404),token=tb,tenant=eb,body=first,method="POST")
    call(pa+"/recuperar","QA12_FOREIGN_RECOVERY_DENIED",(403,404),token=tb,tenant=eb,body={"claveIdempotencia":first["claveIdempotencia"]},method="POST")
    call(pa,"QA12_TENANT_SPOOF_DENIED",403,token=tb,tenant=ea,body=first,method="POST")
    call(pb,"QA12_OPERATOR_DENIED",403,token=to,tenant=eb,body=payload_for(B,100,300),method="POST")
    state(A,100,1,1,"DENIED_AND_REPLAY")
    state(B,0,0,0,"FOREIGN_UNCHANGED")

    # Browser performs one real internal payment, but its response is intentionally
    # lost after the proxy confirms it. Reload recovers the original operation.
    browser_spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":ea,"invoice":A[2],"methodName":a,"methodCode":A[4],"reference":prefix+"-BROWSER","amount":50,"before":100,"balance":200}
    browser=subprocess.run(["node",".github/qa/qa-fn-05-cobros-v7-ui.mjs"],input=json.dumps(browser_spec),text=True,capture_output=True,timeout=220)
    if browser.returncode:
        stage=re.search(r"QA12_BROWSER_FAILED_STAGE=([a-z_]+)",browser.stderr)
        raise RuntimeError("Browser payment failed at "+(stage.group(1) if stage else "unknown"))
    line=re.fullmatch(r"QA12_BROWSER_RECOVERY=PASS hash=([0-9a-f]{64}) payment=([1-9][0-9]*)",browser.stdout.strip())
    require(line is not None,"Missing browser recovery evidence")
    bh,bpid=line.group(1),int(line.group(2))
    check(f"SELECT COUNT(*) FROM FacturaPagos WHERE Id={bpid} AND EmpresaId={ea} AND FacturaId={A[2]} AND ClaveIdempotenciaHash='{bh}' AND Monto=50 AND Referencia='{prefix}-BROWSER' AND Anulado=0;","browser physical payment")
    print(browser.stdout.strip(),flush=True)
    state(A,150,2,2,"BROWSER_RECOVERED")

    another=payload_for(A,50,150,tag=prefix+"-DISTINCT")
    distinct=data(call(pa,"QA12_DISTINCT_EQUAL_AMOUNT",token=ta,tenant=ea,body=another,method="POST"))
    invoice_state(distinct,A,200)
    require(payment_id(A,another["claveIdempotencia"])!=bpid,"Distinct legitimate payment collapsed")
    state(A,200,3,3,"DISTINCT_LEGITIMATE")
    r1=payload_for(A,80,100,tag=prefix+"-RACE1")
    r2=payload_for(A,80,100,tag=prefix+"-RACE2")
    stale=race(ta,A,r1,r2,"DIFFERENT_STALE",(proxy,backend))
    require(sorted(v[0] for v in stale)==[200,409],"Stale balance race was not serialized")
    invoice_state(next(v[1] for v in stale if v[0]==200),A,280)
    state(A,280,4,4,"STALE_RACE")
    winner,loser=(r1,r2) if stale[0][0]==200 else (r2,r1)
    payment_id(A,winner["claveIdempotencia"])
    check(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={A[2]} AND ClaveIdempotenciaHash='{key_hash(loser['claveIdempotencia'])}';","losing key not persisted","0")
    final=payload_for(A,20,20,tag=prefix+"-FINAL")
    full=race(ta,A,final,dict(final),"SAME_FINAL",(proxy,backend))
    require([v[0] for v in full]==[200,200],"Final replay status mismatch")
    for v in full: invoice_state(v[1],A,300)
    require({p["id"] for p in full[0][1]["pagos"]}=={p["id"] for p in full[1][1]["pagos"]},"Final replay changed identities")
    payment_id(A,final["claveIdempotencia"])
    state(A,300,5,5,"FULL")
    invoice_state(data(call(pa,"QA12_REPLAY_FULLY_PAID",token=ta,tenant=ea,body=first,method="POST")),A,300)
    call(pa,"QA12_NEW_OVERPAYMENT_DENIED",400,token=ta,tenant=ea,body=payload_for(A,1,0),method="POST")
    state(A,300,5,5,"PAID_DENIAL")

    annulled=data(call(pa+f"/{p1}/anular","QA12_ANNUL",token=ta,tenant=ea,body={"motivo":"Reversion sintetica punto 12"},method="POST"))
    invoice_state(annulled,A,200)
    restored=data(call(pa,"QA12_ANNULLED_REPLAY",token=ta,tenant=ea,body=first,method="POST"))
    invoice_state(restored,A,200)
    require([p["id"] for p in restored["pagos"] if p["anulado"]]==[p1],"Annulled key applied again")
    check(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={ea} AND Modulo='Facturacion' AND Accion='Anular' AND Entidad='FacturaPago' AND ReferenciaId={p1} AND Resultado='Exito';","annulment audit")
    state(A,200,5,4,"ANNULLED_REPLAY")

    # Idempotency identity is scoped to the invoice, not globally to the UUID.
    bpay=payload_for(B,100,300,key=first["claveIdempotencia"],tag=prefix+"-B")
    invoice_state(data(call(pb,"QA12_SAME_UUID_OTHER_TENANT",token=tb,tenant=eb,body=bpay,method="POST")),B,100)
    require(payment_id(B,bpay["claveIdempotencia"])!=p1,"Cross tenant payment identity collision")
    state(B,100,1,1,"TENANT_B")
    state(A,200,5,4,"FINAL_A")
    print(f"QA12_AIVEN_PAYMENTS=PASS invoiceA={A[2]} invoiceB={B[2]} rowsA=5 activeA=4 totalA=200 rowsB=1 activeB=1 totalB=100",flush=True)
finally:
    if created:
        sql(f"""START TRANSACTION;
UPDATE Usuarios SET Activo=0 WHERE NombreUsuario IN {names};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id SET ue.Activa=0 WHERE u.NombreUsuario IN {names};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {names} AND e.Nombre IN {names};
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre IN {names};
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke exact synthetic QA12 IAM and retain evidence")
        check(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON ue.UsuarioId=u.Id WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1);""","revocation readback","0")
        print("QA12_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS",flush=True)
print("QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS",flush=True)
