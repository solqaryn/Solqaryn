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
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(r"/conciliaciones-bancarias\?cuentaBancariaId=[1-9][0-9]*",path) or re.fullmatch(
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
    if status < 300 and stage == "LOGIN":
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
sql(f"INSERT INTO Bancos (Codigo,Nombre,Activo,Eliminado,FechaCreacion,FechaActualizacion) VALUES ('{tag}BAN','Banco ficticio del runner',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));")
bid=number(f"SELECT Id FROM Bancos WHERE Codigo='{tag}BAN';")
idcuenta=integer(c(A,"/cuentas-bancarias","CREAR_CUENTA",{"bancoId":bid,"nombre":tag+"Q","numeroCuenta":tag,"moneda":"HNL","saldoInicial":100},(200,201))["id"])
now=datetime.now(timezone.utc)
abrir={"cuentaBancariaId":idcuenta,"mes":now.month,"anio":now.year,"saldoInicialBanco":100,"saldoFinalBanco":140}
root="/conciliaciones-bancarias";o=root+"/apertura-periodo";hist=root+f"?cuentaBancariaId={idcuenta}"
c(B,o,"OTRA_EMPRESA_BLOQUEADA",abrir,(400,403,404))
with ThreadPoolExecutor(max_workers=2) as ex:
    resultados=list(ex.map(lambda j:c(A,o,"CONCURRENTE_"+str(j),abrir),range(2)))
pid=integer(resultados[0]["id"]);assert resultados[1]["id"]==pid
assert c(A,hist,"HISTORIAL_A")["totalRecords"]==1 and c(B,hist,"HISTORIAL_B")["totalRecords"]==0
c(A,o,"OTROS_SALDOS",{**abrir,"saldoFinalBanco":139},(400,409,422))
c(A,"/operaciones-bancarias/deposito","DEPOSITO",{"cuentaId":idcuenta,"monto":40,"referencia":tag+" DEP","idempotencyKey":tag+"dep"})
mid=number(f"SELECT Id FROM MovimientosFinancieros WHERE EmpresaId={A} AND ReferenciaId={idcuenta} AND Monto=40;")
cargo={"cuentaBancariaId":idcuenta,"idempotencyKey":tag+"imp","movimientos":[{"fechaOperacion":now.isoformat(),
    "monto":40,"referenciaExterna":tag+" REF","descripcion":"Extracto QA ficticio","identificadorExternoTransaccion":tag+"x"}]}
assert c(A,root+"/importaciones-estado-cuenta","IMPORTAR",cargo)["movimientosImportados"]==1
assert c(A,root+"/importaciones-estado-cuenta","REIMPORTAR",cargo)["movimientosDuplicadosIgnorados"]==1
cerrar={"cuentaBancariaId":idcuenta,"mes":now.month,"anio":now.year,"saldoFinalEstadoCuenta":140,"idempotencyKey":tag+"cerrar"}
assert c(A,root+"/cierre-periodo","PRIMERO_PENDIENTE",cerrar)["exitoso"] is False
match={"cuentaBancariaId":idcuenta,"idempotencyKey":tag+"match","matches":[{"movimientoInternoId":mid,"identificadorExternoTransaccion":tag+"x"}]}
assert c(A,root+"/matches","MATCH",match)["matchesExitosos"]==1
assert c(A,root+"/cierre-periodo","CIERRE",cerrar)["exitoso"] is True
c(A,f"/operaciones-bancarias/{mid}/anular","REVERSO_BLOQUEADO",{"motivo":"Periodo QA cerrado"},(400,409,422))
c(A,o,"PERIODO_CERRADO_NO_NUEVO",abrir,(400,409,422))
reabrir={"cuentaBancariaId":idcuenta,"mes":now.month,"anio":now.year,"motivoReapertura":"Revisión QA ficticia","idempotencyKey":tag+"reabrir"}
assert c(A,root+"/reapertura-periodo","REABRIR",reabrir)["exitoso"] is True
reg=c(A,hist,"HISTORIAL_REAPERTURA")
assert reg["totalRecords"]==2 and set(x["estado"] for x in reg["items"])=={"Anulada","Borrador"}
print("QA_FN02_P5_CONCILIACION_HTTP=PASS apertura_concurrente aislamiento importado_unico match cierre reapertura",flush=True)
