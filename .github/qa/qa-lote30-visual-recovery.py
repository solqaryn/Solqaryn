"""QA-only configuration persistence, confined to two ephemeral tenant identities."""
import json
import hashlib
import uuid
from datetime import datetime, timedelta, timezone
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 recuperacion visual y empresas","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-visual-" + run + ".started")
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

BASE="d9cbff893352aa1d915cb13ad41a22beb656ff48"
APPROVED="d9cbff893352aa1d915cb13ad41a22beb656ff48"
FILES=["frontend/src/app/features/configuracion/secuencia-documento-card.component.ts","frontend/src/app/features/configuracion/email-empresarial-card.component.ts","frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts","frontend/src/app/features/configuracion/configuracion.component.scss","frontend/src/app/features/configuracion/empresa-administracion-card.component.ts","frontend/src/app/features/configuracion/empresa-administracion-card.component.spec.ts",".github/qa/qa-lote30-visual-recovery.py",".github/qa/qa-lote30-visual-recovery.mjs",".github/workflows/qa-ui01-lote30-empresas-dirigida.yml","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_LOTE30_EMPRESAS_CANDIDATO_2026-12-13.md","docs/evidencias/QA_LOTE30_RESIDUAL_LIVE_2026-12-13.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact residual delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APPROVED,head,("backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    pair=tuple(identity(head))
    require(pair[1]==head,"Exact frontend SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    return pair
def stable(head):
    last,n=None,0
    for attempt in range(60):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3: return pair
        except Exception as exc:
            last,n=None,0
            print("QA_LOTE30_VISUAL_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
def causal(rid,sha,jids):
    r=api("actions/runs/"+str(rid))
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["event"]=="push" and r["run_attempt"]==1 and r["status"]=="completed" and r["conclusion"]=="success","Exact prior QA run")
    jobs={j["id"]:j for j in api("actions/runs/"+str(rid)+"/jobs?per_page=100")["jobs"]}
    require(all(jobs.get(i,{}).get("conclusion")=="success" for i in jids),"Exact prior jobs")
def wait_ci(head):
    for i in range(100):
        require(scope()==head,"HEAD changed during CI")
        runs=api("actions/workflows/437580407/runs?branch=qa&event=push&head_sha="+head)["workflow_runs"]
        found=[r for r in runs if r["head_sha"]==head and r["run_attempt"]==1]
        if found and found[0]["status"]=="completed":
            r=found[0]
            require(r["conclusion"]=="success","Coordinated CI failed")
            jobs=[j for j in api("actions/runs/"+str(r["id"])+"/jobs?per_page=100")["jobs"] if j["conclusion"]!="skipped"]
            required={"plan","ci / Higiene y scope","ci / Frontend producción y routing","ci / Backend Release y pruebas","sweep / Rutas y tema - 320,360,375,390","sweep / Rutas y tema - 412,414,430,480","sweep / Rutas y tema - 768,1024,1280,1440","sweep / Rutas y tema - 1920,2048,2400,2560","smoke / QA disponibilidad, aislamiento y smoke"}
            require(required.issubset({j["name"] for j in jobs}) and all(j["conclusion"]=="success" for j in jobs),"Required new CI jobs")
            return r["id"]
        time.sleep(30)
    raise RuntimeError("Causal CI not completed")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
causal(49142469200,BASE,(151170337385,151170432279,151170432391,151170432397,151170432399,151170432431,151170432447,151170432461,151170432462))
prior=api("actions/runs/49142469053")
require(prior["head_sha"]==BASE and prior["head_branch"]=="qa" and prior["event"]=="push" and prior["run_attempt"]==1 and prior["status"]=="completed" and prior["conclusion"]=="failure","Exact prior LIVE run")
jobs={j["id"]:j for j in api("actions/runs/49142469053/jobs?per_page=100")["jobs"]}
require(jobs[151170335413]["conclusion"]=="success" and jobs[151170495563]["conclusion"]=="failure","Exact prior jobs")
steps={s["name"]:s["conclusion"] for s in jobs[151170495563]["steps"]}
require(steps.get("Revocacion independiente")=="success" and steps.get("Evidencia sin secretos")=="success","Prior cleanup and evidence")
artifacts=api("actions/runs/49142469053/artifacts")["artifacts"]
artifact=next((x for x in artifacts if x["id"]==16688564606),None)
require(artifact is not None and artifact["name"]=="qa-lote30-residual-live" and artifact["digest"]=="sha256:ebfc46633cb4733918e15d3b70ceddb6d182c96fef1e03b11e193f94026098e6" and not artifact["expired"],"Exact prior artifact")
folder=Path(os.environ["RUNNER_TEMP"])/"qa-lote30-prior"
folder.mkdir(exist_ok=False)
subprocess.check_call(["gh","run","download","49142469053","--repo","solqaryn/Solqaryn","--name",artifact["name"],"--dir",str(folder)])
data=(folder/"qa-lote30-residual-result.json").read_bytes()
require(hashlib.sha256(data).hexdigest()=="ff87caacd194b6f28669ce6a34f68b745a86ec56c33fad80fa7767bfc3662487","Prior report hash")
prior_result=json.loads(data)
require(prior_result=={"sha":BASE,"environment":"QA","identity":["ebf7432ef4318741b0a5d9c48c57d814c561bb1e",BASE],"ciRun":49142469200,"live":False,"database":{"sequence_a":True,"sequence_b":True,"sequence_audit":True,"email_terminal":True,"email_total_a":True,"email_total_b":True,"saas_b":True,"fixture_names":True,"saas_a_empty":True,"global_unchanged":True},"saasPopulated":False,"existingTenantsTargeted":0,"emailDispatches":0,"revocation":"PASS"},"Exact prior partial evidence")
print("QA_LOTE30_PRIOR_PHYSICAL=PASS checks=10",flush=True)
ci_run=wait_ci(head)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="121" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12';","V12")=="1","Exact V12 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE30_VISUAL_CAUSAL_AND_IDENTITY=PASS",flush=True)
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
write_grants=[]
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

    tipo="QA_LOTE30_"+prefix.upper()
    email_id=str(uuid.uuid4())
    email_key=prefix+"-visual-terminal"
    require(sql(f"SELECT COUNT(*) FROM SecuenciasDocumento WHERE EmpresaId IN ({ea},{eb});","empty visual sequences")=="0","Unexpected sequence fixture")
    require(sql(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId IN ({ea},{eb});","empty visual mail")=="0","Unexpected mail fixture")
    sql(f"""START TRANSACTION;
INSERT INTO SecuenciasDocumento (EmpresaId,SucursalId,TipoDocumento,UltimoValor,Prefijo,LongitudNumero,Activa,FechaCreacion,FechaActualizacion) VALUES ({ea},NULL,'{tipo}',11,'QA-',6,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
INSERT INTO EmailsEmpresariales (MensajeId,EmpresaId,Destinatario,Asunto,CuerpoHtml,ClaveIdempotencia,CorrelationId,Estado,Intentos,CreadoEnUtc,DisponibleDesdeUtc,FechaCreacion,FechaActualizacion) VALUES ('{email_id}',{ea},'fixture@example.invalid','Fixture QA sin despacho','<p>Fixture terminal QA</p>','{email_key}','{prefix}',6,0,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP());
COMMIT;""","visual only fixture")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"tipo":tipo,"emailId":email_id,"correlation":prefix}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-visual-recovery.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=600)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_VISUAL_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_VISUAL_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_VISUAL_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "sequence_unchanged":sql(f"SELECT COUNT(*) FROM SecuenciasDocumento WHERE EmpresaId={ea} AND TipoDocumento='{tipo}' AND UltimoValor=11 AND SucursalId IS NULL;","sequence read only")=="1",
        "email_terminal":sql(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea} AND MensajeId='{email_id}' AND Estado=6 AND Intentos=0 AND ProviderMessageId IS NULL;","email terminal")=="1",
        "email_total":sql(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId IN ({ea},{eb});","email total")=="1",
        "no_subscriptions":sql(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId IN ({ea},{eb});","subscriptions")=="0",
    }
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
    result={"sha":head,"environment":"QA","identity":list(pair),"ciRun":ci_run,"priorArtifact":16688564606,"priorPhysical":10,"visual":ok,"database":checks,"businessApiWrites":0,"emailDispatches":0,"saasPopulated":False}
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-visual-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["visual"] and all(result["database"].values()),"Visual recovery failed")
print("QA_LOTE30_VISUAL_DATABASE=PASS",flush=True)
