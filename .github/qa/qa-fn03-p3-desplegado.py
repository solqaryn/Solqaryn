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
tag="P3L50346114305"
names=("qa-fn03-p3-5a458376b5-a","qa-fn03-p3-5a458376b5-b")
dual="qap3ab50346114305"
only="qap3a50346114305"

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




def api(tenant, path, label, payload=None, codes=(200,), method=None):
    return request(path,label,payload,token,tenant,codes,method)
def ids(s, length):
    xs=s.split("\t")
    assert len(xs)==length and all(re.fullmatch(r"[1-9][0-9]*",x) for x in xs), s
    return tuple(map(int,xs))
def stock(t,v,w,physical,reserved):
    assert sql(f"SELECT StockFisico,StockReservado FROM ExistenciasVariante WHERE EmpresaId={t} AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId IS NULL;")==f"{physical}\t{reserved}"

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
assert (A,B)==(189,190)
for tenant, expected_name in zip((A,B),names):
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{expected_name}' AND Activa=0;")==1
assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id IN ({A},{B}) AND BINARY Nombre IN ({nombres()}) AND Activa=0;")==2
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario IN ('{dual}','{only}') AND Activo=0 AND Bloqueado=1;")==2
assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId IN ({A},{B}) AND Activa=1;")==0
assert number(f"SELECT COUNT(*) FROM PartidasTrazabilidadComercial WHERE EmpresaId IN ({A},{B});")==2
before=huella_no_fixtures()
def original(t,suffix):
    return ids(sql(f"""SELECT x.Id,x.ProductoVarianteId,x.AlmacenId,x.LoteInventarioId,x.SerieInventarioId,x.RecepcionCompraDetalleId,v.ProductoId
FROM PartidasTrazabilidadComercial x JOIN ProductoVariantes v ON v.Id=x.ProductoVarianteId AND v.EmpresaId=x.EmpresaId
WHERE x.EmpresaId={t} AND BINARY v.Sku='{tag+suffix}' AND x.CantidadInicial=1;"""),7)
pta,va,wa,la,sa,da,pa=original(A,"A")
ptb,vb,wb,lb,sb,db,pb=original(B,"B")
assert pta!=ptb and la!=lb and sa!=sb
stock(A,va,wa,1,1)
stock(B,vb,wb,1,0)
movr=number(f"SELECT MovimientoInventarioId FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} AND Etapa=1 AND Cantidad=1;")
res=number(f"SELECT DetalleOrigenId FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta} AND Etapa=2 AND Cantidad=1 AND MovimientoInventarioId IS NULL;")
assert number(f"SELECT COUNT(*) FROM TransicionesTrazabilidadComercial WHERE EmpresaId={A} AND PartidaTrazabilidadComercialId={pta};")==2
pedido=number(f"SELECT Id FROM PedidosVenta WHERE EmpresaId={A};")
assert number(f"SELECT COUNT(*) FROM Ventas WHERE EmpresaId={A};")==0
uid=number(f"SELECT Id FROM Usuarios WHERE BINARY NombreUsuario='{dual}' AND Activo=0 AND Bloqueado=1;")
ra=number(f"SELECT Id FROM Roles WHERE EmpresaId={A} AND BINARY Nombre='{dual}a' AND Activo=0 AND EsAdministrador=0;")
rb=number(f"SELECT Id FROM Roles WHERE EmpresaId={B} AND BINARY Nombre='{dual}b' AND Activo=0 AND EsAdministrador=0;")
assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE UsuarioId={uid} AND ((EmpresaId={A} AND RolId={ra}) OR (EmpresaId={B} AND RolId={rb})) AND Activa=0;")==2
codes=("FACTURACION.CREAR","FACTURACION.VER","MOVIMIENTOSINVENTARIO.CONFIRMAR")
perms=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in codes]
assert all(x>0 for x in perms) and len(set(perms))==3
pwd=secrets.token_urlsafe(32)
hh=clave_en_memoria(dual,pwd)
grants="\n".join(f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES ({ra},{p});" for p in perms)
def listar(t,v,w,label,codes=(200,)):
    return api(t,f"/trazabilidad-inventario/partidas?productoVarianteId={v}&almacenId={w}",label,codes=codes)
def saldo_publico(physical,reserved,label):
    rows=listar(A,va,wa,label)
    assert len(rows)==1
    p=rows[0]
    assert (p["id"],p["loteId"],p["serieId"],p["recepcionCompraDetalleId"])==(pta,la,sa,da)
    assert (p["fisico"],p["reservado"],p["disponible"])==(physical,reserved,physical-reserved)
def interrumpido(signum,frame):
    raise RuntimeError("Validación P3 interrumpida")
signal.signal(signal.SIGTERM,interrumpido)
signal.signal(signal.SIGINT,interrumpido)
try:
    sql(f"""START TRANSACTION;
UPDATE Empresas SET Activa=1 WHERE Id IN ({A},{B}) AND BINARY Nombre IN ({nombres()}) AND Activa=0;
UPDATE Roles SET Activo=1 WHERE (Id={ra} AND EmpresaId={A} AND BINARY Nombre='{dual}a') OR (Id={rb} AND EmpresaId={B} AND BINARY Nombre='{dual}b');
{grants}
UPDATE Usuarios SET PasswordHash='{hh}',Activo=1,Bloqueado=0 WHERE Id={uid} AND BINARY NombreUsuario='{dual}';
UPDATE UsuarioEmpresas SET Activa=1 WHERE UsuarioId={uid} AND ((EmpresaId={A} AND RolId={ra}) OR (EmpresaId={B} AND RolId={rb}));
COMMIT;""")
    token=request("/auth/login","LOGIN_DOBLE",{"nombreUsuario":dual,"password":pwd})["token"]
    for t in (A,B):
        cargo=request(f"/tenant-context/{t}","ROL_MINIMO_QA",token=token,tenant=t)
        assert cargo["empresaId"]==t and cargo["esAdministrador"] is False
    path=f"/pedidos-venta/{pedido}"
    total=api(A,path,"TOTAL_PEDIDO_ORIGINAL")["total"]
    assert isinstance(total,(Decimal,int)) and total>0
    api(B,path,"PEDIDO_A_INVISIBLE_B",codes=(403,404))
    b_publica=listar(B,vb,wb,"PARTIDA_ORIGINAL_PUBLICA_B")
    assert len(b_publica)==1 and b_publica[0]["id"]==ptb
    saldo_publico(1,1,"SALDO_PUBLICO_RESERVA_ORIGINAL")
    code="QA_"+tag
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
