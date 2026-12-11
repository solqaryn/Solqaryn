"""QA-only financial LIVE identity and aggregate result."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import api, stable, identity, equivalent, GUARDS
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "ab14a354e8df7521d68e6d3e3bb8a84cb077a73e"
RUN = 48702301346
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lote 22 cierre funcional Finanzas","exact QA caller")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"exact QA head")
    equivalent(BASE,head,("backend",*GUARDS))
    subprocess.check_call(["git","diff","--check",BASE,head])
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    run=api("actions/runs/"+str(RUN))
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["conclusion"]=="success" and run["run_attempt"]==1,"approved preceding causal run")
    return head

def snapshot():
    head=scope()
    pair=stable(head)
    (Path(os.environ["RUNNER_TEMP"])/"qa-finanzas-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
    print("QA_LOTE22_DEPLOYED_IDENTITY=PASS",flush=True)

def finish():
    head=scope()
    root=Path(os.environ["RUNNER_TEMP"])
    before=json.loads((root/"qa-finanzas-live-pair.json").read_text(encoding="utf8"))
    require(before["head"]==head and before["pair"][1]==head and tuple(before["pair"])==identity(head),"stable deployed identities")
    r=json.loads((root/"qa-finanzas-live-results.json").read_text(encoding="utf8"))
    require(set(r)=={"sha","environment","anonymousRoutes","businessWrites","population","detail","validatedWidths","recovery","shape","summary"} and
        r["sha"]==head and r["environment"]=="QA" and r["anonymousRoutes"]==1 and r["businessWrites"]==0 and
        r["validatedWidths"]==WIDTHS and all(r[k]=="PASS" for k in ("recovery","shape","summary")),"mandatory financial LIVE read")
    require((r["population"],r["detail"]) in (("EMPTY","NOT_RUN_NO_RECORDS"),("POPULATED","PASS")),"population and detail distinction")
    print("QA_LOTE22_LIVE_IDENTITY_STABLE=PASS",flush=True)

if __name__=="__main__":
    require(sys.argv[1:] in (["snapshot"],["finish"]),"exact verifier mode")
    (snapshot if sys.argv[1]=="snapshot" else finish)()
