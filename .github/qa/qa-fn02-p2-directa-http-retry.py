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
assert os.environ.get("SOLQARYN_P3_API_FIXTURE") == "1"
assert os.environ.get("SOLQARYN_FN02_P2_LOCAL_FIXTURE") == "1"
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
    ), "Ruta local no autorizada para la prueba"
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if tenant:
        headers["X-Empresa-Id"] = str(tenant)
    if payload is not None and path in {"/ordenes-compra", "/recepciones-compra", "/devoluciones-clientes"}:
        assert type(tenant) is int and tenant > 0
        run_id = os.environ["GITHUB_RUN_ID"]
        assert re.fullmatch(r"[0-9]+", run_id)
        headers["Idempotency-Key"] = f"qa-p2-{run_id}-{tenant}-{path[1:]}-{stage}"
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
    print(f"QA_FN02_P2_API_STAGE={stage} http={status}", flush=True)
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

# Las dos empresas y sus membresías se provisionan en el MySQL local.
# Ninguna asignación, partida, reserva, factura o movimiento se siembra directamente.
run = os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]+", run)
tag = "P3" + run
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
def seed(tenant, mark):
    data = sql(f"""START TRANSACTION;
    UPDATE Empresas SET Rtn=CONCAT('08011999',LPAD({tenant},6,'0')),Direccion='Dirección QA aislada' WHERE Id={tenant};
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
    VALUES ({tenant},@cat,'{mark}','','',1,0,100,160,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @p=LAST_INSERT_ID();
    INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@p,'{mark}',0,1,100,160,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @v=LAST_INSERT_ID();
    INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},@v,@w,0,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
    SET @instante=UTC_TIMESTAMP(6);
    UPDATE PoliticasCosteoInventario SET VigenteHastaUtc=@instante WHERE EmpresaId={tenant} AND VigenteHastaUtc IS NULL;
    INSERT INTO PoliticasCosteoInventario (EmpresaId,EmpresaConfiguracionId,Metodo,VigenteDesdeUtc,Motivo,FechaCreacion,FechaActualizacion)
    VALUES ({tenant},NULL,1,@instante,'QA P2 Promedio',@instante,@instante);
    COMMIT;
    SELECT @cliente,@p,@v,@w;""").split("\t")
    assert len(data) == 4 and all(v.isdigit() and int(v) > 0 for v in data), "Fixture incompleto"
    return tuple(map(int, data))
def api(tenant, path, label, payload=None, codes=(200,), method=None):
    return request(path,label,payload,token,tenant,codes,method)
def ids(s, length):
    xs=s.split("\t")
    assert len(xs)==length and all(re.fullmatch(r"[1-9][0-9]*",x) for x in xs), s
    return tuple(map(int,xs))
def stock(t,v,w,physical,reserved):
    assert sql(f"SELECT StockFisico,StockReservado FROM ExistenciasVariante WHERE EmpresaId={t} AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId IS NULL;")==f"{physical}\t{reserved}"

cliente,producto,variante,almacen=seed(A,tag+"D")
code="QA_"+tag
api(A,"/metodos-pago","METODO_INTERNO",{"codigo":code,"nombre":"Efectivo "+tag,"tipo":"Efectivo","activo":True,"orden":0,"requiereReferencia":False,"requiereBanco":False,"permiteCambio":True},(200,201))
for pos, precio in enumerate((100,140),1):
    compra=api(A,"/compras",f"COMPRA_DIRECTA_{pos}",{"proveedorNombre":"Proveedor "+tag,"metodoPago":code,
        "estadoPago":"Pendiente","detalles":[{"productoId":producto,"productoVarianteId":variante,
        "almacenId":almacen,"cantidad":10,"costoUnitario":precio}]},(200,201))
    api(A,f"/compras/{integer(compra['id'])}/confirmar",f"ENTRADA_{pos}",{})
stock(A,variante,almacen,20,0)
venta=api(A,"/ventas","VENTA_DIRECTA",{"clienteId":cliente,"metodoPago":code,"estadoPago":"Pendiente",
    "envioExonerado":True,"motivoExoneracionEnvio":"QA retiro",
    "detalles":[{"productoId":producto,"productoVarianteId":variante,"almacenId":almacen,"cantidad":12,"precioUnitario":160}]},(200,201))
vid=integer(venta["id"])
confirmada=api(A,f"/ventas/{vid}/confirmar","VENTA_CONFIRMADA",{})
fid=number(f"SELECT Id FROM Facturas WHERE VentaId={vid} AND EmpresaId={A};")
stock(A,variante,almacen,8,0)
linea=number(f"SELECT Id FROM VentaDetalles WHERE VentaId={vid} AND ProductoVarianteId={variante};")
salida=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND Causa=2 AND Cantidad=12;")
costo=lambda m: Decimal(sql(f"SELECT SUM(Cantidad*CostoUnitario) FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={m};"))
assert costo(salida)==Decimal(1440)
sucursal=number(f"SELECT SucursalId FROM Almacenes WHERE Id={almacen};")
q=integer(api(A,"/almacenes","CUARENTENA_DIRECTA",{"sucursalId":sucursal,"codigo":"Q"+tag,"nombre":"Cuarentena "+tag,"tipo":"Cuarentena","activo":True},(200,201))["id"])
devolucion=api(A,"/devoluciones-clientes","BORRADOR_PARCIAL_DIRECTO",{"ventaId":vid,"facturaId":fid,
    "detalles":[{"ventaDetalleId":linea,"cantidad":2,"resolucion":2}]},(201,))
did=integer(devolucion["id"])
det=integer(devolucion["detalles"][0]["id"])
ruta=f"/devoluciones-clientes/{did}"
assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={A} AND ProductoVarianteId={variante} AND AlmacenId={q};")==0
opc=api(A,ruta+"/opciones-fisicas","VER_DESTINOS_DIRECTOS")
assert opc["habilitada"] and opc["lineas"][0]["detalleId"]==det and not opc["lineas"][0]["requiereTraza"]
disposiciones={"lineas":[{"devolucionDetalleId":det,"disposicion":1,"cantidad":1},{"devolucionDetalleId":det,
    "disposicion":2,"cantidad":1,"almacenCuarentenaId":q}]}
api(A,ruta+"/confirmar","REINGRESO_MIXTO_PROMEDIO",disposiciones)
api(A,ruta+"/confirmar","REINGRESO_MIXTO_REINTENTO",disposiciones)
stock(A,variante,almacen,9,0)
stock(A,variante,q,1,0)
assert number(f"SELECT Cantidad FROM ProductoVariantes WHERE Id={variante};")==9
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE DevolucionClienteId={did} AND EmpresaId={A} AND Causa=15;")==2
ids_mov=tuple(map(int,sql(f"SELECT Id FROM MovimientosInventario WHERE DevolucionClienteId={did} AND EmpresaId={A} AND Causa=15 ORDER BY Id;").splitlines()))
assert len(ids_mov)==2 and all(costo(m)==Decimal(120) for m in ids_mov)
api(A,"/devoluciones-clientes","EXCESO_ACUMULADO_RECHAZADO",{"ventaId":vid,"facturaId":fid,
    "detalles":[{"ventaDetalleId":linea,"cantidad":11,"resolucion":2}]},(400,409,422))
api(B,ruta+"/anular","AISLAMIENTO_DIRECTO",{"motivo":"QA no debe acceder"},(403,404))
api(A,ruta+"/anular","ANULA_PARCIAL",{"motivo":"QA devolución parcial Promedio"})
api(A,ruta+"/anular","ANULA_PARCIAL_REINTENTO",{"motivo":"QA devolución parcial Promedio"})
stock(A,variante,almacen,8,0)
stock(A,variante,q,0,0)
assert number(f"SELECT Cantidad FROM ProductoVariantes WHERE Id={variante};")==8
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE DevolucionClienteId={did} AND EmpresaId={A} AND Causa=16;")==2
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};")==0
print("QA_FN02_P2_DIRECTA_HTTP=PASS Promedio=120 parcial=2 exceso_rechazado=1 cuarentena_sin_proyeccion=1 pagos=0",flush=True)
