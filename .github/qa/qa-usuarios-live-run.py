"""QA-only isolated identities for user list and detail readback."""
import json
import pathlib
import sys
from qa_v9_transport import request_open
from qa_ui01_live_identity import git
from qa_catalog_recovery import GUARDS, api, equivalent, identity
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Usuarios listado y detalle LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-usuarios-live-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b,c,d=(prefix+x for x in "ABCD")
    return a,b,c,d
def revoke():
    if not journal.exists(): return
    a,b,c,d=identities(journal.read_text())
    companies=f"('{a}','{b}')"
    users=f"('{a}','{b}','{c}','{d}')"
    owned=f"((e.Nombre='{a}' AND u.NombreUsuario IN ('{a}','{c}','{d}')) OR (e.Nombre='{b}' AND u.NombreUsuario='{b}'))"
    sql(f"""START TRANSACTION;
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId SET u.Activo=0 WHERE r.Nombre=e.Nombre AND {owned};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId SET ue.Activa=0 WHERE {owned};
DELETE rp FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id JOIN Empresas e ON e.Id=r.EmpresaId WHERE r.Nombre IN {companies} AND e.Nombre=r.Nombre;
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE r.Nombre IN {companies} AND e.Nombre=r.Nombre;
UPDATE Empresas SET Activa=0 WHERE Nombre IN {companies};
COMMIT;""","revoke")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {users} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies} AND Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {companies} AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN {companies})
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {users} AND ue.Activa=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_UI01_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="22cada32612a2c50bcc8acd1f35fd4be415e4b07"
APPROVED="7216e5d2fc76befa4cfe74c941103ceffc1e6ef3"
FILES=[".github/qa/qa-usuarios-live-run.py",".github/qa/qa-usuarios-live.mjs",".github/workflows/qa-usuarios-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact LIVE delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("backend","frontend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    pair=tuple(identity(head))
    require(pair[1]==head,"Exact frontend SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    return pair
def stable(head):
    last=None
    n=0
    for attempt in range(60):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3: return pair
        except Exception as exc:
            last,n=None,0
            print("QA_USUARIOS_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
# The application delta already passed both workflows on APPROVED.
# This recovery changes only the probe gate and documentation. Do not
# poll new CI runs or create fixtures until exact prior evidence is confirmed.
for rid,path in ((48998991085,".github/workflows/qa-usuarios-lote25.yml"),
                 (48998991360,".github/workflows/qa-ui01-cierre-unico.yml")):
    r=api(f"actions/runs/{rid}")
    require(r["head_sha"]==APPROVED and r["head_branch"]=="qa" and
            r["path"].split("@",1)[0]==path and r["event"]=="push" and
            r["status"]=="completed" and r["conclusion"]=="success" and
            r["run_attempt"]==1,"Exact approved CI "+str(rid))
    jobs=api(f"actions/runs/{rid}/jobs?per_page=100")
    require(jobs["total_count"]==len(jobs["jobs"])==(1 if rid==48998991085 else 64) and
            all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),
            "Complete causal jobs "+str(rid))
    expected={150710897355} if rid==48998991085 else {150710899186,150711012807,150711013235,150711013243,150711013263,150711013319,150711013325,150711013334,150711013423,150718440800}
    require({j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}==expected,
            "Exact successful causal jobs "+str(rid))
previous=api("actions/runs/49021615508")
require(previous["head_sha"]==BASE and previous["head_branch"]=="qa" and
        previous["path"].split("@",1)[0]==".github/workflows/qa-usuarios-live.yml" and
        previous["status"]=="completed" and previous["conclusion"]=="failure" and
        previous["run_attempt"]==1,"Exact failed LIVE predecessor")
equivalent(APPROVED,head,("backend","frontend",*GUARDS))
print("QA_USUARIOS_CURRENT_CI=PASS source="+APPROVED+" runs=48998991085,48998991360",flush=True)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="120" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';","V11")=="1","Exact V11 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_USUARIOS_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,c,d=identities(prefix)
companies=f"('{a}','{b}')"
users=f"('{a}','{b}','{c}','{d}')"
for table,column,names in (("Empresas","Nombre",companies),("Roles","Nombre",companies),("Usuarios","NombreUsuario",users)):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","USUARIOS.VER"))
extra_grants=perms(("USUARIOS.EDITAR",))
require(len(set(read_grants+extra_grants))==len(read_grants+extra_grants),"Unique grants")
passwords=[secrets.token_urlsafe(36) for _ in range(4)]
def bcrypt(name,password):
    r=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(r.returncode==0,"BCrypt generation failed")
    h=r.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(name,password) for name,password in zip((a,b,c,d),passwords)]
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
    for suffix,name,h,activo,bloqueado in (("c",c,hashes[2],0,0),("d",d,hashes[3],1,1)):
        statements += [
          f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{h}',@ra,{activo},{bloqueado},0,UTC_TIMESTAMP());",
          f"SET @u{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@ea,@ra,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());"]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in read_grants+extra_grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb,@uc,@ud;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==8 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb,uc,ud=map(int,ids)
    require(ea!=eb and ra!=rb and len({ua,ub,uc,ud})==4,"Fixture identity collision")
    def snapshot():
        return sql(f"""SELECT u.Id,u.NombreUsuario,u.NombreCompleto,u.Activo,u.Bloqueado,u.Eliminado,u.RolId,ue.EmpresaId,ue.RolId,ue.Activa
FROM Usuarios u JOIN UsuarioEmpresas ue ON ue.UsuarioId=u.Id WHERE u.NombreUsuario IN {users} ORDER BY u.Id,ue.EmpresaId;""","fixture snapshot")
    before=snapshot()
    require(len(before.splitlines())==4,"Exact fixture membership count")
    require(sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={ea};","own rows")=="3" and sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eb};","foreign rows")=="1","Isolated companies")
    print("QA_USUARIOS_FIXTURES=PASS",flush=True)
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},
          "c":{"user":c,"id":uc},"d":{"user":d,"id":ud}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-usuarios-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_USUARIOS_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):
                print(line,flush=True)
        required={"QA_USUARIOS_DETAIL_DIRECT=PASS","QA_USUARIOS_API=PASS","QA_USUARIOS_LIST_RECOVERY=PASS","QA_USUARIOS_DETAIL_RECOVERY=PASS","QA_USUARIOS_RESPONSIVE=PASS","QA_USUARIOS_BROWSER=PASS","QA_USUARIOS_LIVE=PASS"}
        markers=set(child.stdout.splitlines())
        detail_ok={"QA_USUARIOS_API=PASS","QA_USUARIOS_DETAIL_RECOVERY=PASS","QA_USUARIOS_DETAIL_DIRECT=PASS"}.issubset(markers)
        ok=child.returncode==0 and required.issubset(markers)
    except subprocess.TimeoutExpired:
        ok=False
        detail_ok=False
        print("QA_USUARIOS_LIVE=FAIL stage=timeout",flush=True)
    unchanged=before==snapshot()
    result={"sha":head,"environment":"QA","identity":list(pair),"live":ok,"directDetail":detail_ok,"fixtureUnchanged":unchanged,"existingTenantsTargeted":0,"businessWrites":0,"scope":"READ_ONLY_LIST_AND_DETAIL"}
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-usuarios-live-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
if result["directDetail"] and result["fixtureUnchanged"] and result["revocation"]=="PASS":
    print("QA_USUARIOS_DETAIL_RECONCILED=PASS",flush=True)
require(result["live"] and result["fixtureUnchanged"],"User LIVE readback or physical reconciliation failed")
print("QA_USUARIOS_DATABASE=PASS",flush=True)
print("QA_USUARIOS_READ_REQUIRED=PASS",flush=True)
