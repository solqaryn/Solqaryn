"""QA-FN-01: aceptación sobre dos empresas sintéticas autorizadas, no producción."""
import json, secrets, signal, time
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
assert os.environ.get("QA_FN01_P5_BROWSER") == "1"
API="https://solqaryn.onrender.com"
DEPLOYED="6fea6da68be508831c2f6dd18b2333375fde0af2"
for key,value in {"DB_HOST":"solqaryn-mysql-solqaryn.h.aivencloud.com","DB_PORT":"14402","DB_NAME":"solqaryn_qa","DB_USER":"solqaryn_qa_user"}.items():
    assert os.environ.get(key)==value,key
assert os.environ.get("DB_PASSWORD")
instance=os.environ["QA_MYSQL_CLIENT"]
assert re.fullmatch(r"[a-f0-9]{64}",instance)
run=os.environ["GITHUB_RUN_ID"]
assert re.fullmatch(r"[0-9]{1,15}",run)
tag="FN1UI"+run
names=("qa-fn01-p5-6fea6da68b-a","qa-fn01-p5-6fea6da68b-b")
dual="qafn1uiab"+run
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


def abrir_salud(url, label):
    for intento in range(1,4):
        try:
            reply=opener.open(urllib.request.Request(url,headers={"Cache-Control":"no-cache"}),timeout=55)
            print(f"QA_FN01_P5_BROWSER_HEALTH=PASS etapa={label}",flush=True)
            return reply
        except urllib.error.HTTPError as exc:
            if exc.code not in (502,503,504) or intento==3:
                raise
            print(f"QA_FN01_P5_BROWSER_HEALTH_ESPERA={label} intento={intento} http={exc.code}",flush=True)
        except (TimeoutError, urllib.error.URLError) as exc:
            if isinstance(exc, urllib.error.URLError) and not isinstance(exc.reason, TimeoutError):
                raise
            if intento==3:
                raise RuntimeError("Sin respuesta QA: "+label) from exc
            print(f"QA_FN01_P5_BROWSER_HEALTH_ESPERA={label} intento={intento} timeout",flush=True)
        time.sleep(4*intento)

def identity():
    for path in ("/health", "/health/ready"):
        with abrir_salud(API+path, "render_ready" if path.endswith("/ready") else "render_commit") as r:
            assert r.status==200
            data=json.load(r)
            if path=="/health":
                assert r.headers.get_all("X-Solqaryn-Backend-Commit")==[DEPLOYED],"SHA backend"
                assert data.get("service")=="Solqaryn API"
            else:
                assert data.get("status")=="ready" and data.get("database")=="connected"
    with abrir_salud("https://solqarynqa-nu.vercel.app/api/health","vercel_commit") as r:
        assert r.status==200
        assert r.headers.get_all("X-Solqaryn-Backend-Commit")==[DEPLOYED], "SHA proxy/backend"
        assert r.headers.get_all("X-Solqaryn-Frontend-Commit")==[DEPLOYED], "SHA frontend"
        assert r.headers.get_all("X-Solqaryn-Environment")==["QA"], "Entorno del proxy"
        assert json.load(r).get("service")=="Solqaryn API"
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
    return aa,pa


def api(tenant, path, label, payload=None, codes=(200,), method=None):
    assert tenant in (A,B)
    return request(path,label,payload,token,tenant,codes,method)

def stock(t,v,w,physical,reserved):
    assert sql(f"SELECT StockFisico,StockReservado FROM ExistenciasVariante WHERE EmpresaId={t} AND ProductoVarianteId={v} AND AlmacenId={w} AND UbicacionAlmacenId IS NULL;")==f"{physical}\t{reserved}"

def original(t,suffix,tipo,cantidad):
    assert (t,suffix,tipo,cantidad) in ((A,"S","serie",2),(A,"L","lote",4),(A,"O","ordinaria",1),(B,"F","serie",1))
    mark="FN1UI50483672174"+suffix
    line=sql(f"""SELECT r.Id,d.Id,v.ProductoId,v.Id,d.AlmacenId,r.Estado,d.CantidadRecibida
FROM ProductoVariantes v JOIN RecepcionCompraDetalles d ON d.ProductoVarianteId=v.Id
JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=v.EmpresaId
JOIN OrdenesCompra o ON o.Id=r.OrdenCompraId AND o.EmpresaId=r.EmpresaId
WHERE v.EmpresaId={t} AND BINARY v.Sku='{mark}';""").split("\t")
    assert len(line)==7 and all(re.fullmatch("[1-9][0-9]*",z) for z in line[:5])
    ri,di,pi,vi,wi=map(int,line[:5])
    estado=line[5].lower()
    assert estado in ("borrador","recibida","1","2") and Decimal(line[6])==cantidad, "Estado o cantidad inesperados"
    confirmed=estado in ("recibida","2")
    assert not (t==B and confirmed)
    lotes=[]; series=[]
    for i in range(2 if tipo=="lote" else 1 if tipo=="serie" else 0):
        code=f"{mark}-L{i}"
        lotes.append({"codigo":code,"id":number(f"SELECT Id FROM LotesInventario WHERE ProductoVarianteId={vi} AND BINARY Codigo='{code}';")})
    for i in range(cantidad if tipo=="serie" else 0):
        code=f"{mark}-S{i}"
        series.append({"codigo":code,"id":number(f"SELECT Id FROM SeriesInventario WHERE ProductoVarianteId={vi} AND LoteInventarioId={lotes[0]['id']} AND BINARY NumeroSerie='{code}';")})
    n=number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={t} AND RecepcionCompraId={ri};")
    assert n==(1 if confirmed else 0), "No se puede reanudar si estado y Kardex no coinciden"
    stock(t,vi,wi,cantidad if confirmed else 0,0)
    print(f"QA_FN01_P5_BROWSER_FIXTURE_RECUPERADO=SI tipo={tipo} sufijo={suffix} recepcion={ri} confirmada={int(confirmed)} movimientos={n}",flush=True)
    return {"recepcion":ri,"detalle":di,"producto":pi,"variante":vi,"almacen":wi,"lotes":lotes,
        "series":series,"tipo":tipo,"cantidad":cantidad,"confirmada":confirmed}

identity()
for tenant,expected in zip((A,B),names):
    assert number(f"SELECT COUNT(*) FROM Empresas WHERE Id={tenant} AND BINARY Nombre='{expected}' AND Activa=1;")==1
assert number(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId IN ({A},{B}) AND Activa=1;")==0
assert number(f"SELECT COUNT(*) FROM Usuarios WHERE BINARY NombreUsuario IN ('{dual}','{only}');")==0
for migration in ("20261218151000_QaTrazabilidadComercial","20261218174500_QaDevolucionProveedorKardex"):
    assert number(f"SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='{migration}';")==1
before=huella_no_fixtures()
codes=("COMPRAS.VER","COMPRAS.CREAR","COMPRAS.CONFIRMAR","COMPRAS.APROBAR","PROVEEDORES.CREAR",
       "MOVIMIENTOSINVENTARIO.VER","MOVIMIENTOSINVENTARIO.EDITAR","MOVIMIENTOSINVENTARIO.CREAR")
perms=[number(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;") for code in codes]
assert len(set(perms))==len(codes)
def interrumpido(signum,frame):
    raise RuntimeError("Validación FN01 interrumpida")
signal.signal(signal.SIGTERM,interrumpido)
signal.signal(signal.SIGINT,interrumpido)



ajena=original(B,"F","serie",1)
casos=[original(A,"S","serie",2),original(A,"L","lote",4),original(A,"O","ordinaria",1)]
try:
    print("QA_FN01_P5_BROWSER_CREDENCIALES_INICIADAS=SI",flush=True)
    token,password=membresias()
    for c in casos:
        api(B,f"/recepciones-compra/{c['recepcion']}","RECEPCION_A_NO_VISIBLE_B",codes=(403,404))
    env={k:v for k,v in os.environ.items() if k not in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    result=subprocess.run(["node","../.github/qa/qa-fn01-p5-navegador.mjs"],cwd="frontend",
        input=json.dumps({"user":dual,"password":password,"empresa":A,"casos":casos,"ajena":ajena}),
        text=True,capture_output=True,env=env,timeout=550)
    for line in (result.stdout+"\n"+result.stderr).splitlines():
        if re.fullmatch(r"QA_FN01_P5_BROWSER_[A-Z_]+=(?:PASS|FAIL)(?: [a-zA-Z0-9_=-]+)*",line):
            print(line,flush=True)
    assert result.returncode==0 and "QA_FN01_P5_BROWSER_UI=PASS" in result.stdout, "Navegador incompleto"
    for c in casos:
        v,w,ri,n,d=c["variante"],c["almacen"],c["recepcion"],c["cantidad"],c["detalle"]
        stock(A,v,w,n,0)
        assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND RecepcionCompraId={ri} AND ProductoVarianteId={v} AND AlmacenId={w} AND Causa=11 AND StockAnterior=0 AND StockNuevo={n} AND Cantidad={n};")==1
        assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={A} AND RecepcionCompraId={ri};")==1
        if c["tipo"]!="ordinaria":
            lotes=",".join(str(x["id"]) for x in c["lotes"])
            assert number(f"SELECT COUNT(*) FROM PartidasTrazabilidadComercial WHERE EmpresaId={A} AND RecepcionCompraDetalleId={d};")==2
            assert number(f"SELECT COALESCE(SUM(CantidadInicial),0) FROM PartidasTrazabilidadComercial WHERE EmpresaId={A} AND RecepcionCompraDetalleId={d} AND ProductoVarianteId={v} AND AlmacenId={w} AND LoteInventarioId IN ({lotes});")==n
        else:
            assert number(f"SELECT COUNT(*) FROM PartidasTrazabilidadComercial WHERE EmpresaId={A} AND RecepcionCompraDetalleId={d};")==0
    stock(B,ajena["variante"],ajena["almacen"],0,0)
    assert number(f"SELECT COUNT(*) FROM MovimientosInventario WHERE EmpresaId={B} AND RecepcionCompraId={ajena['recepcion']};")==0
    identity()
finally:
    revocar()
    assert huella_no_fixtures()==before
    print("QA_FN01_P5_BROWSER_REVOCACION=PASS",flush=True)
print("QA_FN01_P5_BROWSER_KARDEX=PASS",flush=True)
