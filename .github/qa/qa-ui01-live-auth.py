"""QA-UI-01 deployed browser probe: temporary identities, read-only business operations."""
import json
import pathlib
import sys
from qa_v9_transport import request_open
import os
import re
import secrets
import signal
import subprocess
import urllib.error
import urllib.request

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def stopped(*_):
    raise RuntimeError("QA probe interrupted")
signal.signal(signal.SIGTERM, stopped)
signal.signal(signal.SIGINT, stopped)
require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn" and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "QA scope required")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(all(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_PASSWORD")), "QA DB connection missing")
require(os.environ["DB_HOST"] == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ["DB_PORT"] == "14402", "QA database binding mismatch")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    require(result.returncode==0,"SQL stage failed: "+stage)
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")
run = os.environ["GITHUB_RUN_ID"]
require(run.isdigit() and 1 <= len(run) <= 14, "Invalid run identity")
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-ui01-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b=prefix+"A",prefix+"B"
    return a,b,f"('{a}','{b}')"
def revoke():
    if not journal.exists(): return
    a,b,names=identities(journal.read_text())
    sql(f"""START TRANSACTION;
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId SET u.Activo=0 WHERE u.NombreUsuario IN {names} AND r.Nombre=u.NombreUsuario AND e.Nombre=u.NombreUsuario;
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId SET ue.Activa=0 WHERE u.NombreUsuario IN {names} AND e.Nombre=u.NombreUsuario;
DELETE rp FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN {names})
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_UI01_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)
v10 = sys.argv[1:]==["--v10"]
require((not sys.argv[1:] or v10) and not journal.exists(),"Prior fixture journal requires reconciliation")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","migrations")==("119" if v10 else "118"),"Unexpected QA migration history")
if v10:
    require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261201124500_QaCentroCostoOwnershipV10';","V10 marker")=="1","V10 not applied")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Unexpected QA table count")
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture name collision")
grants=[]
modules=("DASHBOARD","SUCURSALES","ALMACENES","UBICACIONESALMACEN","MOVIMIENTOSINVENTARIO")
if v10: modules += ("COLORES","TALLAS","MARCAS","MODELOS","FINANZAS")
for module in modules:
    perm=sql(f"SELECT Id FROM Permisos WHERE Codigo='{module}.VER' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
    require(perm.isdigit() and int(perm)>0,"Missing unique read grant "+module)
    grants.append(int(perm))
require(len(set(grants))==len(grants),"Duplicate grants")
passwords=[secrets.token_urlsafe(36),secrets.token_urlsafe(36)]
def bcrypt(name,password):
    r=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(r.returncode==0,"BCrypt generation failed")
    h=r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(a,passwords[0]),bcrypt(b,passwords[1])]
proxy="https://solqarynqa-nu.vercel.app/api"
backend="https://solqaryn.onrender.com"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener=urllib.request.build_opener(NoRedirect())
def call(base,path,label,expected=200,token=None,tenant=None,body=None):
    headers={"Accept":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    if tenant: headers["X-Empresa-Id"]=str(tenant)
    if body is not None:
        require(base==proxy and path=="/auth/login" and token is None,"Only login may POST")
        headers["Content-Type"]="application/json"
    req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
    try:
        r=request_open(req,timeout=40)
    except urllib.error.HTTPError as error:
        r=error
    with r:
        status=r.status
        require(status==expected,f"{label}: expected HTTP {expected}, got {status}")
        if base==proxy: require(r.headers.get("X-Solqaryn-Environment")=="QA",label+": wrong proxy environment")
        data=json.load(r) if expected==200 else None
    print(label+"=PASS",flush=True)
    return data
def auth(name,password,label):
    j=call(proxy,"/auth/login",label,body={"nombreUsuario":name,"password":password})
    require(j.get("success") is True and isinstance(j.get("data",{}).get("token"),str),label+": JWT missing")
    return j["data"]["token"]

if v10:
    for origin in (backend,proxy):
        req=urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"})
        with request_open(req,timeout=30) as response:
            require(response.status==200 and response.headers.get("X-Solqaryn-Backend-Commit")==os.environ["GITHUB_SHA"],"Backend SHA mismatch")
            if origin==proxy:
                require(response.headers.get("X-Solqaryn-Environment")=="QA" and response.headers.get("X-Solqaryn-Frontend-Commit")==os.environ["GITHUB_SHA"],"Frontend SHA mismatch")
    print("QA_UI01_DEPLOYED_SHA=PASS",flush=True)
for origin,label in ((backend,"QA_UI01_RENDER_READY"),(proxy,"QA_UI01_PROXY_READY")):
    ready=call(origin,"/health/ready",label)
    require(ready.get("status")=="ready" and ready.get("database")=="connected","QA DB not ready")
journal.write_text(prefix)
try:
    statements=["START TRANSACTION;"]
    for suffix,name,h in (("a",a,hashes[0]),("b",b,hashes[1])):
        statements += [
          f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{name}',1,UTC_TIMESTAMP(),UTC_TIMESTAMP());",
          f"SET @e{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{name}','{name.upper()}','Fixture temporal CI QA',0,0,1,@e{suffix},1,0,UTC_TIMESTAMP());",
          f"SET @r{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{h}',@r{suffix},1,0,0,UTC_TIMESTAMP());",
          f"SET @u{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{suffix},@r{suffix},1,UTC_TIMESTAMP(),UTC_TIMESTAMP());"]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{grants[0]});","COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_EPHEMERAL_IDENTITIES=PASS",flush=True)
    call(proxy,f"/tenant-context/{ea}","QA_ANONYMOUS_TENANT",401)
    call(proxy,"/sucursales/activas","QA_ANONYMOUS_RESOURCE",401)
    ta,tb=auth(a,passwords[0],"QA_LOGIN_A"),auth(b,passwords[1],"QA_LOGIN_B")
    for label,tenant,user,role,token in (("A",ea,ua,ra,ta),("B",eb,ub,rb,tb)):
        j=call(proxy,f"/tenant-context/{tenant}","QA_TENANT_"+label,token=token,tenant=tenant)
        d=j.get("data") or {}
        require(j.get("success") is True and d.get("empresaId")==tenant and d.get("usuarioId")==user and d.get("rolId")==role and d.get("esAdministrador") is False,"Tenant identity mismatch "+label)
    for path,params,count,tag in (("/almacenes","?pagina=1&tamanoPagina=10","total","ALMACENES"),("/ubicaciones-almacen","?pagina=1&tamanoPagina=10","total","UBICACIONES"),("/reservas-inventario","?page=1&pageSize=20","totalCount","RESERVAS")):
        full=path+params
        own=call(proxy,full,"QA_UI01_OWN_"+tag,token=ta,tenant=ea)
        d=own.get("data") or {}
        # Only structural diagnostics, never row contents, identifiers or secrets.
        require(own.get("success") is True and isinstance(d,dict) and isinstance(d.get("items"),list) and type(d.get(count)) is int,"QA UI01 unexpected page contract "+tag)
        require(d["items"]==[] and d[count]==0,"Synthetic tenant leaked business data "+tag+" items="+str(len(d["items"]))+" total="+str(d[count]))
        call(proxy,full,"QA_UI01_DENIED_"+tag,403,token=tb,tenant=eb)
        call(proxy,full,"QA_UI01_FOREIGN_"+tag,403,token=ta,tenant=eb)
        call(proxy,full,"QA_UI01_ANONYMOUS_"+tag,401)
    # A page alone is insufficient: the catalogs are independently consumed
    # by filters, forms and selectors. Require the same tenant isolation.
    for path,tag in (("/sucursales/activas","SUCURSALES_ACTIVAS"),("/almacenes/activos","ALMACENES_ACTIVOS"),("/ubicaciones-almacen/activas","UBICACIONES_ACTIVAS")):
        own=call(proxy,path,"QA_UI01_OWN_"+tag,token=ta,tenant=ea)
        require(own.get("success") is True and isinstance(own.get("data"),list),"QA UI01 unexpected catalog contract "+tag)
        require(own["data"]==[],"Synthetic tenant leaked catalog "+tag+" count="+str(len(own["data"])))
        call(proxy,path,"QA_UI01_DENIED_"+tag,403,token=tb,tenant=eb)
        call(proxy,path,"QA_UI01_FOREIGN_"+tag,403,token=ta,tenant=eb)
        call(proxy,path,"QA_UI01_ANONYMOUS_"+tag,401)
    if v10:
        for path,tag in (("/colores","COLORES"),("/tallas","TALLAS"),("/marcas","MARCAS"),("/modelos","MODELOS"),("/colores/activos","COLORES_ACTIVOS"),("/tallas/activos","TALLAS_ACTIVAS"),("/marcas/activas","MARCAS_ACTIVAS"),("/centros-costo/activos","CENTROS_ACTIVOS")):
            own=call(proxy,path,"QA_UI01_OWN_"+tag,token=ta,tenant=ea)
            require(own.get("success") is True and own.get("data")==[],"Synthetic tenant leaked data "+tag)
            call(proxy,path,"QA_UI01_DENIED_"+tag,403,token=tb,tenant=eb)
            call(proxy,path,"QA_UI01_FOREIGN_"+tag,403,token=ta,tenant=eb)
            call(proxy,path,"QA_UI01_ANONYMOUS_"+tag,401)
        full="/centros-costo?pagina=1&tamanoPagina=10"
        own=call(proxy,full,"QA_UI01_OWN_CENTROS",token=ta,tenant=ea)
        page=own.get("data") or {}
        require(own.get("success") is True and page.get("items")==[] and page.get("total")==0,"Synthetic tenant leaked cost centers")
        call(proxy,full,"QA_UI01_DENIED_CENTROS",403,token=tb,tenant=eb)
        call(proxy,full,"QA_UI01_FOREIGN_CENTROS",403,token=ta,tenant=eb)
        call(proxy,full,"QA_UI01_ANONYMOUS_CENTROS",401)
    j=call(backend,f"/tenant-context/{ea}","QA_UI01_RENDER_IDENTITY",token=ta,tenant=ea)
    require(j.get("data",{}).get("empresaId")==ea and j["data"].get("rolId")==ra,"Render/proxy identity mismatch")
    browser_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD")}
    result=subprocess.run(["node",".github/qa/qa-ui01-live-browser.mjs"],input=json.dumps({"user":a,"password":passwords[0],"tenant":ea}),text=True,capture_output=True,env=browser_env,timeout=420)
    for line in result.stdout.splitlines():
        if re.fullmatch(r"QA_UI01_BROWSER_[A-Z0-9_]+=(?:PASS|FAIL)",line): print(line,flush=True)
    require(result.returncode==0,"Authenticated deployed browser failed")
    expected_browser={"QA_UI01_BROWSER_LOGIN=PASS"}
    expected_browser.update("QA_UI01_BROWSER_"+str(width)+"_"+tag+"=PASS" for width in (390,1280) for tag in ("ALMACENES","UBICACIONES_ALMACEN","RESERVAS_INVENTARIO"))
    require(expected_browser.issubset(set(result.stdout.splitlines())),"Authenticated browser evidence incomplete")
finally:
    revoke()
print("QA_UI01_LIVE_AUTH=PASS",flush=True)
