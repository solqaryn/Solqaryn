"""Operaciones sintéticas exclusivas de la empresa 186; no cobros ni proveedores externos."""
import json
import os
import re
import subprocess
import urllib.error
import urllib.request
import secrets
import signal
from decimal import Decimal

assert os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
assert os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
assert os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user"
assert os.environ.get("DB_PASSWORD") and os.environ.get("DB_HOST") and re.fullmatch(r"[0-9]+",os.environ["DB_PORT"])
API="https://solqaryn.onrender.com"
PROXY="https://solqarynqa-nu.vercel.app/api"
DEPLOYED="7ae3351f0c140b3ee77298866b35202ebf0b1aaa"
tenant=186
name="qa-fn03-p1-0b10cbb2f690"
rid=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",rid)
user="qap1undo"+rid
assert re.fullmatch(r"[a-z0-9]{10,32}",user)
instance=os.environ["QA_MYSQL_CLIENT"]
assert re.fullmatch(r"[a-f0-9]{64}",instance)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,), idem=None):
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(
        r"/inventario/movimientos\?productoId=[1-9][0-9]*", path
    ), "Ruta local no autorizada para la prueba"
    headers = {"Accept": "application/json"}
    if idem is not None:
        assert re.fullmatch(r"[a-z0-9-]{1,100}", idem), "Clave local no válida"
        headers["Idempotency-Key"] = idem
    if token:
        headers["Authorization"] = "Bearer " + token
    if tenant:
        headers["X-Empresa-Id"] = str(tenant)
    raw = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        raw = json.dumps(payload).encode()
    req = urllib.request.Request(API + path, raw, headers=headers)
    try:
        with opener.open(req, timeout=45) as reply:
            status, body = reply.status, reply.read(1500000)
    except urllib.error.HTTPError as exc:
        status, body = exc.code, exc.read(200000)
    parsed = json.loads(body, parse_float=Decimal) if body else {}
    if status not in codes:
        raise RuntimeError(f"{stage} HTTP inesperado {status}")
    if status < 300:
        assert parsed.get("success") is True, stage
    print(f"QA_P1_API_STAGE={stage} http={status}", flush=True)
    return parsed.get("data")


def sql(statement):
    passwd=dict(os.environ,MYSQL_PWD=os.environ["DB_PASSWORD"])
    p=subprocess.run(["docker","exec","-i","--env","MYSQL_PWD",instance,
        "mysql","--protocol=TCP","--ssl-mode=REQUIRED","--connect-timeout=12",
        "--default-character-set=utf8mb4","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],
        "-u",os.environ["DB_USER"],"--batch","--skip-column-names","--raw","solqaryn_qa"],
        input=statement,text=True,capture_output=True,timeout=45,env=passwd)
    if p.returncode:
        m=re.search(r"\bERROR ([0-9]{4}) \(([A-Z0-9]{5})\)",p.stderr)
        raise RuntimeError("SQL QA: "+(m.group(1) if m else "error de acceso"))
    return p.stdout.strip()

def integer(value):
    assert type(value) is int and value > 0
    return value

def number(query):
    value = sql(query)
    assert re.fullmatch(r"[0-9]+", value), value
    return int(value)


def identity():
    for base in (API,PROXY):
        with opener.open(urllib.request.Request(base+"/health",headers={"Cache-Control":"no-cache"}),timeout=25) as r:
            assert r.status==200 and r.headers.get_all("X-Solqaryn-Backend-Commit")==[DEPLOYED], "SHA backend"
            assert json.load(r).get("service")=="Solqaryn API"
            if base==PROXY:
                assert r.headers.get_all("X-Solqaryn-Frontend-Commit")==[DEPLOYED], "SHA frontend"
                assert r.headers.get_all("X-Solqaryn-Environment")==["QA"], "Entorno"
    assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);").split("\t")==["solqaryn_qa","solqaryn_qa_user"]
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{name}' AND Activa=1;")==1

def revoke():
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id SET e.Activa=0
WHERE e.EmpresaId={tenant} AND BINARY u.NombreUsuario='{user}';
UPDATE Usuarios SET Activo=0,Bloqueado=1 WHERE BINARY NombreUsuario='{user}';
UPDATE Roles SET Activo=0 WHERE EmpresaId={tenant} AND BINARY Nombre='{user}';
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{user}' AND Activo=1;")==0
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id WHERE e.EmpresaId={tenant} AND BINARY u.NombreUsuario='{user}' AND e.Activa=1;")==0


identity()
assert number("SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='qap1live50304661890' AND Activo=1;")==0
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{user}';")==0
assert number(f"SELECT COUNT(*) FROM Roles WHERE BINARY Nombre='{user}';")==0
v=70
p=74
assert number("SELECT COUNT(*) FROM ProductoVariantes WHERE Id=70 AND ProductoId=74 AND EmpresaId=186 AND BINARY Sku='P1503046618902' AND Cantidad=0;")==1
assert number("SELECT COUNT(*) FROM Productos WHERE Id=74 AND EmpresaId=186 AND Cantidad=0;")==1
oid=number("SELECT DISTINCT RecepcionCompraId FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId=70 AND Causa=11;")
assert oid>0
def check(state,stock,moves):
    assert number(f"SELECT COUNT(*) FROM RecepcionesCompra WHERE Id={oid} AND EmpresaId=186 AND Estado={state};")==1
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId=70 AND RecepcionCompraId={oid};")==moves
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId=70;")==moves
    assert number("SELECT COUNT(*) FROM AsignacionesCostoMovimientoInventario a JOIN MovimientosInventario m ON m.Id=a.MovimientoInventarioId WHERE m.EmpresaId=186 AND m.ProductoVarianteId=70;")==0
    assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId=186 AND ProductoVarianteId=70 AND StockFisico={stock} AND StockReservado=0 AND StockTransito=0;")==1
    assert number("SELECT Cantidad FROM ProductoVariantes WHERE Id=70 AND ProductoId=74 AND EmpresaId=186;")==0
    assert number("SELECT Cantidad FROM Productos WHERE Id=74 AND EmpresaId=186;")==0
    assert number("SELECT COUNT(*) FROM Compras WHERE EmpresaId=186;")==0
    assert number("SELECT COUNT(*) FROM Ventas WHERE EmpresaId=186;")==0
check(2,10,1)
grants=("COMPRAS.VER","COMPRAS.ANULAR")
ids=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in grants]
assert len(set(ids))==2
password=secrets.token_urlsafe(36)
ht=subprocess.run(["htpasswd","-niBC","12",user],input=password+"\n",text=True,capture_output=True,timeout=20,check=True)
h=ht.stdout.strip().split(":",1)[1]
assert re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h)
grants_sql="\n".join(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@role,{i});" for i in ids)
def interrupted(signum,frame):
    raise RuntimeError("Prueba interrumpida")
signal.signal(signal.SIGTERM,interrupted)
signal.signal(signal.SIGINT,interrupted)
try:
    sql(f"""START TRANSACTION;
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES ('{user}','{user.upper()}','Fixture temporal costeo P1 QA',0,0,1,{tenant},1,0,UTC_TIMESTAMP());
SET @role=LAST_INSERT_ID();
INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
VALUES ('{user}','{user}','{h}',@role,1,0,0,UTC_TIMESTAMP());
SET @u=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
VALUES (@u,{tenant},@role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
{grants_sql}
COMMIT;""")
    actual=sql(f"SELECT e.EmpresaId FROM UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id WHERE BINARY u.NombreUsuario='{user}' AND e.Activa=1;")
    assert actual==str(tenant), "Membresía no exclusiva"
    token=request("/auth/login","LOGIN",{"nombreUsuario":user,"password":password})["token"]
    assert request(f"/tenant-context/{tenant}","TENANT_AUTORIZADO",token=token,tenant=tenant)["empresaId"]==tenant

    identity()
    check(2,10,1)
    endpoint=f"/recepciones-compra/{oid}/anular"
    body={"motivo":"Conciliación de la recepción sintética de QA sin valorización histórica"}
    request(endpoint,"REVERSIÓN_SINTÉTICA",body,token,tenant)
    check(3,0,2)
    request(endpoint,"REINTENTO_REVERSIÓN_SINTÉTICA",body,token,tenant)
    check(3,0,2)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId=70 AND RecepcionCompraId={oid} AND Causa=12 AND Cantidad=10 AND StockAnterior=10 AND StockNuevo=0;")==1
finally:
    revoke()
    print("QA_P1_RECUPERACION_IDENTIDAD_REVOCADA=PASS",flush=True)
print(f"QA_P1_RECEPCION_CONCILIADA=PASS recepcion={oid} empresa=186 stock=0 movimientos=2 asignaciones=0",flush=True)
