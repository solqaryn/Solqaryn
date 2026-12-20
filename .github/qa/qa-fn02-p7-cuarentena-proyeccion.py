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
        headers["Idempotency-Key"] = f"qa-p3-{run_id}-{tenant}-{path[1:]}"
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
    print(f"QA_FN02_P7_CUARENTENA_API_STAGE={stage} http={status}", flush=True)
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
tag = "P7Q" + run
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
def preparar(t, suffix):
    mark=tag+suffix
    assert api(t,f"/tenant-context/{t}","CONTEXTO_"+suffix)["empresaId"]==t
    c,p,v,w=seed(t,mark)
    cfg=api(t,f"/trazabilidad-inventario/variantes/{v}/configuracion","POLITICA_"+suffix,{"controlaLote":True,"controlaNumeroSerie":True},method="PUT")
    assert cfg["controlaLote"] and cfg["controlaNumeroSerie"]
    lot=integer(api(t,"/trazabilidad-inventario/lotes","LOTE_"+suffix,{"productoVarianteId":v,"codigo":mark+"-LOTE"},(201,))["id"])
    ser=integer(api(t,"/trazabilidad-inventario/series","SERIE_"+suffix,{"productoVarianteId":v,"loteInventarioId":lot,"numeroSerie":mark+"-SERIE"},(201,))["id"])
    proveedor=integer(api(t,"/proveedores","PROVEEDOR_"+suffix,{"nombre":"Proveedor "+mark},(200,201))["id"])
    orden=api(t,"/ordenes-compra","ORDEN_"+suffix,{"proveedorId":proveedor,"moneda":"HNL","detalles":[{"productoId":p,"productoVarianteId":v,"cantidadOrdenada":1,"precioUnitario":100}]},(200,201))
    oid,od=integer(orden["id"]),integer(orden["detalles"][0]["id"])
    for step in ("enviar-aprobacion","aprobar"):
        api(t,f"/ordenes-compra/{oid}/{step}",step,{})
    rec=api(t,"/recepciones-compra","RECEPCION_BORRADOR_"+suffix,{"ordenCompraId":oid,"detalles":[{"ordenCompraDetalleId":od,"almacenId":w,"cantidadRecibida":1,"cantidadDanada":0,"cantidadSobrante":0,"cantidadFaltante":0}]},(200,201))
    return c,p,v,w,lot,ser,integer(rec["id"]),integer(rec["detalles"][0]["id"])

def recepcion_payload(d,l,s):
    return {"detalles":[{"recepcionCompraDetalleId":d,"partidas":[{"loteId":l,"serieId":s,"cantidad":1}]}]}
cb,pb,vb,wb,lb,sb,rb,db=preparar(B,"B")
ca,pa,va,wa,la,sa,ra,da=preparar(A,"A")
api(B,f"/recepciones-compra/{rb}/confirmar","RECEPCION_B",recepcion_payload(db,lb,sb))
api(A,f"/recepciones-compra/{rb}","DOCUMENTO_B_INVISIBLE_A",codes=(403,404))
api(A,f"/trazabilidad-inventario/series/{sb}","SERIE_B_INVISIBLE_A",codes=(403,404))
api(B,f"/recepciones-compra/{ra}","DOCUMENTO_A_INVISIBLE_B",codes=(403,404))
api(A,f"/recepciones-compra/{ra}/confirmar","SIN_IDENTIDAD_RECHAZADA",{},(400,409,422))
api(A,f"/recepciones-compra/{ra}/confirmar","SERIE_Y_LOTE_AJENOS_RECHAZADOS",recepcion_payload(da,lb,sb),(400,403,404,409,422))
stock(A,va,wa,0,0)
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND RecepcionCompraId={ra};")==0
body=recepcion_payload(da,la,sa)
api(A,f"/recepciones-compra/{ra}/confirmar","RECEPCION_A",body)
api(A,f"/recepciones-compra/{ra}/confirmar","RECEPCION_A_REINTENTO",body)
api(A,f"/recepciones-compra/{ra}/confirmar","REINTENTO_IDENTIDAD_CAMBIADA_RECHAZADO",recepcion_payload(da,lb,sb),(400,403,404,409,422))
def partida(t,pv,w,l,s,d):
    return number(f"SELECT Id FROM PartidasTrazabilidadComercial WHERE EmpresaId={t} AND ProductoVarianteId={pv} AND AlmacenId={w} AND LoteInventarioId={l} AND SerieInventarioId={s} AND RecepcionCompraDetalleId={d} AND CantidadInicial=1;")
def listar(t,v,w,label,codes=(200,)):
    return api(t,f"/trazabilidad-inventario/partidas?productoVarianteId={v}&almacenId={w}",label,codes=codes)

a_publica=listar(A,va,wa,"PARTIDA_ORIGINAL_PUBLICA_A")
b_publica=listar(B,vb,wb,"PARTIDA_ORIGINAL_PUBLICA_B")
assert len(a_publica)==len(b_publica)==1
pta,ptb=integer(a_publica[0]["id"]),integer(b_publica[0]["id"])
assert pta==partida(A,va,wa,la,sa,da) and ptb==partida(B,vb,wb,lb,sb,db)
listar(B,va,wa,"LECTURA_PARTIDA_A_RECHAZADA_EN_B",(403,404))
listar(A,vb,wb,"LECTURA_PARTIDA_B_RECHAZADA_EN_A",(403,404))
assert listar(A,va,wb,"ALMACEN_B_NO_EXPONE_PARTIDAS_A")==[]
def saldo_publico(physical,reserved,label):
    rows=listar(A,va,wa,label)
    assert len(rows)==1, rows
    p=rows[0]
    assert (p["id"],p["loteId"],p["serieId"],p["recepcionCompraDetalleId"])==(pta,la,sa,da),p
    assert (p["fisico"],p["reservado"],p["disponible"])==(physical,reserved,physical-reserved),p
saldo_publico(1,0,"SALDO_PUBLICO_RECEPCION")
assert pta>0 and ptb>0 and pta!=ptb
stock(A,va,wa,1,0)
stock(B,vb,wb,1,0)
movr=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND RecepcionCompraId={ra} AND ProductoVarianteId={va} AND AlmacenId={wa} AND Causa=11 AND Cantidad=1 AND StockAnterior=0 AND StockNuevo=1;")
code="QA_"+tag
assert api(A,"/metodos-pago","METODO_INTERNO",{"codigo":code,"nombre":"Efectivo "+tag,"tipo":"Efectivo","activo":True,"orden":0,"requiereReferencia":False,"requiereBanco":False,"permiteCambio":True},(200,201))["codigo"]==code
cot=integer(api(A,"/cotizaciones","COTIZACION",{"clienteId":ca,"observaciones":tag,"detalles":[{"productoId":pa,"productoVarianteId":va,"cantidad":1,"precioUnitario":160}]},(201,))["id"])
for step in ("enviar","aceptar","convertir"):
    api(A,f"/cotizaciones/{cot}/{step}",step,{})
pedido=number(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={A} AND CotizacionId={cot} AND ClienteId={ca};")
path=f"/pedidos-venta/{pedido}"
total=api(A,path,"TOTAL_PEDIDO")["total"]
assert isinstance(total,(Decimal,int)) and total>0
def asignar(part=None):
    a={"productoVarianteId":va,"almacenId":wa,"cantidad":1}
    if part is not None: a["partidasTrazables"]=[{"partidaId":part,"cantidad":1}]
    return {"asignaciones":[a]}
api(B,path,"PEDIDO_A_INVISIBLE_B",codes=(403,404))
api(A,path+"/confirmar","RESERVA_SIN_PARTIDA_RECHAZADA",asignar(),(400,409,422))
api(A,path+"/confirmar","RESERVA_PARTIDA_B_RECHAZADA",asignar(ptb),(400,403,404,409,422))
stock(A,va,wa,1,0)
api(A,path+"/confirmar","RESERVA_SOBRE_LA_MISMA_PARTIDA",asignar(pta))
stock(A,va,wa,1,1)
saldo_publico(1,1,"SALDO_PUBLICO_RESERVA")
res=number(f"SELECT DetalleOrigenId FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} AND Etapa=2 AND Cantidad=1 AND MovimientoInventarioId IS NULL;")
assert res>0
req={"metodoPago":code,"totalEsperado":float(total)}
venta=api(A,path+"/facturar","SALIDA_DE_LA_MISMA_RESERVA",req)
vid,fid=integer(venta["id"]),integer(venta["facturaId"])
assert api(A,path+"/facturar","FACTURA_REINTENTO",req)["id"]==vid
stock(A,va,wa,0,0)
saldo_publico(0,0,"SALDO_PUBLICO_SALIDA")
movs=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND ProductoVarianteId={va} AND AlmacenId={wa} AND Causa=2 AND Cantidad=1 AND StockAnterior=1 AND StockNuevo=0;")

# El pedido, la factura y la salida provienen de la API ordinaria; el
# único almacén adicional es sintético y se crea igualmente por API.
sucursal=number(f"SELECT SucursalId FROM Almacenes WHERE Id={wa};")
q=integer(api(A,"/almacenes","CUARENTENA",{"sucursalId":sucursal,"codigo":"Q"+tag,"nombre":"Cuarentena "+tag,"tipo":"Cuarentena","activo":True},(200,201))["id"])
linea=number(f"SELECT Id FROM VentaDetalles WHERE VentaId={vid} AND ProductoVarianteId={va};")
devolucion=api(A,"/devoluciones-clientes","BORRADOR_PEDIDO_FACTURADO",
    {"ventaId":vid,"facturaId":fid,"detalles":[{"ventaDetalleId":linea,"cantidad":1,"resolucion":2}]},(201,))
did=integer(devolucion["id"])
det=integer(devolucion["detalles"][0]["id"])
ruta=f"/devoluciones-clientes/{did}"
assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={A} AND ProductoVarianteId={va} AND AlmacenId={q};")==0
api(B,ruta+"/opciones-fisicas","OTRA_EMPRESA_SIN_OPCIONES",codes=(403,404))
opciones=api(A,ruta+"/opciones-fisicas","OPCIONES_DE_ORIGEN")
assert opciones["habilitada"] is True and opciones["lineas"][0]["detalleId"]==det
assert opciones["lineas"][0]["partidas"][0]["partidaId"]==pta
assert q in {row["almacenId"] for row in opciones["cuarentenas"]}

def cuerpo(partida):
    return {"lineas":[{"devolucionDetalleId":det,"disposicion":2,"cantidad":1,
        "almacenCuarentenaId":q,"partidas":[{"partidaSalidaId":partida,"cantidad":1}]}]}
api(A,ruta+"/confirmar","RECHAZA_PARTIDA_DE_B",cuerpo(ptb),(400,403,404,409,422))
assert number(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={A} AND ProductoVarianteId={va} AND AlmacenId={q};")==0
assert api(A,ruta+"/confirmar","DEVOLUCION_FACTURA_CON_SERIE",cuerpo(pta))["id"]==did
assert api(A,ruta+"/confirmar","CONFIRMACION_IDEMPOTENTE",cuerpo(pta))["id"]==did
stock(A,va,wa,0,0)
stock(A,va,q,1,0)
saldo_publico(0,0,"CUARENTENA_NO_ES_SALDO_VENDIBLE")
# La misma serie en cuarentena no se puede reservar en el almacén ordinario.
otra=integer(api(A,"/cotizaciones","COTIZACION_SEGUNDA_RESERVA",
    {"clienteId":ca,"observaciones":tag+" cuarentena","detalles":[{"productoId":pa,"productoVarianteId":va,"cantidad":1,"precioUnitario":160}]},(201,))["id"])
for paso in ("enviar","aceptar","convertir"): api(A,f"/cotizaciones/{otra}/{paso}","CUARENTENA_"+paso,{})
p2=number(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={A} AND CotizacionId={otra};")
api(A,f"/pedidos-venta/{p2}/confirmar","RESERVA_DE_CUARENTENA_RECHAZADA",asignar(pta),(400,409,422))
stock(A,va,wa,0,0)
stock(A,va,q,1,0)
saldo_publico(0,0,"SIN_RESERVA_VENDIBLE")
serie=api(A,f"/trazabilidad-inventario/series/{sa}","SERIE_ORIGINAL_EN_CUARENTENA")
assert serie["id"]==sa and serie["loteInventarioId"]==la and str(serie["estado"]).lower() in {"encuarentena","7"},serie
movi=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionClienteId={did} AND Causa=15 AND AlmacenId={q} AND StockAnterior=0 AND StockNuevo=1;")
costo=lambda m: Decimal(sql(f"SELECT SUM(Cantidad*CostoUnitario) FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={m};"))
assert costo(movs)==costo(movi)==Decimal(100)
assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND Etapa=11 AND MovimientoInventarioId={movi} AND PartidaTrazabilidadComercialId={pta};")==1
api(A,f"/ventas/{vid}/anular","VENTA_CON_DEVOLUCION_VIGENTE_BLOQUEADA",{"motivoAnulacion":"QA no duplicar"},(400,409,422))
api(B,ruta+"/anular","ANULACION_A_BLOQUEADA_EN_B",{"motivo":"QA aislamiento"},(403,404))
api(A,ruta+"/anular","ANULACION_CON_SERIE",{"motivo":"QA conservar historial"})
api(A,ruta+"/anular","ANULACION_IDEMPOTENTE",{"motivo":"QA conservar historial"})
stock(A,va,q,0,0)
stock(A,va,wa,0,0)
saldo_publico(0,0,"SALDO_PUBLICO_TRAS_REVERSO_CUARENTENA")
stock(B,vb,wb,1,0)
movv=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionClienteId={did} AND Causa=16 AND AlmacenId={q} AND StockAnterior=1 AND StockNuevo=0;")
assert costo(movv)==costo(movi)
assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND Etapa=12 AND MovimientoInventarioId={movv} AND PartidaTrazabilidadComercialId={pta};")==1
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};")==0
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionClienteId={did};")==2
serie=api(A,f"/trazabilidad-inventario/series/{sa}","SERIE_REGRESA_A_VENDIDA")
assert str(serie["estado"]).lower() in {"vendida","4"},serie["estado"]
print("QA_FN02_P7_CUARENTENA_PEDIDO_HTTP=PASS cuarentena=1 fifo_original=100 reverso_unico=1 tenant_B_denegado=1 pagos=0",flush=True)
