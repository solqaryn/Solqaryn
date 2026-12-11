"""QA V11 accounting LIVE readback; exact approved runtime and no business mutation."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity
from qa_ui01_live_identity import BACKEND, REPOSITORY, git, require
from qa_v9_transport import request_open
import urllib.request

BASE = "72d60b61ab05d98c56fbbafb7df8ca151a3a1a0c"
CANDIDATE = "4e2df05b46c8d3faa832e14b9519ed28c38cbfc5"
RELEASE = "6d97ddfc650dd773b6da88d3661a0ed91913edd5"
RECOVERY = "beff6b68b0eee7025b165e2e713716bdbe2d6954"
RETRY_FILES = [
    ".github/qa/qa-lote20-live/verify.py",
    ".github/workflows/qa-contabilidad-estandar-live.yml",
    "CHANGELOG_AI.md"
]
RECOVERY_FILES = [
    ".github/qa/qa-commercial-schema-v4.py",
    ".github/workflows/qa-fn-05-residual-v4-ef-rehearsal.yml",
    ".github/qa/qa-lote20-live/verify.py",
    ".github/workflows/qa-contabilidad-estandar-live.yml",
    "CHANGELOG_AI.md"
]
TREES = {
    "backend": "30c61533499dca7e1cc139e73785e32d2caff45d",
    "frontend": "6649e6e987dea11d79a03b5d0fc2d985362e4e30",
    "scripts": "1af2ae5b258dd4696a578d72bc9a7d6e741c6e64",
    ".agents": "8e1869611361620cb4a0a5f99a6c41c1bfabf6a4",
    "AGENTS.md": "36664ed4a80125830cae3a69dd9385f8bb725e6c",
    "render.yaml": "79c5201cf1724383c85abbdca92b9fc1adc870d6",
    "Dockerfile": "979f7140c596693ad3e28da2dff2fe5bcd6461f7",
    ".dockerignore": "eccacd779ed91c32dd4f8992632e9f8e4f765662",
    "ARCHITECTURE.md": "e774ecf8362419b1330025e4321c001a903cfe51",
    ".github/qa/qa-lote20-v11/operations.qa.ts": "c7122d605695211be0b3383865740115dc750aa6"
}
FILES = [
    ".github/qa/qa-lote20-live/live.mjs",
    ".github/qa/qa-lote20-live/verify.py",
    ".github/qa/qa-lote20-v11/operations.qa.ts",
    ".github/workflows/qa-contabilidad-estandar-live.yml",
    "ARCHITECTURE.md",
    "CHANGELOG_AI.md",
    "backend/src/API/Program.cs",
    "backend/src/Infrastructure.Migrations/Migrations/20261210190000_QaAccountingOwnershipV11.cs",
    "backend/src/Infrastructure.Migrations/Migrations/OracleAppDbContextModelSnapshot.cs",
    "backend/src/Infrastructure/Persistence/CanonicalMySqlPhysicalContract.cs",
    "backend/src/Infrastructure/Persistence/QaAccountingOwnershipV11.cs",
    "backend/src/Infrastructure/Persistence/QaCommercialOwnershipModel.cs",
    "backend/tests/Solqaryn.Tests/Infrastructure/Persistence/Configurations/ConfiguracionContableConfigurationTests.cs",
    "backend/tests/Solqaryn.Tests/N49CAccountingPersistenceModelTests.cs",
    "backend/tests/Solqaryn.Tests/QaAccountingOwnershipV11Tests.cs",
    "backend/tools/Solqaryn.DatabaseBootstrap/Program.cs",
    "docs/evidencias/QA_LOTE20_V11_APLICACION_2026-12-11.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
]
WORKFLOW = "QA - Contabilidad V11 LIVE autenticada"
ROUTES = ["/plan-cuentas", "/periodos-contables", "/asientos-contables", "/centros-costo"]
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]

def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == WORKFLOW, "exact QA caller")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head
            and git("rev-parse", "HEAD^") == RECOVERY, "exact accounting retry head")
    require(git("rev-parse", RECOVERY+"^")==RELEASE and git("rev-parse", RELEASE+"^")==BASE, "Original release ancestry")
    require(set(git("diff", "--name-only", BASE, RELEASE).splitlines()) == set(FILES), "original approved release diff")
    require(set(git("diff", "--name-only", RELEASE, RECOVERY).splitlines()) == set(RECOVERY_FILES), "exact first recovery diff")
    require(set(git("diff", "--name-only", RECOVERY, head).splitlines()) == set(RETRY_FILES), "exact rollout retry diff")
    subprocess.check_call(["git","diff","--check",RELEASE,head])
    equivalent(RELEASE,head,("backend","frontend",*GUARDS))
    equivalent(RECOVERY,head,("backend","frontend",".github/qa/qa-commercial-schema-v4.py",".github/workflows/qa-fn-05-residual-v4-ef-rehearsal.yml",".github/workflows/qa-schema-recovery.yml",*GUARDS))
    for path, sha in TREES.items():
        require(git("rev-parse", f"{head}:{path}") == sha, "Approved candidate tree mismatch: "+path)
    require(api("branches/qa")["commit"]["sha"] == head, "current QA head")
    return head

def prior(run_id, sha, required_jobs):
    run = api(f"actions/runs/{run_id}")
    require(run["head_sha"] == sha and run["head_branch"] == "qa"
            and run["status"] == "completed" and run["conclusion"] == "success"
            and run["run_attempt"] == 1 and run["event"] == "push", "causal accounting run")
    jobs = {j["id"]:j for j in api(f"actions/runs/{run_id}/jobs?per_page=100")["jobs"]}
    for job_id in required_jobs:
        require(jobs[job_id]["conclusion"] == "success", "causal job success")
    return jobs

def plan():
    scope()
    jobs = prior(48861857145, "3d7733a5aebec645f4996cc07f78f9aaac79ac01", (150254608497,))
    steps = {s["name"]:s["conclusion"] for s in jobs[150254608497]["steps"]}
    for name in ("Scope y credenciales desechables", "Preparar API y MySQL aislado",
                 "Compilacion de produccion y presupuestos del ajuste visual",
                 "Operaciones reales de Contabilidad", "Publicar evidencia de operaciones",
                 "Publicar regresion backend"):
        require(steps.get(name) == "success", "Accounting candidate evidence step")
    jobs = prior(48869130872, BASE, (150280535876,))
    steps = {s["name"]:s["conclusion"] for s in jobs[150280535876]["steps"]}
    for name in ("Scope y antecedente aprobado", "Respaldo cifrado exclusivamente lectura de QA V10",
                 "Restaurar copia cifrada local sin credenciales de origen",
                 "Verificar conservación y claves físicas", "Verificar respaldo publicado antes de DDL",
                 "Aplicar exclusivamente V11 real y verificar conservacion"):
        require(steps.get(name) == "success", "Physical migration evidence step")
    backup = api("actions/artifacts/16566207859")
    require(backup["digest"] == "sha256:3204524e4b1f281bcdee23b3f90801f10f196bb86ca015e6a1c2c3d884770fb6"
            and not backup["expired"] and backup["workflow_run"]["id"] == 48869130872
            and backup["workflow_run"]["head_sha"] == BASE, "Verified V11 recovery archive")
    for run_id, job_id, step in (
        (48874812131, 150300575535, "Auditar esquema QA sin mutaciones ni migrations update"),
        (48874812138, 150300575619, "Verify exact V4 or already applied contract only on disposable loopback copy"),
    ):
        restored_jobs=prior(run_id, RECOVERY, (job_id,))
        require(any(s["name"]==step and s["conclusion"]=="success" for s in restored_jobs[job_id]["steps"]), "V11 read-only schema evidence")
    failed=api("actions/runs/48874812116")
    require(failed["head_sha"]==RECOVERY and failed["head_branch"]=="qa" and failed["event"]=="push"
            and failed["run_attempt"]==1 and failed["status"]=="completed" and failed["conclusion"]=="failure", "Exact rollout predecessor")
    failed_jobs={j["id"]:j for j in api("actions/runs/48874812116/jobs?per_page=100")["jobs"]}
    failed_steps={s["name"]:s["conclusion"] for s in failed_jobs[150300575209]["steps"]}
    require(failed_steps.get("Acreditar capas servidas y readiness QA")=="success"
            and failed_steps.get("Contabilidad autenticada, recuperacion y 64 comprobaciones")=="failure", "Exact prior LIVE scope")
    print("QA_V11_SCHEMA_AND_RESTORE_CAUSAL=PASS",flush=True)
    print("QA_LOTE20_V11_RELEASE_EQUIVALENCE=PASS", flush=True)
    print("QA_LOTE20_CAUSAL_CI_AND_SCHEMA=PASS", flush=True)

def approved_pair(head):
    pair = tuple(identity(head))
    require(len(pair)==2 and pair[0] in (RELEASE,RECOVERY,head), "Exact or equivalent V11 backend SHA")
    # A passing old Vercel deployment is not enough: do not begin browser
    # validation until the current commit is actually served by the QA alias.
    require(pair[1]==head, "Exact current QA frontend not yet served")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    statuses=api(f"commits/{pair[1]}/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success"
                for s in statuses),"Vercel QA status")
    with request_open(urllib.request.Request(BACKEND + "/tienda/bootstrap",
                      headers={"Cache-Control": "no-cache"}),20) as response:
        body=json.load(response)
        require(response.status==200 and body.get("success") is True and isinstance((body.get("data") or {}).get("identidad",{}).get("nombreComercial"),str) and bool(body["data"]["identidad"]["nombreComercial"].strip()), "QA storefront readiness")
    return pair

def stable_pair(head, samples=60):
    previous, count = None, 0
    for attempt in range(samples):
        try:
            pair=approved_pair(head)
            require(pair[1]==head, "Exact current QA frontend not yet served")
            count=count+1 if pair==previous else 1
            previous=pair
            if count>=3:
                return pair
        except Exception as exc:
            previous,count=None,0
            code=getattr(exc,"code",None)
            print("QA_V11_LIVE_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__+" http="+(str(code) if isinstance(code,int) else "none"),flush=True)
        if attempt<samples-1:
            time.sleep(10)
    raise RuntimeError("Exact stable reopened V11 runtime not observed")

def snapshot():
    head=scope()
    pair=stable_pair(head)
    Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print(f"QA_LOTE20_LIVE_IDENTITY=PASS backend={pair[0]} frontend={pair[1]}",flush=True)

class RuntimeIdentityChanged(RuntimeError):
    pass

def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and len(saved["pair"])==2 and saved["pair"][1]==head, "Saved evidence identity")
    current=approved_pair(head)
    if tuple(saved["pair"])!=current:
        # Both pairs are individually allowlisted and tree-equivalent. Never
        # attribute a browser run across two deployments: retry the readback.
        print(f"QA_V11_RUNTIME_TRANSITION prior={saved['pair'][0]}/{saved['pair'][1]} current={current[0]}/{current[1]}",flush=True)
        raise RuntimeIdentityChanged("Deployed identity changed during validation")
    evidence=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote20-live.json").read_text(encoding="utf8"))
    require(evidence["sha"]==head and evidence["environment"]=="QA"
            and evidence["anonymousRoutes"]==4 and evidence["businessWrites"]==0
            and [r["route"] for r in evidence["routes"]]==ROUTES, "accounting evidence identity")
    for r in evidence["routes"]:
        require(r["read"]=="PASS" and r["recovery"]=="PASS" and r["widths"]==WIDTHS
                and isinstance(r["populated"],bool),"accounting route evidence")
    print("QA_LOTE20_AUTHENTICATED_READ=PASS routes=4 widths=64",flush=True)
    print("QA_LOTE20_V11_PHYSICAL_COMPANY_KEYS=VERIFIED",flush=True)
    print("QA_LOTE20_LIVE_BUSINESS_WRITES=0",flush=True)

def readback():
    # No business writes in the browser. Retry once only for a confirmed
    # equivalent rollout transition, never for a failing functional assertion.
    for attempt in range(2):
        subprocess.check_call(["node",".github/qa/qa-lote20-live/live.mjs"])
        try:
            finish()
            return
        except RuntimeIdentityChanged:
            if attempt==1:
                raise
            Path(os.environ["RUNNER_TEMP"],"qa-lote20-live.json").unlink(missing_ok=True)
            snapshot()
    raise RuntimeError("Accounting readback not certified")

def self_test():
    from unittest.mock import patch
    head="a"*40
    old="b"*40
    new_backend="c"*40
    with patch(__name__+".time.sleep"):
        with patch(__name__+".approved_pair",side_effect=[
            (RELEASE,old),(RELEASE,head),(RELEASE,head),
            (new_backend,head),(new_backend,head),(new_backend,head)
        ]) as probe:
            require(stable_pair(head,6)==(new_backend,head) and probe.call_count==6, "Three exact stable samples required")
        with patch(__name__+".approved_pair",return_value=(RELEASE,old)) as probe:
            try:
                stable_pair(head,4)
            except RuntimeError as exc:
                require(str(exc)=="Exact stable reopened V11 runtime not observed" and probe.call_count==4, "Old Vercel must be rejected")
            else:
                raise RuntimeError("Old frontend accepted")
        with patch(__name__+".approved_pair",side_effect=[
            (RELEASE,head),(RELEASE,head),OSError("synthetic"),(RELEASE,head),(RELEASE,head),(RELEASE,head)
        ]) as probe:
            require(stable_pair(head,6)==(RELEASE,head) and probe.call_count==6, "Transport failure must reset stability")
    from tempfile import TemporaryDirectory
    with TemporaryDirectory() as folder, patch.dict(os.environ,{"RUNNER_TEMP":folder}):
        evidence=Path(folder,"qa-lote20-live.json")
        evidence.write_text("synthetic")
        with patch(__name__+".subprocess.check_call") as browser, patch(__name__+".finish",side_effect=[RuntimeIdentityChanged("synthetic"),None]) as final, patch(__name__+".snapshot") as snap:
            readback()
            require(browser.call_count==2 and final.call_count==2 and snap.call_count==1 and not evidence.exists(), "Bounded equivalent rollout retry")
        with patch(__name__+".subprocess.check_call",side_effect=subprocess.CalledProcessError(1,["node"])) as browser, patch(__name__+".finish") as final, patch(__name__+".snapshot") as snap:
            try:
                readback()
            except subprocess.CalledProcessError:
                require(browser.call_count==1 and final.call_count==0 and snap.call_count==0, "Functional failure must not retry")
            else:
                raise RuntimeError("Functional failure swallowed")
    print("QA_LOTE20_ROLLOUT_SELF_TEST=PASS cases=5",flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish,"readback":readback,"self-test":self_test}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
