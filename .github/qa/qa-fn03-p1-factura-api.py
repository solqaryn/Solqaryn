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
assert os.environ.get("SOLQARYN_P1_API_FIXTURE") == "1"
assert os.environ.get("PHASE7_API_URL") == "http://127.0.0.1:5005"
assert os.environ.get("ConnectionStrings__DefaultConnection") == "Server=127.0.0.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=qa-local-fixture-only;SslMode=Required;"
container = os.environ["P1_MYSQL_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,)):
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
    req = urllib.request.Request("http://127.0.0.1:5005" + path, raw, headers=headers)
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
    print(f"QA_P1_API_STAGE={stage} http={status}", flush=True)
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
mark = "P1API" + os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"P1API[0-9]+", mark)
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
print("QA_P1_FIXTURE_MEMBERSHIP=PASS", flush=True)

token = request("/auth/login", "LOGIN",
    {"nombreUsuario": "e2e_admin", "password": os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]
assert request(f"/tenant-context/{tenant}", "TENANT_VERIFICADO", token=token, tenant=tenant)["empresaId"] == tenant
code = "QA_" + mark
paid = request("/metodos-pago", "EFECTIVO_FIXTURE", {
    "codigo": code, "nombre": "Efectivo QA " + mark, "tipo": "Efectivo", "activo": True,
    "orden": 0, "requiereReferencia": False, "requiereBanco": False, "permiteCambio": True
}, token, tenant, (200, 201))
assert paid["codigo"] == code and paid["activo"] is True
data = sql(f"""START TRANSACTION;
UPDATE Empresas SET Rtn='08011999000001',Direccion='Dirección QA aislada' WHERE Id={tenant};
INSERT INTO ConfigEmpresas (EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion)
VALUES ({tenant},'HNL','America/Tegucigalpa','{{}}','{{}}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
ON DUPLICATE KEY UPDATE Moneda='HNL';
INSERT INTO TipoClientes (EmpresaId,Codigo,Nombre,NombreNormalizado,ColorHex,EsSistema,Activo,Eliminado,Orden,EsPredeterminado,FechaCreacion,FechaActualizacion)
VALUES ({tenant},'{mark}','{mark}','{mark}','#FFFFFF',0,1,0,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @tipo=LAST_INSERT_ID();
INSERT INTO Clientes (EmpresaId,TipoClienteId,Nombre,Activo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},@tipo,'{mark}',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @cliente=LAST_INSERT_ID();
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
VALUES ({tenant},@cat,'{mark}','','',1,20,120,160,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
VALUES ({tenant},@p,'{mark}',20,1,120,160,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},@v,@w,20,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @instante=UTC_TIMESTAMP(6);
UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@instante WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},NULL,2,@instante,'QA API fixture FIFO',@instante,@instante);
INSERT INTO CapasCostoInventario (ProductoVarianteId,AlmacenId,EsApertura,MotivoApertura,CantidadOriginal,CantidadRestante,CostoUnitario,FechaOrigenUtc,CorrelationId,FechaCreacion,FechaActualizacion)
VALUES (@v,@w,1,'Apertura sintética QA: capa 1',10,10,100,@instante,'{mark}-a',@instante,@instante),
       (@v,@w,1,'Apertura sintética QA: capa 2',10,10,140,DATE_ADD(@instante, INTERVAL 1 MICROSECOND),'{mark}-b',@instante,@instante);
COMMIT;
SELECT @cliente,@p,@v,@w;""").split("\t")
assert len(data) == 4 and all(v.isdigit() and int(v) > 0 for v in data), "Fixture incompleto"
client, prod, variante, almacen = map(int, data)
def api(url, stage, payload=None, codes=(200,)):
    return request(url, stage, payload, token, tenant, codes)
doc = api("/cotizaciones", "COTIZACION",
          {"clienteId": client, "observaciones": mark, "detalles": [
              {"productoId": prod, "productoVarianteId": variante, "cantidad": 12, "precioUnitario": 160}]}, (201,))
cot = integer(doc["id"])
for transition in ("enviar", "aceptar", "convertir"):
    api(f"/cotizaciones/{cot}/{transition}", "COT_" + transition.upper(), {})
pedido = number(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={tenant} AND CotizacionId={cot} AND ClienteId={client};")
route = f"/pedidos-venta/{pedido}"
antes = api(route, "PEDIDO_ORIGINAL")
expected = antes["total"]
assert isinstance(expected, (int, Decimal)) and expected > 0
api(route + "/confirmar", "RESERVA_AUTORIZADA",
    {"asignaciones": [{"productoVarianteId": variante, "almacenId": almacen, "cantidad": 12}]})
req = {"metodoPago": code, "totalEsperado": float(expected)}
api(route + "/facturar", "TOTAL_INCORRECTO_RECHAZADO", {**req, "totalEsperado": float(expected + 1)}, (400, 409, 422))
venta = api(route + "/facturar", "FACTURA_INTERNA_FIFO", req)
vid, fid = integer(venta["id"]), integer(venta["facturaId"])
repeat = api(route + "/facturar", "FACTURA_REINTENTO", req)
assert repeat["id"] == vid and repeat["facturaId"] == fid
factura = api(f"/facturas/{fid}", "FACTURA_RELECTURA")
assert factura["total"] == factura["saldoPendiente"] == expected
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};") == 0
assert number(f"SELECT COUNT(*) FROM Ventas WHERE Id={vid} AND EmpresaId={tenant} AND CostoTotal=1280 AND UtilidadBruta=640;") == 1
mid = number(f"""SELECT Id FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant}
AND Causa=2 AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND Cantidad=12
AND StockAnterior=20 AND StockNuevo=8 AND CostoUnitario=106.67;""")
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant};") == 1
assert number(f"""SELECT COUNT(*) FROM (
SELECT MovimientoInventarioId FROM AsignacionesCostoMovimientoInventario
WHERE MovimientoInventarioId={mid} AND ProductoVarianteId={variante} AND Metodo=2
GROUP BY MovimientoInventarioId HAVING COUNT(*)=2 AND SUM(Cantidad)=12 AND SUM(Cantidad*CostoUnitario)=1280) x;""") == 1
assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={tenant} AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND StockFisico=8 AND StockReservado=0;") == 1
assert sql(f"SELECT CantidadRestante FROM CapasCostoInventario WHERE ProductoVarianteId={variante} ORDER BY FechaOrigenUtc, Id;").splitlines() == ["0", "8"]
kardex = api(f"/inventario/movimientos?productoId={prod}", "KARDEX_RELECTURA")
assert any(m.get("id") == mid for m in kardex), "Kardex no devolvió el movimiento confirmado"
request(route + "/facturar", "SIN_MEMBRESIA_RECHAZADO", req, token, tenant + 1000, (403, 404))
# Change the policy only in the disposable fixture, after the original invoice.
sql(f"""START TRANSACTION;
SET @cambio=UTC_TIMESTAMP(6);
UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@cambio WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},NULL,3,@cambio,'Cambio a estándar para probar reversión',@cambio,@cambio);
COMMIT;""")
assert number(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL AND Metodo=3;") == 1
anular = f"/ventas/{vid}/anular"
motivo = {"motivoAnulacion": "QA: revertir factura interna sin pagos"}
request(anular, "ANULACION_SIN_MEMBRESIA_RECHAZADA", motivo, token, tenant + 1000, (403, 404))
api(anular, "ANULACION_REAL_COSTO_ORIGINAL", motivo)
api(anular, "ANULACION_REINTENTO", motivo)
api(anular, "ANULACION_OTRO_MOTIVO_RECHAZADA", {"motivoAnulacion": "Otro motivo QA"}, (400, 409, 422))
api(route + "/facturar", "REFACTURACION_RECHAZADA", req, (400, 409, 422))
assert number(f"SELECT COUNT(*) FROM Facturas WHERE Id={fid} AND SaldoPendiente=0 AND TotalPagado=0 AND FechaAnulacion IS NOT NULL;") == 1
assert number(f"SELECT COUNT(*) FROM Ventas WHERE Id={vid} AND EmpresaId={tenant} AND CostoTotal=1280 AND FechaAnulacion IS NOT NULL;") == 1
assert number(f"SELECT COUNT(*) FROM PedidosVenta WHERE Id={pedido} AND EmpresaId={tenant} AND FechaAnulacion IS NOT NULL;") == 1
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};") == 0
rid = number(f"""SELECT Id FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant} AND Causa=6
AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND Cantidad=12 AND StockAnterior=8 AND StockNuevo=20;""")
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant};") == 2
assert number(f"""SELECT COUNT(*) FROM (
SELECT MovimientoInventarioId FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={rid}
AND ProductoVarianteId={variante} AND Metodo=2 GROUP BY MovimientoInventarioId
HAVING COUNT(*)=2 AND SUM(Cantidad)=12 AND SUM(Cantidad * CostoUnitario)=1280) x;""") == 1
originales = sql(f"SELECT CapaCostoInventarioId,Cantidad,CostoUnitario FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={mid} ORDER BY CapaCostoInventarioId;")
reversadas = sql(f"SELECT CapaCostoInventarioId,Cantidad,CostoUnitario FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={rid} ORDER BY CapaCostoInventarioId;")
assert originales and originales == reversadas
assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={tenant} AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND StockFisico=20 AND StockReservado=0;") == 1
assert sql(f"SELECT CantidadRestante FROM CapasCostoInventario WHERE ProductoVarianteId={variante} ORDER BY FechaOrigenUtc,Id;").splitlines() == ["10","10"]
assert number(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid} AND Estado='Anulado' AND Tipo='Ingreso' AND Categoria='Venta';") == 1
assert number(f"SELECT COUNT(*) FROM MovimientosFinancieros WHERE VentaId={vid};") == 1
movimientos = api(f"/inventario/movimientos?productoId={prod}", "KARDEX_REVERSION")
assert {mid, rid}.issubset({m.get("id") for m in movimientos})
print("QA_FN03_P1_REVERSION_HTTP=PASS original=FIFO current=ESTANDAR restored=1280 stock=20 replay=true payments=0 mysql=ephemeral", flush=True)
