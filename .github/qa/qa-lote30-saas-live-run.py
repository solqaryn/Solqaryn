"""QA-only SaaS onboarding, using a new revocable fixture plan."""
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 SaaS poblado LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-saas-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b=prefix+"A",prefix+"B"
    return a,b,f"('{a}','{b}')"
def plan_code(prefix):
    identities(prefix)
    return "QA_L30_" + prefix.upper()
def revoke():
    if not journal.exists(): return
    prefix=journal.read_text()
    a,b,names=identities(prefix)
    code=plan_code(prefix)
    sql(f"""START TRANSACTION;
UPDATE Planes SET Activo=0,FechaActualizacion=UTC_TIMESTAMP(6) WHERE Codigo='{code}' AND Nombre='Fixture {code}' AND Activo=1;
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
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1)
+(SELECT COUNT(*) FROM Planes WHERE Codigo='{code}' AND Nombre='Fixture {code}' AND Activo=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_UI01_REVOKE=PASS",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)


BASE="1ae6b24eedeebaae467c75647c3cd8d160995ea1"
RUNTIME="f30995ae62cbd7907139076b3477285c61170180"
ISOLATED_RUN=49152425596
RUNTIME_RUN=49151617200
TEST_ONLY="backend/tests/Solqaryn.Tests/QaLote30OperacionesAisladasMySqlTests.cs"
FILES=[".github/workflows/qa-ui01-lote30-operaciones-aisladas.yml",".github/qa/qa-lote30-saas-live-run.py",".github/qa/qa-lote30-saas-live.mjs",".github/workflows/qa-ui01-lote30-saas-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_LOTE30_RESIDUAL_LIVE_2026-12-13.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact SaaS harness delta")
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
            print("QA_LOTE30_SAAS_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")
def verify_isolated_saas():
    run_info=api(f"actions/runs/{ISOLATED_RUN}")
    require(run_info["head_sha"]==BASE and run_info["head_branch"]=="qa" and run_info["event"]=="push" and run_info["run_attempt"]==1 and run_info["conclusion"]=="failure","Exact mixed-result isolated run")
    artifact=api("actions/artifacts/16692273282")
    digest="sha256:38004c5206d7a478f3255f4190055b4ca50134a45be2bf97a283be739a6c9760"
    require(artifact["workflow_run"]["id"]==ISOLATED_RUN and artifact["name"]=="qa-lote30-isolated-mysql" and artifact["digest"]==digest and not artifact["expired"],"Exact TRX artifact identity")
    blob=subprocess.run(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/16692273282/zip"],capture_output=True,check=True,timeout=90).stdout
    require("sha256:"+hashlib.sha256(blob).hexdigest()==digest,"Artifact bytes digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names=[n for n in z.namelist() if n.endswith(".trx")]
        require(len(names)==1,"Single TRX")
        root=ET.fromstring(z.read(names[0]))
    rows=[x for x in root.iter() if x.tag.split("}")[-1]=="UnitTestResult"]
    outcomes={x.attrib["testName"].split(".")[-1]:x.attrib["outcome"] for x in rows}
    require(len(rows)==3 and outcomes=={
        "MySql_SaaS_Onboarding_Replay_Limites_Modulos_Aislamiento":"Passed",
        "MySql_Plataforma_Automatizacion_Y_Empresas":"Passed",
        "MySql_Correo_WhatsApp_Logo_Sin_Proveedores_Externos":"Failed"},"Exact individual outcomes; unrelated WhatsApp failure is not a SaaS failure")
    print("QA_LOTE30_SAAS_ISOLATED_CAUSAL=PASS",flush=True)

def wait_causal(head):
    verify_isolated_saas()
    for attempt in range(100):
        require(scope()==head,"HEAD changed before SaaS gate")
        r=api(f"actions/runs/{RUNTIME_RUN}")
        require(r["head_sha"]==RUNTIME and r["head_branch"]=="qa" and r["event"]=="push" and r["run_attempt"]==1,"Exact runtime run")
        if r["status"]=="completed":
            require(r["conclusion"]=="success","Runtime CI failed")
            jobs=[j for j in api(f"actions/runs/{RUNTIME_RUN}/jobs?per_page=100")["jobs"] if j["conclusion"]!="skipped"]
            require(len(jobs)==9 and all(j["conclusion"]=="success" for j in jobs),"Runtime CI causal 9/9")
            return
        if attempt<99:time.sleep(30)
    raise RuntimeError("Required runtime tests incomplete")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
wait_causal(head)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="121" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12';","V12")=="1","Exact V12 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE30_SAAS_CAUSAL_AND_IDENTITY=PASS",flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)
code=plan_code(prefix)
require(sql(f"SELECT COUNT(*) FROM Planes WHERE Codigo='{code}';","plan collision")=="0","Synthetic plan collision")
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
write_grants=perms(("CONFIGURACION.CREAR",))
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

    for table in ("Suscripciones","SuscripcionSaaSIdempotencia","EmailsEmpresariales","SecuenciasDocumento"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","fixture initially empty")=="0","Fixture initially not empty")
    start=(datetime.now(timezone.utc)-timedelta(minutes=2)).replace(second=0,microsecond=0).isoformat().replace("+00:00","Z")
    global_sql="SELECT SHA2(CONCAT_WS('|',Id,DiasBorradorVentaAlerta,DiasBorradorCompraAlerta,DiasCargaPendienteAlerta,DiasMovimientoFinancieroPendienteAlerta,LimiteSugerencias,LimiteAutocompletado,MostrarRecordatoriosDashboard,COALESCE(FechaActualizacion,''),COALESCE(ActualizadoPor,'')),256) FROM AutomatizacionConfiguraciones WHERE Id=1;"
    before_global=sql(global_sql,"global singleton read only")
    require(re.fullmatch(r"[a-fA-F0-9]{64}",before_global) is not None,"Global singleton missing")
    # Only a new randomized fixture, never an existing plan.
    # No payment, SMTP or WhatsApp provider is configured.
    plan_id=sql(f"""START TRANSACTION;
INSERT INTO Planes (Codigo,Nombre,Activo,FechaCreacion,FechaActualizacion) VALUES ('{code}','Fixture {code}',0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @p=LAST_INSERT_ID();
INSERT INTO PlanLimites (PlanId,Clave,ValorMaximo) VALUES (@p,'USUARIOS',10),(@p,'PRODUCTOS',NULL);
INSERT INTO PlanModulos (PlanId,PlanCodigo,ModuloClave,Activo,FechaCreacion,FechaActualizacion) VALUES (@p,'{code}','INVENTARIO',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),(@p,'{code}','REPORTES',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),(@p,'{code}','COMPRAS',0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
UPDATE Planes SET Activo=1 WHERE Id=@p AND Codigo='{code}' AND Nombre='Fixture {code}';
COMMIT;
SELECT @p;""","create synthetic plan")
    require(plan_id.isdigit() and int(plan_id)>0,"Fixture plan ID")
    plan_id=int(plan_id)
    require(sql(f"SELECT COUNT(*) FROM Planes WHERE Id={plan_id} AND Codigo='{code}' AND Nombre='Fixture {code}' AND Activo=1;","plan identity")=="1","Fixture plan identity")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"plan":{"id":plan_id,"code":code,"start":start}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed QA deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-saas-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_SAAS_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):print(line,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_SAAS_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_SAAS_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "subscription_a":(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={ea} AND PlanId={plan_id} AND Estado=1 AND FinUtc IS NULL;","1"),
        "subscription_total_a":(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={ea};","1"),
        "subscription_b":(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={eb};","0"),
        "no_other_plan_tenants":(f"SELECT COUNT(*) FROM Suscripciones WHERE PlanId={plan_id} AND EmpresaId<>{ea};","0"),
        "ledger_a":(f"SELECT COUNT(*) FROM SuscripcionSaaSIdempotencia l JOIN Suscripciones s ON s.Id=l.SuscripcionId AND s.EmpresaId=l.EmpresaId WHERE l.EmpresaId={ea} AND s.PlanId={plan_id};","1"),
        "ledger_b":(f"SELECT COUNT(*) FROM SuscripcionSaaSIdempotencia WHERE EmpresaId={eb};","0"),
        "audit_a":(f"SELECT COUNT(*) FROM RegistrosAuditoria x JOIN Suscripciones s ON s.Id=x.ReferenciaId AND s.EmpresaId=x.EmpresaId WHERE x.EmpresaId={ea} AND x.UsuarioId={ua} AND x.Entidad='Suscripcion' AND x.Resultado='Exito' AND s.PlanId={plan_id};","1"),
        "no_mail":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId IN ({ea},{eb});","0"),
        "no_sequences":(f"SELECT COUNT(*) FROM SecuenciasDocumento WHERE EmpresaId IN ({ea},{eb});","0"),
        "fixture_names":(f"SELECT COUNT(*) FROM Empresas WHERE (Id={ea} AND Nombre='{a}') OR (Id={eb} AND Nombre='{b}');","2")}
    results={name:sql(q,name)==expected for name,(q,expected) in checks.items()}
    results["global_unchanged"]=sql(global_sql,"global singleton after")==before_global
    result={"sha":head,"environment":"QA","identity":list(pair),"causalRuns":[RUNTIME_RUN,ISOLATED_RUN],"live":ok,"database":results,"syntheticPlan":True,"existingTenantsTargeted":0,"externalProviderCalls":0}
    require(scope()==head and approved(head)==pair,"Changed QA deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-saas-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"SaaS LIVE or physical reconciliation failed")
print("QA_LOTE30_SAAS_DATABASE=PASS",flush=True)
