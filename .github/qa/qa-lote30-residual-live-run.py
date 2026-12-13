"""QA-only configuration persistence, confined to two ephemeral tenant identities."""
import json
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 operaciones residuales LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-residual-" + run + ".started")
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

BASE="ebf7432ef4318741b0a5d9c48c57d814c561bb1e"
APPROVED="0aad2e6dfebf9267ea1b2b4cc3f0ca5fe7532cf3"
FILES=["frontend/src/app/features/configuracion/secuencia-documento-card.component.ts","frontend/src/app/features/configuracion/secuencia-documento-card.component.spec.ts",".github/qa/qa-lote30-residual-live-run.py",".github/qa/qa-lote30-residual-live.mjs",".github/workflows/qa-ui01-lote30-residual-live.yml","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md","docs/evidencias/QA_LOTE30_RESIDUAL_LIVE_2026-12-13.md"]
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
            print("QA_LOTE30_RESIDUAL_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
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
causal(49138381554,APPROVED,(151160641092,151160641123,151160641221))
causal(49141901325,BASE,(151168540493,))
ci_run=wait_ci(head)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="121" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12';","V12")=="1","Exact V12 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE30_RESIDUAL_CAUSAL_AND_IDENTITY=PASS",flush=True)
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
write_grants=perms(("CONFIGURACION.EDITAR","CONFIGURACION.CREAR"))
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

    for table in ("SecuenciasDocumento","EmailsEmpresariales","Suscripciones","SuscripcionSaaSIdempotencia"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    tipo="QA_LOTE30_"+prefix.upper()
    email_id=str(uuid.uuid4())
    email_key=prefix+"-terminal"
    start=(datetime.now(timezone.utc)-timedelta(minutes=2)).replace(microsecond=0).isoformat().replace("+00:00","Z")
    saas_key=prefix+"-saas"
    # Use an existing active plan only; never create or change a global plan.
    plan_row=sql("SELECT Id,Codigo FROM Planes WHERE Activo=1 AND Codigo REGEXP '^[A-Z0-9_-]{1,80}$' ORDER BY (EXISTS(SELECT 1 FROM PlanLimites l WHERE l.PlanId=Planes.Id)) DESC,Id LIMIT 1;","active plan")
    plan=None
    if plan_row:
        plan_id,code=plan_row.split("\t")
        require(plan_id.isdigit() and int(plan_id)>0 and re.fullmatch(r"[A-Z0-9_-]{1,80}",code) is not None,"Safe existing plan")
        plan_id=int(plan_id)
        limits=json.loads(sql(f"SELECT COALESCE(JSON_ARRAYAGG(JSON_OBJECT('clave',Clave,'valorMaximo',ValorMaximo)),JSON_ARRAY()) FROM PlanLimites WHERE PlanId={plan_id};","plan limits"))
        modules=json.loads(sql(f"SELECT COALESCE(JSON_ARRAYAGG(ModuloClave),JSON_ARRAY()) FROM PlanModulos WHERE PlanId={plan_id} AND PlanCodigo='{code}' AND Activo=1;","plan modules"))
        plan={"id":plan_id,"code":code,"limits":limits,"modules":modules,"start":start,"key":saas_key}
    global_sql="SELECT SHA2(CONCAT_WS('|',Id,DiasBorradorVentaAlerta,DiasBorradorCompraAlerta,DiasCargaPendienteAlerta,DiasMovimientoFinancieroPendienteAlerta,LimiteSugerencias,LimiteAutocompletado,MostrarRecordatoriosDashboard,COALESCE(FechaActualizacion,''),COALESCE(ActualizadoPor,'')),256) FROM AutomatizacionConfiguraciones WHERE Id=1;"
    before_global=sql(global_sql,"global singleton read only")
    require(re.fullmatch(r"[a-fA-F0-9]{64}",before_global) is not None,"Global singleton missing")
    # A terminal record is never a pending dispatch. No SMTP, registration API
    # call, provider id, real address or dispatchable state is created.
    sql(f"""START TRANSACTION;
INSERT INTO SecuenciasDocumento (EmpresaId,SucursalId,TipoDocumento,UltimoValor,Prefijo,LongitudNumero,Activa,FechaCreacion,FechaActualizacion) VALUES ({ea},NULL,'{tipo}',10,'QA-',6,1,UTC_TIMESTAMP(),UTC_TIMESTAMP()),({eb},NULL,'{tipo}',20,'QA-',6,1,UTC_TIMESTAMP(),UTC_TIMESTAMP());
INSERT INTO EmailsEmpresariales (MensajeId,EmpresaId,Destinatario,Asunto,CuerpoHtml,ClaveIdempotencia,CorrelationId,Estado,Intentos,CreadoEnUtc,DisponibleDesdeUtc,FechaCreacion,FechaActualizacion) VALUES ('{email_id}',{ea},'fixture@example.invalid','Fixture QA sin despacho','<p>Fixture terminal QA</p>','{email_key}','{prefix}',6,0,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP());
COMMIT;""","synthetic sequence and terminal email")
    require(sql(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea} AND MensajeId='{email_id}' AND Estado=6 AND Intentos=0 AND ProviderMessageId IS NULL;","terminal safety")=="1","Non dispatchable fixture")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},"b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"tipo":tipo,"emailId":email_id,"correlation":prefix,"plan":plan}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-residual-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_RESIDUAL_[A-Z0-9_]+=(?:PASS|FAIL|BLOCKED)(?: stage=[A-Za-z0-9_ /.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_RESIDUAL_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_RESIDUAL_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "sequence_a":(f"SELECT COUNT(*) FROM SecuenciasDocumento WHERE EmpresaId={ea} AND TipoDocumento='{tipo}' AND SucursalId IS NULL AND UltimoValor=11 AND ActualizadoPorUsuarioId={ua};","1"),
        "sequence_b":(f"SELECT COUNT(*) FROM SecuenciasDocumento WHERE EmpresaId={eb} AND TipoDocumento='{tipo}' AND SucursalId IS NULL AND UltimoValor=20;","1"),
        "sequence_audit":(f"SELECT COUNT(*) FROM RegistrosAuditoria a JOIN SecuenciasDocumento s ON s.Id=a.ReferenciaId AND s.EmpresaId=a.EmpresaId WHERE a.EmpresaId={ea} AND a.UsuarioId={ua} AND a.Entidad='SecuenciaDocumento' AND s.TipoDocumento='{tipo}' AND a.Resultado='Exito';","1"),
        "email_terminal":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea} AND MensajeId='{email_id}' AND Estado=6 AND Intentos=0 AND ProviderMessageId IS NULL;","1"),
        "email_total_a":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea};","1"),
        "email_total_b":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={eb};","0"),
        "saas_b":(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={eb};","0"),
        "fixture_names":(f"SELECT COUNT(*) FROM Empresas WHERE (Id={ea} AND Nombre='{a}') OR (Id={eb} AND Nombre='{b}');","2")}
    if plan:
        checks["saas_a"]=(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={ea} AND PlanId={plan['id']} AND Estado=1 AND FinUtc IS NULL;","1")
        checks["saas_total"]=(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={ea};","1")
        checks["saas_ledger"]=(f"SELECT COUNT(*) FROM SuscripcionSaaSIdempotencia l JOIN Suscripciones s ON s.Id=l.SuscripcionId AND s.EmpresaId=l.EmpresaId WHERE l.EmpresaId={ea} AND l.IdempotencyKey='{saas_key}' AND s.PlanId={plan['id']};","1")
    else:
        checks["saas_a_empty"]=(f"SELECT COUNT(*) FROM Suscripciones WHERE EmpresaId={ea};","0")
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    results["global_unchanged"]=sql(global_sql,"global singleton after")==before_global
    result={"sha":head,"environment":"QA","identity":list(pair),"ciRun":ci_run,"live":ok,"database":results,"saasPopulated":bool(plan),"existingTenantsTargeted":0,"emailDispatches":0}
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-residual-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Residual LIVE or physical reconciliation failed")
print("QA_LOTE30_RESIDUAL_DATABASE=PASS",flush=True)
print("QA_LOTE30_RESIDUAL_COVERED_SCOPE=PASS",flush=True)
