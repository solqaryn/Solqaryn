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

BASE = "7898aa3260d679e19ac8d58526d1daed9ac27cde"
LOCAL = "afecfa8ae145ccaa869ede8c6fd01ffc668c449d"
FILES = {".github/workflows/qa-finanzas-readback-live.yml", ".github/qa/qa-finanzas-lote22/verify-readback-live.py", ".github/qa/qa-finanzas-lote22/live.mjs", "CHANGELOG_AI.md"}
LOCAL_DELTA = {
    "frontend/src/app/features/finanzas/finanzas.component.html",
    "frontend/src/app/features/finanzas/finanzas.component.ts",
    "frontend/src/app/features/finanzas/finanzas.component.spec.ts",
}
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]

def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Finanzas LIVE recuperacion de confirmacion", "exact QA caller")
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
    prior(48710919320,LOCAL,1)
    prior(48714209474,"ef4f3a25175728175e33d45e9ec2bbd4e4665fa5",1)
    prior(48789904596,BASE,1)
    prior(48789906371,BASE,2)
    subprocess.check_call(["git","merge-base","--is-ancestor",LOCAL,head])
    require(set(git("diff","--name-only",LOCAL,head,"--","frontend","backend",*GUARDS).splitlines())
            == LOCAL_DELTA,"exact local runtime delta")
    print("QA_LOTE22_READBACK_CAUSAL=PASS prior_runs=4",flush=True)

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
    Path(os.environ["RUNNER_TEMP"],"qa-finanzas-readback-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTE22_READBACK_IDENTITY=PASS",flush=True)

def finance():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-readback-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and len(saved["pair"])==2
            and all(x in (BASE,head) for x in saved["pair"]),"starting identity")
    # A deployment of this evidence-only commit is equivalent, not a code change.
    approved_pair(head)
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-live-results.json").read_text(encoding="utf8"))
    require(set(r)=={"sha","environment","anonymousRoutes","businessWrites","population","detail","validatedWidths","recovery","shape","summary"}
            and r["sha"]==head and r["environment"]=="QA" and r["anonymousRoutes"]==1 and r["businessWrites"]==0
            and r["validatedWidths"]==WIDTHS and all(r[k]=="PASS" for k in ("recovery","shape","summary")),
            "mandatory finance report")
    require((r["population"],r["detail"]) in (("EMPTY","NOT_RUN_NO_RECORDS"),("POPULATED","PASS")),
            "honest population evidence")
    print("QA_LOTE22_READBACK_LIVE=PASS population="+r["population"]+" writes=0",flush=True)
    print("QA_LOTE22_DURABLE_IDEMPOTENCY=NOT_CERTIFIED",flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finance":finance}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
