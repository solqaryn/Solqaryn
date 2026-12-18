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
assert os.environ.get("SOLQARYN_FN01_P4_LOCAL_FIXTURE") == "1"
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
    ) or re.fullmatch(r"/compras/reportes/detalle\?proveedorId=[1-9][0-9]*", path), "Ruta local no autorizada para la prueba"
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

def expediente(t, suffix, cantidad, trazable=False, terminar="factura"):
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
    o=api(t,"/ordenes-compra","ORDEN_"+suffix,{"proveedorId":pro,"moneda":"HNL","fechaEsperadaUtc":datetime.now(timezone.utc).date().isoformat()+"T00:00:00Z",
        "detalles":[{"productoId":p,"productoVarianteId":v,"cantidadOrdenada":cantidad,"precioUnitario":100}]},(201,200))
    oi,od=integer(o["id"]),integer(o["detalles"][0]["id"])
    for accion in ("enviar-aprobacion","aprobar"):
        api(t,f"/ordenes-compra/{oi}/{accion}",accion,{})
    if terminar=="orden": return (p,v,w,oi,od,pro)
    rec=api(t,"/recepciones-compra","RECEPCION_"+suffix,{"ordenCompraId":oi,"detalles":[{
        "ordenCompraDetalleId":od,"almacenId":w,"cantidadRecibida":cantidad,"cantidadDanada":0,
        "cantidadSobrante":0,"cantidadFaltante":0}]},(200,201))
    ri,rd=integer(rec["id"]),integer(rec["detalles"][0]["id"])
    re=api(t,f"/recepciones-compra/{ri}/confirmar","REC_CONFIRMAR_"+suffix,
        {"detalles":[{"recepcionCompraDetalleId":rd,"partidas":lots}]} if trazable else {})
    stock(t,v,w,cantidad,0)
    if terminar=="recepcion": return (p,v,w,oi,ri,rd,pro)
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

def status(d,num,name):
    assert d["estado"]==num or str(d["estado"]).lower()==name.lower(), (num,name,d["estado"])
def utc():
    return datetime.now(timezone.utc).isoformat().replace("+00:00","Z")
def action(t,route,doc,op,stage,extra=None,codes=(200,)):
    return api(t,f"/{route}/{doc}/{op}",stage,{"motivo":"Anulación sintética aislada",**(extra or {})},codes)
def noauth(route,doc,operation):
    request(f"/{route}/{doc}/{operation}","ANONIMO_"+route,{"motivo":"Prueba sin sesión"},codes=(401,))
def audit(t,ent,id,accion):
    assert re.fullmatch(r"[A-Za-z]+",ent) and re.fullmatch(r"[A-Za-z]+",accion)
    return number(f"SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={t} AND Entidad='{ent}' AND ReferenciaId={id} AND Accion='{accion}';")
def log(key,value):
    print(f"QA_FN01_P4_{key}={value}",flush=True)

p,v,w,oi,od,pro=expediente(A,"ORD",10,terminar="orden")
noauth("ordenes-compra",oi,"cancelar")
action(B,"ordenes-compra",oi,"cancelar","ORDEN_OTRA_EMPRESA",codes=(403,404))
status(action(A,"ordenes-compra",oi,"cancelar","ORDEN_SIN_RECEPCION"),4,"Cancelada")
action(A,"ordenes-compra",oi,"cancelar","REINTENTO_ORDEN_SIN_RECEPCION",codes=(200,400,409,422))
assert audit(A,"OrdenCompra",oi,"Anular")==1
stock(A,v,w,0,0)
log("ORDEN_SIN_RECEPCION","PASS")

p,v,w,oi,ri,rd,pro=expediente(A,"REC",10,terminar="recepcion")
noauth("recepciones-compra",ri,"anular")
action(B,"recepciones-compra",ri,"anular","RECEPCION_OTRA_EMPRESA",codes=(403,404))
ev=api(A,f"/evaluaciones-proveedor/recepciones/{ri}/generar","EVALUACION",{},(201,200))
ei=integer(ev["id"])
assert ev["recepcionCompraId"]==ri and ev["proveedorId"]==pro
assert api(A,f"/evaluaciones-proveedor/recepciones/{ri}/generar","REINTENTO_EVALUACION",{},(201,200))["id"]==ei
api(B,f"/evaluaciones-proveedor/{ei}","EVALUACION_OTRA_EMPRESA",codes=(403,404))
with ThreadPoolExecutor(max_workers=2) as pool:
    out=list(pool.map(lambda z: action(A,"recepciones-compra",ri,"anular","ANULAR_REC_"+str(z)),range(2)))
for x in out: status(x,3,"Anulada")
stock(A,v,w,0,0)
assert audit(A,"RecepcionCompra",ri,"Anular")==1
rows=api(A,f"/inventario/movimientos?productoId={p}","KARDEX_RECEPCION_REVERTIDA")
assert len(rows)==2 and {r["referenciaId"] for r in rows}=={ri}
assert {(r["stockAnterior"],r["stockNuevo"],r["costoUnitario"]) for r in rows}=={(0,10,100),(10,0,100)}
log("RECEPCION_SIN_POSTERIORES","PASS")
history=api(A,f"/evaluaciones-proveedor/{ei}","LECTURA_EVALUACION_HISTORICA")
assert history["id"]==ei
log("EVALUACION_HISTORICA_TRAS_ANULAR","PERSISTE")
rep=api(A,f"/compras/reportes/detalle?proveedorId={pro}","REPORTE_RECEPCION_ANULADA")
assert len(rep["items"])==1
assert rep["items"][0].get("fechaRecepcionEvaluadaUtc") is None
log("REPORTE_EXCLUYE_EVALUACION_ANULADA","PASS")

ext=expediente(A,"DEP",10)
p,v,w,ri,rd,fi,_=ext
rec=api(A,f"/recepciones-compra/{ri}","RELEER_RECEPCION_DEP")
oi=integer(rec["ordenCompraId"])
action(A,"recepciones-compra",ri,"anular","RECEPCION_CON_FACTURA_SIN_OTRO_RESPALDO",codes=(400,409,422))
action(A,"ordenes-compra",oi,"cancelar","ORDEN_CON_RECEPCION",codes=(400,409,422))
log("ORDEN_Y_RECEPCION_DEPENDIENTES_BLOQUEADAS","PASS")
dev=borrador(A,ext,2,"DEV_BORRADOR")
did=integer(dev["id"])
noauth("devoluciones-proveedor",did,"anular")
confirmar(A,dev,"DEV_CONFIRMADA")
stock(A,v,w,8,0)
linked=api(A,"/notas-credito-proveedor","NOTA_DE_DEVOLUCION",{
    "numeroNotaCredito":tag+"LNK","facturaProveedorId":fi,"devolucionProveedorId":did,"fechaEmisionUtc":utc(),
    "moneda":"HNL","motivo":"Nota vinculada aislada","subtotalCredito":200,"impuestoCredito":0},(201,))
lid=integer(linked["id"])
status(action(A,"notas-credito-proveedor",lid,"registrar","REGISTRO_NOTA_VINCULADA"),2,"Registrada")
action(A,"devoluciones-proveedor",did,"anular","DEVOLUCION_CON_NOTA_VIGENTE",codes=(400,409,422))
action(A,"facturas-proveedor",fi,"anular","FACTURA_CON_NOTA_Y_DEV",codes=(400,409,422))
assert audit(A,"DevolucionProveedor",did,"Anular")==0
stock(A,v,w,8,0)
status(action(A,"notas-credito-proveedor",lid,"anular","ANULAR_NOTA_VINCULADA"),3,"Anulada")
log("DEVOLUCION_NOTA_REGISTRADA","PASS")
action(A,"recepciones-compra",ri,"anular","RECEPCION_CON_POSTERIOR",codes=(400,409,422))
status(api(A,f"/recepciones-compra/{ri}","RECEPCION_SIGUE_RECIBIDA"),2,"Recibida")
stock(A,v,w,8,0)
with ThreadPoolExecutor(max_workers=2) as pool:
    res=list(pool.map(lambda z: anular(A,dev,"REV_DEV_"+str(z)),range(2)))
for row in res: status(row,3,"Anulada")
auditoria_fisica(A,dev,ext,2,True)
stock(A,v,w,10,0)
log("RECEPCION_CON_MOVIMIENTO_Y_DEVOLUCION","PASS")

noauth("facturas-proveedor",fi,"anular")
action(B,"facturas-proveedor",fi,"anular","FACTURA_OTRA_EMPRESA",codes=(403,404))
acct=api(A,"/cuentas-por-pagar/generar","GENERAR_CXP",{"facturaProveedorId":fi,"condicionPago":1},(201,))
ci=integer(acct["id"])
assert (acct["montoOriginal"],acct["saldo"])==(1000,1000)
assert api(A,"/cuentas-por-pagar/generar","REGENERAR_CXP",{"facturaProveedorId":fi,"condicionPago":1},(201,))["id"]==ci
nc=api(A,"/notas-credito-proveedor","CREAR_NOTA",{"numeroNotaCredito":tag+"NC",
    "facturaProveedorId":fi,"fechaEmisionUtc":utc(),"moneda":"HNL","motivo":"Nota QA sin proveedor real",
    "subtotalCredito":100,"impuestoCredito":0},(200,201))
ni=integer(nc["id"])
noauth("notas-credito-proveedor",ni,"anular")
action(B,"notas-credito-proveedor",ni,"anular","NOTA_OTRA_EMPRESA",codes=(403,404))
status(action(A,"notas-credito-proveedor",ni,"registrar","REGISTRAR_NOTA"),2,"Registrada")
assert api(A,f"/cuentas-por-pagar/{ci}","CXP_ANTES_APLICAR")["saldo"]==1000
payload={"tipo":4,"monto":100,"idempotencyKey":tag+"CREDITO","referenciaExterna":str(ni),"fechaAplicacionUtc":utc()}
for label in ("APLICAR_CREDITO","REINTENTAR_CREDITO"):
    cp=api(A,f"/cuentas-por-pagar/{ci}/aplicaciones",label,payload)
    assert cp["saldo"]==900 and len(cp["aplicaciones"])==1
action(A,"cuentas-por-pagar",ci,"anular","CXP_CON_APLICACION",{"fechaAnulacionUtc":utc()},(400,409,422))
note_result=action(A,"notas-credito-proveedor",ni,"anular","NOTA_CON_APLICACION",codes=(200,400,409,422))
if note_result is not None: status(note_result,3,"Anulada")
assert api(A,f"/cuentas-por-pagar/{ci}","CXP_NO_CASCADA_NOTA")["saldo"]==900
log("NOTA_CON_APLICACION","PERMITIDA" if note_result is not None else "BLOQUEADA")
action(A,"facturas-proveedor",fi,"anular","FACTURA_CON_CXP",codes=(400,409,422))
status(api(A,f"/facturas-proveedor/{fi}","FACTURA_SIGUE_REGISTRADA"),2,"Registrada")
assert api(A,f"/cuentas-por-pagar/{ci}","CXP_NO_CASCADA_FACTURA")["saldo"]==900
log("FACTURA_CON_CXP_BLOQUEADA","PASS")
reversal={"idempotencyKey":payload["idempotencyKey"],"motivo":"Reversión documental aislada","fechaReversionUtc":utc()}
for label in ("REVERTIR_CREDITO","REINTENTAR_REV_CREDITO"):
    cp=api(A,f"/cuentas-por-pagar/{ci}/aplicaciones/revertir",label,reversal)
    assert cp["saldo"]==1000 and cp["montoAplicado"]==0 and len(cp["aplicaciones"])==1 and cp["aplicaciones"][0]["revertida"]
for label in ("ANULAR_CXP","REINTENTAR_CXP"):
    status(action(A,"cuentas-por-pagar",ci,"anular",label,{"fechaAnulacionUtc":utc()}),4,"Anulada")
stock(A,v,w,10,0)
log("CXP_APLICACION_EXPLICITA_REVERSIBLE","PASS")
for label in ("ANULAR_FACTURA_SIN_CXP","REINTENTAR_FACTURA"):
    status(action(A,"facturas-proveedor",fi,"anular",label),3,"Anulada")
status(api(A,f"/recepciones-compra/{ri}","RECEPCION_NO_CASCADA"),2,"Recibida")
assert audit(A,"FacturaProveedor",fi,"Anular")==1

def rol(suffix,codes):
    name="p4"+run+suffix
    assert re.fullmatch(r"[a-z0-9]+",name)
    grants="\n".join(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@role,{number(f'''SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;''')});" for code in codes)
    sql(f"""START TRANSACTION;
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
      VALUES ('{name}','{name.upper()}','QA local P4',0,0,1,{A},1,0,UTC_TIMESTAMP());
    SET @role=LAST_INSERT_ID();
    INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
      SELECT '{name}','{name}',PasswordHash,@role,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin';
    SET @u=LAST_INSERT_ID();
    INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
      VALUES (@u,{A},@role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
    {grants}
    COMMIT;""")
    return request("/auth/login","LOGIN",{"nombreUsuario":name,"password":os.environ["PHASE7_ADMIN_PASSWORD"]})["token"]
reader=rol("r",("COMPRAS.VER","FINANZAS.VER"))
none=rol("n",())
for route, doc, op in (("ordenes-compra",oi,"cancelar"),("recepciones-compra",ri,"anular"),
        ("facturas-proveedor",fi,"anular"),("devoluciones-proveedor",did,"anular"),
        ("notas-credito-proveedor",lid,"anular"),("cuentas-por-pagar",ci,"anular")):
    base=f"/{route}/{doc}"
    payload={"motivo":"Lectura sin autorización para anular","fechaAnulacionUtc":utc()}
    request(base,"LECTOR_LEE_"+route,token=reader,tenant=A)
    request(base,"SIN_ACCESO_NO_LEE_"+route,token=none,tenant=A,codes=(403,))
    for jwt in (reader,none):
        request(f"{base}/{op}","SIN_PERMISO_ACCION_"+route,payload,token=jwt,tenant=A,codes=(403,))
log("PERMISOS_ACCION","PASS")
log("REGRESION_DEPENDENCIAS","PASS")

