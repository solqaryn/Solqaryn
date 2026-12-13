"""Read-only recovery of the exact already-executed QA fixture. No new fixtures or API writes."""
import hashlib
import json
import os
import pathlib
import re
import subprocess

REPO="solqaryn/Solqaryn"
BASE="7474c99d254b09a4b6832860edb77dffa3cd7029"
RUN=49136648385
JOB=151151833611
ARTIFACT=16686245122
def require(ok, label):
    if not ok:
        raise RuntimeError(label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def api(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPO}/"+path],text=True,timeout=45))
require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 29 conciliacion fisica sin escrituras","Exact QA caller")
head=os.environ["GITHUB_SHA"]
require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"QA HEAD and parent")
subprocess.check_call(["git","diff","--check",BASE,head])
# Only the M12 platform authorization and visual heading changed in the app.
allowed={
"backend/src/API/Controllers/AutomatizacionesController.cs",
"backend/src/Infrastructure/Services/AutomatizacionService.cs",
"backend/tests/Solqaryn.Tests/QaFn05ConfiguracionPlataformaTests.cs",
"frontend/src/app/features/configuracion/automatizacion-configuracion-card.component.spec.ts",
"frontend/src/app/features/configuracion/automatizacion-configuracion-card.component.ts",
"frontend/src/app/features/configuracion/configuracion.component.html",
"frontend/src/app/features/cargas-masivas/cargas-masivas.component.scss"}
require(set(git("diff","--name-only",BASE,head,"--","backend","frontend").splitlines())==allowed,"Exact app delta")
prior=api(f"actions/runs/{RUN}")
require(prior["head_sha"]==BASE and prior["head_branch"]=="qa" and prior["event"]=="push" and prior["run_attempt"]==1 and prior["status"]=="completed" and prior["conclusion"]=="failure","Exact prior run")
job=api(f"actions/jobs/{JOB}")
require(job["run_id"]==RUN and job["conclusion"]=="failure","Exact prior job")
steps={s["name"]:s["conclusion"] for s in job["steps"]}
require(steps.get("Importacion, aislamiento, confirmacion y ruta poblada LIVE")=="failure" and steps.get("Revocacion independiente de empresas y usuarios de prueba")=="success" and steps.get("Evidencia de ejecucion y recuperacion sin credenciales")=="success","Exact failure and cleanup")
artifact=api(f"actions/artifacts/{ARTIFACT}")
require(artifact["id"]==ARTIFACT and artifact["workflow_run"]["id"]==RUN and artifact["name"]=="qa-lote29-v12-live-live" and artifact["digest"]=="sha256:6f3cf2c841040e4d59b0423c9b321588d7b7cf0c009e16a01ca729d6b46e59dc" and not artifact["expired"],"Exact artifact")
folder=pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-lote29-prior"
folder.mkdir(exist_ok=False)
subprocess.check_call(["gh","run","download",str(RUN),"--repo",REPO,"--name",artifact["name"],"--dir",str(folder)])
def pinned(name,digest):
    data=(folder/name).read_bytes()
    require(hashlib.sha256(data).hexdigest()==digest,"Artifact member mismatch")
    return data
result=json.loads(pinned("qa-lote29-v12-live-result.json","1cb3c7cf373879f712f238c812eb4cfd8c30f8b70a7666245a227badcb8e1bed"))
prefix=pinned("qa-lote29-v12-live-49136648385.started","ee6dd1694953e22510668754dd9dc13f3c3ea12f8b24a6256d69a6ad9c756139").decode()
require(re.fullmatch(r"qui49136648385[a-f0-9]{12}",prefix) is not None,"Exact fixture prefix")
require(result=={"sha":BASE,"environment":"QA","identity":["60bfe1f68fbfb2014236e78f3ec8dc9aa6f43025",BASE],"live":True,"database":{"confirmed_a":False,"validated_b":False,"invalid_a":False,"error_parent":True,"total_a":True,"total_b":True,"provider_a":True,"provider_b":True,"provider_global_unique":True,"fixture_names":True},"existingTenantsTargeted":0,"revocation":"PASS"},"Exact prior result")
for width,digest in ((1280,"b2416742353cc5ce58e2d99a02d774bd96439936bd39e5cf9f526805894cba30"),(320,"dc152ad31d740c8e7e7c05c6217e078d4ae4d8eb3e23f23a66ea99d6edbcd708"),(768,"7328d270db186336bd716be7a3be72383d515d90547212f88e9b6c88fe3c3d12")):
    pinned(f"qa-lote29-v12-{width}.png",digest)
require(os.environ.get("DB_NAME")=="solqaryn_qa" and os.environ.get("DB_USER")=="solqaryn_qa_user" and os.environ.get("DB_HOST")=="solqaryn-mysql-solqaryn.h.aivencloud.com" and os.environ.get("DB_PORT")=="14402" and bool(os.environ.get("DB_PASSWORD")),"Exact QA DB identity")
env=dict(os.environ,MYSQL_PWD=os.environ["DB_PASSWORD"])
args=["mysql","--protocol=TCP","--ssl-mode=REQUIRED","-h",os.environ["DB_HOST"],"-P",os.environ["DB_PORT"],"-u",os.environ["DB_USER"],os.environ["DB_NAME"],"--batch","--skip-column-names","--raw"]
a,b=prefix+"A",prefix+"B"
names=f"('{a}','{b}')"
provider="QA"+prefix
valid=prefix+"-valid.csv"
invalid=prefix+"-invalid.csv"
header="Nombre,Telefono,Documento,Correo,Direccion,Activo\n"
vcsv=header+provider+",,,,,Si"
bcsv=header+provider+",,,correo-invalido,,Si"
vh=hashlib.sha256(vcsv.encode()).hexdigest()
bh=hashlib.sha256(bcsv.encode()).hexdigest()
# Query all assertions in one explicitly READ ONLY consistent snapshot.
checks={
"schema": "SELECT (SELECT COUNT(*) FROM __EFMigrationsHistory)=121 AND (SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId='20261213140000_QaCargaMasivaOwnershipV12')=1 AND (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE')=142",
"enum_storage":"SELECT COUNT(*)=2 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CargasMasivas' AND COLUMN_NAME IN ('Tipo','Estado') AND DATA_TYPE='varchar'",
"fixture_names":f"SELECT COUNT(*)=2 FROM Empresas WHERE Nombre IN {names}",
"fixture_users":f"SELECT COUNT(*)=2 FROM Usuarios u JOIN Roles r ON r.Id=u.RolId JOIN Empresas e ON e.Id=r.EmpresaId JOIN UsuarioEmpresas ue ON ue.UsuarioId=u.Id AND ue.EmpresaId=e.Id AND ue.RolId=r.Id WHERE u.NombreUsuario IN {names} AND r.Nombre=u.NombreUsuario AND e.Nombre=u.NombreUsuario",
"confirmed_a":f"SELECT COUNT(*)=1 FROM CargasMasivas c JOIN Empresas e ON e.Id=c.EmpresaId JOIN Usuarios u ON u.Id=c.CreadoPorUsuarioId WHERE e.Nombre='{a}' AND u.NombreUsuario='{a}' AND c.NombreArchivo='{valid}' AND c.HashArchivo='{vh}' AND c.TamanoBytes={len(vcsv.encode())} AND c.Tipo='Proveedores' AND c.Estado='Confirmada' AND c.ConfirmadoPorUsuarioId=u.Id AND c.FechaConfirmacion IS NOT NULL AND c.FilasProcesadas=1 AND c.RegistrosCreados=1 AND c.RegistrosActualizados=0",
"validated_b":f"SELECT COUNT(*)=1 FROM CargasMasivas c JOIN Empresas e ON e.Id=c.EmpresaId JOIN Usuarios u ON u.Id=c.CreadoPorUsuarioId WHERE e.Nombre='{b}' AND u.NombreUsuario='{b}' AND c.NombreArchivo='{valid}' AND c.HashArchivo='{vh}' AND c.TamanoBytes={len(vcsv.encode())} AND c.Tipo='Proveedores' AND c.Estado='Validada' AND c.FechaConfirmacion IS NULL",
"invalid_a":f"SELECT COUNT(*)=1 FROM CargasMasivas c JOIN Empresas e ON e.Id=c.EmpresaId JOIN Usuarios u ON u.Id=c.CreadoPorUsuarioId WHERE e.Nombre='{a}' AND u.NombreUsuario='{a}' AND c.NombreArchivo='{invalid}' AND c.HashArchivo='{bh}' AND c.TamanoBytes={len(bcsv.encode())} AND c.Tipo='Proveedores' AND c.Estado='ConErrores' AND c.FilasConError=1 AND c.FechaConfirmacion IS NULL",
"error_parent":f"SELECT COUNT(*)=1 FROM CargaMasivaErrores x JOIN CargasMasivas c ON c.Id=x.CargaMasivaId JOIN Empresas e ON e.Id=c.EmpresaId WHERE e.Nombre='{a}' AND c.NombreArchivo='{invalid}' AND x.EsAdvertencia=0",
"total_a":f"SELECT COUNT(*)=2 FROM CargasMasivas c JOIN Empresas e ON e.Id=c.EmpresaId WHERE e.Nombre='{a}'",
"total_b":f"SELECT COUNT(*)=1 FROM CargasMasivas c JOIN Empresas e ON e.Id=c.EmpresaId WHERE e.Nombre='{b}'",
"provider_a":f"SELECT COUNT(*)=1 FROM Proveedores p JOIN Empresas e ON e.Id=p.EmpresaId WHERE e.Nombre='{a}' AND p.Nombre='{provider}' AND p.Activo=1",
"provider_b":f"SELECT COUNT(*)=0 FROM Proveedores p JOIN Empresas e ON e.Id=p.EmpresaId WHERE e.Nombre='{b}'",
"provider_global_unique":f"SELECT COUNT(*)=1 FROM Proveedores WHERE Nombre='{provider}'",
"revocation":f"SELECT (SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario IN {names} AND Activo=1)+(SELECT COUNT(*) FROM Empresas WHERE Nombre IN {names} AND Activa=1)+(SELECT COUNT(*) FROM Roles WHERE Nombre IN {names} AND Activo=1)+(SELECT COUNT(*) FROM RolPermisos rp JOIN Roles r ON rp.RolId=r.Id WHERE r.Nombre IN {names})+(SELECT COUNT(*) FROM UsuarioEmpresas ue JOIN Usuarios u ON u.Id=ue.UsuarioId WHERE u.NombreUsuario IN {names} AND ue.Activa=1)=0"}
statement="START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;\nSELECT DATABASE(),SUBSTRING_INDEX(CURRENT_USER(),'@',1);\n"+";\n".join(checks.values())+";\nROLLBACK;\n"
q=subprocess.run(args,input=statement,text=True,capture_output=True,env=env,timeout=90)
require(q.returncode==0,"Read-only SQL failed")
rows=q.stdout.strip().splitlines()
require(rows[0].split("\t")==["solqaryn_qa","solqaryn_qa_user"] and len(rows)==1+len(checks),"SQL identity and result shape")
out={name:val=="1" for name,val in zip(checks,rows[1:])}
for name,ok in out.items():
    print("QA_LOTE29_READBACK_"+name.upper()+"="+("PASS" if ok else "FAIL"),flush=True)
require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
report={"sha":head,"prior_run":RUN,"prior_job":JOB,"prior_artifact":ARTIFACT,"mode":"READ ONLY","checks":out,"writes":0,"fixtures_created":0}
(pathlib.Path(os.environ["RUNNER_TEMP"])/"qa-lote29-reconciliation.json").write_text(json.dumps(report,indent=2)+"\n")
require(all(out.values()),"Exact physical recovery failed")
print("QA_LOTE29_RECONCILIATION=PASS writes=0 fixtures_created=0",flush=True)
