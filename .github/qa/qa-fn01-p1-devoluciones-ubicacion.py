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
assert os.environ.get("SOLQARYN_FN01_P1_LOCAL_FIXTURE") == "1"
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
    if status < 300:
        assert parsed.get("success") is True, stage
    print(f"QA_FN01_P1_API_STAGE={stage} http={status}", flush=True)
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
tag = "FN1U" + run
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
    VALUES ({tenant},NULL,2,@instante,'QA P3 FIFO',@instante,@instante);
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


_,p,v,w=seed(A,tag+"A")
_,pb,vb,wb=seed(B,tag+"B")
sql(f"""START TRANSACTION;
INSERT INTO UbicacionesAlmacen (AlmacenId,Codigo,Nombre,Tipo,Activa,Eliminado,FechaCreacion,FechaActualizacion)
VALUES ({w},'{tag}-BIN','Ubicación de prueba',5,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @u=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,UbicacionAlmacenId,
 StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion)
VALUES ({A},{v},{w},@u,0,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;""")
u=number(f"SELECT Id FROM UbicacionesAlmacen WHERE AlmacenId={w} AND Codigo='{tag}-BIN';")
proveedor=integer(api(A,"/proveedores","PROVEEDOR",{"nombre":"Proveedor "+tag},(200,201))["id"])
o=api(A,"/ordenes-compra","ORDEN",{"proveedorId":proveedor,"moneda":"HNL","detalles":[{
    "productoId":p,"productoVarianteId":v,"cantidadOrdenada":12,"precioUnitario":100}]},(200,201))
oi,od=integer(o["id"]),integer(o["detalles"][0]["id"])
for accion in ("enviar-aprobacion","aprobar"):
    api(A,f"/ordenes-compra/{oi}/{accion}",accion,{})
def recibir(label):
    r=api(A,"/recepciones-compra","REC_"+label,{"ordenCompraId":oi,"detalles":[{
        "ordenCompraDetalleId":od,"almacenId":w,"ubicacionAlmacenId":u,
        "cantidadRecibida":6,"cantidadDanada":0,"cantidadSobrante":0,"cantidadFaltante":0}]},(201,200))
    ri,rd=integer(r["id"]),integer(r["detalles"][0]["id"])
    api(A,f"/recepciones-compra/{ri}/confirmar","REC_CONF_"+label,{})
    return ri,rd
r1,d1=recibir("PRIMERA")
r2,d2=recibir("SEGUNDA")
assert r1!=r2 and d1!=d2
f=api(A,"/facturas-proveedor","FACTURA_COMUN",{"proveedorId":proveedor,"ordenCompraId":oi,
    "numeroFactura":tag+"-COMUN","moneda":"HNL","fechaEmisionUtc":datetime.now(timezone.utc).date().isoformat()+"T00:00:00Z",
    "detalles":[{"ordenCompraDetalleId":od,"cantidadFacturada":8,"precioUnitario":100,"descuento":0,"impuesto":0}]},(200,201))
fi=integer(f["id"])
api(A,f"/facturas-proveedor/{fi}/registrar","REGISTRADA",{})

def borrador(rec,detalle,q,label):
    item=api(A,"/devoluciones-proveedor",label,{"recepcionCompraId":rec,"facturaProveedorId":fi,
        "motivo":"Prueba aislada en ubicación", "detalles":[{"recepcionCompraDetalleId":detalle,"cantidad":q}]},(200,201))
    return integer(item["id"])
def confirmar(id_,label,codes=(200,)):
    return api(A,f"/devoluciones-proveedor/{id_}/confirmar",label,{},codes)
def físico(q):
    assert sql(f"SELECT StockFisico,StockReservado FROM ExistenciasVariante WHERE EmpresaId={A} AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId={u};")==f"{q}\t0"
    stock(A,v,w,0,0)
    stock(B,vb,wb,0,0)
def capas():
    return sql(f"""SELECT c.Id,c.MovimientoInventarioOrigenId,c.CantidadOriginal,c.CantidadRestante,c.CostoUnitario
        FROM CapasCostoInventario c JOIN ProductoVariantes p ON p.Id=c.ProductoVarianteId
        WHERE p.EmpresaId={A} AND c.ProductoVarianteId={v} AND c.AlmacenId={w} AND c.UbicacionAlmacenId={u}
        ORDER BY c.FechaOrigenUtc,c.Id;""")
def contabilidad():
    return sql(f"""SELECT COALESCE(SUM(m.Cantidad),0),COUNT(*),COUNT(a.Id)
        FROM MovimientosInventario m LEFT JOIN AsignacionesCostoMovimientoInventario a ON a.MovimientoInventarioId=m.Id
        WHERE m.EmpresaId={A} AND m.ProductoVarianteId={v} AND m.AlmacenId={w} AND m.UbicacionAlmacenId={u};""")
físico(12)
original=capas()
assert [int(line.split("\t")[3]) for line in original.splitlines()]==[6,6]
idr= [borrador(r1,d1,5,"DEV_PRIMERA"),borrador(r2,d2,5,"DEV_SEGUNDA")]
with ThreadPoolExecutor(max_workers=2) as pool:
    rr=list(pool.map(lambda id_: confirmar(id_,f"CARRERA_FACTURA_{id_}",(200,400,409,422)),idr))
assert sum(r is not None for r in rr)==1
ganador=next(integer(r["id"]) for r in rr if r is not None)
físico(7)
assert [int(line.split("\t")[3]) for line in capas().splitlines()]==[1,6]
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionProveedorId={ganador} AND Causa=13 AND AlmacenId={w} AND UbicacionAlmacenId={u};")==1
api(A,f"/devoluciones-proveedor/{ganador}/anular","ANULAR_EN_MISMA_UBICACION",{"motivo":"Prueba aislada"})
físico(12)
assert capas()==original

rid=borrador(r1,d1,3,"DEV_ROLLBACK_UBICACION")
antes=contabilidad()
sql(f"""DELIMITER //
CREATE TRIGGER QA_FN01_BLOQUEAR_DOCUMENTO BEFORE UPDATE ON DevolucionesProveedor
FOR EACH ROW BEGIN
IF OLD.Id={rid} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='QA_FN01_ROLLBACK_CONTROLADO'; END IF;
END//
DELIMITER ;""")
try:
    confirmar(rid,"ROLLBACK_UBICACION",(503,))
    assert sql(f"SELECT CAST(Estado AS CHAR) FROM DevolucionesProveedor WHERE Id={rid};") in ("1","Borrador")
    assert capas()==original and contabilidad()==antes
    assert number(f"""SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={A}
       AND Entidad='DevolucionProveedor' AND ReferenciaId={rid} AND Accion='Confirmar';""")==0
    físico(12)
finally:
    sql("DROP TRIGGER QA_FN01_BLOQUEAR_DOCUMENTO;")
print("QA_FN01_P1_UBICACION_FIFO=PASS ubicacion_real=1 raiz_intacta=1 factura_compartida_dos_recepciones=PASS restauracion_capas=PASS rollback_capas=PASS",flush=True)
