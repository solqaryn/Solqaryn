"""Comprobación exclusiva de las dos empresas sintéticas de QA. Sin pagos reales."""
import json, os, re, secrets, signal, subprocess, urllib.error, urllib.request
from decimal import Decimal

API="https://solqaryn.onrender.com"
PROXY="https://solqarynqa-nu.vercel.app/api"
DEPLOYED="5a458376b51c3cb47523c0aa6fd3e505ea2f311b"
FRONTEND_DEPLOYED="7ae3351f0c140b3ee77298866b35202ebf0b1aaa"
assert os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa"
assert os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("SOLQARYN_P3_LIVE_FIXTURE")=="1"
for key,value in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items():
    assert os.environ.get(key)==value, key
assert os.environ.get("DB_PASSWORD")
instance=os.environ["QA_MYSQL_CLIENT"]
assert re.fullmatch(r"[a-f0-9]{64}",instance)
rid=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",rid)
tag="P3L"+rid
names=("qa-fn03-p3-5a458376b5-a","qa-fn03-p3-5a458376b5-b")
dual="qap3ab"+rid
only="qap3a"+rid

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
    if payload is not None and path in {"/ordenes-compra", "/recepciones-compra"}:
        assert type(tenant) is int and tenant > 0
        run_id = os.environ["GITHUB_RUN_ID"]
        assert re.fullmatch(r"[0-9]+", run_id)
        headers["Idempotency-Key"] = f"qa-p3-{run_id}-{tenant}-{path[1:]}"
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
    print(f"QA_P3_LIVE_API_STAGE={stage} http={status}", flush=True)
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

def revocar(A, B):
    sql(f"""START TRANSACTION;
UPDATE UsuarioEmpresas m JOIN Usuarios u ON m.UsuarioId=u.Id JOIN Empresas e ON e.Id=m.EmpresaId
SET m.Activa=0 WHERE BINARY u.NombreUsuario IN ('{dual}','{only}')
 AND e.Id IN ({A},{B}) AND BINARY e.Nombre IN ({nombres()});
UPDATE Usuarios SET Activo=0,Bloqueado=1 WHERE BINARY NombreUsuario IN ('{dual}','{only}');
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0
WHERE r.EmpresaId IN ({A},{B}) AND BINARY e.Nombre IN ({nombres()}) AND BINARY r.Nombre IN ('{dual}a','{dual}b');
UPDATE Empresas SET Activa=0 WHERE Id IN ({A},{B}) AND BINARY Nombre IN ({nombres()});
COMMIT;""")
    assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario IN ('{dual}','{only}') AND Activo=1;")==0
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id IN ({A},{B}) AND BINARY Nombre IN ({nombres()}) AND Activa=1;")==0
    assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE BINARY u.NombreUsuario IN ('{dual}','{only}') AND m.Activa=1;")==0

identity()
assert number("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261218151000_QaTrazabilidadComercial';")==1
A=int(os.environ["P3_EMPRESA_A"]); B=int(os.environ["P3_EMPRESA_B"])
assert A>187 and B>187 and A!=B
assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={A} AND BINARY Nombre='{names[0]}' AND Activa=1;")==1
assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={B} AND BINARY Nombre='{names[1]}' AND Activa=1;")==1
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario IN ('{dual}','{only}');")==0
for table in ("Clientes","Productos","ProductoVariantes","ExistenciasVariante","MovimientosInventario","Roles","UsuarioEmpresas","PartidasTrazabilidadComercial","TransicionesTrazabilidadComercial","ConfigEmpresas"):
    assert number(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({A},{B});")==0,table
before=huella_no_fixtures()
codes=("COMPRAS.VER","COMPRAS.CREAR","COMPRAS.CONFIRMAR","COMPRAS.APROBAR","PROVEEDORES.CREAR",
       "VENTAS.VER","VENTAS.CREAR","VENTAS.CONFIRMAR","VENTAS.APROBAR","VENTAS.ANULAR",
       "MOVIMIENTOSINVENTARIO.VER","MOVIMIENTOSINVENTARIO.CREAR","MOVIMIENTOSINVENTARIO.EDITAR","INVENTARIO.VER","METODOSPAGO.CREAR")
perms=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0") for code in codes]
assert len(set(perms))==len(codes) and all(k>0 for k in perms)
def membresias():
    pa,pb=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
    ha,hb=clave_en_memoria(dual,pa),clave_en_memoria(only,pb)
    stmts=["START TRANSACTION;"]
    for side,empresa in (("a",A),("b",B)):
        nm=dual+side
        stmts.extend([f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{nm}','{nm.upper()}','Fixture temporal P3 QA',0,0,1,{empresa},1,0,UTC_TIMESTAMP(6));",f"SET @r{side}=LAST_INSERT_ID();"])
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

def interrumpido(signum,frame):
    raise RuntimeError("Validación P3 interrumpida")
signal.signal(signal.SIGTERM,interrumpido)
signal.signal(signal.SIGINT,interrumpido)

try:
    token=membresias()
    identity()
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
    motivo={"motivoAnulacion":"QA P3 reversión completa sin pagos"}
    api(B,f"/ventas/{vid}/anular","REVERSO_A_INACCESIBLE_EN_B",motivo,(403,404))
    stock(A,va,wa,0,0)
    stock(B,vb,wb,1,0)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND Causa=6;")==0
    api(A,f"/ventas/{vid}/anular","REVERSO_DE_LA_MISMA_SALIDA",motivo)
    api(A,f"/ventas/{vid}/anular","REVERSO_REINTENTO",motivo)
    stock(A,va,wa,1,0)
    saldo_publico(1,0,"SALDO_PUBLICO_REVERSO")
    stock(B,vb,wb,1,0)
    assert listar(B,vb,wb,"PARTIDA_B_SIN_CAMBIOS")==b_publica
    movv=number(f"SELECT Id FROM MovimientosInventario WHERE EmpresaId={A} AND VentaId={vid} AND ProductoVarianteId={va} AND AlmacenId={wa} AND Causa=6 AND Cantidad=1 AND StockAnterior=0 AND StockNuevo=1;")
    rows=sql(f"SELECT Etapa,COALESCE(MovimientoInventarioId,0),COALESCE(DetalleReservaId,0),COALESCE(DetalleSalidaOriginalId,0),Cantidad FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} ORDER BY Id;").splitlines()
    assert rows==[f"1\t{movr}\t0\t0\t1","2\t0\t0\t0\t1",f"4\t{movs}\t{res}\t0\t1",f"5\t{movv}\t0\t{movs}\t1"],rows
    assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={B} AND PartidaTrazabilidadComercialId={ptb} AND Etapa=1 AND Cantidad=1;")==1
    assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={B} AND PartidaTrazabilidadComercialId={ptb};")==1
    serie=api(A,f"/trazabilidad-inventario/series/{sa}","SERIE_ORIGINAL_REINGRESADA")
    assert serie["id"]==sa and serie["loteInventarioId"]==la
    assert str(serie["estado"]).lower() in {"disponible","1"},serie["estado"]
    assert number(f"SELECT COUNT(*) FROM FacturaPagos WHERE FacturaId={fid};")==0
    kardex=api(A,f"/inventario/movimientos?productoId={pa}","KARDEX_A")
    assert {movr,movs,movv}.issubset({x["id"] for x in kardex})

    identity()
    assert huella_no_fixtures()==before
finally:
    revocar(A,B)
    assert huella_no_fixtures()==before
    print("QA_FN03_P3_REVOCACION=PASS empresas=2 usuarios=2",flush=True)
print("QA_FN03_P3_DESPLEGADO=PASS receipt=1 reserve=1 sale=1 reverse=1 saldo_restaurado=1 permisos_empresa=PASS pagos=0",flush=True)
