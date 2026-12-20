import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from decimal import Decimal
from uuid import uuid4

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
    if payload is not None and path in {"/ordenes-compra", "/recepciones-compra", "/devoluciones-clientes", "/notas-credito-cliente"}:
        assert type(tenant) is int and tenant > 0
        run_id = os.environ["GITHUB_RUN_ID"]
        assert re.fullmatch(r"[0-9]+", run_id)
        suffix = "-" + stage if stage in ("RETORNO_PARCIAL_DIRECTA","RETORNO_RESTO_DIRECTA") else ""
        headers["Idempotency-Key"] = f"qa-p3-{run_id}-{tenant}-{path[1:]}{suffix}"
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
    print(f"QA_FN02_P7_API_STAGE={stage} http={status}", flush=True)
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
tag = "P7" + run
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
baseprep="/preparaciones-pedido-venta"
preparacion=api(A,f"{baseprep}/pedido/{pedido}","INICIO_PREPARACION",{},(201,))
prepid=integer(preparacion["id"])
assert preparacion["pedidoVentaId"]==pedido and integer(preparacion["reservaInventarioId"])>0
assert api(A,f"{baseprep}/pedido/{pedido}","REINTENTO_PREPARACION",{},(201,))["id"]==prepid
api(B,f"{baseprep}/{prepid}","PREPARACION_AJENA",codes=(403,404))
api(A,path+"/facturar","PREPARACION_INCOMPLETA_NO_FACTURA",req,(400,409,422))
api(A,f"{baseprep}/{prepid}/despachar","DESPACHO_SIN_EMPAQUE_RECHAZADO",{},(400,))
observada=api(A,f"{baseprep}/{prepid}","DESPACHO_INVALIDO_NO_CAMBIA_ESTADO")
assert observada["estado"]==preparacion["estado"] and observada["fechaDespachoUtc"] is None
stock(A,va,wa,1,1)
print("QA_FN02_P7_DESPACHO_INVALIDO=PASS rechazo_400 sin_efecto",flush=True)
for op in ("picking","packing","despachar"):
    logistica=api(A,f"{baseprep}/{prepid}/{op}",op.upper(),{})
    assert logistica["id"]==prepid and logistica["pedidoVentaId"]==pedido
assert logistica["fechaDespachoUtc"], "Mismo pedido sin fecha de despacho"
stock(A,va,wa,1,1)
print("QA_FN02_P7_DESPACHO_MISMA_RESERVA=PASS sin_salida_previa",flush=True)
venta=api(A,path+"/facturar","SALIDA_DE_LA_MISMA_RESERVA",req)
vid,fid=integer(venta["id"]),integer(venta["facturaId"])
assert api(A,path+"/facturar","FACTURA_REINTENTO",req)["id"]==vid
stock(A,va,wa,0,0)
saldo_publico(0,0,"SALDO_PUBLICO_SALIDA")
movs=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND ProductoVarianteId={va} AND AlmacenId={wa} AND Causa=2 AND Cantidad=1 AND StockAnterior=1 AND StockNuevo=0;")


assert number(f"SELECT COUNT(*) FROM Facturas WHERE Id={fid} AND EmpresaId={A} AND VentaId={vid};")==1
snap=api(A,f"/facturas/{fid}","FACTURA_MISMO_EXPEDIENTE")
assert snap["total"]==total and snap["saldoPendiente"]==total
assert Decimal(sql(f"SELECT SUM(Cantidad*CostoUnitario) FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={movs};"))==100
pago={"monto":40,"claveIdempotencia":str(uuid4()),"saldoEsperado":float(total),"metodoPago":code,"referencia":tag+" PARCIAL"}
for etapa in ("COBRO_PARCIAL","COBRO_REINTENTO"):
    pagada=api(A,f"/facturas/{fid}/pagos",etapa,pago)
    assert pagada["saldoPendiente"]==total-40
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid} AND Monto=40;")==1
api(B,f"/facturas/{fid}","FACTURA_AJENA",codes=(403,404))
parcial=api(A,f"/facturas/{fid}","LECTURA_SALDO_MISMO_EXPEDIENTE")
assert parcial["saldoPendiente"]==total-40 and parcial["estado"] in (4,"ParcialmentePagada"),(parcial["estado"],parcial["saldoPendiente"])
print("QA_FN02_P7_COTIZACION_PEDIDO_RESERVA_DESPACHO_FACTURA_COBRO=PASS mismo_expediente costo_original pago_unico",flush=True)

# Mismo pedido despachado: retorno de la misma serie y nota vinculada.
linea=number(f"SELECT Id FROM VentaDetalles WHERE VentaId={vid} AND ProductoVarianteId={va};")
retorno=api(A,"/devoluciones-clientes","DEVOLUCION_MISMA_FACTURA",
    {"ventaId":vid,"facturaId":fid,"detalles":[{"ventaDetalleId":linea,"cantidad":1,"resolucion":3}]},(201,))
rid=integer(retorno["id"]); det=integer(retorno["detalles"][0]["id"])
ruri=f"/devoluciones-clientes/{rid}"
elegible=api(A,ruri+"/opciones-fisicas","MISMA_PARTIDA_DE_SALIDA")
assert elegible["lineas"][0]["partidas"][0]["partidaId"]==pta
cuerpo={"lineas":[{"devolucionDetalleId":det,"disposicion":1,"cantidad":1,"partidas":[{"partidaSalidaId":pta,"cantidad":1}]}]}
api(A,ruri+"/confirmar","REINGRESO_MISMA_SERIE",cuerpo)
api(A,ruri+"/confirmar","REINTENTO_REINGRESO",cuerpo)
stock(A,va,wa,1,0)
saldo_publico(1,0,"SALDO_RESTITUIDO_DE_LA_MISMA_SERIE")
reingreso=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionClienteId={rid} AND ProductoVarianteId={va} AND AlmacenId={wa} AND Cantidad=1;")
assert Decimal(sql(f"SELECT SUM(Cantidad*CostoUnitario) FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={reingreso};"))==100
assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} AND Etapa=9 AND MovimientoInventarioId={reingreso};")==1
assert api(A,f"/facturas/{fid}","RETORNO_NO_ES_REEMBOLSO")["saldoPendiente"]==total-40
credito=total-40
nota=api(A,"/notas-credito-cliente","NOTA_DE_LA_MISMA_FACTURA",
    {"facturaId":fid,"montoCredito":float(credito),"motivo":"QA P7 retorno trazable"},(201,))
nid=integer(nota["id"]); nuri=f"/notas-credito-cliente/{nid}"
assert api(A,nuri+"/emitir","EMISION_CON_RETORNO",{"devolucionClienteId":rid})["devolucionClienteId"]==rid
api(B,nuri,"NOTA_AJENA",codes=(403,404))
def saldo(esperado, etapa):
    actual=api(A,f"/facturas/{fid}",etapa)
    assert actual["saldoPendiente"]==esperado, (etapa,actual["saldoPendiente"],esperado)
def aplica(importe,etapa):
    body={"facturaId":fid,"importe":float(importe),"claveOperacion":str(uuid4())}
    x=api(A,nuri+"/aplicaciones",etapa,body)
    y=api(A,nuri+"/aplicaciones",etapa+"_REINTENTO",body)
    assert x["aplicaciones"]==y["aplicaciones"]
    return integer(x["aplicaciones"][-1]["id"])
primer=aplica(Decimal(50),"CREDITO_PARCIAL"); saldo(credito-50,"SALDO_DESPUES_CREDITO_PARCIAL")
segundo=aplica(credito-50,"CREDITO_TOTAL"); saldo(0,"SALDO_CUBIERTO_CON_PAGO_Y_CREDITO")
assert primer!=segundo
api(A,ruri+"/anular","BLOQUEO_RETORNO_CON_NOTA_VIGENTE",{"motivo":"QA P7 dependencias"},(400,409,422))
api(A,nuri+"/anular","BLOQUEO_NOTA_APLICADA",{"motivo":"QA P7 dependencias"},(400,409,422))
def rev(ap,etapa):
    ruta=f"{nuri}/aplicaciones/{ap}/revertir"
    motivo={"motivo":"QA P7 conservar historial"}
    a=api(A,ruta,etapa,motivo)
    b=api(A,ruta,etapa+"_REINTENTO",motivo)
    assert a["saldoAFavor"]==b["saldoAFavor"]
rev(segundo,"REVERSO_SEGUNDA_APLICACION"); saldo(credito-50,"REABRE_SOLO_SEGUNDO_CREDITO")
rev(primer,"REVERSO_PRIMERA_APLICACION"); saldo(credito,"REABRE_CREDITO_COMPLETO")
api(A,nuri+"/anular","NOTA_LIBERADA",{"motivo":"QA P7 conservar historial"})
api(A,ruri+"/anular","RETORNO_LIBERADO",{"motivo":"QA P7 conservar historial"})
api(A,ruri+"/anular","REINTENTO_RETIRAR_REINGRESO",{"motivo":"QA P7 conservar historial"})
stock(A,va,wa,0,0)
saldo_publico(0,0,"RETORNO_REVERTIDO_MISMA_SERIE")
assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} AND Etapa=10;")==1
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND DevolucionClienteId={rid};")==2
pagoid=number(f"SELECT Id FROM FacturaPagos WHERE FacturaId={fid} AND BINARY Referencia='{tag} PARCIAL';")
api(A,f"/facturas/{fid}/pagos/{pagoid}/anular","REVERSO_DEL_COBRO",{"motivo":"QA P7 mismo expediente"})
saldo(total,"SALDO_FINAL_RESTAURADO")
api(A,f"/ventas/{vid}/anular","DESPACHADO_NO_SE_ANULA_EN_CASCADA",{"motivoAnulacion":"QA P7 sin cascada"},(400,409,422))
stock(A,va,wa,0,0)
saldo(total,"BLOQUEO_NO_MUTA_SALDOS")
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND Causa=2;")==1
assert number(f"SELECT COUNT(*) FROM Facturas WHERE Id={fid} AND EmpresaId={A} AND VentaId={vid};")==1
print("QA_FN02_P7_MISMO_EXPEDIENTE_COMPLETO=PASS retorno_nota_aplicacion_reversion_y_bloqueo_despacho",flush=True)

# Contraste independiente: directa, impuestos, descuento, redondeo y devolución total acumulada.
dc,dp,dv,dw=seed(B,tag+"D")
# La venta usa el precio publicado del catálogo, no el valor enviado por el cliente.
sql(f"""START TRANSACTION;
UPDATE Productos SET Precio=100.05 WHERE Id={dp} AND EmpresaId={B} AND BINARY Nombre='{tag}D';
UPDATE ProductoVariantes SET Precio=100.05 WHERE Id={dv} AND EmpresaId={B} AND ProductoId={dp} AND BINARY Sku='{tag}D';
COMMIT;""")
assert Decimal(sql(f"SELECT Precio FROM ProductoVariantes WHERE Id={dv} AND EmpresaId={B};"))==Decimal("100.05")
metodo="QA_FISCAL_"+tag
api(B,"/metodos-pago","MEDIO_DIRECTA",{"codigo":metodo,"nombre":metodo,"tipo":"Efectivo","activo":True,"orden":0,
    "requiereReferencia":False,"requiereBanco":False,"permiteCambio":False},(200,201))
api(B,"/impuestos","REGLA_FISCAL_PRODUCTO",{"nombre":"QA tributo "+tag,"codigo":"ISV"+tag,"tipo":"Porcentaje","tasa":15,
    "incluidoEnPrecio":False,"seCalculaAntesDescuento":False,"operaciones":["Venta"],"productoIds":[dp]},(200,201))
promo="DES"+tag
api(B,"/descuentos","REGLA_DESCUENTO_PRODUCTO",{"nombre":"QA descuento "+tag,"codigoPromocional":promo,"tipo":"MontoFijo",
    "valor":10.02,"productoIds":[dp]},(200,201))
buy=integer(api(B,"/compras","ENTRADA_DIRECTA_FISCAL",{"proveedorNombre":"QA "+tag,"metodoPago":metodo,"estadoPago":"Pendiente",
    "detalles":[{"productoId":dp,"productoVarianteId":dv,"almacenId":dw,"cantidad":10,"costoUnitario":100}]},(200,201))["id"])
api(B,f"/compras/{buy}/confirmar","STOCK_DIRECTA_FISCAL",{})
vdoc=api(B,"/ventas","DIRECTA_FISCAL",{"clienteId":dc,"metodoPago":metodo,"estadoPago":"Pendiente",
    "codigoPromocional":promo,"envioExonerado":True,"motivoExoneracionEnvio":"QA retiro",
    "detalles":[{"productoId":dp,"productoVarianteId":dv,"almacenId":dw,"cantidad":3,"precioUnitario":100.04}]},(200,201))
vd=integer(vdoc["id"])
api(B,f"/ventas/{vd}/confirmar","DIRECTA_FISCAL_CONFIRMADA",{})
fd=number(f"SELECT Id FROM Facturas WHERE EmpresaId={B} AND VentaId={vd};")
df=api(B,f"/facturas/{fd}","DIRECTA_FISCAL_FACTURA")
assert (df["moneda"],df["subtotal"],df["descuento"],df["impuesto"],df["total"])==(
    "HNL",Decimal("300.15"),Decimal("10.02"),Decimal("43.52"),Decimal("333.65")),df
expect=Decimal("333.65")
assert sql(f"SELECT CONCAT_WS(':',Moneda,Subtotal,Descuento,Impuesto,Total) FROM Facturas WHERE Id={fd} AND EmpresaId={B};")=="HNL:300.15:10.02:43.52:333.65"
assert sum(x["totalLinea"] for x in df["detalles"])==expect
assert tuple((x["cantidad"],x["precioUnitario"]) for x in df["detalles"])==((3,Decimal("100.05")),)
stock(B,dv,dw,7,0)
body={"monto":float(expect),"saldoEsperado":float(expect),"metodoPago":metodo,"claveIdempotencia":str(uuid4()),"referencia":tag+" TOTAL"}
assert api(B,f"/facturas/{fd}/pagos","COBRO_TOTAL_DIRECTA",body)["saldoPendiente"]==0
assert api(B,f"/facturas/{fd}/pagos","COBRO_TOTAL_REINTENTO",body)["saldoPendiente"]==0
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fd};")==1
dl=number(f"SELECT Id FROM VentaDetalles WHERE VentaId={vd} AND ProductoVarianteId={dv};")
def retorno_directo(cant,etapa):
    body={"ventaId":vd,"facturaId":fd,"detalles":[{"ventaDetalleId":dl,"cantidad":cant,"resolucion":3}]}
    r=api(B,"/devoluciones-clientes",etapa,body,(201,))
    rid=integer(r["id"])
    ln=integer(r["detalles"][0]["id"])
    api(B,f"/devoluciones-clientes/{rid}/confirmar",etapa+"_CONFIRMADO",{"lineas":[{"devolucionDetalleId":ln,"disposicion":1,"cantidad":cant}]})
    m=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={B} AND DevolucionClienteId={rid} AND ProductoVarianteId={dv} AND Cantidad={cant};")
    assert Decimal(sql(f"SELECT SUM(Cantidad*CostoUnitario) FROM AsignacionesCostoMovimientoInventario WHERE MovimientoInventarioId={m};"))==100*cant
    return rid
rp=retorno_directo(1,"RETORNO_PARCIAL_DIRECTA")
stock(B,dv,dw,8,0)
rt=retorno_directo(2,"RETORNO_RESTO_DIRECTA")
assert rp!=rt
stock(B,dv,dw,10,0)
api(B,"/devoluciones-clientes","EXCESO_ACUMULADO_DIRECTA",
    {"ventaId":vd,"facturaId":fd,"detalles":[{"ventaDetalleId":dl,"cantidad":1,"resolucion":3}]},(400,409,422))
assert api(B,f"/facturas/{fd}","SIN_REEMBOLSO_AUTOMATICO_DIRECTA")["saldoPendiente"]==0
print("QA_FN02_P7_DIRECTA_FISCAL_RETORNO=PASS HNL total_333_65 cobro_total fisico_parcial_y_total costo_original",flush=True)

# Rama separada compatible con anulación: misma cadena de origen, sin logística ni cobro.
xc,xp,xv,xw=seed(B,tag+"R")
xb=integer(api(B,"/compras","ENTRADA_CASO_ANULABLE",{"proveedorNombre":"QA "+tag,"metodoPago":metodo,"estadoPago":"Pendiente",
    "detalles":[{"productoId":xp,"productoVarianteId":xv,"almacenId":xw,"cantidad":4,"costoUnitario":100}]},(200,201))["id"])
api(B,f"/compras/{xb}/confirmar","ENTRADA_CASO_ANULABLE_CONFIRMADA",{})
q2=integer(api(B,"/cotizaciones","COTIZACION_CASO_ANULABLE",{"clienteId":xc,"observaciones":tag+" R",
    "detalles":[{"productoId":xp,"productoVarianteId":xv,"cantidad":2,"precioUnitario":160}]},(201,))["id"])
for paso in ("enviar","aceptar","convertir"): api(B,f"/cotizaciones/{q2}/{paso}","ANULABLE_"+paso,{})
ord2=number(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={B} AND CotizacionId={q2} AND ClienteId={xc};")
api(B,f"/pedidos-venta/{ord2}/confirmar","RESERVA_CASO_ANULABLE",{"asignaciones":[{"productoVarianteId":xv,"almacenId":xw,"cantidad":2}]})
stock(B,xv,xw,4,2)
p2=api(B,f"/pedidos-venta/{ord2}/facturar","FACTURA_CASO_ANULABLE",{"metodoPago":metodo,"totalEsperado":320})
v2,f2=integer(p2["id"]),integer(p2["facturaId"])
stock(B,xv,xw,2,0)
assert api(B,f"/facturas/{f2}","SALDO_CASO_ANULABLE")["saldoPendiente"]==320
for etapa in ("ANULACION_ELEGIBLE","REINTENTO_ANULACION_ELEGIBLE"):
    api(B,f"/ventas/{v2}/anular",etapa,{"motivoAnulacion":"QA P7 reversión explícita"})
stock(B,xv,xw,4,0)
assert api(B,f"/facturas/{f2}","SALDO_ANULADO_CERO")["saldoPendiente"]==0
assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={B} AND VentaId={v2} AND ProductoVarianteId={xv};")==2
assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={f2};")==0
api(A,f"/facturas/{f2}","ANULACION_CASO_B_AJENA",codes=(403,404))
print("QA_FN02_P7_ANULACION_ELEGIBLE=PASS mismo_pedido sin_envio ni_cobro reverso_unico",flush=True)
