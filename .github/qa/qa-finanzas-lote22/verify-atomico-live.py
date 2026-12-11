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

BASE = "a28c463ba0453819509c54cffe8fd1aa029b553a"
FILES = {".github/workflows/qa-finanzas-atomico-cierre.yml", ".github/qa/qa-finanzas-lote22/qa-finanzas-atomico.qa.ts", ".github/qa/qa-finanzas-lote22/atomico-live.mjs", ".github/qa/qa-finanzas-lote22/verify-atomico-live.py", "CHANGELOG_AI.md"}
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]

def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Finanzas cierre causal sin migracion", "exact QA caller")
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
    scope()
    for run_id in (48816747974,48816748255,48816747738):
        prior(run_id,BASE,1)
    print("QA_LOTE22_ATOMIC_CAUSAL=PASS prior_runs=3",flush=True)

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
    Path(os.environ["RUNNER_TEMP"],"qa-finanzas-atomico-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTE22_ATOMIC_IDENTITY=PASS",flush=True)

def finance():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-atomico-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and len(saved["pair"])==2
            and all(x in (BASE,head) for x in saved["pair"]),"starting identity")
    # A deployment of this evidence-only commit is equivalent, not a code change.
    approved_pair(head)
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-atomico-live-results.json").read_text(encoding="utf8"))
    require(set(r)=={"sha","environment","anonymousRoutes","businessWrites","population","detail","validatedWidths","recovery","shape","summary","persistentCapability"}
            and r["sha"]==head and r["environment"]=="QA" and r["anonymousRoutes"]==1 and r["businessWrites"]==0
            and r["validatedWidths"]==WIDTHS and all(r[k]=="PASS" for k in ("recovery","shape","summary","persistentCapability")),
            "mandatory finance report")
    require((r["population"],r["detail"]) in (("EMPTY","NOT_RUN_NO_RECORDS"),("POPULATED","PASS")),
            "honest population evidence")
    print("QA_LOTE22_READBACK_LIVE=PASS population="+r["population"]+" writes=0",flush=True)
    print("QA_LOTE22_ATOMIC_LIVE_CAPABILITY=PASS",flush=True)

if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finance":finance}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
