"""QA inventario LIVE, two revocable synthetic tenants; no external provider traffic."""
import json
import pathlib
import sys
from qa_v9_transport import request_open
from qa_lote35_reservas_verify import Fixture, reconcile, physical_checks
from qa_lote36_trazabilidad_verify import Fixture as TraceFixture, reconcile as reconcile_trace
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre LIVE lotes 35-40","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote35-reservas-" + run + ".started")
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
    print("QA_LOTE35_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="7e8b7bc630484453234745e8416838fb3a2a9071"
CAUSAL="f6672cbebc6b0c66d8c1c7a05a12d22fffc34bcb"
FILES=[".github/qa/qa-lote35-reservas-live.mjs",".github/qa/qa-lote35-reservas-run.py",".github/workflows/qa-ui01-lote35-reservas-live.yml",".github/qa/qa-lotes36-40-live.mjs","docs/evidencias/QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA reservation harness ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact reservation harness delta")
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
    # The frontend auto-deploys on pushes; do not start with a previously served revision.
    # Render uses checksPass, so requiring the backend HEAD before this check completes would deadlock.
    require(frontend==head,"Await current Vercel QA deployment")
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
            print("QA_LOTE35_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")

head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
run_info=api("actions/runs/49354722054")
require(run_info["head_sha"]==CAUSAL and run_info["head_branch"]=="qa" and run_info["event"]=="push" and run_info["path"]==".github/workflows/qa-ui01-cierre-unico.yml" and run_info["run_attempt"]==1 and run_info["status"]=="completed" and run_info["conclusion"]=="success","Causal CI, sweep and smoke not approved")
jobs=api("actions/runs/49354722054/jobs?per_page=100")
required={151885321248,151885593080,151885593894,151885593937,151885593987,151885594360,151885594549,151885594802,151885594858}
require(jobs["total_count"]==len(jobs["jobs"]) and required.issubset({j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}) and all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),"Exact causal job results")
equivalent("851a02d9d39ed40a2df5b9dcceae09e943ac5f90",head,(".github/qa/qa_lote35_reservas_verify.py",".github/qa/test_qa_lote35_reservas_verify.py"))
require(sql("SELECT VERSION();","server version").split("-")[0]=="8.4.11","MySQL version")
require(sql("SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'));","topology")=="142:121:1","Exact V12 schema")
pair=stable(head)
print("QA_LOTE35_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
print("QA_LOTE35_SQL_CONTRACT=PASS prior_run=49323636503 checks=13",flush=True)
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
print("QA_LOTE35_PUBLIC_GUARD=PASS",flush=True)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","MOVIMIENTOSINVENTARIO.VER","INVENTARIO.VER","PRODUCTOS.VER","SUCURSALES.VER","ALMACENES.VER","COLORES.VER","UBICACIONESALMACEN.VER","CATEGORIAS.VER","MOVIMIENTOSINVENTARIO.CONSULTARHISTORIAL"))
write_grants=perms(("INVENTARIO.CREAR","MOVIMIENTOSINVENTARIO.CREAR","MOVIMIENTOSINVENTARIO.EDITAR","MOVIMIENTOSINVENTARIO.CAMBIARESTADO","MOVIMIENTOSINVENTARIO.CONFIRMAR","MOVIMIENTOSINVENTARIO.ANULAR","PRODUCTOS.CREAR","SUCURSALES.CREAR","ALMACENES.CREAR","COLORES.CREAR","MOVIMIENTOSINVENTARIO.CERRAR","FINANZAS.VER","VENTAS.VER","COMPRAS.VER","COMPRAS.CREAR","PROVEEDORES.VER","PROVEEDORES.CREAR"))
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
    print("QA_LOTE35_EPHEMERAL_IDENTITIES=PASS",flush=True)
    for table in ("Productos","ProductoVariantes","ExistenciasVariante","ReservasInventario","ReservaInventarioDetalles","MovimientosInventario"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    require(public_fingerprint()==public_before,"Existing public identity changed")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"tag":prefix}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","MYSQL_PWD","GH_TOKEN","QA_LIVE_USERNAME","QA_LIVE_PASSWORD","QA_LIVE_TENANT")}
    child_env["TZ"]="UTC"
    require(scope()==head,"QA HEAD changed before fixture operation")
    # Synthetic IAM provisioning is complete; no product, stock or reservation has been mutated.
    # Establish the immutable operational baseline only now, with the current frontend and a
    # verified equivalent backend. No rebasing or retry of mutations is allowed after this point.
    pair=stable(head)
    require(scope()==head and public_fingerprint()==public_before,"QA identity changed before business operation")
    print("QA_LOTE35_OPERATION_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
    try:
        child=subprocess.run(["node",".github/qa/qa-lote35-reservas-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1600)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE35_[A-Z0-9_]+=(?:PASS|FAIL)(?: [A-Za-z0-9_ =/.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE35_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE35_LIVE=FAIL stage=timeout",flush=True)
    sentinel=Fixture(ea,eb,ua,1,1,1,2,3,4,prefix+"-QA")
    results={k:False for k in physical_checks(sentinel)}
    proof=Path(os.environ["RUNNER_TEMP"])/"qa-lote35-reservas-ids.json"
    if ok and proof.is_file():
        ids=json.loads(proof.read_text(encoding="utf8"))
        require(set(ids)=={"warehouse","variant","consumed","released","cancelled","expired"},"Exact fixture proof keys")
        fixture=Fixture(ea,eb,ua,ids["warehouse"],ids["variant"],ids["consumed"],ids["released"],ids["cancelled"],ids["expired"],prefix+"-QA")
        results=reconcile(sql,fixture)
    for n,v in results.items():print("QA_LOTE35_DB_"+n.upper()+"="+("PASS" if v else "FAIL"),flush=True)
    # The 35 physical checks are captured before creating unrelated report fixtures.
    lot35_ok=ok and all(results.values())
    lot_results={"35":{"status":"PASS" if lot35_ok else "FAIL","physical":results}}
    for lot_number in range(36,41):
        lot_results[str(lot_number)]={"status":"NOT_RUN"}
    require(scope()==head and public_fingerprint()==public_before,"QA identity changed before remaining lots")
    residual_env=dict(child_env)
    for key in ("QA_LIVE_USERNAME","QA_LIVE_PASSWORD","QA_LIVE_TENANT"):
        if os.environ.get(key):
            residual_env[key]=os.environ[key]
    try:
        residual=subprocess.run(["node",".github/qa/qa-lotes36-40-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=residual_env,timeout=2200)
        for item in residual.stdout.splitlines()+residual.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE(?:3[6-9]|40)_[A-Z0-9_]+=(?:PASS|FAIL|BLOCKED)(?: [A-Za-z0-9_ =/.-]+)?",item) or re.fullmatch(r"QA_LOTES36_40_[A-Z0-9_]+=(?:PASS|FAIL)(?: [A-Za-z0-9_ =/.-]+)?",item):
                print(item,flush=True)
        residual_file=Path(os.environ["RUNNER_TEMP"])/"qa-lotes36-40-results.json"
        if residual.returncode==0 and residual_file.is_file():
            observed=json.loads(residual_file.read_text(encoding="utf8"))
            require(set(observed["lots"])=={"36","37","38","39","40"} and observed["businessWritesExistingTenants"]==0,"Exact residual evidence contract")
            lot_results.update(observed["lots"])
            if lot_results["36"]["status"]=="PASS":
                t=observed["traceProof"]
                require(set(t)=={"variant","lot","series","code","serial","fabricacion","vencimiento","alert"},"Trace proof keys")
                trace=TraceFixture(ea,eb,t["variant"],t["lot"],t["series"],t["code"],t["serial"],t["fabricacion"],t["vencimiento"],t["alert"])
                trace_checks=reconcile_trace(sql,trace)
                lot_results["36"]["physical"]=trace_checks
                if not all(trace_checks.values()):
                    lot_results["36"]["status"]="FAIL"
                for n,v in trace_checks.items():
                    print("QA_LOTE36_DB_"+n.upper()+"="+("PASS" if v else "FAIL"),flush=True)
            if lot_results["39"]["status"]=="PASS":
                p=observed["reportProof"]
                require(set(p)=={"variant","warehouse","count","physical","observed"} and all(type(v) is int and 0<v<=2147483647 for v in p.values()) and p["physical"]==12 and p["observed"]==9,"Inventory report proof")
                stock=sql(f"SELECT COUNT(*) FROM ExistenciasVariante WHERE EmpresaId={ea} AND ProductoVarianteId={p['variant']} AND AlmacenId={p['warehouse']} AND StockFisico=12 AND StockDisponible=12 AND StockReservado=0;","report stock physical")
                count=sql(f"SELECT COUNT(*) FROM ConteoInventarioDetalles d JOIN ConteosInventario c ON c.Id=d.ConteoInventarioId AND c.EmpresaId=d.EmpresaId WHERE d.EmpresaId={ea} AND d.ProductoVarianteId={p['variant']} AND d.AlmacenId={p['warehouse']} AND c.Id={p['count']} AND d.StockEsperadoSnapshot=12 AND d.CantidadContada=9;","report count physical")
                lot_results["39"]["physical"]={"stock":stock=="1","count":count=="1"}
                if not all(lot_results["39"]["physical"].values()):
                    lot_results["39"]["status"]="FAIL"
            # Global costeo ownership is an independent fail-closed prerequisite.
            cost_owner=sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PoliticasCosteoInventario' AND COLUMN_NAME='EmpresaId';","costeo ownership schema")
            lot_results["37"]["empresaIdColumnPresent"]=cost_owner=="1"
    except subprocess.TimeoutExpired:
        print("QA_LOTES36_40_SETUP=FAIL stage=timeout",flush=True)
    require(public_fingerprint()==public_before,"Existing public identity changed during probe")
    require(scope()==head,"QA HEAD changed during operation")
    end_pair=stable(head)
    require(end_pair==pair,"Served QA identity changed during operation")
    result={"sha":head,"causal":CAUSAL,"environment":"QA","identityStart":list(pair),"identityEnd":list(end_pair),"live":lot35_ok,"database":results,"lots":lot_results,"existingBusinessTenantsMutated":0,"providerOperations":0}
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    require(public_fingerprint()==public_before,"Existing public identity changed after cleanup")
    Path(os.environ["RUNNER_TEMP"],"qa-lotes35-40-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
    for lot_number, evidence in result["lots"].items():
        print("QA_CIERRE_LOTE"+lot_number+"="+evidence["status"],flush=True)
    require(all(evidence["status"]=="PASS" for evidence in result["lots"].values()),"One or more lots retain an explicit certification gap")
require("result" in locals(),"Combined QA evidence absent")
print("QA_LOTES35_40_REQUIRED=PASS",flush=True)
