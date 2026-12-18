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
tag = "FN1" + run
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

def expediente(t, suffix, cantidad, trazable=False):
    mark=tag+suffix
    assert api(t,f"/tenant-context/{t}","CONTEXTO_"+suffix)["empresaId"]==t
    _,p,v,w=seed(t,mark)
    lots=[]
    if trazable:
        cfg=api(t,f"/trazabilidad-inventario/variantes/{v}/configuracion","POLITICA_"+suffix,
            {"controlaLote":True,"controlaNumeroSerie":True},method="PUT")
        assert cfg["controlaLote"] and cfg["controlaNumeroSerie"]
        lot=integer(api(t,"/trazabilidad-inventario/lotes","LOTE_"+suffix,
            {"productoVarianteId":v,"codigo":mark+"-L"},(201,))["id"])
        for k in range(cantidad):
            serie=integer(api(t,"/trazabilidad-inventario/series","SERIE_"+suffix,
                {"productoVarianteId":v,"loteInventarioId":lot,"numeroSerie":mark+"-S"+str(k)},(201,))["id"])
            lots.append({"loteId":lot,"serieId":serie,"cantidad":1})
    pro=integer(api(t,"/proveedores","PROVEEDOR_"+suffix,{"nombre":"Proveedor "+mark},(200,201))["id"])
    o=api(t,"/ordenes-compra","ORDEN_"+suffix,{"proveedorId":pro,"moneda":"HNL",
        "detalles":[{"productoId":p,"productoVarianteId":v,"cantidadOrdenada":cantidad,"precioUnitario":100}]},(201,200))
    oi,od=integer(o["id"]),integer(o["detalles"][0]["id"])
    for accion in ("enviar-aprobacion","aprobar"):
        api(t,f"/ordenes-compra/{oi}/{accion}",accion,{})
    rec=api(t,"/recepciones-compra","RECEPCION_"+suffix,{"ordenCompraId":oi,"detalles":[{
        "ordenCompraDetalleId":od,"almacenId":w,"cantidadRecibida":cantidad,"cantidadDanada":0,
        "cantidadSobrante":0,"cantidadFaltante":0}]},(200,201))
    ri,rd=integer(rec["id"]),integer(rec["detalles"][0]["id"])
    re=api(t,f"/recepciones-compra/{ri}/confirmar","REC_CONFIRMAR_"+suffix,
        {"detalles":[{"recepcionCompraDetalleId":rd,"partidas":lots}]} if trazable else {})
    stock(t,v,w,cantidad,0)
    factura=api(t,"/facturas-proveedor","FACTURA_"+suffix,{"proveedorId":pro,"ordenCompraId":oi,
        "numeroFactura":mark+"-F","moneda":"HNL","fechaEmisionUtc":datetime.now(timezone.utc).date().isoformat()+"T00:00:00Z",
        "detalles":[{"ordenCompraDetalleId":od,"cantidadFacturada":cantidad,"precioUnitario":100,"descuento":0,"impuesto":0}]},(200,201))
    fi=integer(factura["id"])
    api(t,f"/facturas-proveedor/{fi}/registrar","FACTURA_REGISTRO_"+suffix,{})
    return (p,v,w,ri,rd,fi,lots)

def borrador(t, ex, cant, label, statuses=(200,201)):
    _,_,_,ri,rd,fi,_=ex
    return api(t,"/devoluciones-proveedor",label,{"recepcionCompraId":ri,"facturaProveedorId":fi,
        "motivo":"Prueba física aislada","detalles":[{"recepcionCompraDetalleId":rd,"cantidad":cant}]},statuses)

def confirmar(t, doc, label, sele=None, statuses=(200,)):
    return api(t,f"/devoluciones-proveedor/{integer(doc['id'])}/confirmar",label,sele if sele is not None else {},statuses)

def anular(t, doc, label):
    return api(t,f"/devoluciones-proveedor/{integer(doc['id'])}/anular",label,
        {"motivo":"Revertir documento sintético aislado"})

def auditoria_fisica(t, doc, ex, cant, restaurado=False):
    di=integer(doc["id"])
    _,v,w,_,_,_,_=ex
    filas=sql(f"""SELECT Causa,Cantidad,StockAnterior,StockNuevo,CostoUnitario
        FROM MovimientosInventario WHERE EmpresaId={t} AND DevolucionProveedorId={di}
        AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId IS NULL ORDER BY Id;""").splitlines()
    assert len(filas)==(2 if restaurado else 1),filas
    salida=filas[0].split("\t")
    assert salida[:2]==["13",str(cant)] and int(salida[2])-int(salida[3])==cant
    assert Decimal(salida[4])==Decimal("100.00"),salida
    if restaurado:
        entrada=filas[1].split("\t")
        assert entrada[:2]==["14",str(cant)] and int(entrada[3])-int(entrada[2])==cant and entrada[4]==salida[4]
    assert number(f"""SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={t} AND Entidad='DevolucionProveedor'
      AND ReferenciaId={di} AND Accion IN ('Confirmar','Anular');""")== (2 if restaurado else 1)
    assert number(f"""SELECT COUNT(*) FROM AsignacionesCostoMovimientoInventario a
      JOIN MovimientosInventario m ON m.Id=a.MovimientoInventarioId
      WHERE m.DevolucionProveedorId={di} AND m.EmpresaId={t};""")==(2 if restaurado else 1)

A1=expediente(A,"A",10)
B1=expediente(B,"B",3)
_,va,wa,_,_,_,_=A1
_,vb,wb,_,_,_,_=B1
assert borrador(A,A1,11,"EXCESO_ORIGEN",(400,409,422)) is None
primera=borrador(A,A1,6,"DVP_CARRERA_1")
segunda=borrador(A,A1,6,"DVP_CARRERA_2")
assert integer(primera["id"])!=integer(segunda["id"])
api(B,f"/devoluciones-proveedor/{primera['id']}","LECTURA_A_RECHAZADA_EN_B",codes=(403,404))
confirmar(B,primera,"CONFIRMAR_A_RECHAZADO_EN_B",statuses=(400,403,404))
with ThreadPoolExecutor(max_workers=2) as pool:
    res=list(pool.map(lambda d: confirmar(A,d,"CARRERA_"+str(d["id"]),statuses=(200,400,409,422)),[primera,segunda]))
assert sum(x is not None for x in res)==1, "No se protegió el saldo compartido de dos documentos"
ganador=next(x for x in res if x is not None)
confirmar(A,ganador,"REINTENTO_CONFIRMAR")
stock(A,va,wa,4,0)
auditoria_fisica(A,ganador,A1,6)
stock(B,vb,wb,3,0)
anular(A,ganador,"REVERSION_PARCIAL")
anular(A,ganador,"REINTENTO_ANULAR")
stock(A,va,wa,10,0)
auditoria_fisica(A,ganador,A1,6,True)

# Fallo intencional en la transición documental dentro de MySQL descartable.
# Debe ocurrir después de que el código intentó persistir la salida y su costo,
# para evidenciar que la unidad de trabajo no deja efectos a medias.
test_rollback=borrador(A,A1,2,"DVP_ROLLBACK")
rid=integer(test_rollback["id"])
sql(f"""DELIMITER //
CREATE TRIGGER QA_FN01_BLOQUEAR_DOCUMENTO BEFORE UPDATE ON DevolucionesProveedor
FOR EACH ROW BEGIN
IF OLD.Id={rid} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='QA_FN01_ROLLBACK_CONTROLADO'; END IF;
END//
DELIMITER ;""")
try:
    confirmar(A,test_rollback,"ROLLBACK_TODO",statuses=(503,))
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionProveedorId={rid};")==0
    assert sql(f"SELECT CAST(Estado AS CHAR) FROM DevolucionesProveedor WHERE Id={rid};") in ("1","Borrador")
    stock(A,va,wa,10,0)
    assert number(f"""SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={A}
      AND Entidad='DevolucionProveedor' AND ReferenciaId={rid} AND Accion='Confirmar';""")==0
finally:
    sql("DROP TRIGGER QA_FN01_BLOQUEAR_DOCUMENTO;")
# Variant non-traceable: fixture sets only a synthetic reservation balance to isolate the stock floor.
insuf=borrador(A,A1,2,"DVP_DISPONIBLE_INSUFICIENTE")
sql(f"UPDATE ExistenciasVariante SET StockReservado=9 WHERE EmpresaId={A} AND ProductoVarianteId={va} AND AlmacenId={wa} AND StockFisico=10;")
try:
    stock(A,va,wa,10,9)
    assert confirmar(A,insuf,"NO_INVADIR_RESERVADAS",statuses=(400,409,422)) is None
    stock(A,va,wa,10,9)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionProveedorId={integer(insuf['id'])};")==0
finally:
    sql(f"UPDATE ExistenciasVariante SET StockReservado=0 WHERE EmpresaId={A} AND ProductoVarianteId={va} AND AlmacenId={wa};")
completa=borrador(A,A1,10,"DVP_TOTAL")
confirmar(A,completa,"CONFIRMAR_TOTAL")
stock(A,va,wa,0,0)
auditoria_fisica(A,completa,A1,10)
anular(A,completa,"ANULAR_TOTAL")
stock(A,va,wa,10,0)
auditoria_fisica(A,completa,A1,10,True)

A2=expediente(A,"TRA",2,True)
_,vt,wt,_,dr,_,lots=A2
path=f"/trazabilidad-inventario/partidas?productoVarianteId={vt}&almacenId={wt}"
def leer(nombre):
    return api(A,path,nombre)
original=leer("TRAZA_ORIGINAL")
assert len(original)==2 and sum(x["disponible"] for x in original)==2
assert all(x["recepcionCompraDetalleId"]==dr for x in original)
traza=borrador(A,A2,1,"DVP_SERIE")
detalle=integer(traza["detalles"][0]["id"])
elegida=integer(original[0]["id"])
otra=integer(original[1]["id"])
confirmar(A,traza,"AMBIGUA_RECHAZADA",statuses=(400,409,422))
stock(A,vt,wt,2,0)
elegir=lambda partida: {"detalles":[{"detalleDevolucionProveedorId":detalle,"partidas":[{"partidaId":partida,"cantidad":1}]}]}
confirmar(A,traza,"MISMA_SERIE",elegir(elegida))
confirmar(A,traza,"REINTENTO_MISMA_SERIE",elegir(elegida))
confirmar(A,traza,"OTRA_SERIE_RECHAZADA",elegir(otra),(400,409,422))
partidas={p["id"]:p for p in leer("SALDO_TRAZA_SALIDA")}
assert (partidas[elegida]["fisico"],partidas[otra]["fisico"])==(0,1)
assert partidas[elegida]["serieId"]==original[0]["serieId"]
anular(A,traza,"REINGRESO_MISMA_SERIE")
anular(A,traza,"REINTENTO_REINGRESO_SERIE")
assert leer("SALDO_TRAZA_ORIGEN")==original
auditoria_fisica(A,traza,A2,1,True)
assert sql(f"SELECT Estado FROM SeriesInventario WHERE Id={integer(original[0]['serieId'])};")=="1"
assert number(f"""SELECT COUNT(*) FROM TransicionesTrazabilidadComercial e
  JOIN MovimientosInventario m ON m.Id=e.MovimientoInventarioId AND m.EmpresaId=e.EmpresaId
  WHERE m.EmpresaId={A} AND m.DevolucionProveedorId={integer(traza['id'])}
  AND e.Etapa IN (7,8) AND e.PartidaTrazabilidadComercialId={elegida};""")==2
print("QA_FN01_P1_API_DEVOLUCION=PASS parcial=1 total=1 carrera_2_documentos=PASS reverso=PASS rollback=PASS serie=PASS aislamiento=PASS",flush=True)
