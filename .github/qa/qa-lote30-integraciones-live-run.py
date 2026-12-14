"""QA-only LIVE integrations, using two revocable synthetic tenants; no provider traffic."""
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 30 cierre integraciones LIVE","Exact QA caller")
require(os.environ.get("DB_NAME") == "solqaryn_qa" and os.environ.get("DB_USER") == "solqaryn_qa_user", "QA database identity required")
require(all(os.environ.get(k) for k in ("DB_HOST","DB_PORT","DB_PASSWORD")), "QA DB connection missing")
require(os.environ["DB_HOST"] == "solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ["DB_PORT"] == "14402", "QA database binding mismatch")
env = dict(os.environ, MYSQL_PWD=os.environ["DB_PASSWORD"])
args = ["mysql","--protocol=TCP","--default-character-set=utf8mb4","--connect-timeout=12","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
def sql(statement, stage):
    result = subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=45)
    require(result.returncode==0,"SQL stage failed: "+stage)
    return result.stdout.strip()
require(sql("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);","identity").split("\t")==["solqaryn_qa","solqaryn_qa_user"],"QA database identity mismatch")
run = os.environ["GITHUB_RUN_ID"]
require(run.isdigit() and 1 <= len(run) <= 14, "Invalid run identity")
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote30-integraciones-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    a,b=prefix+"A",prefix+"B"
    return a,b,f"('{a}','{b}')"
def revoke():
    if not journal.exists(): return
    a,b,names=identities(journal.read_text())
    sql(f"""START TRANSACTION;
UPDATE ConfiguracionesWhatsAppEmpresa w JOIN Empresas e ON e.Id=w.EmpresaId SET w.Activa=0 WHERE e.Nombre IN {names} AND w.TokenSecretoReferencia='fixture://qa/token' AND w.WebhookSecretoReferencia='fixture://qa/webhook';
UPDATE EmailsEmpresariales em JOIN Empresas e ON e.Id=em.EmpresaId SET em.Estado=6,em.UltimoError='Fixture QA clausurada sin despacho',em.FechaActualizacion=UTC_TIMESTAMP(6) WHERE e.Nombre IN {names} AND em.Destinatario='fixture@example.invalid' AND em.CorrelationId='{a[:-1]}' AND em.Estado=0 AND em.Intentos=0 AND em.ProviderMessageId IS NULL;
UPDATE Empresas SET LogoUrl=NULL WHERE Nombre IN {names} AND LogoPublicId IS NULL AND LogoUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGMUy5vJQAgwEVQxqmgAFAEAAjkBNds9mDsAAAAASUVORK5CYII=';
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
+(SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa w JOIN Empresas e ON e.Id=w.EmpresaId WHERE e.Nombre IN {names} AND w.Activa=1)
+(SELECT COUNT(*) FROM EmailsEmpresariales em JOIN Empresas e ON e.Id=em.EmpresaId WHERE e.Nombre IN {names} AND (em.Estado<>6 OR em.Intentos<>0 OR em.ProviderMessageId IS NOT NULL))
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND (LogoUrl IS NOT NULL OR LogoPublicId IS NOT NULL));""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_LOTE30_INTEGRATIONS_REVOKE=PASS no_active_fixtures=true no_dispatch=true",flush=True)
if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="46f0384c970b22e41b631acf1d54e7807c317405"
CAUSAL="165414a144974083065691bdbede10e5c23374d6"
FILES=[".github/qa/qa-lote30-integraciones-live-run.py",".github/qa/qa-lote30-integraciones-live.mjs",".github/workflows/qa-ui01-lote30-cierre-integraciones-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_LOTE30_RESIDUAL_LIVE_2026-12-13.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
LOGO="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAAF0lEQVR4nGMUy5vJQAgwEVQxqmgAFAEAAjkBNds9mDsAAAAASUVORK5CYII="
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact integrations harness delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(CAUSAL,head,("backend","frontend",*GUARDS))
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
            print("QA_LOTE30_INTEGRATIONS_IDENTITY_RETRY kind="+type(exc).__name__,flush=True)
        if attempt<59:time.sleep(10)
    raise RuntimeError("Stable equivalent QA identity missing")

def prove(rid,sha,job):
    r=api(f"actions/runs/{rid}")
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["event"]=="push" and r["run_attempt"]==1 and r["conclusion"]=="success","Exact causal QA run")
    j=api(f"actions/jobs/{job}")
    require(j["run_id"]==rid and j["conclusion"]=="success","Exact causal QA job")
    return j
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
j=prove(49206246964,CAUSAL,151375200513)
require(any(s["name"]=="Aplicar solo CHECK E164 a QA y verificar datos e IAM" and s["conclusion"]=="success" for s in j["steps"]),"Source CHECK application")
prove(49203074998,"2dbe0a60c360641aae43c474183b4fe9ecfe3014",151364918046)
prove(49169979133,"b35783df3b202e0ed66a3ee8bdec1d59a8f2250b",151258412050)
prove(49171350572,"84a93d43afae90556d19b8bc3080580ff4b40f87",151263946745)
prove(49129286232,"0ca62cb0d75900a370dc459b2c79675c1be9acb1",151128303581)
require(sql("SELECT VERSION();","server version").split("-")[0]=="8.4.11","MySQL version")
require(sql("SELECT CONCAT_WS(':',(SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'),(SELECT COUNT(*) FROM __EFMigrationsHistory),(SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12'));","topology")=="142:121:1","Exact V12 schema")
require(sql("""SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='ConfiguracionesWhatsAppEmpresa' AND t.CONSTRAINT_NAME='CK_ConfiguracionesWhatsAppEmpresa_Numero_E164' AND t.CONSTRAINT_TYPE='CHECK' AND t.ENFORCED='YES' AND INSTR(c.CHECK_CLAUSE,'^[+][0-9]{8,15}$')>0;""","physical E164")=="1","Canonical E164 CHECK not present")
pair=stable(head)
print("QA_LOTE30_INTEGRATIONS_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,names=identities(prefix)

# Public WhatsApp selection is a global projection of active rows. Two distinct
# reserved fictional numbers are inserted together so a previously empty public
# projection cannot expose a fixture phone. A single existing phone is safe
# only when its exact company name matches the public identity. Do not disturb
# any existing configuration to make the probe pass.
active=int(sql("SELECT COUNT(DISTINCT NumeroTelefonoE164) FROM ConfiguracionesWhatsAppEmpresa WHERE Activa=1;","public active cardinality"))
matched=int(sql("""SELECT COUNT(DISTINCT w.NumeroTelefonoE164) FROM ConfiguracionesWhatsAppEmpresa w JOIN Empresas e ON e.Id=w.EmpresaId JOIN EmpresaConfiguraciones c ON c.Activa=1 WHERE w.Activa=1 AND (BINARY TRIM(e.Nombre)=BINARY TRIM(c.NombreComercial) OR BINARY TRIM(e.Nombre)=BINARY TRIM(c.NombreVisibleSistema));""","public exact identity cardinality"))
require(active!=1 or matched==1,"Cannot guarantee unchanged public WhatsApp identity; no fixtures created")
require(sql(f"SELECT COUNT(*) FROM EmpresaConfiguraciones WHERE Activa=1 AND (LOWER(TRIM(NombreComercial)) IN ('{a.lower()}','{b.lower()}') OR LOWER(TRIM(NombreVisibleSistema)) IN ('{a.lower()}','{b.lower()}'));","fixture identity collision")== "0","Fixture would match global identity")
reserved=tuple("+120255501"+str(n).zfill(2) for n in range(100))
reserved_sql=",".join("'"+n+"'" for n in reserved)
used=set(sql(f"SELECT DISTINCT NumeroTelefonoE164 FROM ConfiguracionesWhatsAppEmpresa WHERE NumeroTelefonoE164 IN ({reserved_sql});","reserved fixture availability").splitlines())
available=[n for n in reserved if n not in used]
require(len(available)>=2,"Two unused reserved fictional numbers required")
WA_A,WA_B=available[:2]
def public_fingerprint():
    return (sql(f"""SELECT SHA2(CONCAT_WS(':',w.EmpresaId,HEX(w.NumeroTelefonoE164),HEX(e.Nombre)),256) FROM ConfiguracionesWhatsAppEmpresa w JOIN Empresas e ON e.Id=w.EmpresaId WHERE w.Activa=1 AND e.Nombre NOT IN {names} ORDER BY w.EmpresaId;""","non-fixture WhatsApp fingerprint"),
            sql("SELECT SHA2(CONCAT_WS(':',HEX(NombreComercial),HEX(NombreVisibleSistema)),256) FROM EmpresaConfiguraciones WHERE Activa=1 ORDER BY Id;","public identity fingerprint"))
public_before=public_fingerprint()
print("QA_LOTE30_INTEGRATIONS_PUBLIC_GUARD=PASS",flush=True)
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
    statements += [
      f"UPDATE Empresas SET LogoUrl='{LOGO}' WHERE Id IN (@ea,@eb) AND Nombre IN {names} AND LogoPublicId IS NULL;",
      f"INSERT INTO ConfiguracionesWhatsAppEmpresa (EmpresaId,NumeroTelefonoE164,TokenSecretoReferencia,WebhookSecretoReferencia,Activa,Version,FechaCreacion,FechaActualizacion) VALUES (@ea,'{WA_A}','fixture://qa/token','fixture://qa/webhook',1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),(@eb,'{WA_B}','fixture://qa/token','fixture://qa/webhook',1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));",
      "COMMIT;","SELECT @ea,@eb,@ua,@ub,@ra,@rb;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==6 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ua,ub,ra,rb=map(int,ids)
    require(ea!=eb and ua!=ub and ra!=rb,"Fixture identity collision")
    print("QA_EPHEMERAL_IDENTITIES=PASS",flush=True)

    for table in ("ConfigEmpresas","PlantillasCorreoEmpresa","EmailsEmpresariales"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    require(sql(f"SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE EmpresaId IN ({ea},{eb}) AND Activa=1 AND TokenSecretoReferencia='fixture://qa/token' AND WebhookSecretoReferencia='fixture://qa/webhook';","WhatsApp fixture readback")=="2","WhatsApp fixture missing")
    require(sql(f"SELECT COUNT(*) FROM Empresas WHERE Id IN ({ea},{eb}) AND Nombre IN {names} AND LogoUrl='{LOGO}' AND LogoPublicId IS NULL;","local logo fixture readback")=="2","Local logo fixture missing")
    require(public_fingerprint()==public_before,"Existing public identity changed")
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},"logo":LOGO,"waA":WA_A,"waB":WA_B,"correlation":prefix}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_HOST","DB_PORT","DB_NAME","DB_USER","DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head,"QA HEAD changed before operation")
    stable(head)
    try:
        child=subprocess.run(["node",".github/qa/qa-lote30-integraciones-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1000)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE30_INTEGRATIONS_[A-Z0-9_]+=(?:PASS|FAIL)(?: [A-Za-z0-9_ =/.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE30_INTEGRATIONS_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE30_INTEGRATIONS_LIVE=FAIL stage=timeout",flush=True)
    checks={
      "email_a":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea} AND CorrelationId='{prefix}' AND Destinatario='fixture@example.invalid' AND Asunto='QA cola local' AND CuerpoHtml='<p>QA sin despacho</p>' AND Estado=0 AND Intentos=0 AND ProviderMessageId IS NULL;","1"),
      "email_only_one":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={ea};","1"),
      "email_b":(f"SELECT COUNT(*) FROM EmailsEmpresariales WHERE EmpresaId={eb};","0"),
      "whatsapp_a":(f"SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE EmpresaId={ea} AND NumeroTelefonoE164='{WA_A}' AND Version=1 AND Activa=1 AND TokenSecretoReferencia='fixture://qa/token' AND WebhookSecretoReferencia='fixture://qa/webhook';","1"),
      "whatsapp_b":(f"SELECT COUNT(*) FROM ConfiguracionesWhatsAppEmpresa WHERE EmpresaId={eb} AND NumeroTelefonoE164='{WA_B}' AND Version=1 AND Activa=1 AND TokenSecretoReferencia='fixture://qa/token' AND WebhookSecretoReferencia='fixture://qa/webhook';","1"),
      "logo_a":(f"SELECT COUNT(*) FROM Empresas WHERE Id={ea} AND Nombre='{a}' AND LogoUrl IS NULL AND LogoPublicId IS NULL;","1"),
      "logo_b":(f"SELECT COUNT(*) FROM Empresas WHERE Id={eb} AND Nombre='{b}' AND LogoUrl='{LOGO}' AND LogoPublicId IS NULL;","1")}
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    for n,v in results.items():
        print("QA_LOTE30_INTEGRATIONS_DB_"+n.upper()+"="+("PASS" if v else "FAIL"),flush=True)
    require(public_fingerprint()==public_before,"Existing public identity changed during probe")
    require(scope()==head,"QA HEAD changed during operation")
    end_pair=stable(head)
    result={"sha":head,"environment":"QA","identityStart":list(pair),"identityEnd":list(end_pair),"live":ok,"database":results,"existingTenantsTargeted":0,"providerOperations":0,"logoScope":"local image read and restore; upload isolated only"}
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    require(public_fingerprint()==public_before,"Existing public identity changed after cleanup")
    result["publicIdentityPreserved"]=True
    Path(os.environ["RUNNER_TEMP"],"qa-lote30-integraciones-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Positive integrations or physical reconciliation failed")
print("QA_LOTE30_INTEGRATIONS_DATABASE=PASS",flush=True)
print("QA_LOTE30_INTEGRATIONS_REQUIRED=PASS",flush=True)
