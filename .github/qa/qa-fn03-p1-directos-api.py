import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from uuid import uuid4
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
escenarios = {"fifo": (2, 750, 1280), "promedio": (1, 750, 1440), "estandar": (3, 550, 1320)}
metodo_nombre = os.environ["P1_DIRECT_METHOD"]
metodo, costo_compra, costo_venta = escenarios[metodo_nombre]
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
# Tenant B exists and has an authorized membership, rather than a nonexistent ID.
tenant_b = 2
sql("""START TRANSACTION;
INSERT INTO Empresas (Id,Nombre,Activa,FechaCreacion,FechaActualizacion)
SELECT 2,'CI Tenant B',1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
WHERE NOT EXISTS (SELECT 1 FROM Empresas WHERE Id=2);
UPDATE Empresas SET Activa=1 WHERE Id=2;
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT u.Id,2,u.RolId,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()
FROM Usuarios u WHERE u.NombreUsuario='e2e_admin'
AND NOT EXISTS (SELECT 1 FROM UsuarioEmpresas ue WHERE ue.UsuarioId=u.Id AND ue.EmpresaId=2);
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId SET ue.Activa=1
WHERE ue.EmpresaId=2 AND u.NombreUsuario='e2e_admin';
COMMIT;""")
# Refresh the session after adding the fixture membership.
token = request("/auth/login", "LOGIN_CON_DOS_MEMBRESIAS",
    {"nombreUsuario": "e2e_admin", "password": os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]
assert request(f"/tenant-context/{tenant_b}", "TENANT_B_VERIFICADO", token=token, tenant=tenant_b)["empresaId"] == tenant_b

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
VALUES ({tenant},@cat,'{mark}','','',1,0,120,160,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
VALUES ({tenant},@p,'{mark}',0,1,120,160,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},@v,@w,0,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @instante=UTC_TIMESTAMP(6);
UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@instante WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},NULL,{metodo},@instante,'QA flujo directo sin histórico ni saldo inicial',@instante,@instante);
INSERT INTO CostosEstandarInventario (ProductoVarianteId,CostoUnitario,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
SELECT @v,110,@instante,'Estándar sintético QA',@instante,@instante WHERE {metodo}=3;
COMMIT;
SELECT @cliente,@p,@v,@w;""").split("\t")
assert len(data) == 4 and all(v.isdigit() and int(v) > 0 for v in data), "Fixture incompleto"
client, prod, variante, almacen = map(int, data)
def api(url, stage, payload=None, codes=(200,), idem=None):
    return request(url, stage, payload, token, tenant, codes, idem)
def stock(expected):
    assert number(f"""SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={tenant}
      AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND UbicacionAlmacenId IS NULL
      AND StockFisico={expected} AND StockReservado=0;""") == 1

def check_move(where, qty, before, after, amount):
    movement = number(f"""SELECT Id FROM MovimientosInventario WHERE EmpresaId={tenant} AND {where}
      AND ProductoVarianteId={variante} AND AlmacenId={almacen} AND UbicacionAlmacenId IS NULL
      AND Cantidad={qty} AND StockAnterior={before} AND StockNuevo={after};""")
    assert number(f"""SELECT COUNT(*) FROM (SELECT MovimientoInventarioId
      FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={movement}
      AND ProductoVarianteId={variante} AND Metodo={metodo} GROUP BY MovimientoInventarioId
      HAVING SUM(Cantidad)={qty} AND SUM(Cantidad*CostoUnitario)={amount}) comprobar;""") == 1
    assert any(m["id"] == movement for m in api(f"/inventario/movimientos?productoId={prod}", "KARDEX"))
    return movement

assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant_b};") == 0
stock(0)
def proyeccion(expected):
    assert number(f"SELECT Cantidad FROM ProductoVariantes WHERE Id={variante} AND EmpresaId={tenant};") == expected
    assert number(f"SELECT Cantidad FROM Productos WHERE Id={prod} AND EmpresaId={tenant};") == expected

proyeccion(0)
proveedor = api("/proveedores", "PROVEEDOR_RECEPCION_FIXTURE", {"nombre": "Proveedor recepción " + mark}, (200, 201))
orden_payload = {"proveedorId": integer(proveedor["id"]), "moneda": "HNL", "detalles": [
    {"productoId": prod, "productoVarianteId": variante, "cantidadOrdenada": 10, "precioUnitario": 100}]}
orden_clave = "qa-p1-orden-" + mark.lower()
orden = api("/ordenes-compra", "ORDEN_RECEPCION_BORRADOR", orden_payload, (200, 201), idem=orden_clave)
assert api("/ordenes-compra", "ORDEN_RECEPCION_REPLAY", orden_payload, (200, 201), idem=orden_clave)["id"] == orden["id"]
orden_id = integer(orden["id"])
detalle_id = integer(orden["detalles"][0]["id"])
for transicion in ("enviar-aprobacion", "aprobar"):
    api(f"/ordenes-compra/{orden_id}/{transicion}", "ORDEN_" + transicion.upper(), {})
rec_payload = {"ordenCompraId": orden_id, "detalles": [{"ordenCompraDetalleId": detalle_id,
    "almacenId": almacen, "cantidadRecibida": 10, "cantidadDanada": 0, "cantidadSobrante": 0, "cantidadFaltante": 0}]}
rec_clave = "qa-p1-recepcion-" + mark.lower()
rec = api("/recepciones-compra", "RECEPCION_BORRADOR", rec_payload, (200, 201), idem=rec_clave)
assert api("/recepciones-compra", "RECEPCION_BORRADOR_REPLAY", rec_payload, (200, 201), idem=rec_clave)["id"] == rec["id"]
rec_id = integer(rec["id"])
api(f"/recepciones-compra/{rec_id}/confirmar", "RECEPCION_CONFIRMAR", {})
api(f"/recepciones-compra/{rec_id}/confirmar", "RECEPCION_CONFIRMAR_REPLAY", {})
stock(10)
proyeccion(10)
recepcion_costo = 1100 if metodo == 3 else 1000
check_move(f"RecepcionCompraId={rec_id} AND Causa=11", 10, 0, 10, recepcion_costo)
api(f"/recepciones-compra/{rec_id}/anular", "RECEPCION_ANULAR", {"motivo": "Reversión QA sin movimientos posteriores"})
api(f"/recepciones-compra/{rec_id}/anular", "RECEPCION_ANULAR_REPLAY", {"motivo": "Reversión QA sin movimientos posteriores"})
stock(0)
proyeccion(0)
check_move(f"RecepcionCompraId={rec_id} AND Causa=12", 10, 10, 0, recepcion_costo)
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant} AND RecepcionCompraId={rec_id};") == 2
print("QA_FN03_P1_PROYECCION=PASS physical=0-to-10-to-0 aggregate=0-to-10-to-0 replay=no-writes", flush=True)
for pos, (qty, precio) in enumerate(((10, 100), (10, 140)), 1):
    entrada = api("/compras", f"COMPRA_BASE_{pos}",
        {"proveedorNombre": "Proveedor sintético " + mark, "metodoPago": code, "estadoPago": "Pendiente",
         "detalles": [{"productoId": prod, "productoVarianteId": variante, "almacenId": almacen,
             "cantidad": qty, "costoUnitario": precio}]}, (200, 201))
    entrada_id = integer(entrada["id"])
    api(f"/compras/{entrada_id}/confirmar", f"COMPRA_BASE_CONFIRMADA_{pos}", {})
    stock(pos * 10)
    check_move(f"CompraId={entrada_id} AND Causa=1", qty, (pos - 1) * 10, pos * 10,
        qty * (110 if metodo == 3 else precio))
stock(20)
compra_body = {"proveedorNombre": "Proveedor sintético " + mark, "metodoPago": code, "estadoPago": "Pendiente",
    "detalles": [{"productoId": prod, "productoVarianteId": variante, "almacenId": almacen, "cantidad": 5, "costoUnitario": 150}]}
compra = api("/compras", "COMPRA_BORRADOR_CON_ALMACEN", compra_body, (200, 201))
cid = integer(compra["id"])
assert api(f"/compras/{cid}", "COMPRA_RELECTURA")["detalles"][0]["almacenId"] == almacen
request(f"/compras/{cid}/confirmar", "COMPRA_AJENA_DENEGADA", {}, token, tenant_b, (403, 404))
api(f"/compras/{cid}/confirmar", "COMPRA_CONFIRMAR", {})
api(f"/compras/{cid}/confirmar", "COMPRA_REINTENTO_CONFIRMAR", {}, (400, 409, 422))
stock(25)
entrada = check_move(f"CompraId={cid} AND Causa=1", 5, 20, 25, costo_compra)
motivo = {"motivoAnulacion": "Reversión QA del documento interno"}
api(f"/compras/{cid}/anular", "COMPRA_ANULAR", motivo)
api(f"/compras/{cid}/anular", "COMPRA_REINTENTO_ANULAR", motivo)
stock(20)
salida = check_move(f"CompraId={cid} AND Causa=5", 5, 25, 20, costo_compra)
assert entrada != salida
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE CompraId={cid} AND EmpresaId={tenant};") == 2
sin_almacen = api("/ventas", "VENTA_BORRADOR_SIN_ALMACEN", {"clienteId": client, "metodoPago": code, "estadoPago": "Pendiente", "envioExonerado": True, "motivoExoneracionEnvio": "Retiro en mostrador QA",
    "detalles": [{"productoId": prod, "productoVarianteId": variante, "cantidad": 12, "precioUnitario": 160}]}, (200, 201))
sid = integer(sin_almacen["id"])
api(f"/ventas/{sid}/confirmar", "VENTA_SIN_ALMACEN_RECHAZADA", {}, (400, 409, 422))
stock(20)
venta_body = {"clienteId": client, "metodoPago": code, "estadoPago": "Pendiente", "envioExonerado": True, "motivoExoneracionEnvio": "Retiro en mostrador QA",
    "detalles": [{"productoId": prod, "productoVarianteId": variante, "almacenId": almacen, "cantidad": 12, "precioUnitario": 160}]}
venta = api("/ventas", "VENTA_BORRADOR_CON_ALMACEN", venta_body, (200, 201))
vid = integer(venta["id"])
assert api(f"/ventas/{vid}", "VENTA_RELECTURA")["detalles"][0]["almacenId"] == almacen
request(f"/ventas/{vid}/confirmar", "VENTA_AJENA_DENEGADA", {}, token, tenant_b, (403, 404))
api(f"/ventas/{vid}/confirmar", "VENTA_CONFIRMAR", {})
api(f"/ventas/{vid}/confirmar", "VENTA_REINTENTO_CONFIRMAR", {}, (400, 409, 422))
stock(8)
check_move(f"VentaId={vid} AND Causa=2", 12, 20, 8, costo_venta)
api(f"/ventas/{vid}/anular", "VENTA_ANULAR", motivo)
api(f"/ventas/{vid}/anular", "VENTA_REINTENTO_ANULAR", motivo)
stock(20)
check_move(f"VentaId={vid} AND Causa=6", 12, 8, 20, costo_venta)
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant};") == 2
assert number(f"SELECT COUNT(*) FROM FacturaPagos f JOIN Facturas a ON a.Id=f.FacturaId WHERE a.VentaId={vid};") == 0
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant_b};") == 0
print(f"QA_FN03_P1_DIRECTOS=PASS method={metodo_nombre} compra={costo_compra} venta={costo_venta} stock=20 replay=no-duplicates payments=0 mysql=ephemeral", flush=True)

# Isolated accounting guard: actual internal payment record in disposable MySQL only.
# No gateway call, refund, external transfer or QA environment.
pagada = api("/ventas", "VENTA_GUARDA_BORRADOR", venta_body, (200, 201))
pagada_id = integer(pagada["id"])
emitida = api(f"/ventas/{pagada_id}/confirmar", "VENTA_GUARDA_CONFIRMAR", {})
factura_pagada = integer(emitida["facturaId"])
stock(8)
pendiente = api(f"/facturas/{factura_pagada}", "FACTURA_GUARDA")
total_pendiente = pendiente["saldoPendiente"]
assert isinstance(total_pendiente, (int, Decimal)) and total_pendiente > 0
cobrada = api(f"/facturas/{factura_pagada}/pagos", "COBRO_INTERNO_FIXTURE",
    {"claveIdempotencia": str(uuid4()), "saldoEsperado": float(total_pendiente),
     "monto": float(total_pendiente), "metodoPago": code})
assert cobrada["saldoPendiente"] == 0
api(f"/ventas/{pagada_id}/anular", "REVERSION_DE_PAGADA_RECHAZADA", motivo, (400, 409, 422))
stock(8)
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={tenant} AND VentaId={pagada_id} AND Causa=6;") == 0
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={factura_pagada};") == 1
assert number(f"SELECT COUNT(*) FROM Facturas WHERE Id={factura_pagada} AND FechaAnulacion IS NULL;") == 1
print("QA_FN03_P1_GUARDA_PAGO=PASS route=venta-directa stock=unchanged reversal=denied", flush=True)
