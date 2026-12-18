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
DEPLOYED="860501429c622b324772c925c4d1271fac85313e"
FRONTEND_DEPLOYED="7ae3351f0c140b3ee77298866b35202ebf0b1aaa"
tenant=186
name="qa-fn03-p1-0b10cbb2f690"
rid=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",rid)
user="qap1live50312063521"
readonly_role="qap1uiview"+rid
assert re.fullmatch(r"[a-z0-9]{10,32}",readonly_role)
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
                assert r.headers.get_all("X-Solqaryn-Frontend-Commit")==[FRONTEND_DEPLOYED], "SHA frontend"
                assert r.headers.get_all("X-Solqaryn-Environment")==["QA"], "Entorno"
    assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);").split("\t")==["solqaryn_qa","solqaryn_qa_user"]
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{name}' AND Activa=1;")==1

def revoke():
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas SET Activa=0,RolId={old_role} WHERE UsuarioId={owner} AND EmpresaId=186;
UPDATE Usuarios SET Activo=0,Bloqueado=1,RolId={old_role} WHERE Id={owner} AND BINARY NombreUsuario='{user}';
UPDATE Roles SET Activo=0 WHERE EmpresaId=186 AND BINARY Nombre='{readonly_role}';
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE Id={owner} AND BINARY NombreUsuario='{user}' AND Activo=0 AND Bloqueado=1 AND RolId={old_role};")==1
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE UsuarioId={owner} AND EmpresaId=186 AND Activa=0 AND RolId={old_role};")==1

identity()
owner=number(f"SELECT Id FROM Usuarios WHERE BINARY NombreUsuario='{user}' AND Activo=0 AND Bloqueado=1 AND Eliminado=0;")
old_role=number(f"SELECT Roles.Id FROM Roles JOIN Usuarios ON Usuarios.RolId=Roles.Id WHERE Usuarios.Id={owner} AND Roles.EmpresaId=186 AND BINARY Roles.Nombre='{user}' AND Roles.Activo=0 AND Roles.EsAdministrador=0 AND Roles.EsSistema=0;")
assert owner>0 and old_role>0
assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE UsuarioId={owner};")==1
assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE UsuarioId={owner} AND EmpresaId=186 AND Activa=0 AND RolId={old_role};")==1
assert number(f"SELECT COUNT(*) FROM Roles WHERE BINARY Nombre='{readonly_role}';")==0
ids=[]
for code in ("DASHBOARD.VER","COMPRAS.VER","VENTAS.VER","MOVIMIENTOSINVENTARIO.VER","INVENTARIO.VER","PRODUCTOS.VER","SUCURSALES.VER","ALMACENES.VER","UBICACIONESALMACEN.VER"):
    ids.append(number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;"))
rows=[]
for method,mn in ((1,"promedio"),(2,"fifo"),(3,"estandar")):
    marker=f"P150312063521{method}"
    variant=number(f"SELECT Id FROM ProductoVariantes WHERE EmpresaId=186 AND BINARY Sku='{marker}';")
    def id_for(col,cause):
        assert col in ("CompraId","VentaId")
        return number(f"SELECT {col} FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId={variant} AND Causa={cause};")
    move=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId=186 AND ProductoVarianteId={variant} AND Causa=6;")
    compra=id_for("CompraId",5)
    venta=id_for("VentaId",6)
    assert number(f"SELECT COUNT(*) FROM Compras WHERE EmpresaId=186 AND Id={compra} AND CreadoPorUsuarioId={owner};")==1
    assert number(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId=186 AND Id={venta} AND CreadoPorUsuarioId={owner};")==1
    product=number(f"SELECT ProductoId FROM ProductoVariantes WHERE EmpresaId=186 AND Id={variant};")
    rows.append({"method":mn,"sku":marker,"compra":compra,"venta":venta,"move":move,"product":product})
assert all(row[k]>0 for row in rows for k in ("compra","venta","move"))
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
VALUES ('{readonly_role}','{readonly_role.upper()}','Lectura temporal de documentos sintéticos QA',0,0,1,186,1,0,UTC_TIMESTAMP());
SET @role=LAST_INSERT_ID();
UPDATE Usuarios SET PasswordHash='{h}',RolId=@role,Activo=1,Bloqueado=0
WHERE Id={owner} AND BINARY NombreUsuario='{user}' AND Activo=0 AND Bloqueado=1 AND RolId={old_role};
UPDATE UsuarioEmpresas SET RolId=@role,Activa=1
WHERE UsuarioId={owner} AND EmpresaId=186 AND Activa=0 AND RolId={old_role};
{grants_sql}
COMMIT;""")
    actual=sql(f"SELECT e.EmpresaId FROM UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id WHERE BINARY u.NombreUsuario='{user}' AND e.Activa=1;")
    assert actual==str(tenant), "Membresía no exclusiva"

    assert sql(f"SELECT e.EmpresaId FROM UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id JOIN Roles r ON e.RolId=r.Id AND u.RolId=r.Id WHERE BINARY u.NombreUsuario='{user}' AND e.Activa=1 AND r.EmpresaId=186 AND r.EsAdministrador=0 AND BINARY r.Nombre='{readonly_role}';")==str(tenant)
    narrow={k:v for k,v in os.environ.items() if k not in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    result=subprocess.run(["node","../.github/qa/qa-fn03-p1-navegador.mjs"],cwd="frontend",
        input=json.dumps({"user":user,"password":password,"rows":rows}),text=True,capture_output=True,env=narrow,timeout=620)
    for line in (result.stdout+"\n"+result.stderr).splitlines():
        if re.fullmatch(r"QA_FN03_P1_NAVEGADOR_[A-Z_]+=(?:PASS|FAIL)(?: [a-zA-Z0-9_=-]+)*",line):
            print(line,flush=True)
    assert result.returncode==0 and "QA_FN03_P1_NAVEGADOR_FINAL=PASS" in result.stdout, "Pantalla sin verificar"
    identity()
finally:
    revoke()
    print("QA_FN03_P1_NAVEGADOR_REVOCACION=PASS",flush=True)
