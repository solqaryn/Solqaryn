"""QA FN05 integral: resume exact retained draft, no new checkout or external charges."""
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
import sys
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
require(sys.argv[1:] in ([],["--preflight-only"]),"Unexpected argument")
preflight_only=sys.argv[1:]==["--preflight-only"]
env = {k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN","GITHUB_TOKEN")}
env["MYSQL_PWD"]=os.environ["DB_PASSWORD"]
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","--connect-timeout=12","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage, prepare_only=False):
    if prepare_only:
        # MySQL rejects preparation of DML in a read-only session.
        # This connection accepts only a fixed, non-executing compiler protocol.
        pattern=(r"(?:SELECT 'QA_INT_SQL_LINE=[0-9]+';\n"
                 r"SET @qa_int_stmt=CONVERT\(0x[0-9a-f]+ USING utf8mb4\);\n"
                 r"PREPARE qa_int_plan FROM @qa_int_stmt;\n"
                 r"DEALLOCATE PREPARE qa_int_plan;(?:\n|$))+")
        require(re.fullmatch(pattern,statement) is not None,"Unsafe SQL prepare batch")
        statement="SET SESSION TRANSACTION READ WRITE;\n"+statement
    elif preflight_only:
        statement="SET SESSION TRANSACTION READ ONLY;\n"+statement
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    if result.returncode != 0:
        # Do not print raw SQL, error text or connection details.
        diagnostic = re.search(r"ERROR ([0-9]{4})(?: \(([A-Z0-9]{5})\))?", result.stderr)
        code = diagnostic.group(1) if diagnostic else "unknown"
        state = diagnostic.group(2) if diagnostic and diagnostic.group(2) else "unknown"
        column=re.search(r"Unknown column '([A-Za-z0-9_.]+)'",result.stderr)
        line_markers=re.findall(r"^QA_INT_SQL_LINE=([0-9]+)$",result.stdout,re.M)
        extra=("; column="+column.group(1) if column else "")+("; source_line="+line_markers[-1] if line_markers else "")
        raise RuntimeError(f"SQL stage failed: {stage}; MySQL code={code}; SQLSTATE={state}"+extra)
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
prefix="qaint3e9b2922ea"
actor_prefix="qaint"+secrets.token_hex(5)
a,b=actor_prefix+"A",actor_prefix+"B"
old_a,old_b=prefix+"A",prefix+"B"
old_names=f"('{old_a}','{old_b}')"
method_name=old_a
names=f"('{a}','{b}')"
def grant(code):
    require(re.fullmatch(r"[A-Z.]+",code) is not None,"Unexpected grant")
    value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","shipping grant")
    require(value.isdigit(),"Missing unique active shipping permission")
    return int(value)

grants=tuple(grant(x) for x in ("METODOSPAGO.VER","VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.APROBAR","FACTURACION.VER","FACTURACION.CREAR","FACTURACION.APLICAR","MOVIMIENTOSINVENTARIO.CONFIRMAR"))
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





def persisted_identity(obj):
    require(isinstance(obj,dict) and type(obj.get("id")) is int and obj["id"]>0,"Missing persisted identity")
    return obj["id"]
def amount(obj,key,value):
    require(key in obj and Decimal(str(obj[key]))==Decimal(str(value)),"Incorrect "+key)
def check(query,stage,want="1"):
    require(sql(query,stage)==want,stage+" mismatch")

def read_only(statement, stage):
    return sql("START TRANSACTION READ ONLY;\n"+statement+"\nCOMMIT;",stage)

def prepare_sql_contract():
    # Parse SQL literals from the actual script without executing its code.
    # PREPARE resolves names and statement syntax against Aiven; no EXECUTE.
    import ast
    tree=ast.parse(pathlib.Path(__file__).read_text(encoding="utf-8"))
    nodes=[]
    def walk(node):
        if isinstance(node,ast.FunctionDef) and node.name=="prepare_sql_contract":
            return
        if isinstance(node,ast.JoinedStr):
            nodes.append(node)
            return
        if isinstance(node,ast.Constant) and isinstance(node.value,str):
            nodes.append(node)
            return
        for child in ast.iter_child_nodes(node):
            walk(child)
    walk(tree)
    def render(node):
        if isinstance(node,ast.Constant):
            return node.value
        parts=[]
        for part in node.values:
            if isinstance(part,ast.Constant):
                parts.append(part.value)
            else:
                value=part.value
                name=value.id if isinstance(value,ast.Name) else ""
                parts.append({"table":"__QA_TABLE__","col":"__QA_COL__","column":"__QA_COLUMN__",
                              "names":"('QA_A','QA_B')","old_names":"('QA_OLD_A','QA_OLD_B')"}.get(name,"1"))
        return "".join(parts)
    def expand(statement):
        if "FROM __QA_TABLE__" not in statement:
            return [statement.replace("__QA_TABLE__","Facturas")]
        if "__QA_COL__" in statement:
            return [statement.replace("__QA_TABLE__",t).replace("__QA_COL__",c) for t,c in
                    (("Usuarios","NombreUsuario"),("Roles","Nombre"))]
        if "__QA_COLUMN__" in statement:
            # The actual FK table/column pairs are checked by the read-only
            # discovery loop before mutation; compile a representative pair too.
            return [statement.replace("__QA_TABLE__","PedidosVenta").replace("__QA_COLUMN__","Id")]
        tables=("Descuentos","Impuestos") if "Eliminado=0" in statement else ("PedidosVenta","Ventas","Facturas","FacturaPagos")
        return [statement.replace("__QA_TABLE__",t) for t in tables]
    statements=[]
    seen=set()
    for node in sorted(nodes,key=lambda n:n.lineno):
        raw=render(node).strip()
        if not re.match(r"^(?:SELECT\s|UPDATE\s|INSERT INTO\s|DELETE\s|START TRANSACTION(?:\s|;))",raw,re.I):
            continue
        for item in raw.split(";"):
            item=item.strip()
            if not item or re.fullmatch(r"(?:START TRANSACTION(?: READ ONLY)?|COMMIT)",item,re.I):
                continue
            require(re.match(r"^(?:SELECT|UPDATE|INSERT INTO|DELETE)\s",item,re.I) is not None,
                    "Unexpected SQL template at line "+str(node.lineno))
            for statement in expand(item):
                if statement not in seen:
                    statements.append((node.lineno,statement))
                    seen.add(statement)
    require(len(statements)>=65,"Incomplete SQL template coverage")
    for offset in range(0,len(statements),12):
        batch=[]
        for line,statement in statements[offset:offset+12]:
            hex_sql=statement.encode("utf-8").hex()
            batch.extend([f"SELECT 'QA_INT_SQL_LINE={line}';",
                          f"SET @qa_int_stmt=CONVERT(0x{hex_sql} USING utf8mb4);",
                          "PREPARE qa_int_plan FROM @qa_int_stmt;",
                          "DEALLOCATE PREPARE qa_int_plan;"])
        sql("\n".join(batch),"compile SQL templates "+str(offset+1)+"-"+str(min(offset+12,len(statements))),prepare_only=True)
    print(f"QA_INT_SQL_PREPARE_ALL=PASS statements={len(statements)} writes=0",flush=True)

def physical_preflight():
    required={
        "Clientes":{"Id","Activo","EmpresaId","Nombre","Correo","CreadoPorNombreUsuario"},
        "PedidosVenta":{"Id","EmpresaId","ClienteId","Estado","CotizacionId","CostoEnvio","MonedaCheckout","TarifaEnvioCheckout","IdempotencyKey","IdempotencyFingerprint","EntregaCheckoutJson","CreadoPorNombreUsuario","ClienteNombreSnapshot"},
        "PedidoVentaDetalles":{"Id","EmpresaId","PedidoVentaId","ProductoId","ProductoVarianteId","Cantidad","PrecioUnitario","ProductoSkuSnapshot"},
        "Ventas":{"Id","EmpresaId","ClienteId","Total","Estado","EstadoPago"},
        "Facturas":{"Id","EmpresaId","VentaId","Referencia","Moneda","Descuento","Impuesto","CostoEnvio","Total","TotalPagado","SaldoPendiente","Estado"},
        "FacturaDetalles":{"FacturaId","ProductoId","ProductoVarianteId","Cantidad","PrecioUnitario","TotalLinea"},
        "VentaImpuestos":{"VentaId","ImpuestoId","TasaSnapshot","MontoAplicado"},
        "FacturaPagos":{"Id","EmpresaId","FacturaId","MetodoPagoId","BancoId","ClaveIdempotenciaHash","HuellaSolicitud","Monto","MontoRecibido","Cambio","Referencia","Anulado"},
        "ReservasInventario":{"Id","PedidoVentaId","VentaId","Estado"},
        "ReservaInventarioDetalles":{"ReservaInventarioId","ProductoVarianteId","AlmacenId","CantidadReservada","CantidadConsumida"},
        "Productos":{"Id","EmpresaId","Nombre","Activo","Eliminado","Cantidad","Precio","Costo"},
        "ProductoVariantes":{"Id","EmpresaId","ProductoId","Sku","Activo","Eliminado","EsTecnica","Cantidad","Precio","Costo"},
        "ExistenciasVariante":{"EmpresaId","ProductoVarianteId","AlmacenId","StockFisico","StockReservado","StockTransito"},
        "Sucursales":{"Id","EmpresaId","Codigo","Nombre","Activa","Eliminado"},
        "Almacenes":{"Id","SucursalId","Codigo","Nombre","Activo","Eliminado"},
        "MetodosPago":{"Id","EmpresaId","Codigo","Nombre","Activo","Eliminado"},
        "Descuentos":{"Id","EmpresaId","Nombre","Activo","Eliminado","Valor","UsosRealizados"},
        "DescuentoProductos":{"EmpresaId","DescuentoId","ProductoId"},
        "Impuestos":{"Id","EmpresaId","Codigo","Activo","Eliminado","Tasa","IncluidoEnPrecio"},
        "ImpuestoProductos":{"EmpresaId","ImpuestoId","ProductoId"},
        "ImpuestoOperaciones":{"EmpresaId","ImpuestoId","Operacion"},
        "CostosEnvio":{"EmpresaId","Nombre","Activo","Eliminado","Monto"},
        "RegistrosAuditoria":{"EmpresaId","Modulo","Accion","Entidad","ReferenciaId","Resultado","ValoresNuevos"},
        "MovimientosInventario":{"VentaId","ProductoId","AlmacenId","Tipo","Cantidad","ProductoVarianteId","StockAnterior","StockNuevo"},
        "MovimientosFinancieros":{"Id","EmpresaId","VentaId","ModuloOrigen","Estado","Monto","EsAutomatico","Tipo","Categoria"},
        "Empresas":{"Id","Nombre","Activa"},
        "EmpresaConfiguraciones":{"Activa","NombreComercial","NombreVisibleSistema","Moneda"},
        "ConfigEmpresas":{"EmpresaId","Moneda"},
        "Usuarios":{"Id","NombreUsuario","NombreCompleto","PasswordHash","RolId","Activo","Bloqueado","Eliminado","FechaCreacion"},
        "UsuarioEmpresas":{"UsuarioId","EmpresaId","RolId","Activa","FechaCreacion","FechaActualizacion"},
        "Roles":{"Id","Nombre","NombreNormalizado","Descripcion","EsSistema","EsAdministrador","Ambito","EmpresaId","Activo","Eliminado","FechaCreacion"},
        "RolPermisos":{"RolId","PermisoId"},
        "Permisos":{"Id","Codigo","Ambito","Activo","Eliminado"}
    }
    missing=[]
    catalog=read_only("SELECT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE();","physical column contract")
    physical={}
    for row in catalog.splitlines():
        table,column=row.split("\t")
        physical.setdefault(table,set()).add(column)
    for table,columns in required.items():
        missing.extend(table+"."+c for c in sorted(columns-physical.get(table,set())))
    require(not missing,"Physical contract mismatch: "+",".join(missing))
    require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="116","Unexpected migration history")
    require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128211500_QaFacturaPagoIdempotenciaV7';","V7 applied")=="1","V7 absent")
    require(read_only("SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia' ORDER BY SEQ_IN_INDEX;","unique index")=="1:FacturaId:0\n2:ClaveIdempotenciaHash:0","V7 index mismatch")
    print(f"QA_INT_PHYSICAL_SCHEMA=PASS tables={len(required)} columns={sum(map(len,required.values()))}",flush=True)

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

require(os.environ.get("AUTHORIZED_QA_OWNER")=="1" and os.environ.get("RESUME_QA_ORDER")=="6","Explicit QA resume authority required")
wait_ready(backend,"QA_INT_RENDER_READY")
wait_ready(proxy,"QA_INT_PROXY_READY")
physical_preflight()
prepare_sql_contract()
owner,matched=store()
require(owner==1 and matched,"Public owner must remain QA company 1")
require(read_only("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261128183000_QaCheckoutPedidoV6';","V6")=="1","V6 absent")
require(read_only("SELECT COUNT(*) FROM ConfigEmpresas e JOIN EmpresaConfiguraciones c ON c.Activa=1 AND c.Moneda=e.Moneda WHERE e.EmpresaId=1 AND c.Moneda='HNL';","currency identity")=="1","Public fiscal currency mismatch")
currency="HNL"
oid=6
pa=prefix+"-A"; pb=prefix+"-B"; branch=prefix+"-S"; warehouse=prefix+"-W"
t0=prefix+"-ZERO"; t1=prefix+"-PAID"; tb_tariff=prefix+"-FOREIGN"
d=prefix+"-D"; c0=prefix+"-C0"; c1=prefix+"-C1"; z=prefix+"-Z"; mode=prefix+"-M"
guest=prefix+"-INV"; email=prefix+"@example.invalid"
code=prefix.upper()
money=lambda x: Decimal(str(x))
# All identifiers come from the original run's exact namespace and retained order.
# A changed baseline is a hard stop before any write, not a new checkout.
def ro_check(query,stage,want="1"):
    require(read_only(query,stage)==want,stage+" mismatch")
def one_id(query,stage):
    value=read_only(query,stage)
    require(value.isdigit() and int(value)>0,stage+": expected unique positive ID")
    return int(value)
ro_check("SELECT COUNT(*) FROM PedidosVenta WHERE EmpresaId=1;","single original order")
for table in ("Ventas","Facturas","FacturaPagos"):
    ro_check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId=1;","no downstream documents "+table,"0")
for table in ("Descuentos","Impuestos"):
    ro_check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId=1 AND Activo=1 AND Eliminado=0;","unchanged fiscal baseline "+table,"0")
for table,col in (("Usuarios","NombreUsuario"),("Roles","Nombre")):
    ro_check(f"SELECT COUNT(*) FROM {table} WHERE {col} IN {names};","fresh IAM collision "+table,"0")
ro_check(f"SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {old_names} AND Activo=0 AND Bloqueado=1;","old users revoked","2")
ro_check(f"SELECT COUNT(*) FROM Roles WHERE Nombre IN {old_names} AND Activo=0;","old roles revoked","2")
ro_check(f"SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {old_names} AND ue.Activa=1;","old memberships revoked","0")
ro_check(f"SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre IN {old_names};","old grants revoked","0")
eb=one_id(f"SELECT Id FROM Empresas WHERE Nombre='{pb}' AND Activa=0 AND Id<>1;","retained B company")
for table in ("PedidosVenta","Ventas","Facturas","FacturaPagos"):
    ro_check(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={eb};","B baseline "+table,"0")
row=read_only(f"""SELECT p.ClienteId,p.IdempotencyKey,p.Estado,p.CostoEnvio,p.MonedaCheckout,p.TarifaEnvioCheckout
FROM PedidosVenta p JOIN Clientes c ON c.Id=p.ClienteId AND c.EmpresaId=p.EmpresaId
WHERE p.Id={oid} AND p.EmpresaId=1 AND p.CotizacionId IS NULL
AND CHAR_LENGTH(p.IdempotencyFingerprint)=64 AND JSON_VALID(p.EntregaCheckoutJson)=1
AND p.CreadoPorNombreUsuario='storefront-invitado' AND p.ClienteNombreSnapshot='{guest}'
AND c.Nombre='{guest}' AND c.Correo='{email}' AND c.Activo=0;""","retained draft identity").split("\t")
require(len(row)==6 and row[0].isdigit() and re.fullmatch(r"checkout-[0-9a-f]{64}",row[1]) and row[2]=="1" and money(row[3])==money("37.25") and row[4]=="HNL" and row[5]==t1,"Original draft no longer matches")
cid=int(row[0]); scoped=row[1]
pid=one_id(f"SELECT Id FROM Productos WHERE EmpresaId=1 AND Nombre='{pa}' AND Activo=0 AND Eliminado=0 AND Cantidad=8 AND Precio=100 AND Costo=30;","retained product")
vid=one_id(f"SELECT Id FROM ProductoVariantes WHERE EmpresaId=1 AND ProductoId={pid} AND Sku='{pa}' AND Activo=0 AND Eliminado=0 AND EsTecnica=1 AND Cantidad=8 AND Precio=100 AND Costo=30;","retained variant")
wid=one_id(f"""SELECT w.Id FROM Almacenes w JOIN Sucursales s ON s.Id=w.SucursalId WHERE s.EmpresaId=1 AND s.Codigo='{branch}' AND s.Nombre='{branch}' AND s.Activa=0 AND s.Eliminado=0 AND w.Codigo='{warehouse}' AND w.Nombre='{warehouse}' AND w.Activo=0 AND w.Eliminado=0;""","retained warehouse")
discount_id=one_id(f"SELECT Id FROM Descuentos WHERE EmpresaId=1 AND Nombre='{prefix}-DISC' AND Activo=0 AND Eliminado=0 AND Valor=10 AND UsosRealizados=0;","retained discount")
tax_add=one_id(f"SELECT Id FROM Impuestos WHERE EmpresaId=1 AND Codigo='{prefix}-ADD' AND Activo=0 AND Eliminado=0 AND Tasa=15 AND IncluidoEnPrecio=0;","retained additional tax")
tax_inc=one_id(f"SELECT Id FROM Impuestos WHERE EmpresaId=1 AND Codigo='{prefix}-INC' AND Activo=0 AND Eliminado=0 AND Tasa=10 AND IncluidoEnPrecio=1;","retained included tax")
method_id=one_id(f"SELECT Id FROM MetodosPago WHERE EmpresaId=1 AND Codigo='{code}' AND Nombre='{method_name}' AND Activo=0 AND Eliminado=0;","retained payment method")
ro_check(f"SELECT COUNT(*) FROM CostosEnvio WHERE EmpresaId=1 AND Nombre='{t0}' AND Activo=0 AND Eliminado=0 AND Monto=0;","retained zero tariff")
ro_check(f"SELECT COUNT(*) FROM CostosEnvio WHERE EmpresaId=1 AND Nombre='{t1}' AND Activo=0 AND Eliminado=0 AND Monto=37.25;","retained paid tariff")
ro_check(f"SELECT COUNT(*) FROM DescuentoProductos WHERE EmpresaId=1 AND DescuentoId={discount_id} AND ProductoId={pid};","discount scope")
ro_check(f"SELECT COUNT(*) FROM ImpuestoProductos WHERE EmpresaId=1 AND ImpuestoId IN ({tax_add},{tax_inc}) AND ProductoId={pid};","tax scope","2")
ro_check(f"SELECT COUNT(*) FROM ImpuestoOperaciones WHERE EmpresaId=1 AND ImpuestoId IN ({tax_add},{tax_inc}) AND Operacion=1;","tax operation","2")
ro_check(f"SELECT COUNT(*) FROM PedidoVentaDetalles WHERE PedidoVentaId={oid};","single original detail")
ro_check(f"SELECT COUNT(*) FROM PedidoVentaDetalles WHERE PedidoVentaId={oid} AND EmpresaId=1 AND ProductoId={pid} AND ProductoVarianteId={vid} AND Cantidad=2 AND PrecioUnitario=90 AND ProductoSkuSnapshot='{pa}';","original checkout detail")
ro_check(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId=1 AND ProductoVarianteId={vid} AND AlmacenId={wid} AND StockFisico=8 AND StockReservado=0 AND StockTransito=0;","unchanged physical stock")
ro_check(f"SELECT COUNT(*) FROM Clientes WHERE Nombre='{guest}' OR Correo='{email}';","unique guest")
ro_check(f"SELECT COUNT(*) FROM PedidosVenta WHERE IdempotencyKey='{scoped}';","unique original key")
# Check every FK to the two retained records, not just the absence of invoices.
for parent,parent_id,allowed in (("PedidosVenta",oid,{"PedidoVentaDetalles"}),("Clientes",cid,{"PedidosVenta"})):
    refs=read_only(f"""SELECT DISTINCT TABLE_NAME,COLUMN_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='{parent}' AND REFERENCED_COLUMN_NAME='Id';""","downstream reference catalog").splitlines()
    require(bool(refs),"Missing FK metadata")
    for refrow in refs:
        table,column=refrow.split("\t")
        require(re.fullmatch(r"[A-Za-z0-9_]+",table) and re.fullmatch(r"[A-Za-z0-9_]+",column),"Invalid catalog identifier")
        if table not in allowed:
            ro_check(f"SELECT COUNT(*) FROM {table} WHERE {column}={parent_id};","no downstream effect "+table,"0")
persisted_fiscal=read_only(f"SELECT JSON_EXTRACT(EntregaCheckoutJson,'$.Fiscal') FROM PedidosVenta WHERE Id={oid} AND EmpresaId=1 AND IdempotencyKey='{scoped}';","retained fiscal")
stored=json.loads(persisted_fiscal)
require(stored["Version"]==1 and money(stored["ImporteProductos"])==200 and money(stored["TotalDescuento"])==20 and money(stored["ImpuestoIncluido"])==money("18.18") and money(stored["ImpuestoAdicional"])==27,"Retained fiscal mismatch")
print(f"QA_INT_RESUME_READONLY=PASS original_run=46259230051 owner=1 order={oid} prefix={prefix} sales=0 invoices=0 payments=0",flush=True)
def verify_fiscal(f,extra=27,rate=15):
    require(isinstance(f,dict) and f["version"]==1 and money(f["importeProductos"])==200 and money(f["subtotal"])==180 and money(f["totalDescuento"])==20 and money(f["impuestoIncluido"])==Decimal("18.18") and money(f["impuestoAdicional"])==extra,"Fiscal breakdown mismatch")
    tax={x["impuestoId"]:x for x in f["impuestos"]}
    require(set(tax)=={tax_add,tax_inc},"Unexpected or foreign tax rule")
    require(tax[tax_add]["incluidoEnPrecio"] is False and money(tax[tax_add]["tasa"])==rate and money(tax[tax_add]["baseImponible"])==180 and money(tax[tax_add]["monto"])==extra,"Additional tax mismatch")
    require(tax[tax_inc]["incluidoEnPrecio"] is True and money(tax[tax_inc]["tasa"])==10 and money(tax[tax_inc]["baseImponible"])==Decimal("181.82") and money(tax[tax_inc]["monto"])==Decimal("18.18"),"Included tax mismatch")
    require(len(f["lineas"])==1 and f["lineas"][0]["productoId"]==pid and f["lineas"][0]["productoVarianteId"]==vid and f["lineas"][0]["unidades"]==2 and money(f["lineas"][0]["precioBase"])==100 and money(f["lineas"][0]["precioUnitario"])==90,"Fiscal line mismatch")

if preflight_only:
    print("QA_INT_NO_WRITE_PREFLIGHT=PASS order=6",flush=True)
    sys.exit(0)

created=False
try:
    created=True
    # Reopen only exact fixture catalog rows from the failed attempt. The old
    # identities and their grants remain revoked; no commercial row is changed here.
    sql(f"""START TRANSACTION;
UPDATE Empresas SET Activa=1 WHERE Id={eb} AND Nombre='{pb}' AND Activa=0;
UPDATE Sucursales SET Activa=1 WHERE EmpresaId=1 AND Codigo='{branch}' AND Nombre='{branch}' AND Activa=0;
UPDATE Almacenes w JOIN Sucursales s ON w.SucursalId=s.Id SET w.Activo=1 WHERE w.Id={wid} AND s.EmpresaId=1 AND s.Codigo='{branch}' AND w.Codigo='{warehouse}' AND w.Activo=0;
UPDATE Productos SET Activo=1 WHERE Id={pid} AND EmpresaId=1 AND Nombre='{pa}' AND Activo=0;
UPDATE ProductoVariantes SET Activo=1 WHERE Id={vid} AND EmpresaId=1 AND ProductoId={pid} AND Sku='{pa}' AND Activo=0;
UPDATE Clientes SET Activo=1 WHERE Id={cid} AND EmpresaId=1 AND Nombre='{guest}' AND Correo='{email}' AND Activo=0;
UPDATE Descuentos SET Activo=1 WHERE Id={discount_id} AND EmpresaId=1 AND Nombre='{prefix}-DISC' AND Activo=0;
UPDATE Impuestos SET Activo=1 WHERE EmpresaId=1 AND Id IN ({tax_add},{tax_inc}) AND Codigo IN ('{prefix}-ADD','{prefix}-INC') AND Activo=0;
UPDATE CostosEnvio SET Activo=1 WHERE EmpresaId=1 AND Nombre IN ('{t0}','{t1}') AND Activo=0;
UPDATE MetodosPago SET Activo=1 WHERE Id={method_id} AND EmpresaId=1 AND Codigo='{code}' AND Nombre='{method_name}' AND Activo=0;
COMMIT;""","restore only exact retained synthetic fixtures")
    require(store()==(1,True),"Public authority changed")
    ro_check(f"SELECT COUNT(*) FROM Clientes WHERE Id={cid} AND EmpresaId=1 AND Activo=1;","retained client ready")
    ro_check(f"SELECT COUNT(*) FROM Productos p JOIN ProductoVariantes v ON v.ProductoId=p.Id AND v.EmpresaId=p.EmpresaId WHERE p.Id={pid} AND p.EmpresaId=1 AND p.Activo=1 AND v.Id={vid} AND v.Activo=1;","retained product ready")
    ro_check(f"SELECT COUNT(*) FROM Almacenes w JOIN Sucursales s ON w.SucursalId=s.Id WHERE w.Id={wid} AND s.EmpresaId=1 AND s.Activa=1 AND w.Activo=1;","retained warehouse ready")
    ro_check(f"SELECT COUNT(*) FROM Impuestos WHERE EmpresaId=1 AND Id IN ({tax_add},{tax_inc}) AND Activo=1;","retained tax ready","2")
    ro_check(f"SELECT COUNT(*) FROM MetodosPago WHERE Id={method_id} AND EmpresaId=1 AND Activo=1;","retained method ready")
    print("QA_INT_RESTORED_EXACT_FIXTURES=PASS",flush=True)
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
    check(f"SELECT COUNT(*) FROM MetodosPago WHERE Id={method_id} AND EmpresaId={owner} AND Codigo='{code}' AND Activo=1;","retained payment method owner")
    print("QA_INT_REUSED_METHOD=PASS",flush=True)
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
    browser_spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":owner,"order":oid,"methodName":method_name,"methodCode":code,"total":244.25}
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
    browser_spec={"base":proxy.removesuffix("/api"),"user":a,"password":passwords[a],"tenant":owner,"invoice":invoice_id,"methodName":method_name,"methodCode":code,"reference":prefix+"-BROWSER","amount":100,"before":0,"balance":244.25}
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
UPDATE MetodosPago SET Activo=0 WHERE EmpresaId=1 AND Codigo='{prefix.upper()}' AND Nombre='{method_name}';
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
+(SELECT COUNT(*) FROM MetodosPago WHERE EmpresaId=1 AND Codigo='{prefix.upper()}' AND Nombre='{method_name}' AND Activo=1)
+(SELECT COUNT(*) FROM Clientes WHERE EmpresaId=1 AND Nombre='{guest}' AND Correo='{email}' AND Activo=1)
+(SELECT COUNT(*) FROM Almacenes w JOIN Sucursales s ON w.SucursalId=s.Id WHERE s.EmpresaId=1 AND s.Codigo='{branch}' AND w.Codigo='{warehouse}' AND w.Activo=1)
+(SELECT COUNT(*) FROM Sucursales WHERE EmpresaId=1 AND Codigo='{branch}' AND Activa=1);""","revocation readback","0")
        ro_check(f"SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {old_names} AND Activo=0 AND Bloqueado=1;","original users still revoked","2")
        require(store()==(1,True),"Public owner changed during cleanup")
        print("QA_INT_FIXTURES_REVOKED_AUDIT_RETAINED=PASS",flush=True)
# Post-revocation independent readback must still retain the exact chain.
linked()
state(A,244.25,2,2,"RETAINED_PAID")
print("QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS",flush=True)
