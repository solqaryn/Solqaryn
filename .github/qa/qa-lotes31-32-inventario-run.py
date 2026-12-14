"""QA inventario LIVE, two revocable synthetic tenants; no external provider traffic."""
import json
import pathlib
import sys
from qa_v9_transport import request_open
from qa_ui01_live_identity import git
from qa_catalog_recovery import GUARDS, api, equivalent, single, BACKEND, PROXY
from pathlib import Path
import time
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lotes 31 y 32 inventario LIVE","Exact QA caller")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(all(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_PASSWORD")), "QA DB connection missing")
require(os.environ["DB_HOST"] == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ["DB_PORT"] == "14402", "QA database binding mismatch")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--default-character-set=utf8mb4","--connect-timeout=12","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    if result.returncode!=0:
        # Report only numeric MySQL error/SQLSTATE, never raw stderr, SQL or credentials.
        code=re.search(r"\bERROR ([0-9]{4}) \(([A-Z0-9]{5})\)",result.stderr)
        detail=(" code="+code.group(1)+" state="+code.group(2)) if code else " code=unavailable"
        raise RuntimeError("SQL stage failed: "+stage+detail)
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")
run = os.environ["GITHUB_RUN_ID"]
require(run.isdigit() and 1 <= len(run) <= 14, "Invalid run identity")
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lotes31-32-inventario-" + run + ".started")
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
    print("QA_LOTES31_32_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="0077c848c60e50aa4d19c4c2c5188113fb75ffc6"
FAILED="2f624233728426fde0cb3d752ac9b790c9b005bb"
PREVIOUS="431199b04301c86b628dbc778fd1a636d62a7b9a"
LAST="b203e7e13b950737e77414af1373aa4064376db5"
FILES=[".github/qa/qa-lotes31-32-inventario-live.mjs",".github/qa/qa-lotes31-32-inventario-run.py",".github/workflows/qa-ui01-lotes31-32-inventario-live.yml","docs/evidencias/QA_LOTES31_32_INVENTARIO_CANDIDATO_2026-12-13.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==LAST and git("rev-parse",LAST+"^")==PREVIOUS and git("rev-parse",PREVIOUS+"^")==FAILED and git("rev-parse",FAILED+"^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact inventario harness delta")
    require(set(git("diff","--name-only",FAILED,head).splitlines())==set(FILES),"Exact pre-execution recovery delta")
    require(set(git("diff","--name-only",PREVIOUS,head).splitlines())==set(FILES),"Exact second recovery delta")
    require(set(git("diff","--name-only",LAST,head).splitlines())==set(FILES),"Exact browser recovery delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("backend","frontend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    observed=[]
    for origin in (BACKEND,PROXY):
        with request_open(urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"}),25) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ok" and body.get("service")=="Solqaryn API","QA health")
            observed.append(response.headers)
        with request_open(urllib.request.Request(origin+"/health/ready",headers={"Cache-Control":"no-cache"}),25) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ready" and body.get("database")=="connected","QA readiness")
    backend=single(observed[0],"X-Solqaryn-Backend-Commit")
    frontend=single(observed[1],"X-Solqaryn-Frontend-Commit")
    require(all(re.fullmatch(r"[a-f0-9]{40}",x) for x in (backend,frontend)) and single(observed[1],"X-Solqaryn-Backend-Commit")==backend and single(observed[1],"X-Solqaryn-Environment")=="QA","QA layer identity")
    equivalent(backend,head,("backend",*GUARDS))
    equivalent(frontend,head,("frontend",*GUARDS))
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in api(f"commits/{frontend}/status").get("statuses",[])),"Vercel QA status")
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return backend,frontend
def stable(head):
    last,n=None,0
    for attempt in range(60):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3:return pair
        except Exception as exc:
            last,n=None,0
            print("QA_LOTES31_32_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")

head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
failed=api("actions/runs/49216420190")
require(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["event"]=="push" and failed["run_attempt"]==1 and failed["status"]=="completed" and failed["conclusion"]=="failure","Exact previous pre-execution failure")
prior=api("actions/jobs/151410445940")
require(prior["run_id"]==49216420190 and prior["conclusion"]=="failure","Exact previous failed job")
steps={s["name"]:s["conclusion"] for s in prior["steps"]}
require(steps.get("Alcance y sintaxis antes de acceso QA")=="failure" and steps.get("Cinco rutas de inventario LIVE y conciliacion fisica QA")=="skipped","Previous LIVE not executed")
require(api("actions/runs/49216420190/artifacts?per_page=100")["total_count"]==0,"Unexpected prior evidence")
print("QA_LOTES31_32_PREEXECUTION_RECOVERY=PASS",flush=True)
previous=api("actions/runs/49218137441")
require(previous["head_sha"]==PREVIOUS and previous["head_branch"]=="qa" and previous["event"]=="push" and previous["run_attempt"]==1 and previous["status"]=="completed" and previous["conclusion"]=="failure","Exact previous SQL preflight failure")
job=api("actions/jobs/151413294059")
require(job["run_id"]==49218137441 and job["conclusion"]=="failure","Exact SQL preflight job")
previous_steps={s["name"]:s["conclusion"] for s in job["steps"]}
require(previous_steps.get("Alcance y sintaxis antes de acceso QA")=="success" and previous_steps.get("Cinco rutas de inventario LIVE y conciliacion fisica QA")=="failure" and previous_steps.get("Revocacion independiente de empresas y usuarios de prueba")=="success","Previous preflight result")
require(api("actions/runs/49218137441/artifacts?per_page=100")["total_count"]==0,"Unexpected evidence from preflight")
print("QA_LOTES31_32_SQL_PREFLIGHT_RECOVERY=PASS",flush=True)
last_run=api("actions/runs/49219654298")
require(last_run["head_sha"]==LAST and last_run["head_branch"]=="qa" and last_run["path"]==".github/workflows/qa-ui01-lotes31-32-inventario-live.yml" and last_run["event"]=="push" and last_run["run_attempt"]==1 and last_run["status"]=="completed" and last_run["conclusion"]=="failure","Exact previous browser failure")
last_job=api("actions/jobs/151418211088")
require(last_job["run_id"]==49219654298 and last_job["conclusion"]=="failure","Exact browser failure job")
last_steps={s["name"]:s["conclusion"] for s in last_job["steps"]}
require(last_steps.get("Alcance y sintaxis antes de acceso QA")=="success" and last_steps.get("Cinco rutas de inventario LIVE y conciliacion fisica QA")=="failure" and last_steps.get("Revocacion independiente de empresas y usuarios de prueba")=="success","Previous browser execution and revocation")
evidence=api("actions/runs/49219654298/artifacts?per_page=100")
require(evidence["total_count"]==1 and any(a["id"]==16721420276 for a in evidence["artifacts"]),"Exact prior browser evidence")
print("QA_LOTES31_32_BROWSER_RECOVERY=PASS",flush=True)
run_info=api("actions/runs/49215073816")
require(run_info["head_sha"]==BASE and run_info["head_branch"]=="qa" and run_info["event"]=="push" and run_info["path"]==".github/workflows/qa-ui01-cierre-unico.yml" and run_info["run_attempt"]==1 and run_info["status"]=="completed" and run_info["conclusion"]=="success","Causal CI, sweep and smoke not approved")
jobs=api("actions/runs/49215073816/jobs?per_page=100")
required={151403511885,151403607291,151403607348,151403607427,151403607455,151403607465,151403607533,151403607576,151403607620}
require(jobs["total_count"]==len(jobs["jobs"]) and required.issubset({j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}) and any(j["id"]==151410318071 and j["name"]=="verify-required-closure" and j["conclusion"]=="success" for j in jobs["jobs"]) and all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),"Exact causal job results")
require(sql("SELECT VERSION();","server version").split("-")[0]=="8.4.11","MySQL version")
require(sql("SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'));","topology")=="142:121:1","Exact V12 schema")
pair=stable(head)
print("QA_LOTES31_32_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
# Preserve public resolution without comparing textual columns of different
# MySQL collations. Keep the previous successful collision check, then read
# both projections separately as UTF-8 HEX (never logged).
def public_fingerprint():
    return (sql(f"SELECT SHA2(CONCAT_WS(':',Id,HEX(Nombre),Activa),256) FROM Empresas WHERE Nombre NOT IN {names} ORDER BY Id;","non-fixture identity fingerprint"),sql("SELECT SHA2(CONCAT_WS(':',Id,HEX(NombreComercial),HEX(NombreVisibleSistema)),256) FROM EmpresaConfiguraciones WHERE Activa=1 ORDER BY Id;","public configuration fingerprint"))
public_before=public_fingerprint()
require(sql(f"""SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE Activa=1 AND (LOWER(TRIM(NombreComercial)) IN ('{a.lower()}','{b.lower()}') OR LOWER(TRIM(NombreVisibleSistema)) IN ('{a.lower()}','{b.lower()}'));""","public identity collision")=="0","Fixture identity matches public store")
def decoded(value):
    require(value=="-" or re.fullmatch(r"(?:[0-9A-Fa-f]{2})+",value) is not None,"Invalid HEX identity")
    return "" if value=="-" else bytes.fromhex(value).decode("utf-8").strip()
def identity_rows(query,stage,width):
    data=sql(query,stage)
    out=[]
    for row in data.splitlines():
        fields=row.split("\t")
        require(len(fields)==width and fields[0].isdigit() and int(fields[0])>0,"Invalid identity projection")
        out.append((int(fields[0]),tuple(decoded(v) for v in fields[1:])))
    require(len({r[0] for r in out})==len(out),"Duplicate identity projection")
    return out
companies=identity_rows("SELECT Id,COALESCE(NULLIF(HEX(CONVERT(Nombre USING utf8mb4)),''),'-') FROM Empresas WHERE Activa=1 ORDER BY Id;","public active companies",2)
configs=identity_rows("SELECT Id,COALESCE(NULLIF(HEX(CONVERT(NombreComercial USING utf8mb4)),''),'-'),COALESCE(NULLIF(HEX(CONVERT(NombreVisibleSistema USING utf8mb4)),''),'-') FROM EmpresaConfiguraciones WHERE Activa=1 ORDER BY Id;","public configuration names",3)
# A new name must not match any active configuration, including any
# case-folding variant. If there are already >=2 companies, adding two
# non-matching identities cannot change the resolver's sole-company fallback.
# For a single company require a provable match with every active config;
# exact text or ASCII case-insensitive equality is a conservative subset
# of the application's ordinal case-insensitive comparison.
def certain_match(left,right):
    return bool(left and right and (left==right or (left.isascii() and right.isascii() and left.lower()==right.lower())))
fixture_keys={a.casefold(),b.casefold()}
require(all(v.casefold() not in fixture_keys for _,vals in configs for v in vals),"Fixture identity matches public configuration")
active=len(companies)
require(active>=2 or (active==1 and bool(configs) and all(any(certain_match(companies[0][1][0],v) for v in vals) for _,vals in configs)),"Public tenant resolution cannot be preserved")
require(public_fingerprint()==public_before,"Public identity changed before fixture creation")
print("QA_LOTES31_32_PUBLIC_GUARD=PASS",flush=True)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","INVENTARIO.VER","PRODUCTOS.VER","SUCURSALES.VER","ALMACENES.VER","COLORES.VER","UBICACIONESALMACEN.VER"))
write_grants=perms(("INVENTARIO.CREAR","INVENTARIO.EDITAR","INVENTARIO.CONFIRMAR","INVENTARIO.ANULAR","PRODUCTOS.CREAR","SUCURSALES.CREAR","ALMACENES.CREAR","COLORES.CREAR"))
require(len(set(read_grants+write_grants))==len(read_grants+write_grants),"Unique grants")
passwords=[secrets.token_urlsafe(36),secrets.token_urlsafe(36)]
def bcrypt(name,password):
    r=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(r.returncode==0,"BCrypt generation failed")
    h=r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(a,passwords[0]),bcrypt(b,passwords[1])]
require(public_fingerprint()==public_before,"Public identity changed before fixture creation")
journal.write_text(prefix)
journal.chmod(0o600)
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
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in read_grants+write_grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_LOTES31_32_EPHEMERAL_IDENTITIES=PASS",flush=True)
    for table in ("Productos","ProductoVariantes","ExistenciasVariante","AjustesInventario","AjusteInventarioDetalles"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    require(public_fingerprint()==public_before,"Existing public identity changed")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"tag":prefix}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and stable(head)==pair,"Identity changed before fixture operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lotes31-32-inventario-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1400)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTES31_32_[A-Z0-9_]+=(?:PASS|FAIL)(?: [A-Za-z0-9_ =/.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTES31_32_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTES31_32_LIVE=FAIL stage=timeout",flush=True)
    checks={
      "one_product":(f"SELECT COUNT(*) FROM Productos p JOIN ProductoVariantes v ON p.Id=v.ProductoId AND p.EmpresaId=v.EmpresaId WHERE p.EmpresaId={ea} AND p.Nombre='{prefix}' AND v.Sku='{prefix.upper()}-SKU';","1"),
      "two_stocks":(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={ea};","2"),
      "stock_original":(f"SELECT COUNT(*) FROM ExistenciasVariante e JOIN Almacenes a ON e.AlmacenId=a.Id WHERE e.EmpresaId={ea} AND a.Codigo='{prefix[-12:].upper()}A' AND e.UbicacionAlmacenId IS NULL AND e.StockFisico=12 AND e.StockReservado=0 AND e.StockTransito=0 AND e.StockDisponible=12;","1"),
      "stock_new":(f"SELECT COUNT(*) FROM ExistenciasVariante e JOIN Almacenes a ON e.AlmacenId=a.Id WHERE e.EmpresaId={ea} AND a.Codigo='{prefix[-12:].upper()}B' AND e.UbicacionAlmacenId IS NULL AND e.StockFisico=0 AND e.StockReservado=0 AND e.StockTransito=0 AND e.StockDisponible=0 AND e.StockMinimo=3 AND e.StockMaximo=21;","1"),
      "one_adjustment":(f"SELECT COUNT(*) FROM AjustesInventario WHERE EmpresaId={ea};","1"),
      "adjustment_state":(f"SELECT COUNT(*) FROM AjustesInventario a JOIN AjusteInventarioDetalles d ON d.AjusteInventarioId=a.Id AND d.EmpresaId=a.EmpresaId JOIN ProductoVariantes v ON d.ProductoVarianteId=v.Id AND v.EmpresaId=a.EmpresaId JOIN Almacenes w ON d.AlmacenId=w.Id WHERE a.EmpresaId={ea} AND a.Motivo='{prefix}-EDIT' AND a.Estado='Anulado' AND a.MotivoAnulacion='QA cierre aislado' AND v.Sku='{prefix.upper()}-SKU' AND w.Codigo='{prefix[-12:].upper()}A' AND d.CantidadObjetivo=13 AND d.UbicacionAlmacenId IS NULL;","1"),
      "b_isolation":(f"SELECT (SELECT COUNT(*) FROM Productos WHERE EmpresaId={eb})+(SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={eb})+(SELECT COUNT(*) FROM AjustesInventario WHERE EmpresaId={eb});","0")}
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    for n,v in results.items():print("QA_LOTES31_32_DB_"+n.upper()+"="+("PASS" if v else "FAIL"),flush=True)
    require(public_fingerprint()==public_before,"Existing public identity changed during probe")
    require(scope()==head,"QA HEAD changed during operation")
    end_pair=stable(head)
    result={"sha":head,"causal":BASE,"environment":"QA","identityStart":list(pair),"identityEnd":list(end_pair),"live":ok,"database":results,"existingTenantsTargeted":0,"providerOperations":0}
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    require(public_fingerprint()==public_before,"Existing public identity changed after cleanup")
    Path(os.environ["RUNNER_TEMP"],"qa-lotes31-32-inventario-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Positive inventario or physical reconciliation failed")
print("QA_LOTES31_32_REQUIRED=PASS",flush=True)
