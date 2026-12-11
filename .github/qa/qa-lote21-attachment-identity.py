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

BASE = "afecfa8ae145ccaa869ede8c6fd01ffc668c449d"
FILES = {".github/qa/qa-lote21-attachment-live.mjs",
         ".github/qa/qa-lote21-attachment-identity.py",
         ".github/workflows/qa-lote21-attachment-live.yml", "CHANGELOG_AI.md"}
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
    prior(48710919320,BASE)
    prior(48710195198,"636c5840ad33aca877b807360bc5c924e7d14653")
    prior(48705252407,"2984ca2bc42703cadffecfc562a3b82391f83b29")
    prior(48703865643,"35427c2b21995a1ff8ce61e02d91f67352693280")
    print("QA_LOTE21_ATTACHMENT_CAUSAL=PASS",flush=True)
def snapshot():
    head=scope()
    previous=None
    for attempt in range(24):
        try:
            pair=approved(head)
            if pair==previous:
                Path(os.environ["RUNNER_TEMP"],"qa-lote21-attachment-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf8")
                print("QA_LOTE21_ATTACHMENT_IDENTITY=PASS",flush=True)
                return
            previous=pair
        except (RuntimeError, subprocess.CalledProcessError, OSError):
            previous=None
        if attempt<23:
            time.sleep(5)
    raise RuntimeError("Stable equivalent deployed QA layers not established")
def finish():
    head=scope()
    saved=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote21-attachment-pair.json").read_text(encoding="utf8"))
    require(saved["head"]==head and tuple(saved["pair"])==approved(head),"deployed identity changed")
    r=json.loads(Path(os.environ["RUNNER_TEMP"],"qa-lote21-adjuncion.json").read_text(encoding="utf8"))
    require(r["sha"]==head and r["environment"]=="QA" and r["stage"]=="complete" and r["confirmedPurchases"]==0
            and all(r[k]=="PASS" for k in ("draft","upload","reload","download","anonymous","retirement","cleanup")),
            "complete authenticated commercial evidence")
    print("QA_LOTE21_ATTACHMENT_LIVE_CLOSURE=PASS",flush=True)
if __name__=="__main__":
    modes={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in modes,"exact mode")
    modes[sys.argv[1]]()
