"""QA: read-only authenticated financial check of the approved runtime."""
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

BASE = "b325c20d2b3aba9c175753374210e44b5574a3a6"
PROFILE = "c6de2483a21a6035eb0b825fedade2880ade1efd"
FILES = {".github/workflows/qa-perfil-dashboard-live.yml", ".github/qa/qa-lotes23-24/verify-live.py", ".github/qa/qa-lotes23-24/live.mjs", "CHANGELOG_AI.md"}
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Lotes 23 y 24 LIVE autenticado", "exact QA caller")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head
            and git("rev-parse", "HEAD^") == BASE, "exact QA head")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES,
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

def plan():
    head=scope()
    for run_id, sha in ((48802614837,PROFILE),(48802614819,PROFILE),(48802614923,PROFILE),
                        (48806629479,BASE),(48806629504,BASE)):
        prior(run_id,sha,1)
    subprocess.check_call(["git","merge-base","--is-ancestor",PROFILE,head])
    equivalent(PROFILE,head,("backend","frontend/src/app/features/perfil",
        "frontend/src/app/services/perfil.service.ts","frontend/src/app/core/auth",*GUARDS))
    print("QA_LOTES23_24_CAUSAL=PASS prior_runs=5",flush=True)

def approved_pair(head):
    pair=identity(head)
    require(len(pair)==2 and all(x in (BASE,head) for x in pair),"allowed served SHA")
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
    require(saved["head"]==head and len(saved["pair"])==2 and all(x in (BASE,head) for x in saved["pair"]),"starting identity")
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
