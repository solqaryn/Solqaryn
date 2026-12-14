"""QA costeo LIVE: only two revocable synthetic companies, exact deployed SHA."""
import json
import hashlib
import io
import zipfile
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 37 certificacion LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote37-costeo-" + run + ".started")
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
    print("QA_LOTE37_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

PARENT="56d10fd7b2bbeb533b09cbec0ee3056ec23853d9"
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==PARENT,"Exact QA costeo HEAD")
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    subprocess.check_call(["git","diff","--check",PARENT,head])
    equivalent(PARENT,head,("backend","frontend",*GUARDS))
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
    # The migrated application is already deployed on Render at PARENT.
    # This workflow-only commit cannot require its own Render deployment (checksPass).
    require(backend in (PARENT,head) and frontend==head,"Migrated backend and current Vercel QA deployment")
    equivalent(PARENT,head,("backend","frontend",*GUARDS))
    equivalent(backend,head,("backend",*GUARDS))
    equivalent(frontend,head,("frontend",*GUARDS))
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in api(f"commits/{frontend}/status").get("statuses",[])),"Vercel QA status")
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return backend,frontend
def stable(head):
    last,n=None,0
    for attempt in range(180):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3:return pair
        except Exception as exc:
            last,n=None,0
            print("QA_LOTE37_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<179:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")

head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
require(sql("SELECT VERSION();","server version").split("-")[0]=="8.4.11","MySQL version")
require(sql("SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261214140000_QaCosteoOwnership'));","topology")=="142:122:1","Exact costeo schema")
pair=stable(head)
print("QA_LOTE37_DEPLOY_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
def history_fingerprint():
    return sql(f"""SELECT SHA2(CONCAT_WS(':',Id,COALESCE(EmpresaId,'NULL'),COALESCE(EmpresaConfiguracionId,'NULL'),Metodo,VigenteDesdeUtc,COALESCE(VigenteHastaUtc,'NULL'),HEX(Motivo),FechaCreacion,FechaActualizacion,COALESCE(CreadoPorUsuarioId,'NULL'),COALESCE(ActualizadoPorUsuarioId,'NULL'),COALESCE(HEX(CreadoPorNombreUsuario),'NULL'),COALESCE(HEX(ActualizadoPorNombreUsuario),'NULL')),256)
FROM PoliticasCosteoInventario WHERE EmpresaId IS NULL OR EmpresaId NOT IN (SELECT Id FROM Empresas WHERE Nombre IN {names}) ORDER BY Id;""","existing costeo fingerprint")
historical_before=history_fingerprint()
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
print("QA_LOTE37_PUBLIC_GUARD=PASS",flush=True)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","MOVIMIENTOSINVENTARIO.VER","INVENTARIO.VER"))
write_grants=perms(("MOVIMIENTOSINVENTARIO.EDITAR",))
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
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants+write_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_LOTE37_EPHEMERAL_IDENTITIES=PASS",flush=True)
    for table in ("PoliticasCosteoInventario",):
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
    print("QA_LOTE37_OPERATION_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
    def execute(phase):
        spec["phase"]=phase
        result=subprocess.run(["node",".github/qa/qa-lote37-costeo-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1000)
        # Only publish whitelisted pass labels, never raw request/response or credentials.
        for line in result.stdout.splitlines():
            if re.fullmatch(r"QA_COSTEO_[A-Z_]+=(PASS|FAIL)",line) or re.fullmatch(r"QA_COSTEO_STAGE=[A-Z0-9_]+",line):print(line,flush=True)
        require(result.returncode==0,"Costeo browser/API phase failed: "+phase)
    execute("mutate")
    require(sql(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId={ea} AND EmpresaConfiguracionId IS NULL;","A versions")=="2","A history")
    require(sql(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId={eb} AND EmpresaConfiguracionId IS NULL AND VigenteHastaUtc IS NULL AND Metodo=2;","B own policy")=="1","B independence")
    require(sql(f"""SELECT COUNT(*) FROM PoliticasCosteoInventario oldp JOIN PoliticasCosteoInventario newp ON oldp.EmpresaId=newp.EmpresaId AND oldp.VigenteHastaUtc=newp.VigenteDesdeUtc
WHERE oldp.EmpresaId={ea} AND oldp.Metodo=1 AND newp.Metodo=3 AND newp.VigenteHastaUtc IS NULL AND oldp.CreadoPorUsuarioId={ua} AND newp.CreadoPorUsuarioId={ua};""","A exact temporal transition")=="1","A temporal persistence")
    require(sql(f"SELECT COUNT(*) FROM PoliticasCosteoInventario WHERE EmpresaId IN ({ea},{eb}) AND EmpresaConfiguracionId IS NOT NULL;","legacy collision")=="0","No global adoption")
    require(history_fingerprint()==historical_before,"Existing policies changed")
    # Revoke only the synthetic B edit grant; keep B read membership.
    sql(f"DELETE FROM RolPermisos WHERE RolId={rb} AND PermisoId={write_grants[0]};","synthetic B edit revoke")
    require(sql(f"SELECT COUNT(*) FROM RolPermisos WHERE RolId={rb} AND PermisoId={write_grants[0]};","B revoke")=="0","Read-only B grant")
    execute("rbac")
    require(scope()==head and approved(head)==pair and public_fingerprint()==public_before and history_fingerprint()==historical_before,"Stable exact identity and preserved existing data")
    print("QA_LOTE37_DB_RECONCILIATION=PASS",flush=True)
finally:
    revoke()
    require(public_fingerprint()==public_before and history_fingerprint()==historical_before,"Existing identity or costeo changed")
result={"sha":head,"environment":"QA","lot":37,"migration":"20261214140000_QaCosteoOwnership","live":"PASS","backend":pair[0],"frontend":pair[1],"tenantIsolation":"PASS","temporalHistory":"PASS","readOnlyRbac":"PASS","widths":32,"database":"PASS","revocation":"PASS","existingPoliciesChanged":0,"externalProviderOperations":0}
pathlib.Path(os.environ["RUNNER_TEMP"],"qa-lote37-live-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
print("QA_CIERRE_LOTE37=PASS",flush=True)
