"""QA-only bulk import and confirmation, confined to two ephemeral tenants."""
import json
import hashlib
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 29 V12 autenticada LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-lote29-v12-live-" + run + ".started")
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

BASE="60bfe1f68fbfb2014236e78f3ec8dc9aa6f43025"
INTEGRATED="4b9e212768bf3ffa05b5a274f04369b59afafd51"
FILES=[".github/qa/qa-lote29-v12-live-run.py",".github/qa/qa-lote29-v12-live.mjs",".github/workflows/qa-ui01-lote29-v12-live.yml","docs/evidencias/QA_LOTE29_V12_LIVE_2026-12-13.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"]
def scope():
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines())==set(FILES),"Exact residual delta")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(INTEGRATED,head,("backend","frontend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def approved(head):
    pair=tuple(identity(head))
    equivalent(INTEGRATED,pair[0],("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    statuses=api("commits/"+pair[1]+"/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in statuses),"Vercel QA status not approved")
    with request_open(urllib.request.Request("https://solqarynqa-nu.vercel.app/api/tienda/bootstrap",headers={"Cache-Control":"no-cache"}),25) as response:
        body=json.load(response)
        require(response.status==200 and response.headers.get("X-Solqaryn-Environment")=="QA" and body.get("success") is True and bool(body["data"]["identidad"]["nombreComercial"]),"QA storefront not reopened")
    return pair
def stable(head):
    last,n=None,0
    for attempt in range(90):
        try:
            pair=approved(head)
            n=n+1 if pair==last else 1
            last=pair
            if n==3: return pair
        except Exception as exc:
            last,n=None,0
            print("QA_LOTE29_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<89: time.sleep(10)
    raise RuntimeError("Stable QA identity and reopened storefront missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
for rid,sha,jids in (
    (49132208414,"03ea519c94e8ba2a2eb7d3aa9c64ee5894f44971",(151137704600,151137892376)),
    (49135565252,BASE,(151148396634,)),
    (49135565294,BASE,(151148397404,)),
    (49133977310,INTEGRATED,(151143465057,151143465156,151143465187,151143465281,151143465288,151143465311,151143465344))):
    prior=api("actions/runs/"+str(rid))
    require(prior["head_sha"]==sha and prior["head_branch"]=="qa" and prior["event"]=="push" and prior["status"]=="completed" and prior["run_attempt"]==1,"Exact prior QA evidence")
    if rid!=49133977310:
        require(prior["conclusion"]=="success","Required causal run")
    jobs={j["id"]:j for j in api("actions/runs/"+str(rid)+"/jobs?per_page=100")["jobs"]}
    require(all(jobs.get(jid,{}).get("conclusion")=="success" for jid in jids),"Required causal jobs")
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="121" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12';","V12")=="1","Exact V12 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_LOTE29_CAUSAL_AND_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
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
read_grants=perms(("DASHBOARD.VER","CARGASMASIVAS.VER","CARGASMASIVAS.CONSULTARHISTORIAL","CARGASMASIVAS.EXPORTAR","CARGASMASIVAS.IMPORTAR"))
write_grants=perms(("CARGASMASIVAS.CONFIRMAR",))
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

    for table in ("CargasMasivas","Proveedores"):
        require(sql(f"SELECT COUNT(*) FROM {table} WHERE EmpresaId IN ({ea},{eb});","empty fixture "+table)=="0","Fixture initially not empty")
    provider="QA"+prefix
    valid_name=prefix+"-valid.csv"
    invalid_name=prefix+"-invalid.csv"
    require(sql(f"SELECT COUNT(*) FROM Proveedores WHERE Nombre='{provider}';","provider collision")=="0","Provider collision")
    require(sql(f"SELECT COUNT(*) FROM CargasMasivas WHERE NombreArchivo IN ('{valid_name}','{invalid_name}');","file collision")=="0","File collision")
    csv_header="Nombre,Telefono,Documento,Correo,Direccion,Activo\n"
    valid_csv=csv_header+provider+",,,,,Si"
    invalid_csv=csv_header+provider+",,,correo-invalido,,Si"
    digest=hashlib.sha256(valid_csv.encode("utf8")).hexdigest()
    bad_digest=hashlib.sha256(invalid_csv.encode("utf8")).hexdigest()
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},
          "provider":provider,"validName":valid_name,"invalidName":invalid_name,
          "validCsv":valid_csv,"invalidCsv":invalid_csv}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-lote29-v12-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=900)
        for item in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_LOTE29_[A-Z0-9_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",item):
                print(item,flush=True)
        ok=child.returncode==0 and "QA_LOTE29_LIVE=PASS" in child.stdout.splitlines()
    except subprocess.TimeoutExpired:
        ok=False
        print("QA_LOTE29_LIVE=FAIL stage=timeout",flush=True)
    checks={
        "confirmed_a":(f"SELECT COUNT(*) FROM CargasMasivas WHERE EmpresaId={ea} AND NombreArchivo='{valid_name}' AND HashArchivo='{digest}' AND Tipo='Proveedores' AND Estado='Confirmada' AND CreadoPorUsuarioId={ua} AND ConfirmadoPorUsuarioId={ua} AND FilasProcesadas=1 AND RegistrosCreados=1 AND RegistrosActualizados=0;","1"),
        "validated_b":(f"SELECT COUNT(*) FROM CargasMasivas WHERE EmpresaId={eb} AND NombreArchivo='{valid_name}' AND HashArchivo='{digest}' AND Tipo='Proveedores' AND Estado='Validada' AND CreadoPorUsuarioId={ub} AND FechaConfirmacion IS NULL;","1"),
        "invalid_a":(f"SELECT COUNT(*) FROM CargasMasivas WHERE EmpresaId={ea} AND NombreArchivo='{invalid_name}' AND HashArchivo='{bad_digest}' AND Tipo='Proveedores' AND Estado='ConErrores' AND FilasConError=1 AND FechaConfirmacion IS NULL;","1"),
        "error_parent":(f"SELECT COUNT(*) FROM CargaMasivaErrores x JOIN CargasMasivas c ON c.Id=x.CargaMasivaId WHERE c.EmpresaId={ea} AND c.NombreArchivo='{invalid_name}' AND x.EsAdvertencia=0;","1"),
        "total_a":(f"SELECT COUNT(*) FROM CargasMasivas WHERE EmpresaId={ea};","2"),
        "total_b":(f"SELECT COUNT(*) FROM CargasMasivas WHERE EmpresaId={eb};","1"),
        "provider_a":(f"SELECT COUNT(*) FROM Proveedores WHERE EmpresaId={ea} AND Nombre='{provider}' AND Activo=1;","1"),
        "provider_b":(f"SELECT COUNT(*) FROM Proveedores WHERE EmpresaId={eb};","0"),
        "provider_global_unique":(f"SELECT COUNT(*) FROM Proveedores WHERE Nombre='{provider}';","1"),
        "fixture_names":(f"SELECT COUNT(*) FROM Empresas WHERE (Id={ea} AND Nombre='{a}') OR (Id={eb} AND Nombre='{b}');","2")}
    results={n:sql(q,n)==expected for n,(q,expected) in checks.items()}
    result={"sha":head,"environment":"QA","identity":list(pair),"live":ok,"database":results,"existingTenantsTargeted":0}
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
finally:
    revoke()
if "result" in locals():
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-lote29-v12-live-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require("result" in locals() and result["live"] and all(result["database"].values()),"Bulk import or physical reconciliation failed")
print("QA_LOTE29_DATABASE=PASS",flush=True)
print("QA_LOTE29_REQUIRED=PASS",flush=True)
