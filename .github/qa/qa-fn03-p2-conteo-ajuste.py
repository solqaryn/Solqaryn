import json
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
assert os.environ.get("SOLQARYN_FN03_COMBINED_FIXTURE") == "1"
assert os.environ.get("PHASE7_API_URL") == "http://127.0.0.1:5005"
assert os.environ.get("ConnectionStrings__DefaultConnection") == "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;"
container = os.environ["P1_MYSQL_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container)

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
    if status < 300:
        assert parsed.get("success") is True, stage
    print(f"QA_P2_API_STAGE={stage} http={status}", flush=True)
    return parsed.get("data")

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
tenant = 1
mark = "P2API" + os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"P2API[0-9]+", mark)
assert number("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;") == 1
# Same local-only bootstrap as frontend/e2e/tenant-bootstrap.ts, before exercise of the real API.
sql("""START TRANSACTION;
INSERT INTO Empresas (Id,Nombre,Activa,FechaCreacion,FechaActualizacion)
SELECT 1,'CI Tenant 1',1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
WHERE NOT EXISTS (SELECT 1 FROM Empresas WHERE Id=1);
UPDATE Empresas SET Activa=1,FechaActualizacion=UTC_TIMESTAMP() WHERE Id=1;
UPDATE UsuarioEmpresas ue INNER JOIN Usuarios u ON u.Id=ue.UsuarioId
SET ue.RolId=u.RolId,ue.Activa=1,ue.FechaActualizacion=UTC_TIMESTAMP()
WHERE u.NombreUsuario='e2e_admin' AND ue.EmpresaId=1;
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT u.Id,1,u.RolId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
FROM Usuarios u WHERE u.NombreUsuario='e2e_admin'
AND NOT EXISTS (SELECT 1 FROM UsuarioEmpresas ue WHERE ue.UsuarioId=u.Id AND ue.EmpresaId=1);
COMMIT;""")
assert number("""SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId
JOIN Empresas e ON e.Id=ue.EmpresaId WHERE u.NombreUsuario='e2e_admin'
AND ue.EmpresaId=1 AND ue.Activa=1 AND e.Activa=1;""") == 1
print("QA_P2_FIXTURE_MEMBERSHIP=PASS", flush=True)

tenant_b = 2
sql("""START TRANSACTION;
INSERT INTO Empresas (Id,Nombre,Activa,FechaCreacion,FechaActualizacion)
SELECT 2,'CI P2 Tenant B',1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
WHERE NOT EXISTS (SELECT 1 FROM Empresas WHERE Id=2);
UPDATE Empresas SET Activa=1 WHERE Id=2;
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT u.Id,2,u.RolId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
FROM Usuarios u WHERE u.NombreUsuario='e2e_admin'
AND NOT EXISTS (SELECT 1 FROM UsuarioEmpresas ue WHERE ue.UsuarioId=u.Id AND ue.EmpresaId=2);
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId SET ue.Activa=1
WHERE ue.EmpresaId=2 AND u.NombreUsuario='e2e_admin';
COMMIT;""")
token = request("/auth/login", "LOGIN",
    {"nombreUsuario": "e2e_admin", "password": os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]
assert request(f"/tenant-context/{tenant}", "TENANT_VERIFICADO", token=token, tenant=tenant)["empresaId"] == tenant
assert request(f"/tenant-context/{tenant_b}", "TENANT_B_VERIFICADO", token=token, tenant=tenant_b)["empresaId"] == tenant_b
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
print("QA_FN03_P2=PASS stock=12-to-9 source=conteo-ajuste kdx=1 replay=no-writes mysql=ephemeral", flush=True)
