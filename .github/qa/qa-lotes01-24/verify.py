"""QA: historical reconciliation and authenticated readback of the approved runtime."""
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

BASE = "2630d0cc722c144c55494f8f416884ca50e9ec92"
SOURCE = "81173f3d0ac236864482f793567a0a841d8b556d"
SERVED = "a28c463ba0453819509c54cffe8fd1aa029b553a"
READ = "185869931c9457e3eada6bf24ef0e887cfdc23d8"
PROFILE = "c6de2483a21a6035eb0b825fedade2880ade1efd"
FILES = [".github/workflows/qa-lotes01-24-reconciliacion.yml",".github/qa/qa-lotes01-24/operations.qa.ts",".github/qa/qa-lotes01-24/verify.py","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","CHANGELOG_AI.md"]
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Reconciliacion coordinada lotes 01 a 24", "exact QA caller")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head
            and git("rev-parse", "HEAD^") == BASE, "exact QA head")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == set(FILES),
            "exact QA changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("backend","frontend",*GUARDS,
        ".github/qa/qa-ui01-equivalence/browser.mjs",
        ".github/qa/qa_catalog_recovery.py",".github/qa/qa_ui01_live_identity.py",
        ".github/qa/qa_v9_transport.py"))
    require(api("branches/qa")["commit"]["sha"] == head,"current QA head")
    return head

def prior(run_id, sha, attempt):
    r=api(f"actions/runs/{run_id}")
    require(r["head_sha"] == sha and r["head_branch"] == "qa"
            and r["status"] == "completed" and r["conclusion"] == "success"
            and r["run_attempt"] == attempt,"exact causal run")
    return r

def previous_evidence(head):
    # Only the failed scenario harness changes; historical PASS results must not
    # be attributed to the failed parent run as a whole.
    r=api("actions/runs/48833840504")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa"
            and r["status"]=="completed" and r["conclusion"]=="failure"
            and r["run_attempt"]==1 and r["event"]=="push","exact preceding run")
    result=api("actions/runs/48833840504/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(jobs)==4
            and {k:j["conclusion"] for k,j in jobs.items()}=={
                150155125107:"failure",150155125671:"success",
                150155125815:"success",150158664592:"failure"},"exact preceding jobs")
    for job_id,step_name,outcome in (
        (150155125107,"Scope y credenciales desechables","success"),
        (150155125107,"Operaciones reales de Perfil y Dashboard","failure"),
        (150155125671,"Perfil y dashboard autenticados, recuperacion y 32 comprobaciones","success"),
        (150155125671,"Cierre obligatorio de ambos recorridos","success"),
        (150155125815,"Scope Lock y lectura exclusiva del esquema contable","success")):
        require(any(s["name"]==step_name and s["conclusion"]==outcome
                    for s in jobs[job_id]["steps"]),"exact preceding step")
    artifacts=api("actions/runs/48833840504/artifacts?per_page=100")
    require(any(a["id"]==16551330284 and a["name"]=="qa-lotes23-24-live"
                and a.get("digest")=="sha256:d598c64ea922d8db2dd2c12409294dedd7e7336778709285cede8eba2654bc36"
                and not a["expired"] for a in artifacts["artifacts"]),"prior LIVE artifact")
    equivalent(BASE,head,("backend","frontend",*GUARDS,".github/qa/qa-lotes01-24/live.mjs"))
    print("QA_LOTES01_24_PREVIOUS_LIVE_AND_ACCOUNTING_EVIDENCE=PASS",flush=True)
    print("QA_LOTE20_PREVIOUS_READ_ONLY_V10_NOT_INTEGRAL",flush=True)

def plan():
    head=scope()
    prior(48811904968, READ, 1)
    prior(48831122952, SOURCE, 1)
    previous_evidence(head)
    prior(48816747974, SERVED, 1)
    prior(48700950383, "df6330fd83b54c7b50050de47bd5b7bc3718e6c9", 1)
    prior(48697580956, "d029a2a4d4857c5a5f4257ecfefcf5b8224d8656", 1)
    for run_id in (47851971468,47860855262,47928637386,47944933933,48058947954,48065331748,48077602814,48118620589,48131178194,48138044688,48217157514,48441056963,48466941511,48549551070,48632245401,48636486648,48655411503,48667603317,48669579131,48671594658,48673815937,48714209474):
        r=api(f"actions/runs/{run_id}")
        require(r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success","historical closure "+str(run_id))
        subprocess.check_call(["git","merge-base","--is-ancestor",r["head_sha"],head])
    print("QA_LOTES01_19_21_22_HISTORICAL_CLOSURES=PASS",flush=True)
    print("QA_LOTE09_PERIOD_OWNERSHIP_REMAINS_LOTE20",flush=True)
    equivalent(READ,head,("frontend/src/app/features/perfil","frontend/src/app/features/dashboard","frontend/src/app/services/perfil.service.ts","frontend/src/app/services/dashboard.service.ts","backend/src/API/Controllers/PerfilController.cs","backend/src/API/Controllers/DashboardController.cs","backend/src/API/Controllers/DashboardKpiConfiguracionController.cs","backend/src/Application/Services/PerfilService.cs","backend/src/Application/Services/DashboardService.cs",*GUARDS))
    print("QA_LOTES23_24_CAUSAL=PASS",flush=True)

def approved_pair(head):
    pair=identity(head)
    require(len(pair)==2 and all(x in (SERVED,SOURCE,BASE,head) for x in pair),"allowed served SHA")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    statuses=api(f"commits/{pair[1]}/status").get("statuses",[])
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success"
                for s in statuses),"Vercel QA approved")
    return tuple(pair)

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
        raise RuntimeError("stable equivalent QA pair not observed")
    Path(os.environ["RUNNER_TEMP"],"qa-lotes23-24-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTES23_24_IDENTITY=PASS",flush=True)

def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lotes23-24-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and len(saved["pair"])==2 and all(x in (SERVED,SOURCE,BASE,head) for x in saved["pair"]),"starting identity")
    approved_pair(head)
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lotes23-24-live.json").read_text(encoding="utf8"))
    require(r=={"sha":head,"environment":"QA","anonymousRoutes":2,"businessWrites":0,
        "profile":{"identity":"PASS","recovery":"PASS","validation":"PASS","widths":WIDTHS},
        "dashboard":{"summary":"PASS","recovery":"PASS","kpis":"PASS","widths":WIDTHS}},"exact evidence")
    print("QA_LOTES23_24_AUTHENTICATED_READ=PASS",flush=True)
    print("QA_LOTES23_24_LIVE_WRITES=NOT_CERTIFIED",flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
