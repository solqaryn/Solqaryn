"""QA-FN-01: aceptación sobre dos empresas sintéticas autorizadas, no producción."""
import json, secrets, signal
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
assert os.environ.get("QA_FN01_P5_LIVE") == "1"
API="https://solqaryn.onrender.com"
DEPLOYED="6fea6da68be508831c2f6dd18b2333375fde0af2"
for key,value in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items():
    assert os.environ.get(key)==value,key
assert os.environ.get("DB_PASSWORD")
instance=os.environ["QA_MYSQL_CLIENT"]
assert re.fullmatch(r"[a-f0-9]{64}",instance)
run=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",run)
tag="FN1L"+run
names=("qa-fn01-p5-6fea6da68b-a","qa-fn01-p5-6fea6da68b-b")
dual="qafn1p5ab"+run
only="qafn1p5a"+run
reader_name="qafn1p5r"+run
none_name="qafn1p5n"+run
A,B=192,193

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
def request(path, stage, payload=None, token=None, tenant=None, codes=(200,), method=None):
    assert re.fullmatch(r"/[a-z0-9/_-]+", path) or re.fullmatch(
        r"/inventario/movimientos\?productoId=[1-9][0-9]*", path
    ) or re.fullmatch(
        r"/trazabilidad-inventario/partidas\?productoVarianteId=[1-9][0-9]*&almacenId=[1-9][0-9]*", path
    ) or re.fullmatch(r"/compras/reportes/detalle\?proveedorId=[1-9][0-9]*", path) or re.fullmatch(r"/ordenes-compra\?solicitudCompraId=[1-9][0-9]*",path) or re.fullmatch(r"/recepciones-compra\?ordenCompraId=[1-9][0-9]*",path) or re.fullmatch(r"/recepciones-compra/[0-9]+/detalles/[0-9]+/identificador\?tipo=lote&codigo=[a-zA-Z0-9-]+",path), "Ruta no autorizada para la prueba"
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
    req = urllib.request.Request(API + path, raw, headers=headers, method=method)
    try:
        with opener.open(req, timeout=45) as reply:
            status, body = reply.status, reply.read(1500000)
    except urllib.error.HTTPError as exc:
        status, body = exc.code, exc.read(200000)
    parsed = json.loads(body, parse_float=Decimal) if body else {}
    if status not in codes:
        detail = str(parsed.get("message") or parsed.get("detail") or parsed.get("title") or "")
        detail = re.sub(r"[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ,.()-]", "", detail)[:220] if not stage.startswith("LOGIN") else ""
        raise RuntimeError(f"{stage} unexpected HTTP {status}: {detail}")
    if status < 300:
        assert parsed.get("success") is True, stage
    print(f"QA_FN01_P5_API_STAGE={stage} http={status}", flush=True)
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
    for path in ("/health", "/health/ready"):
        with opener.open(urllib.request.Request(API+path,headers={"Cache-Control":"no-cache"}),timeout=35) as r:
            assert r.status==200
            data=json.load(r)
            if path=="/health":
                assert r.headers.get_all("X-Solqaryn-Backend-Commit")==[DEPLOYED],"SHA backend"
                assert data.get("service")=="Solqaryn API"
            else:
                assert data.get("status")=="ready" and data.get("database")=="connected"
    assert sql("SELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);").split("\t")==["solqaryn_qa","solqaryn_qa_user"]

def nombres():
    return ",".join("'"+n+"'" for n in names)

def huella_no_fixtures():
    return sql(f"""SELECT SHA2(CONCAT_WS(':',Id,HEX(Nombre),Activa),256) FROM Empresas
WHERE BINARY Nombre NOT IN ({nombres()}) ORDER BY Id;
SELECT SHA2(CONCAT_WS(':',Id,HEX(COALESCE(NombreComercial,'')),HEX(COALESCE(NombreVisibleSistema,''))),256)
FROM EmpresaConfiguraciones WHERE Activa=1 ORDER BY Id;""")

def clave_en_memoria(usuario, password):
    r=subprocess.run(["htpasswd","-niBC","12",usuario],input=password+"\n",text=True,capture_output=True,timeout=30,check=True)
    h=r.stdout.strip().split(":",1)[1]
    assert re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}", h)
    return h

def revocar():
    usuarios=",".join("'"+n+"'" for n in (dual,only,reader_name,none_name))
    roles=",".join("'"+n+"'" for n in (dual+"a",dual+"b",reader_name,none_name))
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas m JOIN Usuarios u ON m.UsuarioId=u.Id JOIN Empresas e ON e.Id=m.EmpresaId
SET m.Activa=0 WHERE BINARY u.NombreUsuario IN ({usuarios})
 AND e.Id IN ({A},{B}) AND BINARY e.Nombre IN ({nombres()});
UPDATE Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id JOIN Empresas e ON e.Id=m.EmpresaId
SET u.Activo=0,u.Bloqueado=1 WHERE BINARY u.NombreUsuario IN ({usuarios})
 AND e.Id IN ({A},{B}) AND BINARY e.Nombre IN ({nombres()});
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0
WHERE r.EmpresaId IN ({A},{B}) AND BINARY e.Nombre IN ({nombres()}) AND BINARY r.Nombre IN ({roles});
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario IN ({usuarios}) AND Activo=1;")==0
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId IN ({A},{B}) AND Activa=1;")==0

def membresias():
    pa,pb=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
    ha,hb=clave_en_memoria(dual,pa),clave_en_memoria(only,pb)
    stmts=["START TRANSACTION;"]
    for side,empresa in (("a",A),("b",B)):
        nm=dual+side
        stmts.extend([f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{nm}','{nm.upper()}','Fixture temporal FN01 QA',0,0,1,{empresa},1,0,UTC_TIMESTAMP(6));",f"SET @r{side}=LAST_INSERT_ID();"])
        stmts.extend(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{side},{perm});" for perm in perms)
    for usr,h,bind in ((dual,ha,True),(only,hb,False)):
        stmts.extend([f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{usr}','{usr}','{h}',@ra,1,0,0,UTC_TIMESTAMP(6));",
                      "SET @u=LAST_INSERT_ID();",f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u,{A},@ra,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"])
        if bind:
            stmts.append(f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u,{B},@rb,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));")
    stmts.append("COMMIT;")
    sql("\n".join(stmts))
    aa=request("/auth/login","LOGIN_DOBLE",{"nombreUsuario":dual,"password":pa})["token"]
    outsider=request("/auth/login","LOGIN_SOLO_A",{"nombreUsuario":only,"password":pb})["token"]
    assert request(f"/tenant-context/{A}","CUENTA_SOLO_A_AUTORIZADA",token=outsider,tenant=A)["empresaId"]==A
    request(f"/tenant-context/{B}","CUENTA_SIN_MEMBRESIA_EN_B",token=outsider,tenant=B,codes=(403,404))
    for k in (A,B):
        cargo=request(f"/tenant-context/{k}","ROL_MINIMO_QA",token=aa,tenant=k)
        assert cargo["empresaId"]==k and cargo["esAdministrador"] is False
    return aa

def crear_rol(name,codes):
    pwd=secrets.token_urlsafe(32)
    hh=clave_en_memoria(name,pwd)
    ids=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in codes]
    grants="\n".join(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@role,{p});" for p in ids)
    sql(f"""START TRANSACTION;
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
      VALUES ('{name}','{name.upper()}','QA FN01 temporal',0,0,1,{A},1,0,UTC_TIMESTAMP());
    SET @role=LAST_INSERT_ID();
    INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
      VALUES ('{name}','{name}','{hh}',@role,1,0,0,UTC_TIMESTAMP());
    SET @u=LAST_INSERT_ID();
    INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
      VALUES (@u,{A},@role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
    {grants}
    COMMIT;""")
    return request("/auth/login","LOGIN_ROL",{"nombreUsuario":name,"password":pwd})["token"]

def seed(tenant, mark):
    assert tenant in (A,B)
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre IN ({nombres()}) AND Activa=1;")==1
    data = sql(f"""START TRANSACTION;
    UPDATE Empresas SET Rtn=CONCAT('08011999',LPAD({tenant},6,'0')),Direccion='Dirección QA aislada' WHERE Id={tenant} AND BINARY Nombre IN ({nombres()});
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
    VALUES ({tenant},NULL,2,@instante,'QA FN01 FIFO',@instante,@instante);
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
    print(f"QA_FN01_P5_{key}={value}",flush=True)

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


identity()
for migration in ("20261218151000_QaTrazabilidadComercial","20261218174500_QaDevolucionProveedorKardex"):
    assert number(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{migration}';")==1
for tenant,expected in zip((A,B),names):
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{expected}' AND Activa=1;")==1
for table in ("Clientes","Productos","ProductoVariantes","ExistenciasVariante","MovimientosInventario","Roles","UsuarioEmpresas","PartidasTrazabilidadComercial","TransicionesTrazabilidadComercial","ConfigEmpresas","OrdenesCompra","RecepcionesCompra"):
    print("QA_FN01_P5_PRECHECK="+table,flush=True)
    assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({A},{B});")==0,table
for table in ("FacturasProveedor","DevolucionesProveedor"):
    print("QA_FN01_P5_PRECHECK="+table+"_POR_ORDEN",flush=True)
    assert number(f"SELECT COUNT(*) FROM {table} doc JOIN OrdenesCompra o ON o.Id=doc.OrdenCompraId WHERE o.EmpresaId IN ({A},{B});")==0,table
before=huella_no_fixtures()
codes=("COMPRAS.VER","COMPRAS.CREAR","COMPRAS.EDITAR","COMPRAS.CONFIRMAR","COMPRAS.APROBAR",
       "COMPRAS.ANULAR","PROVEEDORES.CREAR","MOVIMIENTOSINVENTARIO.VER","MOVIMIENTOSINVENTARIO.EDITAR",
       "MOVIMIENTOSINVENTARIO.CREAR","FINANZAS.VER","FINANZAS.CREAR","FINANZAS.EDITAR","FINANZAS.ANULAR")
perms=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in codes]
assert len(set(perms))==len(codes)

def interrumpido(signum,frame):
    raise RuntimeError("Validación FN01 interrumpida")
signal.signal(signal.SIGTERM,interrumpido)
signal.signal(signal.SIGINT,interrumpido)


try:
    log("FIXTURES_INICIADOS","SI")
    token=membresias()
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

    reader=crear_rol(reader_name,("COMPRAS.VER","FINANZAS.VER"))
    none=crear_rol(none_name,())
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

    ta=expediente(A,"TA",2,trazable=True)
    tb=expediente(B,"TB",1,trazable=True)
    pa,va,wa,ria,rda,fia,lotsa=ta
    pb,vb,wb,rib,rdb,fib,lotsb=tb
    def partidas(t,v,w):
        return api(t,f"/trazabilidad-inventario/partidas?productoVarianteId={v}&almacenId={w}","PARTIDAS")
    a0=partidas(A,va,wa)
    assert {x["serieId"] for x in a0}=={x["serieId"] for x in lotsa}
    elegida=next(p["id"] for p in a0 if p["serieId"]==lotsa[0]["serieId"])
    b0=partidas(B,vb,wb)
    assert len(b0)==1 and b0[0]["serieId"]==lotsb[0]["serieId"]
    assert b0[0]["recepcionCompraDetalleId"]==rdb
    dev=borrador(A,ta,1,"TRAZABLE_PARCIAL")
    assert confirmar(A,dev,"SIN_PARTIDA_RECHAZADA",{},(400,409,422)) is None
    sele={"detalles":[{"detalleDevolucionProveedorId":integer(dev["detalles"][0]["id"]),"partidas":[{"partidaId":elegida,"cantidad":1}]}]}
    confirmar(A,dev,"TRAZABLE_CONFIRMAR",sele)
    confirmar(A,dev,"TRAZABLE_REINTENTO",sele)
    auditoria_fisica(A,dev,ta,1)
    assert {p["serieId"]:p["fisico"] for p in partidas(A,va,wa)}=={lotsa[0]["serieId"]:0,lotsa[1]["serieId"]:1}
    stock(A,va,wa,1,0)
    anular(A,dev,"TRAZABLE_ANULAR")
    anular(A,dev,"TRAZABLE_ANULAR_REINTENTO")
    auditoria_fisica(A,dev,ta,1,True)
    stock(A,va,wa,2,0)
    assert {(x["serieId"],x["recepcionCompraDetalleId"],x["fisico"]) for x in partidas(A,va,wa)}=={(x["serieId"],rda,1) for x in lotsa}
    stock(B,vb,wb,1,0)
    assert partidas(B,vb,wb)==b0
    log("TRAZABILIDAD_Y_KARDEX","PASS")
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
    print("QA_FN01_P5_EXPEDIENTE_COINCIDE=PASS",flush=True)

    d=build(A,"DIF",False)
    receipt(d,"PARCIAL",8,expected=8)
    saldo(d,8)
    invoice(d,"DIFERENTE",qty=8,price=101.25,discount=8,tax=125.5,currency="USD")
    match(d,2,["Cantidad","Precio","Descuento","Impuesto","Moneda"])
    print("QA_FN01_P5_EXPEDIENTE_DIFIERE=PASS",flush=True)
    identity()
    assert huella_no_fixtures()==before
finally:
    revocar()
    assert huella_no_fixtures()==before
    log("CREDENCIALES_REVOCADAS","PASS")
log("DESPLEGADO_API_MYSQL","PASS")
