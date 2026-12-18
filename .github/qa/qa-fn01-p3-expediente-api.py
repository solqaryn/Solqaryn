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
assert os.environ.get("SOLQARYN_FN01_P3_LOCAL_FIXTURE") == "1"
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
    ) or re.fullmatch(r"/(?:ordenes-compra|recepciones-compra|facturas-proveedor|compras)\?[a-zA-Z0-9=&]+", path) or re.fullmatch(r"/recepciones-compra/[0-9]+/detalles/[0-9]+/identificador\?tipo=lote&codigo=[a-zA-Z0-9-]+",path), "Ruta local no autorizada para la prueba"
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
    print(f"QA_FN01_P3_FIXTURE_STAGE={stage} http={status}", flush=True)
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
tag = "FN13" + run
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


def good(value, expected, label):
    assert value == expected, f"{label}: esperado={expected!r}; actual={value!r}"

def state(doc, name, numeric):
    s=doc["estado"]
    assert s==numeric or str(s).casefold()==name.casefold(), f"Estado esperado {name}, recibido {s}"

def prov(t,s):
    return integer(api(t,"/proveedores","PROV_"+s,{"nombre":"Proveedor "+tag+s},(200,201))["id"])

def build(t,s,tracked):
    _,p,v,w=seed(t,tag+s)
    pro=prov(t,s)
    q=api(t,"/solicitudes-compra","SOL_"+s,{"proveedorId":pro,"notas":"Expediente "+s,"detalles":[
        {"productoId":p,"productoVarianteId":v,"cantidadSolicitada":10,"costoEstimadoUnitario":100.125}]},(200,201))
    qi=integer(q["id"])
    line={"productoId":p,"productoVarianteId":v,"cantidadOrdenada":10,"precioUnitario":100.125,"descuento":10.25,"impuesto":148.65}
    order_payload={"solicitudCompraId":qi,"proveedorId":pro,"moneda":"HNL","detalles":[line]}
    api(t,"/ordenes-compra","ORD_PREMATURA_"+s,order_payload,(400,409,422))
    for action in ("enviar","aprobar"):
        api(t,f"/solicitudes-compra/{qi}/{action}",action+"_"+s,{})
    q=api(t,f"/solicitudes-compra/{qi}","SOL_RELEER_"+s)
    good(q["estado"],"Aprobada","estado y decisión de solicitud")
    assert q["fechaSolicitudUtc"] and q["fechaDecisionUtc"] and q["decididaPorUsuarioId"]
    good(q["proveedorId"],pro,"proveedor solicitud")
    good(q["detalles"][0]["cantidadSolicitada"],10,"cantidad solicitada")
    rows=api(t,f"/ordenes-compra?solicitudCompraId={qi}","SIN_ORDEN_AUTO_"+s)
    good(rows["totalCount"],0,"aprobar solicitud no crea orden")
    o=api(t,"/ordenes-compra","ORD_"+s,order_payload,(200,201))
    oi,od=integer(o["id"]),integer(o["detalles"][0]["id"])
    for action in ("enviar-aprobacion","aprobar"):
        api(t,f"/ordenes-compra/{oi}/{action}",action+"_"+s,{})
    o=api(t,f"/ordenes-compra/{oi}","ORD_RELEER_"+s)
    state(o,"Aprobada",3)
    good((o["solicitudCompraId"],o["proveedorId"],o["moneda"]),(qi,pro,"HNL"),"vínculo expediente")
    good(tuple(o[k] for k in ("subtotal","descuento","impuesto","total")),
         tuple(map(Decimal,("1001.25","10.25","148.65","1139.65"))),"totales orden")
    assert o["fechaEnvioAprobacionUtc"] and o["fechaAprobacionUtc"]
    lot=[]
    if tracked:
        api(t,f"/trazabilidad-inventario/variantes/{v}/configuracion","POLITICA_"+s,
            {"controlaLote":True,"controlaNumeroSerie":False},method="PUT")
        for i in range(2):
            lot.append(integer(api(t,"/trazabilidad-inventario/lotes",f"LOTE_{s}_{i}",
                {"productoVarianteId":v,"codigo":f"{tag}{s}-L{i}"},(201,))["id"]))
    return t,s,p,v,w,pro,qi,oi,od,lot

def receipt(c,label,received,damaged=0,missing=0,extra=0, expected=0, lot=None, deny=False):
    t,s,p,v,w,pro,qi,oi,od,lots=c
    r=api(t,"/recepciones-compra",f"REC_{s}_{label}",{"ordenCompraId":oi,"detalles":[{
        "ordenCompraDetalleId":od,"almacenId":w,"cantidadRecibida":received,"cantidadDanada":damaged,
        "cantidadFaltante":missing,"cantidadSobrante":extra}]},(200,201))
    ri,di=integer(r["id"]),integer(r["detalles"][0]["id"])
    field=f"/recepciones-compra/{ri}"
    if lot is not None:
        identity=api(t,f"{field}/detalles/{di}/identificador?tipo=lote&codigo={tag}{s}-L{lot}","IDENTIDAD_"+s+"_"+label)
        good(identity["loteId"],lots[lot],"identidad resuelta por contrato de pantalla")
        confirm={"detalles":[{"recepcionCompraDetalleId":di,"partidas":[{"loteId":lots[lot],"cantidad":expected}]}]}
    else:
        confirm={}
    api(t,field+"/confirmar",f"CONF_{s}_{label}",confirm,(400,409,422) if deny else (200,))
    r=api(t,field,f"RELEER_{s}_{label}")
    state(r,"Borrador" if deny else "Recibida",1 if deny else 2)
    good(r["ordenCompraId"],oi,"origen de recepción")
    if not deny:
        assert r["fechaRecepcionUtc"] and r["recibidaPorUsuarioId"]
        good(tuple(r[k] for k in ("cantidadRecibidaTotal","cantidadAceptadaTotal","cantidadDanadaTotal","cantidadFaltanteTotal","cantidadSobranteTotal")),
             (received,expected,damaged,missing,extra),"cantidades de recepción")
    return ri

def saldo(c, accepted):
    t,s,p,v,w,pro,qi,oi,od,lots=c
    data=api(t,f"/recepciones-compra/ordenes/{oi}/saldo",f"SALDO_{s}_{accepted}")
    line=data["lineas"][0]
    good((line["ordenCompraDetalleId"],line["cantidadAceptadaAcumulada"],line["cantidadPendiente"],data["completa"]),
         (od,accepted,10-accepted,accepted==10),"saldo contra la misma orden")

def invoice(c,label,qty=10,price=100.125,discount=10.25,tax=148.65,currency="HNL",vendor=None, reject=False):
    t,s,p,v,w,pro,qi,oi,od,lots=c
    now=datetime.now(timezone.utc).isoformat().replace("+00:00","Z")
    payload={"proveedorId":pro if vendor is None else vendor,"ordenCompraId":oi,"numeroFactura":tag+s+label,
        "fechaEmisionUtc":now,"moneda":currency,"detalles":[{"ordenCompraDetalleId":od,"cantidadFacturada":qty,
        "precioUnitario":price,"descuento":discount,"impuesto":tax}]}
    d=api(t,"/facturas-proveedor",f"FACT_{s}_{label}",payload,(400,409,422) if vendor is not None else (200,201))
    if vendor is not None: return None
    fi=integer(d["id"])
    api(t,f"/facturas-proveedor/{fi}/registrar",f"REG_{s}_{label}",{},(400,409,422) if reject else (200,))
    d=api(t,f"/facturas-proveedor/{fi}",f"FACT_RELEER_{s}_{label}")
    state(d,"Borrador" if reject else "Registrada",1 if reject else 2)
    good((d["ordenCompraId"],d["proveedorId"],d["moneda"],d["detalles"][0]["ordenCompraDetalleId"]),
         (oi,pro,currency,od),"factura vinculada persistida")
    if not reject: assert d["fechaRegistroUtc"] and d["registradaPorUsuarioId"]
    good((d["descuento"], d["impuesto"]), (Decimal(str(discount)),Decimal(str(tax))),"descuento e impuesto guardados")
    good(d["total"], Decimal(qty)*Decimal(str(price))-Decimal(str(discount))+Decimal(str(tax)), "total persistido")
    return fi

def match(c,status,kinds):
    t,s,p,v,w,pro,qi,oi,od,lots=c
    m=api(t,f"/conciliacion/ordenes-compra/{oi}/three-way-match","CONCILIACION_"+s)
    state(m,"Aprobado" if status==1 else "Discrepancia",status)
    good(m["ordenCompraId"],oi,"orden conciliada")
    kinds_actual=[]
    for d in m["discrepancias"]:
        x=d["tipo"]
        if isinstance(x,int): x={1:"Cantidad",2:"Precio",3:"Descuento",4:"Impuesto",5:"Moneda"}[x]
        kinds_actual.append(x)
        good(d["ordenCompraDetalleId"],0 if x=="Moneda" else od,"origen de diferencia")
        if s=="DIF" and x=="Cantidad":
            good(tuple(d[k] for k in ("esperadoOrdenado","valorRecepcion","valorFacturado")),(10,8,8),"diferencia cantidad real")
        if x=="Moneda": good((d["esperadoTexto"],d["valorFacturadoTexto"]),("HNL","USD"),"moneda no convertida")
    good(set(kinds_actual),set(kinds),"diferencias de tres vías")

c=build(A,"OK",True)
t,s,p,v,w,pro,qi,oi,od,lots=c
saldo(c,0)
r1=receipt(c,"PARCIAL",6,damaged=1,missing=2,extra=1,expected=4,lot=0)
saldo(c,4)
stock(A,v,w,4,0)
invoice(c,"AJENA",vendor=prov(A,"OTRO"))
invoice(c,"SIN_RESPALDO",qty=5,reject=True)
r0=receipt(c,"EXCESO",7,deny=True)
saldo(c,4)
stock(A,v,w,4,0)
r2=receipt(c,"COMPLETA",6,expected=6,lot=1)
saldo(c,10)
stock(A,v,w,10,0)
fi=invoice(c,"VALIDA")
match(c,1,[])
rc=api(A,f"/recepciones-compra?ordenCompraId={oi}","HISTORIAL_RECEPCIONES")
good({x["id"] for x in rc["items"]},{r0,r1,r2},"historial de las tres recepciones documentadas")
ks=api(A,f"/inventario/movimientos?productoId={p}","KARDEX_EXPEDIENTE")
good({(x["referenciaId"],x["cantidad"],x["stockNuevo"]) for x in ks if x["causa"]=="RecepcionCompra"},
     {(r1,4,4),(r2,6,10)},"Kardex parcial y total sin movimiento de exceso")
part=api(A,f"/trazabilidad-inventario/partidas?productoVarianteId={v}&almacenId={w}","PARTIDAS_EXPEDIENTE")
good({(x["loteId"],x["fisico"],x["disponible"]) for x in part},
     {(lots[0],4,4),(lots[1],6,6)},"lotes en saldo trazado")
for value,path in ((qi,"solicitudes-compra"),(oi,"ordenes-compra"),(r1,"recepciones-compra"),(fi,"facturas-proveedor")):
    api(B,f"/{path}/{value}","NO_VISIBLE_"+path,codes=(403,404))
api(B,f"/conciliacion/ordenes-compra/{oi}/three-way-match","NO_VISIBLE_CONCILIACION",codes=(403,404))
print("QA_FN01_P3_EXPEDIENTE_COINCIDE=PASS",flush=True)

d=build(A,"DIF",False)
receipt(d,"PARCIAL",8,expected=8)
saldo(d,8)
invoice(d,"DIFERENTE",qty=8,price=101.25,discount=8,tax=125.5,currency="USD")
match(d,2,["Cantidad","Precio","Descuento","Impuesto","Moneda"])
print("QA_FN01_P3_EXPEDIENTE_DIFIERE=PASS",flush=True)
