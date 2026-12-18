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
user="qap1live"+rid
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
                assert r.headers.get_all("X-Solqaryn-Frontend-Commit")==[FRONTEND_DEPLOYED], "SHA frontend"
                assert r.headers.get_all("X-Solqaryn-Environment")==["QA"], "Entorno"
    assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);").split("\t")==["solqaryn_qa","solqaryn_qa_user"]
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{name}' AND Activa=1;")==1

def empty():
    # A single old receipt has already been reversed through the API.
    # Preserve both movements and prove zero stock before using fresh variants.
    fixed=[
        ("Productos","Id=74 AND Cantidad=0",1),
        ("ProductoVariantes","Id=70 AND ProductoId=74 AND BINARY Sku='P1503046618902' AND Cantidad=0",1),
        ("ExistenciasVariante","ProductoVarianteId=70 AND StockFisico=0 AND StockReservado=0 AND StockTransito=0",1),
        ("MovimientosInventario","ProductoVarianteId=70 AND RecepcionCompraId=2 AND Causa IN (11,12)",2),
        ("RecepcionesCompra","Id=2 AND Estado=3",1),
    ]
    for table,where,want in fixed:
        assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={tenant};")==want, "Historial sintético distinto: "+table
        assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={tenant} AND ({where});")==want, "Evidencia conservada no coincide: "+table
    for table in ("Compras","Ventas"):
        assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId={tenant};")==0, "Movimientos no previstos: "+table
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={tenant} AND Activa=1;")==0, "Acceso temporal activo"
    assert number(f"SELECT COUNT(*) FROM AsignacionesCostoMovimientoInventario a JOIN MovimientosInventario m ON m.Id=a.MovimientoInventarioId WHERE m.EmpresaId={tenant};")==0
    print("QA_FN03_P1_REINTENTO_BASE_CONCILIADA=PASS recepcion=2 stock=0",flush=True)

def set_policy(method):
    assert method in (1,2,3)
    sql(f"""START TRANSACTION;
SET @current_live=UTC_TIMESTAMP(6);
UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@current_live WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
VALUES ({tenant},NULL,{method},@current_live,'Cambio temporal de política QA',@current_live,@current_live);
COMMIT;""")

def revoke():
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id SET e.Activa=0
WHERE e.EmpresaId={tenant} AND BINARY u.NombreUsuario='{user}';
UPDATE Usuarios SET Activo=0,Bloqueado=1 WHERE BINARY NombreUsuario='{user}';
UPDATE Roles SET Activo=0 WHERE EmpresaId={tenant} AND BINARY Nombre='{user}';
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{user}' AND Activo=1;")==0
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas e JOIN Usuarios u ON e.UsuarioId=u.Id WHERE e.EmpresaId={tenant} AND BINARY u.NombreUsuario='{user}' AND e.Activa=1;")==0

def exercise(metodo_nombre,token):
    escenarios={"fifo":(2,750,1280),"promedio":(1,750,1440),"estandar":(3,550,1320)}
    metodo,costo_compra,costo_venta=escenarios[metodo_nombre]
    mark="P1"+rid+str(metodo)
    code = "QA_" + mark
    paid = request("/metodos-pago", "EFECTIVO_FIXTURE", {
        "codigo": code, "nombre": "Efectivo QA " + mark, "tipo": "Efectivo", "activo": True,
        "orden": 0, "requiereReferencia": False, "requiereBanco": False, "permiteCambio": True
    }, token, tenant, (200, 201))
    assert paid["codigo"] == code and paid["activo"] is True
    data = sql(f"""START TRANSACTION;
    UPDATE Empresas SET Rtn='08011999000001',Direccion='Dirección QA aislada' WHERE Id={tenant} AND BINARY Nombre='qa-fn03-p1-0b10cbb2f690';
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

    api(f"/ventas/{vid}/confirmar", "VENTA_CONFIRMAR", {})
    api(f"/ventas/{vid}/confirmar", "VENTA_REINTENTO_CONFIRMAR", {}, (400, 409, 422))
    stock(8)
    check_move(f"VentaId={vid} AND Causa=2", 12, 20, 8, costo_venta)
    if metodo == 2:
        assert number(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId={tenant} AND Metodo=2 AND VigenteHastaUtc IS NULL;") == 1
        set_policy(3)
        assert number(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId={tenant} AND Metodo=3 AND VigenteHastaUtc IS NULL;") == 1
    api(f"/ventas/{vid}/anular", "VENTA_ANULAR", motivo)
    api(f"/ventas/{vid}/anular", "VENTA_REINTENTO_ANULAR", motivo)
    stock(20)
    check_move(f"VentaId={vid} AND Causa=6", 12, 8, 20, costo_venta)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE VentaId={vid} AND EmpresaId={tenant};") == 2
    assert number(f"SELECT COUNT(*) FROM FacturaPagos f JOIN Facturas a ON a.Id=f.FacturaId WHERE a.VentaId={vid};") == 0
    if metodo == 2:
        print('QA_FN03_P1_LIVE_REVERSION_ORIGINAL=PASS method_before=fifo method_now=estandar original=1280', flush=True)
    print(f"QA_FN03_P1_DIRECTOS=PASS method={metodo_nombre} compra={costo_compra} venta={costo_venta} stock=20 replay=no-duplicates payments=0 mysql=qa", flush=True)



identity()
empty()
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario='{user}';")==0
assert number(f"SELECT COUNT(*) FROM Roles WHERE BINARY Nombre='{user}';")==0
grants=("COMPRAS.VER","COMPRAS.CREAR","COMPRAS.CONFIRMAR","COMPRAS.APROBAR","COMPRAS.ANULAR",
        "VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.ANULAR","PROVEEDORES.CREAR",
        "METODOSPAGO.CREAR","MOVIMIENTOSINVENTARIO.VER")
ids=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in grants]
assert len(set(ids))==len(grants)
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
    request("/tenant-context/1","TENANT_AJENO_DENEGADO",token=token,tenant=1,codes=(403,404))
    print("QA_FN03_P1_LIVE_AISLAMIENTO=PASS",flush=True)
    for m in ("fifo","promedio","estandar"):
        identity()
        exercise(m,token)
    identity()
finally:
    revoke()
    print("QA_FN03_P1_LIVE_IDENTIDAD_REVOCADA=PASS",flush=True)
print("QA_FN03_P1_LIVE_DIRECTOS=PASS methods=3 payments=0 deployment="+DEPLOYED,flush=True)
