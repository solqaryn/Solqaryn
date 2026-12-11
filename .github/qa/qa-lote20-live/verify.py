"""QA accounting LIVE readback; no business mutation and no schema change."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "3751aa866bcb5098fa1927cd5b3def11baa23a1c"
FILES = [".github/workflows/qa-contabilidad-estandar-live.yml",".github/qa/qa-lote20-live/live.mjs",".github/qa/qa-lote20-live/verify.py","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","CHANGELOG_AI.md"]
WORKFLOW = "QA - Contabilidad estandar LIVE autenticada"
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
            and git("rev-parse", "HEAD^") == BASE, "exact accounting evidence head")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == set(FILES), "exact evidence-only diff")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE, head, ("backend","frontend",*GUARDS,
        ".github/qa/qa-ui01-equivalence/browser.mjs",
        ".github/qa/qa_catalog_recovery.py",".github/qa/qa_ui01_live_identity.py",
        ".github/qa/qa_v9_transport.py"))
    require(api("branches/qa")["commit"]["sha"] == head, "current QA head")
    return head

def prior(run_id, required_jobs):
    run = api(f"actions/runs/{run_id}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa"
            and run["status"] == "completed" and run["conclusion"] == "success"
            and run["run_attempt"] == 1 and run["event"] == "push", "causal accounting run")
    jobs = {j["id"]:j for j in api(f"actions/runs/{run_id}/jobs?per_page=100")["jobs"]}
    for job_id in required_jobs:
        require(jobs[job_id]["conclusion"] == "success", "causal job success")
    return jobs

def plan():
    scope()
    jobs = prior(48841002028, (150180632949,))
    steps = {s["name"]:s["conclusion"] for s in jobs[150180632949]["steps"]}
    for name in ("Scope y credenciales desechables", "Preparar API y MySQL aislado",
                 "Operaciones reales de Contabilidad", "Publicar evidencia de operaciones",
                 "Publicar regresion backend"):
        require(steps.get(name) == "success", "accounting evidence step")
    prior(48841001976, (150180633148,))
    prior(48841002787, (150184058563,150184274947,150184274963,150184274970,
                      150184274973,150184275037,150184275217,150184275227,150184275339))
    print("QA_LOTE20_CAUSAL_CI_AND_SCHEMA=PASS", flush=True)

def approved_pair(head):
    pair = tuple(identity(head))
    require(len(pair) == 2 and all(s in (BASE,head) for s in pair), "deployed accounting SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    statuses=api(f"commits/{pair[1]}/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success"
                for s in statuses),"Vercel QA status")
    return pair

def snapshot():
    head=scope()
    previous=None
    for attempt in range(12):
        pair=approved_pair(head)
        if pair==previous:
            break
        previous=pair
        if attempt<11:
            time.sleep(5)
    else:
        raise RuntimeError("stable accounting runtime not observed")
    Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTE20_LIVE_IDENTITY=PASS",flush=True)

def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote20-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and len(saved["pair"])==2 and all(s in (BASE,head) for s in saved["pair"]),
            "initial deployed identity")
    approved_pair(head)
    evidence=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote20-live.json").read_text(encoding="utf8"))
    require(evidence["sha"]==head and evidence["environment"]=="QA"
            and evidence["anonymousRoutes"]==4 and evidence["businessWrites"]==0
            and [r["route"] for r in evidence["routes"]]==ROUTES, "accounting evidence identity")
    for r in evidence["routes"]:
        require(r["read"]=="PASS" and r["recovery"]=="PASS" and r["widths"]==WIDTHS
                and isinstance(r["populated"],bool),"accounting route evidence")
    print("QA_LOTE20_AUTHENTICATED_READ=PASS routes=4 widths=64",flush=True)
    print("QA_LOTE20_STANDARD_GLOBAL_KEYS=LIMITATION",flush=True)
    print("QA_LOTE20_LIVE_BUSINESS_WRITES=0",flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
