"""Causal identity for the scoped commercial attachment QA run."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from qa_catalog_recovery import GUARDS, api, equivalent, identity
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "0a9f85f3e13a761d7b17a2e08a6440dd7f8660cd"
FAILED = "57dfc9272ef8e1f4f0962203b8c368672d80dd4f"
CODE = "afecfa8ae145ccaa869ede8c6fd01ffc668c449d"
FILES = {".github/qa/qa-lote21-attachment-identity.py", ".github/qa/qa-lote21-attachment-live.mjs",
         ".github/workflows/qa-lote21-attachment-live.yml", ".github/qa/qa-finanzas-lote22/live.mjs", "CHANGELOG_AI.md"}
def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Lote 21 adjuncion comercial LIVE", "strict QA caller")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse","HEAD") == head
            and git("rev-parse","HEAD^") == BASE, "exact ancestry")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact scoped changes")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"] == head, "QA head changed")
    return head
def prior(run_id, sha):
    r=api(f"actions/runs/{run_id}")
    require(r["head_sha"] == sha and r["head_branch"] == "qa" and r["status"] == "completed"
            and r["conclusion"] == "success" and r["run_attempt"] == 1, "prior causal run")
def approved(head):
    back,front=identity(head)
    equivalent(back,head,("backend",*GUARDS))
    equivalent(front,head,("frontend",*GUARDS))
    statuses=api(f"commits/{front}/status").get("statuses",[])
    require(any(s.get("context") == "Vercel – solqaryn_qa" and s.get("state") == "success" for s in statuses),
            "Vercel QA status")
    return back,front
def plan():
    head=scope()
    prior(48710919320,CODE)
    prior(48710919459,CODE)
    prior(48710919016,CODE)
    failed=api('actions/runs/48712696160')
    require(failed['head_sha']==FAILED and failed['head_branch']=='qa' and failed['status']=='completed' and failed['conclusion']=='failure' and failed['run_attempt']==1,'prior preflight failure')
    jobs=api('actions/runs/48712696160/jobs')['jobs']
    require(len(jobs)==1 and jobs[0]['id']==149739655730,'prior exact job')
    steps={s['name']:s['conclusion'] for s in jobs[0]['steps']}
    require(steps.get('Alcance exacto y reutilizacion de certificaciones')=='success' and steps.get('Acreditar identidad y readiness antes de cualquier escritura')=='failure' and steps.get('Adjuntar descargar y retirar un PDF de un borrador exclusivo QA')=='skipped','no previous business writes')
    second=api("actions/runs/48713702067")
    require(second["head_sha"]==BASE and second["head_branch"]=="qa" and second["conclusion"]=="failure" and second["run_attempt"]==1,"catalog preflight failure")
    j=api("actions/runs/48713702067/jobs")["jobs"]
    require(len(j)==1 and j[0]["id"]==149742979187,"catalog exact job")
    s={x["name"]:x["conclusion"] for x in j[0]["steps"]}
    require(s.get("Acreditar identidad y readiness antes de cualquier escritura")=="success" and s.get("Adjuntar descargar y retirar un PDF de un borrador exclusivo QA")=="failure","deployment identity previously approved")
    prior(48710195198,"636c5840ad33aca877b807360bc5c924e7d14653")
    prior(48705252407,"2984ca2bc42703cadffecfc562a3b82391f83b29")
    prior(48703865643,"35427c2b21995a1ff8ce61e02d91f67352693280")
    print("QA_LOTE21_ATTACHMENT_CAUSAL=PASS",flush=True)
def snapshot():
    head=scope()
    previous=None
    deadline=time.monotonic()+600
    attempt=0
    while time.monotonic()<deadline:
        attempt+=1
        try:
            pair=approved(head)
            if pair==previous:
                Path(os.environ["RUNNER_TEMP"],"qa-lote21-attachment-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
                print("QA_LOTE21_ATTACHMENT_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)
                return
            previous=pair
            print("QA_LOTE21_IDENTITY_SAMPLE=APPROVED attempt="+str(attempt),flush=True)
        except (RuntimeError, subprocess.CalledProcessError, OSError) as exc:
            previous=None
            # Never print untrusted transport responses or request details.
            print("QA_LOTE21_IDENTITY_RETRY attempt="+str(attempt)+" kind="+type(exc).__name__,flush=True)
        if time.monotonic()<deadline:
            time.sleep(10)
    raise RuntimeError("Stable equivalent deployed QA layers not established; no commercial operation executed")
def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote21-attachment-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and tuple(saved["pair"])==approved(head),"deployed identity changed")
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote21-adjuncion.json").read_text(encoding="utf8"))
    require(r["sha"]==head and r["environment"]=="QA" and r["stage"]=="complete" and r["confirmedPurchases"]==0
            and all(r[k]=="PASS" for k in ("catalog","catalogCleanup","draft","upload","reload","download","anonymous","retirement","cleanup")),
            "complete authenticated commercial evidence")
    print("QA_LOTE21_ATTACHMENT_LIVE_CLOSURE=PASS",flush=True)
def finance():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote21-attachment-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and tuple(saved["pair"])==approved(head),"finance deployed identity changed")
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-finanzas-live-results.json").read_text(encoding="utf8"))
    require(r["sha"]==head and r["environment"]=="QA" and r["businessWrites"]==0 and r["anonymousRoutes"]==1
            and r["validatedWidths"]==[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
            and all(r[k]=="PASS" for k in ("recovery","shape","summary"))
            and (r["population"],r["detail"]) in (("EMPTY","NOT_RUN_NO_RECORDS"),("POPULATED","PASS")),
            "corrected finance authenticated read evidence")
    print("QA_LOTE22_CORRECTED_LIVE_READ=PASS population="+r["population"],flush=True)
if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish,"finance":finance}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
