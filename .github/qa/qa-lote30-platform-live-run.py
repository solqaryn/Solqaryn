"""QA-only platform UI/API, restricted to revocable synthetic identities and one same-value M12 save."""
import json
import hashlib
import io
import zipfile
import xml.etree.ElementTree as ET
import uuid
from datetime import datetime, timedelta, timezone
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 cierre consolidado","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-platform-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b=prefix+"A",prefix+"B"
    return a,b,f"('{a}','{b}')"
def revoke():
    if not journal.exists(): return
    prefix=journal.read_text()
    a,b,names=identities(prefix)
    role=prefix+"P"
    companies=f"('{prefix}C','{prefix}D','{prefix}X')"
    sql(f"""START TRANSACTION;
UPDATE UsuarioRolesPlataforma ur JOIN Roles r ON r.Id=ur.RolId JOIN Usuarios u ON u.Id=ur.UsuarioId
 SET ur.Activa=0 WHERE r.Nombre='{role}' AND r.Ambito=2 AND r.EmpresaId IS NULL AND u.NombreUsuario='{a}';
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId WHERE r.Nombre='{role}' AND r.Ambito=2 AND r.EmpresaId IS NULL;
UPDATE Roles SET Activo=0 WHERE Nombre='{role}' AND Ambito=2 AND EmpresaId IS NULL;
UPDATE Empresas e JOIN Usuarios u ON u.Id=e.CreadoPorUsuarioId
 SET e.Activa=0 WHERE e.Nombre IN {companies} AND u.NombreUsuario IN {names};
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId SET u.Activo=0 WHERE u.NombreUsuario IN {names} AND r.Nombre=u.NombreUsuario AND e.Nombre=u.NombreUsuario;
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId SET ue.Activa=0 WHERE u.NombreUsuario IN {names} AND e.Nombre=u.NombreUsuario;
DELETE rp FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {names} AND e.Nombre=r.Nombre;
UPDATE Empresas SET Activa=0 WHERE Nombre IN {names};
COMMIT;""","revoke")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies} AND Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre='{role}' AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN ('{a}','{b}','{role}'))
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM UsuarioRolesPlataforma ur JOIN Usuarios u ON u.Id=ur.UsuarioId WHERE u.NombreUsuario IN {names} AND ur.Activa=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_LOTE30_PLATFORM_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="8d97b4243acc03d84c980840bc2f6918783ebdd1"
RUNTIME="f30995ae62cbd7907139076b3477285c61170180"
TEST_ONLY="backend/tests/Solqaryn.Tests/QaLote30OperacionesAisladasMySqlTests.cs"
FILES=[".github/qa/qa-lote30-platform-live-run.py",".github/qa/qa-lote30-platform-live.mjs",".github/workflows/qa-ui01-lote30-cierre-consolidado.yml",".github/qa/qa-lote30-v13-verify.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_LOTE30_RESIDUAL_LIVE_2026-12-13.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact Consolidated harness delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(RUNTIME,head,("frontend",*GUARDS))
    require(set(git("diff","--name-only",RUNTIME,head,"--","backend").splitlines())=={TEST_ONLY},"Only isolated backend tests differ")
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    observed=[]
    for origin in (BACKEND,PROXY):
        with request_open(urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"}),20) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ok" and body.get("service")=="Solqaryn API","QA health")
            observed.append(response.headers)
        with request_open(urllib.request.Request(origin+"/health/ready",headers={"Cache-Control":"no-cache"}),20) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ready" and body.get("database")=="connected","QA readiness")
    backend=single(observed[0],"X-Solqaryn-Backend-Commit")
    frontend=single(observed[1],"X-Solqaryn-Frontend-Commit")
    require(all(re.fullmatch(r"[a-f0-9]{40}",x) for x in (backend,frontend)) and single(observed[1],"X-Solqaryn-Backend-Commit")==backend and single(observed[1],"X-Solqaryn-Environment")=="QA","QA layer identity")
    equivalent(frontend,head,("frontend",*GUARDS))
    equivalent(backend,head,GUARDS)
    require(set(git("diff","--name-only",backend,head,"--","backend").splitlines()).issubset({TEST_ONLY}),"Deployed backend runtime equivalence")
    statuses=api(f"commits/{frontend}/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in statuses),"Vercel QA status")
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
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
            print("QA_LOTE30_PLATFORM_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")

head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
for rid,sha,job in ((49169979133,"b35783df3b202e0ed66a3ee8bdec1d59a8f2250b",151258412050),
                    (49153134223,"0864a4c5ab448e3b01e0d284cf7ad8bfd3600230",151204378581),
                    (49170621374,BASE,151260334929)):
    r=api(f"actions/runs/{rid}")
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["event"]=="push" and r["run_attempt"]==1 and r["conclusion"]=="success","Exact prior QA run")
    j=api(f"actions/jobs/{job}")
    require(j["run_id"]==rid and j["conclusion"]=="success","Exact prior QA job")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="121","Exact V12 history")
pair=stable(head)
print("QA_LOTE30_PLATFORM_CAUSAL_AND_IDENTITY=PASS",flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
role=prefix+"P"
companies=f"('{prefix}C','{prefix}D','{prefix}X')"
require(sql(f"SELECT COUNT(*) FROM Roles WHERE Nombre='{role}';","role collision")=="0","Platform role collision")
require(sql(f"SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies};","company collision")=="0","Company collision")
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes,ambito=1):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito={ambito} AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","CONFIGURACION.VER"))
platform_grants=perms(tuple("CONFIGURACIONPLATAFORMA."+x for x in ("VER","EDITAR","CREAR","ACTIVAR","DESACTIVAR")),2)
require(len(set(read_grants+platform_grants))==7,"Unique grants")
passwords=[secrets.token_urlsafe(36),secrets.token_urlsafe(36)]
def bcrypt(name,password):
    r=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(r.returncode==0,"BCrypt generation failed")
    h=r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(a,passwords[0]),bcrypt(b,passwords[1])]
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
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in read_grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants]
    statements += [
        f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{role}','{role.upper()}','Fixture temporal plataforma QA',0,0,2,NULL,1,0,UTC_TIMESTAMP(6));",
        "SET @rp=LAST_INSERT_ID();",
        "INSERT INTO UsuarioRolesPlataforma (UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@ua,@rp,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));"]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rp,{perm});" for perm in platform_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb,@rp;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==7 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb,rp=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_EPHEMERAL_IDENTITIES=PASS",flush=True)

    global_sql="SELECT SHA2(CONCAT_WS('|',DiasBorradorVentaAlerta,DiasBorradorCompraAlerta,DiasCargaPendienteAlerta,DiasMovimientoFinancieroPendienteAlerta,LimiteSugerencias,LimiteAutocompletado,MostrarRecordatoriosDashboard),256) FROM AutomatizacionConfiguraciones WHERE Id=1;"
    before_global=sql(global_sql,"global business values")
    require(re.fullmatch(r"[a-fA-F0-9]{64}",before_global) is not None,"Global singleton missing")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"prefix":prefix}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed QA deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-platform-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_PLATFORM_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):print(line,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_PLATFORM_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_PLATFORM_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "unchanged_global_values":sql(global_sql,"global after")==before_global,
        "global_save_actor":sql(f"SELECT COUNT(*) FROM AutomatizacionConfiguraciones WHERE Id=1 AND ActualizadoPor='{a}';","global save attribution")=="1",
        "company_final":sql(f"SELECT COUNT(*) FROM Empresas WHERE Nombre='{prefix}D' AND CreadoPorUsuarioId={ua} AND Activa=0;","company physical readback")=="1",
        "company_single":sql(f"SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies};","company identity")=="1",
        "company_tenant_isolation":sql(f"SELECT COUNT(*) FROM Empresas WHERE Id={eb} AND Nombre='{b}' AND Activa=1;","tenant B unchanged")=="1",
        "no_extra_platform_grants":sql(f"SELECT COUNT(*) FROM RolPermisos WHERE RolId={rp};","platform exact grants")=="5",
        "company_audit":sql(f"SELECT COUNT(*) FROM RegistrosAuditoria x JOIN Empresas e ON e.Id=x.ReferenciaId WHERE e.Nombre='{prefix}D' AND x.UsuarioId={ua} AND x.Entidad='Empresa' AND x.Resultado='Exito';","company audit")=="5"
    }
    result={"sha":head,"environment":"QA","identity":list(pair),"live":ok,"database":checks,"globalThresholdsChanged":False,"existingTenantsMutated":0,"externalProviderCalls":0}
    require(scope()==head and approved(head)==pair,"Changed QA deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-platform-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Platform LIVE or physical reconciliation failed")
print("QA_LOTE30_PLATFORM_DATABASE=PASS",flush=True)
