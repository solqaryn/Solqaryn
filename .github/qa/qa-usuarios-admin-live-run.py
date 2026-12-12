"""One-shot QA administrative proof on isolated, revocable synthetic identities."""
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
require(os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_WORKFLOW")=="QA - Usuarios operaciones administrativas LIVE","Exact QA caller")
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
journal = pathlib.Path(os.environ["RUNNER_TEMP"]) / ("qa-usuarios-admin-live-" + run + ".started")
def identities(prefix):
    require(re.fullmatch("qui" + run + r"[a-f0-9]{12}", prefix) is not None, "Invalid fixture journal")
    return tuple(prefix+x for x in "ABCDRS")

def revoke():
    if not journal.exists(): return
    a,b,c,d,r,s=identities(journal.read_text())
    companies=f"('{a}','{b}')"
    users=f"('{a}','{b}','{c}','{d}')"
    roles=f"('{a}','{b}','{r}','{s}')"
    owned=f"((e.Nombre='{a}' AND u.NombreUsuario IN ('{a}','{c}','{d}')) OR (e.Nombre='{b}' AND u.NombreUsuario='{b}'))"
    role_owned=f"((e.Nombre='{a}' AND r.Nombre IN ('{a}','{r}','{s}')) OR (e.Nombre='{b}' AND r.Nombre='{b}'))"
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

BASE="2872db6d8dbbebd98ab5234c75f21ea5291f490e"
FILES=[".github/qa/qa-usuarios-admin-live-run.py",".github/qa/qa-usuarios-admin-live.mjs",".github/workflows/qa-usuarios-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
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
            print("QA_USUARIOS_ADMIN_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59: time.sleep(10)
    raise RuntimeError("Stable QA identity missing")
head=scope()
require(not sys.argv[1:] and not journal.exists(),"Fixture journal already exists")
for rid,path,n in ((49034553961,".github/workflows/qa-usuarios-lote25.yml",1),
                   (49034554224,".github/workflows/qa-ui01-cierre-unico.yml",64)):
    result=api(f"actions/runs/{rid}")
    require(result["head_sha"]==BASE and result["head_branch"]=="qa" and
            result["path"].split("@",1)[0]==path and result["event"]=="push" and
            result["status"]=="completed" and result["conclusion"]=="success" and
            result["run_attempt"]==1,"Exact approved CI "+str(rid))
    jobs=api(f"actions/runs/{rid}/jobs?per_page=100")
    require(jobs["total_count"]==len(jobs["jobs"])==n and
            all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),
            "Complete causal jobs "+str(rid))
    passed={j["name"] for j in jobs["jobs"] if j["conclusion"]=="success"}
    expected={"frontend"} if n==1 else {"plan","smoke / QA disponibilidad, aislamiento y smoke","ci / Higiene y scope",
        "ci / Backend Release y pruebas","ci / Frontend producción y routing","verify-required-closure",
        "sweep / Rutas y tema - 320,360,375,390","sweep / Rutas y tema - 412,414,430,480",
        "sweep / Rutas y tema - 768,1024,1280,1440","sweep / Rutas y tema - 1920,2048,2400,2560"}
    require(passed==expected and sum(j["conclusion"]=="success" for j in jobs["jobs"])==len(expected),
            "Exact successful causal jobs "+str(rid))
prior=api("actions/runs/49027835088")
require(prior["head_sha"]=="13ae5104be8e300c39e19aab9f9ea79cce924df4" and prior["head_branch"]=="qa" and
        prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,
        "Previously certified read-only evidence")
print("QA_USUARIOS_ADMIN_CI=PASS",flush=True)
require(sql("SELECT COUNT(*) FROM __EFMigrationsHistory;","history")=="120" and sql("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261210190000_QaAccountingOwnershipV11';","V11")=="1","Exact V11 schema")
require(sql("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';","tables")=="142","Exact QA table count")
pair=stable(head)
print("QA_USUARIOS_ADMIN_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
prefix="qui"+run+secrets.token_hex(6)
a,b,c,d,r,s=identities(prefix)
companies=f"('{a}','{b}')"
users=f"('{a}','{b}','{c}','{d}')"
roles=f"('{a}','{b}','{r}','{s}')"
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

read_grants=perms(("DASHBOARD.VER","USUARIOS.VER"))
edit_grants=perms(("USUARIOS.EDITAR",))
admin_grants=perms(("USUARIOS.CREAR","USUARIOS.ACTIVAR","USUARIOS.DESACTIVAR","USUARIOS.ELIMINARLOGICO",
                    "USUARIOS.ASIGNARROL","USUARIOS.RESTABLECERCONTRASENA","ROLES.VER","CONFIGURACION.VER"))
require(len(set(read_grants+edit_grants+admin_grants))==len(read_grants+edit_grants+admin_grants),"Distinct grants")
passwords=["Qa7!"+secrets.token_urlsafe(30) for _ in range(5)]
def bcrypt(name,password):
    result=subprocess.run(["htpasswd","-niBC","12",name],input=password+"\n",text=True,capture_output=True,timeout=20)
    require(result.returncode==0,"BCrypt generation failed")
    h=result.stdout.strip().split(":",1)[1]
    require(re.fullmatch(r"\$2[aby]\$12\$[./A-Za-z0-9]{53}",h) is not None,"Invalid BCrypt")
    return h
hashes=[bcrypt(name,password) for name,password in zip((a,b,d),passwords[:3])]
journal.write_text(prefix)
result={"sha":head,"environment":"QA","identity":list(pair),"scope":"ADMINISTRATIVE_SYNTHETIC_ONLY","existingTenantsTargeted":0,"live":False}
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
    for suffix,grants in (("a",read_grants+edit_grants+admin_grants),("b",read_grants),("r",read_grants+edit_grants),("s",read_grants)):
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
    print("QA_USUARIOS_ADMIN_FIXTURES=PASS",flush=True)
    spec={"a":{"user":a,"password":passwords[0],"tenant":ea,"id":ua,"role":ra},
          "b":{"user":b,"password":passwords[1],"tenant":eb,"id":ub,"role":rb},
          "d":{"user":d,"password":passwords[2],"tenant":ea,"id":ud,"role":rr},
          "c":{"user":c,"password":passwords[3],"newPassword":passwords[4],"complete":c+" Editado"},
          "r":{"name":r,"id":rr},"s":{"name":s,"id":rs}}
    child_env={k:v for k,v in os.environ.items() if k not in ("DB_PASSWORD","MYSQL_PWD","GH_TOKEN")}
    child_env["TZ"]="UTC"
    require(scope()==head and approved(head)==pair,"Changed deployment before operation")
    try:
        child=subprocess.run(["node",".github/qa/qa-usuarios-admin-live.mjs"],input=json.dumps(spec),text=True,capture_output=True,env=child_env,timeout=1200)
        for line in child.stdout.splitlines()+child.stderr.splitlines():
            if re.fullmatch(r"QA_USUARIOS_ADMIN_[A-Z_]+=(?:PASS|FAIL)(?: stage=[A-Za-z0-9_ /.-]+)?",line):
                print(line,flush=True)
        markers=set(child.stdout.splitlines())
        required={"QA_USUARIOS_ADMIN_CREATE=PASS","QA_USUARIOS_ADMIN_EDIT=PASS","QA_USUARIOS_ADMIN_PASSWORD=PASS",
                  "QA_USUARIOS_ADMIN_STATES=PASS","QA_USUARIOS_ADMIN_MEMBERSHIPS=PASS","QA_USUARIOS_ADMIN_DELETE=PASS",
                  "QA_USUARIOS_ADMIN_ISOLATION=PASS","QA_USUARIOS_ADMIN_RESPONSIVE=PASS","QA_USUARIOS_ADMIN_BROWSER=PASS"}
        require(child.returncode==0 and required.issubset(markers),"Required administrative browser evidence incomplete")
    except subprocess.TimeoutExpired:
        raise RuntimeError("Administrative browser timeout") from None
    require(before==untouched(),"Actor or foreign identity changed")
    target=sql(f"""SELECT u.Id FROM Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id
WHERE u.NombreUsuario='{c}' AND u.NombreCompleto='{c} Editado' AND u.Activo=0 AND u.Bloqueado=0 AND u.Eliminado=1
AND u.RolId={rs} AND u.CreadoPorUsuarioId={ua} AND u.EliminadoPorUsuarioId={ua} AND u.FechaEliminacion IS NOT NULL
AND m.EmpresaId={ea} AND m.RolId={rs} AND m.Activa=0 AND m.ActualizadoPorUsuarioId={ua};""","target final state")
    require(target.isdigit() and int(target)>0 and int(target) not in (ua,ub,ud),"Final physical identity mismatch")
    target=int(target)
    require(sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE UsuarioId={target};","exclusive target")=="1" and
            sql(f"SELECT COUNT(*) FROM UsuarioRolesPlataforma WHERE UsuarioId={target};","target platform exclusion")=="0","Target scope changed")
    require(sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={ea};","own final rows")=="3" and
            sql(f"SELECT COUNT(*) FROM UsuarioEmpresas WHERE EmpresaId={eb};","foreign final rows")=="1","Unexpected membership count")
    audit=sql(f"""SELECT Accion,COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={ea} AND UsuarioId={ua} AND ReferenciaId={target}
AND Modulo='Usuarios' AND AmbitoAutoridad=1 AND OrigenAutorizacion=1 AND Entidad IN ('Usuario','UsuarioEmpresa')
GROUP BY Accion ORDER BY Accion;""","authorized audit")
    require(dict(line.split("\t") for line in audit.splitlines())==
            {"Crear":"1","Editar":"1","Activar":"3","Desactivar":"4","AsignarRol":"2","EliminarLogico":"1"},"Exact administrative audit counts")
    require(sql(f"""SELECT COUNT(*) FROM RegistrosAuditoria WHERE EmpresaId={ea} AND UsuarioId={ua} AND ReferenciaId={target}
AND Modulo='Usuarios' AND Accion='Editar' AND Entidad='Usuario' AND JSON_UNQUOTE(JSON_EXTRACT(ValoresNuevos,'$.PasswordRestablecida'))='true';""","password audit")=="1","Password audit missing")
    print("QA_USUARIOS_ADMIN_DATABASE=PASS",flush=True)
    require(scope()==head and approved(head)==pair,"Changed deployment during operation")
    result.update(live=True,physical=True,unchangedActors=True,positiveWrites=12,audit=True,widths=16)
finally:
    revoke()
    result["revocation"]="PASS"
    Path(os.environ["RUNNER_TEMP"],"qa-usuarios-admin-live-result.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf8")
require(result["live"],"Administrative proof incomplete")
print("QA_USUARIOS_ADMIN_REQUIRED=PASS",flush=True)
