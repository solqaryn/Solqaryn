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
rid=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",rid)
user="qap2live"+rid
fixture_a=user+"a"
fixture_b=user+"b"
assert re.fullmatch(r"[a-z0-9]{10,32}",user)
instance=os.environ["QA_MYSQL_CLIENT"]
assert re.fullmatch(r"[a-f0-9]{64}",instance)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,), method=None):
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(
        r"/inventario/movimientos\?productoId=[1-9][0-9]*", path
    ), "Ruta local no autorizada para la prueba"
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if tenant:
        headers["X-Empresa-Id"] = str(tenant)
    raw = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        raw = json.dumps(payload).encode()
    req = urllib.request.Request(API + path, raw, headers=headers, method=method)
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
    print(f"QA_P2_LIVE_API_STAGE={stage} http={status}", flush=True)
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


def public():
    return sql(f"""SELECT SHA2(CONCAT_WS(':',Id,HEX(Nombre),Activa),256) FROM Empresas
WHERE BINARY Nombre NOT IN ('{fixture_a}','{fixture_b}') ORDER BY Id;
SELECT SHA2(CONCAT_WS(':',Id,HEX(COALESCE(NombreComercial,'')),HEX(COALESCE(NombreVisibleSistema,''))),256)
FROM EmpresaConfiguraciones WHERE Activa=1 ORDER BY Id;""")
def revoke():
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas m JOIN Usuarios u ON m.UsuarioId=u.Id JOIN Empresas e ON e.Id=m.EmpresaId
SET m.Activa=0 WHERE BINARY u.NombreUsuario='{user}' AND BINARY e.Nombre IN ('{fixture_a}','{fixture_b}');
UPDATE Usuarios SET Activo=0,Bloqueado=1 WHERE BINARY NombreUsuario='{user}';
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0
WHERE BINARY r.Nombre=BINARY e.Nombre AND BINARY e.Nombre IN ('{fixture_a}','{fixture_b}');
UPDATE Empresas SET Activa=0 WHERE BINARY Nombre IN ('{fixture_a}','{fixture_b}');
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{user}' AND Activo=1;")==0
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE BINARY Nombre IN ('{fixture_a}','{fixture_b}') AND Activa=1;")==0
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON m.UsuarioId=u.Id WHERE BINARY u.NombreUsuario='{user}' AND m.Activa=1;")==0
def exercise(tenant,tenant_b,token,mark):
    data = sql(f"""START TRANSACTION;
    INSERT INTO Categorias (EmpresaId,Nombre,Activa,Eliminada,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'{mark}',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @cat=LAST_INSERT_ID();
    INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},'{mark}','{mark}',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @s=LAST_INSERT_ID();
    INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion)
    VALUES (@s,'{mark}','{mark}',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @w=LAST_INSERT_ID();
    INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@cat,'{mark}','','',1,12,120,160,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @p=LAST_INSERT_ID();
    INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@p,'{mark}',12,1,120,160,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @v=LAST_INSERT_ID();
    INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@v,@w,12,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    COMMIT;
    SELECT @p,@v,@w;""").split("\t")
    assert len(data) == 3 and all(v.isdigit() and int(v) > 0 for v in data), "Fixture incompleto"
    prod, variante, almacen = map(int, data)
    def api(url, stage, payload=None, codes=(200,)):
        return request(url, stage, payload, token, tenant, codes)
    def stock(q):
        assert number(f"""SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={tenant}
          AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND UbicacionAlmacenId IS NULL
          AND StockFisico={q} AND StockDisponible={q} AND StockReservado=0 AND StockTransito=0;""") == 1, q

    stock(12)
    count = api("/conteos-inventario", "CONTEO_BORRADOR", {
        "tipo": 5, "almacenId": almacen, "ubicacionAlmacenId": None, "categoriaId": None,
        "esCiego": True, "observaciones": mark, "productoVarianteIds": [variante]
    }, (201,))
    count_id = integer(count["id"])
    line_id = integer(count["detalles"][0]["id"])
    count_path = f"/conteos-inventario/{count_id}"
    api(count_path + "/iniciar", "CONTEO_INICIO", {})
    # Capture uses PUT; q1 common helper accepts an explicit HTTP method, preserving all guards.
    request(count_path + f"/detalles/{line_id}/captura", "CONTEO_CAPTURA", {"cantidadContada": 9},
            token, tenant, method="PUT")
    api(count_path + "/cerrar", "CONTEO_CIERRE", {})
    api(count_path + "/aprobar", "CONTEO_APROBADO", {})
    draft = api(count_path + "/generar-ajuste", "AJUSTE_GENERADO", {})
    aid = integer(draft["id"])
    assert draft["estado"] == "Borrador" and draft["detalles"][0]["cantidadObjetivo"] == 9
    assert api(count_path + "/generar-ajuste", "AJUSTE_BORRADOR_REINTENTO", {})["id"] == aid
    assert api(count_path, "CONTEO_AJUSTE_VINCULADO")["detalles"][0]["ajusteInventarioId"] == aid
    stock(12)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant} AND AjusteInventarioId={aid};") == 0
    adjust = f"/inventario/ajustes/{aid}/confirmar"
    request(adjust, "AJUSTE_OTRA_EMPRESA_RECHAZADA", {}, token, tenant_b, (403, 404))
    stock(12)
    confirmed = api(adjust, "MISMO_AJUSTE_CONFIRMADO", {})
    assert confirmed["id"] == aid and confirmed["estado"] == "Confirmado"
    assert confirmed["detalles"][0]["cantidadAnteriorSnapshot"] == 12
    assert confirmed["detalles"][0]["cantidadNuevaSnapshot"] == 9
    retry = api(adjust, "AJUSTE_CONFIRMADO_REINTENTO", {}, (200, 400, 409, 422))
    if retry is not None:
        assert retry["id"] == aid and retry["estado"] == "Confirmado"
    stock(9)
    mid = number(f"""SELECT Id FROM MovimientosInventario WHERE EmpresaId={tenant} AND AjusteInventarioId={aid}
     AND Causa=4 AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND Cantidad=3
     AND StockAnterior=12 AND StockNuevo=9;""")
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant} AND AjusteInventarioId={aid};") == 1
    assert number(f"""SELECT COUNT(*) FROM ConteoInventarioDetalles WHERE EmpresaId={tenant}
     AND ConteoInventarioId={count_id} AND Id={line_id} AND AjusteInventarioId={aid}
     AND StockEsperadoSnapshot=12 AND CantidadContada=9 AND Diferencia=-3;""") == 1
    assert any(x["id"] == mid for x in api(f"/inventario/movimientos?productoId={prod}", "KARDEX_MISMO_AJUSTE"))
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant_b} AND AjusteInventarioId={aid};") == 0

    print(f"QA_FN03_P2_LIVE=PASS empresa={tenant} conteo={count_id} ajuste={aid} movimiento={mid} stock=12-to-9 borrador=12 kardex=1 duplicados=0",flush=True)

identity()
before=public()
assert number(f"SELECT COUNT(*) FROM Empresas WHERE Nombre IN ('{fixture_a}','{fixture_b}');")==0
assert number(f"SELECT COUNT(*) FROM Roles WHERE Nombre IN ('{fixture_a}','{fixture_b}');")==0
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='{user}';")==0
assert number("SELECT COUNT(*) FROM Empresas WHERE Activa=1;")>=2, "No se puede preservar resolución de tienda pública"
assert number(f"""SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE Activa=1
AND (LOWER(TRIM(NombreComercial)) IN ('{fixture_a}','{fixture_b}') OR LOWER(TRIM(NombreVisibleSistema)) IN ('{fixture_a}','{fixture_b}'));""")==0
acodes=("MOVIMIENTOSINVENTARIO.VER","MOVIMIENTOSINVENTARIO.CREAR","MOVIMIENTOSINVENTARIO.EDITAR",
"MOVIMIENTOSINVENTARIO.CAMBIARESTADO","MOVIMIENTOSINVENTARIO.CERRAR","MOVIMIENTOSINVENTARIO.APROBAR",
"INVENTARIO.VER","INVENTARIO.CONFIRMAR")
bcodes=("MOVIMIENTOSINVENTARIO.VER","INVENTARIO.VER","INVENTARIO.CONFIRMAR")
def perms(codes):
    values=[number(f"SELECT Id FROM Permisos WHERE Codigo='{g}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for g in codes]
    assert len(set(values))==len(codes)
    return values
agrants,bgrants=perms(acodes),perms(bcodes)
password=secrets.token_urlsafe(36)
ht=subprocess.run(["htpasswd","-niBC","12",user],input=password+"\n",text=True,capture_output=True,timeout=20,check=True)
hash_value=ht.stdout.strip().split(":",1)[1]
assert re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",hash_value)
stmts=["START TRANSACTION;"]
for side,n,grants in (("a",fixture_a,agrants),("b",fixture_b,bgrants)):
    stmts.extend([f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{n}',1,UTC_TIMESTAMP(),UTC_TIMESTAMP());",
        f"SET @e{side}=LAST_INSERT_ID();",
        f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{n}','{n.upper()}','Fixture temporal P2 QA',0,0,1,@e{side},1,0,UTC_TIMESTAMP());",
        f"SET @r{side}=LAST_INSERT_ID();"])
    stmts.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{side},{g});" for g in grants)
stmts.extend([f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{user}','{user}','{hash_value}',@ra,1,0,0,UTC_TIMESTAMP());",
    "SET @u=LAST_INSERT_ID();",
    "INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u,@ea,@ra,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()),(@u,@eb,@rb,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());",
    "COMMIT;","SELECT @ea,@eb;"])
def interrupted(signum,frame):
    raise RuntimeError("Interrupción de prueba P2")
signal.signal(signal.SIGTERM,interrupted)
signal.signal(signal.SIGINT,interrupted)
try:
    raw=sql("\n".join(stmts)).split("\t")
    assert len(raw)==2 and all(re.fullmatch(r"[1-9][0-9]*",x) for x in raw)
    ea,eb=map(int,raw)
    assert ea!=eb and not ({ea,eb}&{1,186}), "Empresa ajena"
    assert public()==before, "Cambio de identidad anterior"
    for table in ("Productos","ProductoVariantes","ExistenciasVariante","MovimientosInventario","ConteosInventario","AjustesInventario"):
        assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});")==0
    token=request("/auth/login","LOGIN",{"nombreUsuario":user,"password":password})["token"]
    for current in (ea,eb):
        member=request(f"/tenant-context/{current}","EMPRESA_SINTETICA",token=token,tenant=current)
        assert member["empresaId"]==current and member["esAdministrador"] is False
    identity()
    exercise(ea,eb,token,"P2"+rid)
    identity()
    assert public()==before
finally:
    revoke()
    assert public()==before
    print("QA_FN03_P2_LIVE_REVOCACION=PASS",flush=True)
