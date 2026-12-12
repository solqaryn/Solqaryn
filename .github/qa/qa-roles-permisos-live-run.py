"""One-shot QA roles and grant proof using isolated, revocable synthetic identities."""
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Roles y permisos LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-roles-permisos-live-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qrl" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    return tuple(prefix+x for x in "ABCDRS")

def revoke():
    if not journal.exists(): return
    a,b,c,d,r,s=identities(journal.read_text())
    companies=f"('{a}','{b}')"
    users=f"('{a}','{b}','{d}')"
    roles=f"('{a}','{b}','{r}','{s}','{c}','{c} Editado')"
    owned=f"((e.Nombre='{a}' AND u.NombreUsuario IN ('{a}','{c}','{d}')) OR (e.Nombre='{b}' AND u.NombreUsuario='{b}'))"
    role_owned=f"((e.Nombre='{a}' AND r.Nombre IN ('{a}','{r}','{s}','{c}','{c} Editado')) OR (e.Nombre='{b}' AND r.Nombre='{b}'))"
    sql(f"""START TRANSACTION;
UPDATE Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId SET u.Activo=0 WHERE {owned} AND {role_owned};
UPDATE UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId JOIN Empresas e ON e.Id=ue.EmpresaId SET ue.Activa=0 WHERE {owned};
DELETE rp FROM RolPermisos rp JOIN Roles r ON r.Id=rp.RolId JOIN Empresas e ON e.Id=r.EmpresaId WHERE {role_owned};
UPDATE Roles r JOIN Empresas e ON e.Id=r.EmpresaId SET r.Activo=0 WHERE {role_owned};
UPDATE Empresas SET Activa=0 WHERE Nombre IN {companies};
COMMIT;""","revoke")
    require(sql(f"""SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {users} AND Activo=1)
+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {companies} AND Activa=1)
+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {roles} AND Activo=1)
+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN {roles})
+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {users} AND ue.Activa=1);""","revoke readback")=="0","Fixture revocation incomplete")
    print("QA_UI01_REVOKE=PASS",flush=True)

if sys.argv[1:]==["--cleanup"]:
    revoke()
    sys.exit(0)

BASE="985fa8b830edc88302daf9a32f8d910508e073c8"
FILES=[".github/qa/qa-roles-permisos-live-run.py",".github/qa/qa-roles-permisos-live.mjs",".github/workflows/qa-roles-permisos-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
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
            print("QA_ROLES_PERMISOS_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
rid=49040762956
result=api(f"actions/runs/{rid}")
require(result["head_sha"]==BASE and result["head_branch"]=="qa" and
        result["path"].split("@",1)[0]==".github/workflows/qa-ui01-cierre-unico.yml" and
        result["event"]=="push" and result["status"]=="completed" and
        result["conclusion"]=="success" and result["run_attempt"]==1,"Exact approved roles CI")
jobs=api(f"actions/runs/{rid}/jobs?per_page=100")
require(jobs["total_count"]==len(jobs["jobs"]) and
        all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),
        "Complete causal jobs")
passed={j["name"] for j in jobs["jobs"] if j["conclusion"]=="success"}
expected={"plan","smoke / QA disponibilidad, aislamiento y smoke","ci / Higiene y scope",
    "ci / Backend Release y pruebas","ci / Frontend producción y routing","verify-required-closure",
    "sweep / Rutas y tema - 320,360,375,390","sweep / Rutas y tema - 412,414,430,480",
    "sweep / Rutas y tema - 768,1024,1280,1440","sweep / Rutas y tema - 1920,2048,2400,2560"}
require(expected.issubset(passed),"Missing required roles CI jobs")
prior=api("actions/runs/49039798705")
require(prior["head_sha"]=="a75f899d685e0ad081a39887ebcce86ad3398a16" and prior["head_branch"]=="qa" and
        prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,
        "Previous certified administrative evidence")
print("QA_ROLES_PERMISOS_CI=PASS",flush=True)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="120" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';","V11")=="1","Exact V11 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_ROLES_PERMISOS_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qrl"+run+secrets.token_hex(6)
a,b,c,d,r,s=identities(prefix)
companies=f"('{a}','{b}')"
users=f"('{a}','{b}','{d}')"
roles=f"('{a}','{b}','{r}','{s}','{c}','{c} Editado')"
for table,column,names in (("Empresas","Nombre",companies),("Roles","Nombre",roles),("Usuarios","NombreUsuario",users)):
    require(sql(f"SELECT COUNT(*) FROM {table} WHERE {column} IN {names};","collision")=="0","Fixture collision")

def perms(codes):
    found=[]
    for code in codes:
        value=sql(f"SELECT Id FROM Permisos WHERE Codigo='{code}' AND Ambito=1 AND Activo=1 AND Eliminado=0;","permission")
        require(value.isdigit() and int(value)>0,"Missing grant "+code)
        found.append(int(value))
    require(len(set(found))==len(found),"Unique grants")
    return found

read_grants=perms(("DASHBOARD.VER",))
foreign_grants=perms(("ROLES.VER",))
admin_grants=perms(("ROLES.VER","ROLES.CREAR","ROLES.EDITAR","PERMISOS.VER","PERMISOS.ADMINISTRAR","USUARIOS.VER"))
require(len(set(read_grants+admin_grants))==len(read_grants+admin_grants),"Distinct grants")
passwords=["Qa7!"+secrets.token_urlsafe(30) for _ in range(3)]
def bcrypt(name,password):
    result=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(result.returncode==0,"BCrypt generation failed")
    h=result.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(name,password) for name,password in zip((a,b,d),passwords[:3])]
journal.write_text(prefix)
result={"sha":head,"environment":"QA","identity":list(pair),"scope":"ROLES_GRANTS_SYNTHETIC_ONLY","existingTenantsTargeted":0,"live":False}
try:
    statements=["START TRANSACTION;"]
    for suffix,name in (("a",a),("b",b)):
        statements += [f"INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES ('{name}',1,UTC_TIMESTAMP(),UTC_TIMESTAMP());",
                       f"SET @e{suffix}=LAST_INSERT_ID();"]
    for suffix,name,tenant,admin in (("a",a,"a",1),("b",b,"b",0),("r",r,"a",0),("s",s,"a",0)):
        statements += [
          f"INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES ('{name}','{name.upper()}','Fixture temporal CI QA',0,{admin},1,@e{tenant},1,0,UTC_TIMESTAMP());",
          f"SET @r{suffix}=LAST_INSERT_ID();"]
    for suffix,name,h,tenant,role in (("a",a,hashes[0],"a","a"),("b",b,hashes[1],"b","b"),("d",d,hashes[2],"a","r")):
        statements += [
          f"INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion) VALUES ('{name}','{name}','{h}',@r{role},1,0,0,UTC_TIMESTAMP());",
          f"SET @u{suffix}=LAST_INSERT_ID();",
          f"INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@u{suffix},@e{tenant},@r{role},1,UTC_TIMESTAMP(),UTC_TIMESTAMP());"]
    for suffix,grants in (("a",read_grants+admin_grants),("b",read_grants+foreign_grants),("r",read_grants),("s",read_grants)):
        statements += [f"INSERT INTO RolPermisos (RolId,PermisoId) VALUES (@r{suffix},{perm});" for perm in grants]
    statements += ["COMMIT;","SELECT @ea,@eb,@ra,@rb,@rr,@rs,@ua,@ub,@ud;"]
    ids=sql("\n".join(statements),"create isolated test identities").split("\t")
    require(len(ids)==9 and all(x.isdigit() and int(x)>0 for x in ids),"Fixture readback missing")
    ea,eb,ra,rb,rr,rs,ua,ub,ud=map(int,ids)
    require(ea!=eb and len({ra,rb,rr,rs})==4 and len({ua,ub,ud})==3,"Fixture identity collision")
    def untouched():
        return sql(f"""SELECT u.Id,u.NombreUsuario,u.NombreCompleto,u.PasswordHash,u.Activo,u.Bloqueado,u.Eliminado,u.RolId,ue.EmpresaId,ue.RolId,ue.Activa
FROM Usuarios u JOIN UsuarioEmpresas ue ON ue.UsuarioId=u.Id WHERE u.Id IN ({ua},{ub},{ud}) ORDER BY u.Id,ue.EmpresaId;""","actor and foreign snapshot")
    before=untouched()
    require(len(before.splitlines())==3,"Exact fixture membership count")
    require(sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={ea};","own rows")=="2" and sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eb};","foreign rows")=="1","Isolated companies")
    require(sql(f"SELECT COUNT(*) FROM UsuarioRolesPlataforma WHERE UsuarioId IN ({ua},{ub},{ud});","platform exclusion")=="0","Unexpected platform authority")
    before_grants=sql(f"SELECT RolId,PermisoId FROM RolPermisos WHERE RolId IN ({ra},{rb},{rr},{rs}) ORDER BY RolId,PermisoId;","initial grants")
    print("QA_ROLES_PERMISOS_FIXTURES=PASS",flush=True)
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},
          "d":{"user":d,"password":passwords[2],"tenant":ea,"id":ud,"role":rr},
          "c":{"name":c,"edited":c+" Editado"},
          "r":{"name":r,"id":rr},"s":{"name":s,"id":rs}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-roles-permisos-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1200)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_ROLES_PERMISOS_[A-Z_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):
                print(line,flush=True)
        required={"QA_ROLES_PERMISOS_CREATE=PASS","QA_ROLES_PERMISOS_EDIT=PASS","QA_ROLES_PERMISOS_MATRIX=PASS",
                  "QA_ROLES_PERMISOS_EFFECTIVE=PASS","QA_ROLES_PERMISOS_ISOLATION=PASS",
                  "QA_ROLES_PERMISOS_RESPONSIVE=PASS","QA_ROLES_PERMISOS_BROWSER=PASS"}
        require(child.returncode==0 and required.issubset(set(child.stdout.splitlines())),"Required roles browser evidence incomplete")
    except subprocess.TimeoutExpired:
        raise RuntimeError("Roles browser timeout") from None
    require(before==untouched(),"Actor or foreign identity changed")
    require(before_grants==sql(f"SELECT RolId,PermisoId FROM RolPermisos WHERE RolId IN ({ra},{rb},{rr},{rs}) ORDER BY RolId,PermisoId;","final grants"),"Grants not restored")
    target=sql(f"""SELECT Id FROM Roles WHERE EmpresaId={ea} AND Nombre='{c} Editado' AND NombreNormalizado='{(c+" Editado").lower()}'
AND Descripcion='QA rol editado' AND Activo=1 AND Eliminado=0 AND Ambito=1 AND EsAdministrador=0 AND EsSistema=0
AND CreadoPorUsuarioId={ua} AND ActualizadoPorUsuarioId={ua};""","created and edited role")
    require(target.isdigit() and int(target)>0 and int(target) not in (ra,rb,rr,rs),"Created role identity")
    target=int(target)
    require(sql(f"SELECT COUNT(*) FROM Roles WHERE EmpresaId={ea};","own roles")=="4" and
            sql(f"SELECT COUNT(*) FROM Roles WHERE EmpresaId={eb};","foreign roles")=="1","Unexpected roles")
    require(sql(f"SELECT (SELECT COUNT(*) FROM RolPermisos WHERE RolId={target})+(SELECT COUNT(*) FROM UsuarioEmpresas WHERE RolId={target});","unused target")=="0","Unexpected target dependencies")
    audit=sql(f"""SELECT Modulo,Accion,ReferenciaId,COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={ea} AND UsuarioId={ua}
AND AmbitoAutoridad=1 AND OrigenAutorizacion=1 AND ((ReferenciaId={target} AND Modulo='Roles') OR (ReferenciaId={rr} AND Modulo='Permisos'))
GROUP BY Modulo,Accion,ReferenciaId;""","authorized role audit")
    require(set(audit.splitlines())=={f"Roles\tCrear\t{target}\t1",f"Roles\tEditar\t{target}\t1",f"Permisos\tAdministrar\t{rr}\t2"},"Exact role audit counts")
    print("QA_ROLES_PERMISOS_DATABASE=PASS",flush=True)
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
    result.update(live=True,physical=True,unchangedActors=True,grantsRestored=True,positiveWrites=4,audit=True,widths=16)
finally:
    revoke()
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-roles-permisos-live-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require(result["live"],"Roles proof incomplete")
print("QA_ROLES_PERMISOS_REQUIRED=PASS",flush=True)
