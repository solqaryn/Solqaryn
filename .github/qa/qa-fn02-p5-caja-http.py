import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import os
import re
import subprocess
import urllib.error
import urllib.request
from decimal import Decimal

assert os.environ.get("CI") == "true"
assert os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
assert os.environ.get("GITHUB_REF") == "refs/heads/qa"
assert os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
assert os.environ.get("P5_CAJA_HTTP_FIXTURE") == "1"
assert os.environ.get("PHASE7_API_URL") == "http://127.0.0.1:5005"
assert os.environ.get("ConnectionStrings__DefaultConnection") == "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;"
container = os.environ["P3_MYSQL_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,), method=None):
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(
        r"/inventario/movimientos\?productoId=[1-9][0-9]*", path
    ) or re.fullmatch(
        r"/trazabilidad-inventario/partidas\?productoVarianteId=[1-9][0-9]*&almacenId=[1-9][0-9]*", path
    ) or re.fullmatch(r"/compras/reportes/detalle\?proveedorId=[1-9][0-9]*", path), "Ruta local no autorizada para la prueba"
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if tenant:
        headers["X-Empresa-Id"] = str(tenant)
    if payload is not None and path in {"/ordenes-compra", "/recepciones-compra", "/devoluciones-proveedor"}:
        assert type(tenant) is int and tenant > 0
        run_id = os.environ["GITHUB_RUN_ID"]
        assert re.fullmatch(r"[0-9]+", run_id)
        label = re.sub(r"[^a-zA-Z0-9_-]", "", stage)
        assert label and len(label) < 60
        headers["Idempotency-Key"] = f"qa-fn01-{run_id}-{tenant}-{path[1:]}-{label}"
    raw = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        raw = json.dumps(payload).encode()
    req = urllib.request.Request("http://127.0.0.1:5005" + path, raw, headers=headers, method=method)
    try:
        with opener.open(req, timeout=45) as reply:
            status, body = reply.status, reply.read(1500000)
    except urllib.error.HTTPError as exc:
        status, body = exc.code, exc.read(200000)
    parsed = json.loads(body, parse_float=Decimal) if body else {}
    if status not in codes:
        detail = str(parsed.get("message") or parsed.get("detail") or parsed.get("title") or "")
        detail = re.sub(r"[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ,.()-]", "", detail)[:220] if stage != "LOGIN" else ""
        raise RuntimeError(f"{stage} unexpected HTTP {status}: {detail}")
    if status < 300 and stage not in ("CREAR_CUENTA","TRASLADO","TRASLADO_REPLAY","ANULA_TRASLADO","ANULA_TRASLADO_REPLAY"):
        assert parsed.get("success") is True, stage
    print(f"QA_FN02_P5_CAJA_HTTP={stage} http={status}", flush=True)
    return parsed.get("data",parsed)

def sql(statement):
    process = subprocess.run(["docker", "exec", "-i", "-e", "MYSQL_PWD=qa-local-fixture-only", container,
        "mysql", "--protocol=tcp", "-h", "127.0.0.1", "-u", "root", "--batch", "--skip-column-names",
        "solqaryn_qa_route_audit"], input=statement, text=True, capture_output=True, timeout=40)
    if process.returncode:
        safe = re.sub(r"[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 .,_()-]", "", process.stderr)[:300]
        raise RuntimeError("SQL fixture/readback: " + safe)
    return process.stdout.strip()

def integer(value):
    assert type(value) is int and value > 0
    return value

def number(query):
    value = sql(query)
    assert re.fullmatch(r"[0-9]+", value), value
    return int(value)

assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);") == "solqaryn_qa_route_audit\troot"

# Las dos empresas y sus membresías se provisionan en el MySQL local.
# Ninguna asignación, partida, reserva, factura o movimiento se siembra directamente.
run = os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]+", run)
tag = "P5HTTP" + run
def empresa(suffix):
    name=tag+suffix
    sql(f"""START TRANSACTION;
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion)
VALUES ('{name}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tenant=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT u.Id,@tenant,u.RolId,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
FROM Usuarios u WHERE u.NombreUsuario='e2e_admin' AND u.Activo=1;
COMMIT;""")
    return number(f"SELECT Id FROM Empresas WHERE Nombre='{name}';")
A,B=empresa("A"),empresa("B")
assert A != B and A > 0 and B > 0
token = request("/auth/login","LOGIN",{"nombreUsuario":"e2e_admin","password":os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]

def c(t,p,l,datos=None,codes=(200,)):
    return request(p,l,datos,token,t,codes)
# Ambas empresas de prueba usan moneda base declarada, no heredada.
for t in (A,B):
    sql(f"INSERT INTO ConfigEmpresas (EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion) VALUES ({t},'HNL','America/Tegucigalpa','{{}}','{{}}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE Moneda='HNL';")
a=integer(c(A,"/cajas","CAJA_A",{"nombre":tag+"A"})["id"])
b=integer(c(B,"/cajas","CAJA_B",{"nombre":tag+"B"})["id"])
assert [x["id"] for x in c(A,"/cajas","CAJAS_A")]==[a]
assert [x["id"] for x in c(B,"/cajas","CAJAS_B")]==[b]
c(B,f"/cajas/{a}","OTRA_EMPRESA_RESPETA_PROPIETARIO",codes=(404,))
c(A,f"/cajas/{a}/activar","ACTIVAR_CAJA",{})
s=integer(c(A,f"/cajas/{a}/sesiones","ABRIR_SESION",{"fondoInicial":100})["id"])
c(A,f"/cajas/sesiones/{s}/operaciones","INICIA_OPERACION",{})
assert c(A,f"/cajas/{a}/sesiones/activa","SESION_ACTIVA")["id"]==s
rol=tag+"L"
lector=tag+"U"
from secrets import token_urlsafe
clave=token_urlsafe(20)
digest=subprocess.run(["htpasswd","-niBC","12",lector],input=clave+"\n",text=True,capture_output=True,check=True,timeout=20).stdout.strip().split(":",1)[1]
assert re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",digest)
sql(f"""START TRANSACTION;
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES ('{rol}','{rol.upper()}','Fixture caja lector aislado',0,0,1,{A},1,0,UTC_TIMESTAMP(6));
SET @rol=LAST_INSERT_ID();
INSERT INTO RolPermisos (RolId,PermisoId) SELECT @rol,Id FROM Permisos WHERE Codigo='CAJA.VER' AND Ambito=1 AND Activo=1 AND Eliminado=0;
INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
VALUES ('{lector}','Fixture caja lector aislado','{digest}',@rol,1,0,0,UTC_TIMESTAMP(6));
SET @usuario=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
VALUES (@usuario,{A},@rol,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;""")
lk=request("/auth/login","LOGIN",{"nombreUsuario":lector,"password":clave})["token"]
assert [x["id"] for x in request("/cajas","LECTOR_CAJA",token=lk,tenant=A)]==[a]
request(f"/cajas/sesiones/{s}/movimientos","LECTOR_NO_REGISTRA",{"tipo":1,"monto":10,"referencia":"No se registra","claveIdempotencia":"eb70f449-540e-4d83-9a7a-7d4eba0de36a"},
    token=lk,tenant=A,codes=(403,))
assert not c(A,f"/cajas/sesiones/{s}","SALDO_INTACTO_LECTOR")["movimientos"]
sql(f"INSERT INTO Bancos (Codigo,Nombre,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES ('{tag}BAN','Banco interno ficticio',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));")
bid=number(f"SELECT Id FROM Bancos WHERE Codigo='{tag}BAN';")
bank=c(A,"/cuentas-bancarias","CREAR_CUENTA",{"bancoId":bid,"nombre":tag+"CTA","numeroCuenta":tag+"01","moneda":"HNL","saldoInicial":300},(200,201))
bank=integer(bank["id"])
from uuid import uuid4
transfer={"cajaSesionId":s,"cuentaId":bank,"haciaBanco":True,"monto":30,"referencia":"P5 HTTP traslado","clave":str(uuid4())}
t=integer(c(A,"/operaciones-bancarias/traslados-caja","TRASLADO",transfer)["movimientoBancarioId"])
assert c(A,"/operaciones-bancarias/traslados-caja","TRASLADO_REPLAY",transfer)["movimientoBancarioId"]==t
vista=c(A,f"/cajas/sesiones/{s}","CAJA_TRASLADO")
assert vista["totalDepositos"]==30 and len(vista["movimientos"])==1
assert number(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE Id={t} AND EmpresaId={A} AND ReferenciaId={bank} AND TrasladoCajaMovimientoId IS NOT NULL;")==1
# Solo el rol de la membresía sintética, en MySQL local; no se cambian controles de producción.
# Tiene Finanzas.Anular pero todavía no Caja.Anular: ambos son obligatorios.
rid=number(f"SELECT Id FROM Roles WHERE NombreNormalizado='{rol.upper()}' AND EmpresaId={A};")
assert number("SELECT COUNT(*) FROM Permisos WHERE Codigo IN ('CAJA.ANULAR','FINANZAS.ANULAR') AND Ambito=1 AND Activo=1 AND Eliminado=0;")==2
sql(f"INSERT INTO RolPermisos (RolId,PermisoId) SELECT {rid},Id FROM Permisos WHERE Codigo='FINANZAS.ANULAR' AND Ambito=1 AND Activo=1 AND Eliminado=0;")
lk=request("/auth/login","LOGIN",{"nombreUsuario":lector,"password":clave})["token"]
request(f"/operaciones-bancarias/traslados-caja/{t}/anular","SIN_ANULAR_DENEGADO",{"motivo":"QA sin permiso"},token=lk,tenant=A,codes=(403,))
assert c(A,f"/cajas/sesiones/{s}","SALDO_TRAS_DENEGAR")["totalDepositos"]==30
sql(f"INSERT INTO RolPermisos (RolId,PermisoId) SELECT {rid},Id FROM Permisos WHERE Codigo='CAJA.ANULAR' AND Ambito=1 AND Activo=1 AND Eliminado=0;")
lk=request("/auth/login","LOGIN",{"nombreUsuario":lector,"password":clave})["token"]
request(f"/operaciones-bancarias/traslados-caja/{t}/anular","NO_ANULA_TURNO_AJENO",{"motivo":"QA otro responsable"},token=lk,tenant=A,codes=(400,403,404))
assert c(A,f"/cajas/sesiones/{s}","SALDO_TRAS_TURNO_AJENO")["totalDepositos"]==30
for label in ("ANULA_TRASLADO","ANULA_TRASLADO_REPLAY"):
    c(A,f"/operaciones-bancarias/traslados-caja/{t}/anular",label,{"motivo":"QA reversión HTTP"})
c(A,f"/cajas/sesiones/{s}/arqueo","ARQUEO",{})
assert c(A,f"/cajas/sesiones/{s}","ARQUEO_SALDO")["saldoEsperado"]==100
c(A,f"/cajas/sesiones/{s}/cierre","CIERRE_SIN_MOTIVO_DENEGADO",{"saldoContado":99},(400,409,422))
final=c(A,f"/cajas/sesiones/{s}/cierre","CIERRE_HTTP",{"saldoContado":100})
assert final["saldoContado"]==100 and len(final["movimientos"])==2
assert [x["id"] for x in c(A,f"/cajas/{a}/historial","HISTORIAL_A")]==[s]
c(B,f"/cajas/{a}/historial","HISTORIAL_AISLADO",codes=(404,))
c(A,f"/cajas/sesiones/{s}/movimientos","CIERRE_NO_RECIBE",{"tipo":1,"monto":1,"referencia":"No se registra","claveIdempotencia":str(uuid4())},(400,409,422))
print("QA_FN02_P5_HTTP_CAJA=PASS lista_aislada lector_403 traslado_replay saldo_100",flush=True)
