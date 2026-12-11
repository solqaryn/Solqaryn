"""QA-only immutable candidate checkout; no runtime promotion."""
import base64, hashlib, json, os, subprocess
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="ef4f3a25175728175e33d45e9ec2bbd4e4665fa5"
PARENT="071e938b3a54603b09bad2c541b28795a90000b7"
INITIAL_PREFLIGHT="cc733b91555996d9892ec1a945349073c2db3359"
CANDIDATE="1daee4fbd288b94574034bc8458af392e21ca28b"
TREE="d1d0fc5fca6164d3fa5368db4b7774540f033814"
PATHS=[".github/qa/qa-finanzas-lote22/qa-finanzas-integral.qa.ts","ARCHITECTURE.md","CHANGELOG_AI.md","PROJECT_INDEX.md","backend/src/API/Controllers/FinanzasController.cs","backend/src/Application/DTOs/FinanzasDto.cs","backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs","backend/src/Application/Interfaces/IRevisionFinancieraRepository.cs","backend/src/Application/Services/FinanzasIdempotencia.cs","backend/src/Application/Services/FinanzasService.cs","backend/src/Domain/Entities/MovimientoFinanciero.cs","backend/src/Domain/Entities/RevisionFinanciera.cs","backend/src/Infrastructure.Migrations/Migrations/20261211010000_QaFinanzasIdempotencia.cs","backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs","backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs","backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs","backend/src/Infrastructure/Persistence/Configurations/RevisionFinancieraConfiguration.cs","backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs","backend/src/Infrastructure/Repositories/RevisionFinancieraRepository.cs","backend/tests/Solqaryn.Tests/FinanzasServiceTests.cs","backend/tests/Solqaryn.Tests/QaLote22FinanzasMySqlTests.cs","frontend/src/app/features/finanzas/finanzas-idempotencia.ts","frontend/src/app/features/finanzas/finanzas.component.spec.ts","frontend/src/app/features/finanzas/finanzas.component.ts","frontend/src/app/services/finanzas.service.ts"]
CONTROL=[".github/qa/qa-finanzas-idempotencia-candidate.py",".github/qa/qa-finanzas-idempotencia-rehearsal.py",".github/workflows/qa-finanzas-lote22-idempotencia-preflight.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def run(*args,cwd=None):
    return subprocess.check_output(args,cwd=cwd,text=True).strip()
def api(path): return json.loads(run("gh","api","repos/"+REPO+path))
for key,value in {"CI":"true","GITHUB_REPOSITORY":REPO,"GITHUB_REF":"refs/heads/qa","GITHUB_EVENT_NAME":"push","GITHUB_RUN_ATTEMPT":"1","GITHUB_WORKFLOW":"QA - Lote 22 idempotencia persistente preflight"}.items():
    require(os.environ.get(key)==value,key+" mismatch")
require(run("git","rev-parse","HEAD")==os.environ["GITHUB_SHA"] and run("git","rev-parse","HEAD^")==PARENT,"HEAD mismatch")
require(sorted(run("git","diff","--name-only","HEAD^","HEAD").splitlines())==CONTROL,"Control paths mismatch")
prior=api("/actions/runs/48714209474")
require(prior["head_sha"]==BASE and prior["head_branch"]=="qa" and prior["conclusion"]=="success" and prior["run_attempt"]==1,"Prior closure mismatch")
preflight=api("/actions/runs/48714996852")
require(preflight["head_sha"]==INITIAL_PREFLIGHT and preflight["head_branch"]=="qa" and preflight["status"]=="completed" and preflight["conclusion"]=="failure" and preflight["run_attempt"]==1,"Prior preflight identity")
jobs=api("/actions/runs/48714996852/jobs")["jobs"]
require(len(jobs)==3,"Prior job count")
local=next(j for j in jobs if j["id"]==149747228201)
backup=next(j for j in jobs if j["id"]==149747228534)
require(local["status"]=="completed" and local["conclusion"]=="success","Prior local not approved")
require(backup["status"]=="completed" and backup["conclusion"]=="failure","Prior rehearsal identity")
steps={s["name"]:s["conclusion"] for s in backup["steps"]}
require(steps.get("Alcance y arbol exacto")=="success" and steps.get("Cliente MySQL")=="failure" and steps.get("Snapshot QA exclusivamente lectura y cifrado")=="skipped","Prior failure before source access")
art=api("/actions/runs/48714996852/artifacts")["artifacts"]
require(len(art)==1 and art[0]["id"]==16487896367 and not art[0]["expired"] and art[0]["digest"]=="sha256:2609906374eb261d1c8a4eb5213896738441e58dbec711bdd34ed6f1793b8a82","Prior local artifact mismatch")
print("QA_LOTE22_LOCAL_REUSE=PASS prior=48714996852 job=149747228201 candidate="+TREE,flush=True)
second=api("/actions/runs/48775734042")
require(second["head_sha"]==PARENT and second["head_branch"]=="qa" and second["status"]=="completed" and second["conclusion"]=="failure" and second["run_attempt"]==1,"Previous restore run identity")
second_jobs=api("/actions/runs/48775734042/jobs")["jobs"]
require(len(second_jobs)==3,"Previous restore jobs")
rest=next(j for j in second_jobs if j["id"]==149951007522)
rs={s["name"]:s["conclusion"] for s in rest["steps"]}
require(rs.get("Cliente Oracle 8.4.11 del servicio efimero")=="success" and rs.get("Probar manifiesto con mysqldump real y restauracion local")=="success" and rs.get("Snapshot QA exclusivamente lectura y cifrado")=="success" and rs.get("Restaurar respaldo y verificar manifiesto")=="success" and rs.get("Ensayo EF exacto y preservacion historica")=="failure","Previous restored snapshot scope")
print("QA_LOTE22_RESTORE_PREVIOUS=PASS prior=48775734042 tables=142; exact EF rehearsal pending",flush=True)
candidate=api("/commits/"+CANDIDATE)
require(candidate["sha"]==CANDIDATE and candidate["commit"]["tree"]["sha"]==TREE and [p["sha"] for p in candidate["parents"]]==[BASE],"Candidate mismatch")
require(sorted(f["filename"] for f in candidate["files"])==PATHS,"Candidate paths mismatch")
dest=Path(os.environ["GITHUB_WORKSPACE"])/"qa-candidate"
require(not dest.exists(),"Candidate directory already exists")
subprocess.run(["git","worktree","add","--detach",str(dest),BASE],check=True)
for f in candidate["files"]:
    require(f["status"] in ("modified","added"),"Unexpected operation")
    p=dest/f["filename"]
    require(p.resolve().is_relative_to(dest.resolve()) and not p.is_symlink(),"Unsafe path")
    blob=api("/git/blobs/"+f["sha"])
    require(blob["encoding"]=="base64","Unexpected encoding")
    data=base64.b64decode(blob["content"])
    require(hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()==f["sha"],"Blob hash mismatch")
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(data)
    p.chmod(0o644)
subprocess.run(["git","add","--",*PATHS],cwd=dest,check=True)
require(run("git","write-tree",cwd=dest)==TREE,"Candidate tree mismatch")
subprocess.run(["git","diff","--cached","--check"],cwd=dest,check=True)
subprocess.run(["node","scripts/verify-project-scope.mjs"],cwd=dest,check=True)
print("QA_LOTE22_CANDIDATE=PASS files=25 tree="+TREE,flush=True)
