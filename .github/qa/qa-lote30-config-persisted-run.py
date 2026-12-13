"""QA-only configuration persistence, confined to two ephemeral tenant identities."""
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 persistencia autenticada LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-config-persisted-" + run + ".started")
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

BASE="a6232cbac507114a07f0b8cad00e4eb73c4af480"
APPROVED="fd886d110b8db8df78ffe4260216c2551dd20cf9"
FILES=[".github/qa/qa-lote30-config-persisted-run.py",".github/qa/qa-lote30-config-persisted-live.mjs",".github/workflows/qa-ui01-lote30-config-persisted-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_LOTE29_V12_PREAPLICACION_2026-12-13.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact residual delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APPROVED,head,("backend","frontend",*GUARDS))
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
            print("QA_LOTE30_PERSISTED_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
for rid,sha,jid in ((49128562757,APPROVED,151126005750),
                    (49129059988,BASE,151127595591),
                    (49119971269,"5c2f469c8e4826689a0dc5804c13bdc372ee7207",151098803035)):
    prior=api("actions/runs/"+str(rid))
    require(prior["head_sha"]==sha and prior["head_branch"]=="qa" and prior["event"]=="push" and prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,"Exact prior QA evidence")
    jobs={j["id"]:j for j in api("actions/runs/"+str(rid)+"/jobs?per_page=100")["jobs"]}
    require(jobs.get(jid,{}).get("conclusion")=="success","Required causal job")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="120" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';","V11")=="1","Exact V11 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE30_PERSISTED_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
for table,column in (("Empresas","Nombre"),("Roles","Nombre"),("Usuarios","NombreUsuario")):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")
def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    return found
read_grants=perms(("DASHBOARD.VER","CONFIGURACION.VER"))
write_grants=perms(("CONFIGURACION.EDITAR",))
require(len(set(read_grants+write_grants))==len(read_grants+write_grants),"Unique grants")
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
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@ra,{perm});" for perm in read_grants+write_grants]
    statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@rb,{perm});" for perm in read_grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_EPHEMERAL_IDENTITIES=PASS",flush=True)

    for table in ("ConfigEmpresas","PlantillasCorreoEmpresa"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-config-persisted-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_PERSISTED_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_PERSISTED_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_PERSISTED_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "config_a":(f"SELECT COUNT(*) FROM ConfigEmpresas WHERE EmpresaId={ea} AND Moneda='USD' AND Version=5 AND CorreoConfigurado=0 AND CorreoSecretoReferencia IS NULL;","1"),
        "config_b":(f"SELECT COUNT(*) FROM ConfigEmpresas WHERE EmpresaId={eb} AND Moneda='HNL' AND Version=1 AND CorreoConfigurado=0 AND CorreoSecretoReferencia IS NULL;","1"),
        "template_a":(f"SELECT COUNT(*) FROM PlantillasCorreoEmpresa WHERE EmpresaId={ea} AND TipoPlantilla='QA_FIXTURE' AND Asunto='QA asunto editado' AND Cuerpo='Contenido local QA sin envio' AND Activa=0;","1"),
        "only_a_template":(f"SELECT COUNT(*) FROM PlantillasCorreoEmpresa WHERE EmpresaId={ea};","1"),
        "no_b_templates":(f"SELECT COUNT(*) FROM PlantillasCorreoEmpresa WHERE EmpresaId={eb};","0"),
        "fixture_names":(f"SELECT COUNT(*) FROM Empresas WHERE (Id={ea} AND Nombre='{a}') OR (Id={eb} AND Nombre='{b}');","2")}
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    result={"sha":head,"environment":"QA","identity":list(pair),"live":ok,"database":results,"existingTenantsTargeted":0}
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-config-persisted-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Positive configuration or physical reconciliation failed")
print("QA_LOTE30_PERSISTED_DATABASE=PASS",flush=True)
print("QA_LOTE30_PERSISTED_REQUIRED=PASS",flush=True)
