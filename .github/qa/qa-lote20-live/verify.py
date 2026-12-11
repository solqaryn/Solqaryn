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
            and git("rev-parse", "HEAD^") == RELEASE, "exact accounting recovery head")
    require(git("rev-parse", RELEASE+"^")==BASE, "Original release ancestry")
    require(set(git("diff", "--name-only", BASE, RELEASE).splitlines()) == set(FILES), "original approved release diff")
    require(set(git("diff", "--name-only", RELEASE, head).splitlines()) == set(RECOVERY_FILES), "exact recovery-only diff")
    subprocess.check_call(["git","diff","--check",RELEASE,head])
    equivalent(RELEASE,head,("backend","frontend",*GUARDS))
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
    print("QA_LOTE20_V11_RELEASE_EQUIVALENCE=PASS", flush=True)
    print("QA_LOTE20_CAUSAL_CI_AND_SCHEMA=PASS", flush=True)

def approved_pair(head):
    pair = tuple(identity(head))
    require(len(pair) == 2 and pair[0] in (RELEASE,head), "Exact or equivalent V11 backend SHA")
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

def snapshot():
    head=scope()
    previous=None
    for attempt in range(60):
        try:
            pair=approved_pair(head)
            if pair==previous:
                break
            previous=pair
        except Exception as exc:
            previous=None
            code=getattr(exc,"code",None)
            print("QA_V11_LIVE_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__+" http="+(str(code) if isinstance(code,int) else "none"),flush=True)
        if attempt<59:
            time.sleep(10)
    else:
        raise RuntimeError("Stable reopened V11 runtime not observed")
    Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTE20_LIVE_IDENTITY=PASS",flush=True)

def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and tuple(saved["pair"])==approved_pair(head),
            "Deployed identity changed during validation")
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

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
