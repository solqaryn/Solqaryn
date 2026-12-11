"""QA-only populated frontend coverage; synthetic browser data is not LIVE business data."""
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

BASE = "0d431013be97b902e6a7483eec7e5a8579ce8863"
FAILED = "e00ef99b301ba49b7b68213faae338ae88316eac"
WORKFLOW = "QA - Contabilidad V11 interfaces pobladas"
PREVIOUS_FILES = [".github/workflows/qa-contabilidad-v11-interfaces.yml",".github/qa/qa-lote20-live/interfaces.mjs",".github/qa/qa-lote20-live/verify-interfaces.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
FILES = ["frontend/src/app/features/asientos-contables/asientos-contables.component.html","frontend/src/app/features/asientos-contables/asientos-contables.component.scss","frontend/src/app/features/asientos-contables/asientos-contables.component.spec.ts",".github/qa/qa-lote20-live/interfaces.mjs",".github/qa/qa-lote20-live/verify-interfaces.py",".github/workflows/qa-contabilidad-v11-interfaces.yml","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"]
ROUTES = ["/plan-cuentas", "/periodos-contables", "/asientos-contables", "/centros-costo"]
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
            and os.environ.get("GITHUB_REF")=="refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME")=="push"
            and os.environ.get("GITHUB_RUN_ATTEMPT")=="1"
            and os.environ.get("GITHUB_WORKFLOW")==WORKFLOW, "Exact QA caller")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head
            and git("rev-parse","HEAD^")==FAILED and git("rev-parse",FAILED+"^")==BASE, "Exact QA ancestry")
    require(set(git("diff","--name-only",BASE,FAILED).splitlines())==set(PREVIOUS_FILES), "Exact preceding interface diff")
    require(set(git("diff","--name-only",FAILED,head).splitlines())==set(FILES), "Exact correction diff")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,FAILED,("backend","frontend",*GUARDS))
    equivalent(BASE,head,("backend",*GUARDS))
    require(set(git("diff","--name-only",BASE,head,"--","frontend").splitlines())
            == set(p for p in FILES if p.startswith("frontend/")), "Exact frontend-only correction")
    require(api("branches/qa")["commit"]["sha"]==head, "Current QA HEAD")
    return head

def plan():
    head=scope()
    run=api("actions/runs/48878075038")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["event"]=="push"
            and run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="success",
            "Causal V11 LIVE approval")
    jobs={j["id"]:j for j in api("actions/runs/48878075038/jobs?per_page=100")["jobs"]}
    require(all(jobs[i]["conclusion"]=="success" for i in (150312011800,150313809644)), "LIVE and smoke approved")
    candidate=api("actions/runs/48861857145")
    require(candidate["head_sha"]=="3d7733a5aebec645f4996cc07f78f9aaac79ac01"
            and candidate["head_branch"]=="qa" and candidate["run_attempt"]==1
            and candidate["status"]=="completed" and candidate["conclusion"]=="success", "V11 real operations approved")
    candidate_jobs={j["id"]:j for j in api("actions/runs/48861857145/jobs?per_page=100")["jobs"]}
    steps={s["name"]:s["conclusion"] for s in candidate_jobs[150254608497]["steps"]}
    require(candidate_jobs[150254608497]["conclusion"]=="success"
            and steps.get("Operaciones reales de Contabilidad")=="success", "Causal MySQL operations")
    failed=api("actions/runs/48881463770")
    require(failed["head_sha"]==FAILED and failed["head_branch"]=="qa"
            and failed["event"]=="push" and failed["run_attempt"]==1
            and failed["status"]=="completed" and failed["conclusion"]=="failure", "Exact failed interface execution")
    job=api("actions/jobs/150323865123")
    failed_steps={s["name"]:s["conclusion"] for s in job["steps"]}
    require(job["head_sha"]==FAILED and job["conclusion"]=="failure"
            and failed_steps.get("Identidad, alcance y equivalencia exacta V11")=="success"
            and failed_steps.get("Preparar Chromium sin recompilar ni repetir regresiones")=="success"
            and failed_steps.get("Interfaces pobladas y modales sobre frontend QA servido")=="failure", "Failure localized to browser")
    print("QA_LOTE20_UI_CAUSAL=PASS",flush=True)

def approved_pair(head):
    pair=tuple(identity(head))
    require(len(pair)==2 and pair[1]==head, "Exact QA frontend not served")
    equivalent(pair[0],head,("backend",*GUARDS))
    equivalent(pair[1],head,("frontend",*GUARDS))
    return pair

def stable(head):
    last=None
    count=0
    for attempt in range(60):
        try:
            pair=approved_pair(head)
            count=count+1 if pair==last else 1
            last=pair
            if count>=3:
                return pair
        except Exception as exc:
            last,count=None,0
            print("QA_LOTE20_UI_IDENTITY_RETRY attempt="+str(attempt+1)+" kind="+type(exc).__name__,flush=True)
        if attempt<59:
            time.sleep(10)
    raise RuntimeError("Exact stable QA frontend not observed")

def run():
    head=scope()
    artifact=Path(os.environ["RUNNER_TEMP"],"qa-lote20-interfaces.json")
    for attempt in range(2):
        before=stable(head)
        print("QA_LOTE20_UI_IDENTITY=PASS backend="+before[0]+" frontend="+before[1],flush=True)
        artifact.unlink(missing_ok=True)
        subprocess.check_call(["node",".github/qa/qa-lote20-live/interfaces.mjs"])
        require(scope()==head,"QA HEAD changed")
        after=approved_pair(head)
        if before!=after:
            artifact.unlink(missing_ok=True)
            require(attempt==0,"Runtime changed twice")
            continue
        evidence=json.loads(artifact.read_text(encoding="utf8"))
        require(evidence["sha"]==head and evidence["environment"]=="QA"
                and evidence["anonymousRoutes"]==4 and evidence["businessWrites"]==0
                and [x["route"] for x in evidence["routes"]]==ROUTES,"Evidence identity")
        for x in evidence["routes"]:
            require(x["realRead"]=="PASS" and isinstance(x["realPopulated"],bool)
                    and x["fixture"]=="BROWSER_ONLY" and x["populatedUi"]=="PASS"
                    and x["interactions"]=="PASS" and x["widths"]==WIDTHS
                    and x["interactionWidths"]==[320,768,1280],"Exact populated UI evidence")
        evidence["servedBackend"]=before[0]
        evidence["servedFrontend"]=before[1]
        artifact.write_text(json.dumps(evidence,indent=2)+"\n",encoding="utf8")
        print("QA_LOTE20_UI_RESIDUAL=PASS scope=BROWSER_ONLY routes=4 widths=64 interactions=12 writes=0",flush=True)
        return
    raise RuntimeError("No stable evidence")

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif sys.argv[1:]==["run"]:
        run()
    else:
        raise SystemExit("Unknown operation")
