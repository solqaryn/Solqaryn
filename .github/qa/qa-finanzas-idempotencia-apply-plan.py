"""QA-only immutable candidate checkout; no runtime promotion."""
import base64, hashlib, json, os, subprocess
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="ef4f3a25175728175e33d45e9ec2bbd4e4665fa5"
PARENT="d8448573057ef3ab335931c50f7030941c5356ed"
CANDIDATE="1daee4fbd288b94574034bc8458af392e21ca28b"
TREE="d1d0fc5fca6164d3fa5368db4b7774540f033814"
PATHS=[".github/qa/qa-finanzas-lote22/qa-finanzas-integral.qa.ts","ARCHITECTURE.md","CHANGELOG_AI.md","PROJECT_INDEX.md","backend/src/API/Controllers/FinanzasController.cs","backend/src/Application/DTOs/FinanzasDto.cs","backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs","backend/src/Application/Interfaces/IRevisionFinancieraRepository.cs","backend/src/Application/Services/FinanzasIdempotencia.cs","backend/src/Application/Services/FinanzasService.cs","backend/src/Domain/Entities/MovimientoFinanciero.cs","backend/src/Domain/Entities/RevisionFinanciera.cs","backend/src/Infrastructure.Migrations/Migrations/20261211010000_QaFinanzasIdempotencia.cs","backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs","backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs","backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs","backend/src/Infrastructure/Persistence/Configurations/RevisionFinancieraConfiguration.cs","backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs","backend/src/Infrastructure/Repositories/RevisionFinancieraRepository.cs","backend/tests/Solqaryn.Tests/FinanzasServiceTests.cs","backend/tests/Solqaryn.Tests/QaLote22FinanzasMySqlTests.cs","frontend/src/app/features/finanzas/finanzas-idempotencia.ts","frontend/src/app/features/finanzas/finanzas.component.spec.ts","frontend/src/app/features/finanzas/finanzas.component.ts","frontend/src/app/services/finanzas.service.ts"]
CONTROL=[".github/qa/qa-finanzas-idempotencia-apply-plan.py",".github/qa/qa-finanzas-idempotencia-source.py",".github/workflows/qa-finanzas-lote22-idempotencia-apply-once.yml","CHANGELOG_AI.md"]
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def run(*args,cwd=None):
    return subprocess.check_output(args,cwd=cwd,text=True).strip()
def api(path): return json.loads(run("gh","api","repos/"+REPO+path))
for key,value in {"CI":"true","GITHUB_REPOSITORY":REPO,"GITHUB_REF":"refs/heads/qa","GITHUB_EVENT_NAME":"push","GITHUB_RUN_ATTEMPT":"1","GITHUB_WORKFLOW":"QA - Lote 22 aplicacion coordinada unica"}.items():
    require(os.environ.get(key)==value,key+" mismatch")
require(run("git","rev-parse","HEAD")==os.environ["GITHUB_SHA"] and run("git","rev-parse","HEAD^")==PARENT,"HEAD mismatch")
require(sorted(run("git","diff","--name-only","HEAD^","HEAD").splitlines())==CONTROL,"Control paths mismatch")
require(api("/branches/qa")["commit"]["sha"]==os.environ["GITHUB_SHA"],"QA branch moved")
prior=api("/actions/runs/48714209474")
require(prior["head_sha"]==BASE and prior["head_branch"]=="qa" and prior["conclusion"]=="success" and prior["run_attempt"]==1,"Prior closure mismatch")
preflight=api("/actions/runs/48776644592")
require(preflight["head_sha"]==PARENT and preflight["head_branch"]=="qa" and preflight["status"]=="completed" and preflight["conclusion"]=="success" and preflight["run_attempt"]==1,"Exact preflight not approved")
jobs=api("/actions/runs/48776644592/jobs")["jobs"]
require(len(jobs)==3 and all(j["conclusion"]=="success" and j["status"]=="completed" for j in jobs),"Incomplete preflight jobs")
require({149954117715,149954118210}.issubset({j["id"] for j in jobs}),"Wrong preflight jobs")
art=api("/actions/runs/48776644592/artifacts")["artifacts"]
require(len(art)==1 and art[0]["id"]==16518812489 and art[0]["digest"]=="sha256:378b1047b8dfea1c33a87b77c31d5fb896cbd8ab8a748eb1300bf2c354d25b55" and art[0]["name"]=="qa-lote22-idempotencia-respaldo-verificado" and not art[0]["expired"] and art[0]["size_in_bytes"]>0,"Verified rehearsal artifact missing")
archive=Path(os.environ["RUNNER_TEMP"])/"qa-finanzas-preflight-verified.zip"
with archive.open("wb") as out:
    subprocess.run(["gh","api","repos/"+REPO+"/actions/artifacts/"+str(art[0]["id"])+"/zip"],stdout=out,check=True)
archive.chmod(0o600)
with archive.open("rb") as stream:
    require("sha256:"+hashlib.file_digest(stream,"sha256").hexdigest()==art[0]["digest"],"Preflight ZIP digest mismatch")
import zipfile
with zipfile.ZipFile(archive) as z:
    sql="qa-finanzas-idempotencia-exact.sql"
    digest="qa-finanzas-idempotencia-exact.sha256"
    require(z.namelist().count(sql)==1 and z.namelist().count(digest)==1,"Preflight SQL evidence missing")
    expected=z.read(digest).decode("ascii").split()[0]
    require(len(expected)==64 and hashlib.sha256(z.read(sql)).hexdigest()==expected,"Preflight SQL hash mismatch")
    desthash=Path(os.environ["RUNNER_TEMP"])/"qa-finanzas-approved-sql.sha256"
    desthash.write_text(expected+"\n")
    desthash.chmod(0o600)
archive.unlink()
print("QA_LOTE22_PREFLIGHT_CAUSAL=PASS run=48776644592",flush=True)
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
