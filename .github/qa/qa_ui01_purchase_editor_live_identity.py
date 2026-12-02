"""QA purchase LIVE gate: exact scope, preserved local evidence, separate layer equivalence."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from email.message import Message
from qa_ui01_live_identity import BACKEND, PROXY, REPOSITORY, git, require, single
from qa_v9_transport import request_open

BASE = "c1002bc44e760a9796aca98783a3a18f7f79e1e4"
SOURCE = "43ae183b908a080b313a7f197440e7d75c1f2409"
PRIOR = 46947797112
ARTIFACT = 15641403982
DIGEST = "ad1f7c7a895bd93fdda06b76f557eb63e1d8aaf68babbb2247239391c9dcb0dd"
FILES = frozenset((
    ".github/qa/qa_ui01_purchase_editor_live_identity.py",
    ".github/qa/qa-ui01-purchase-editor-live.py",
    ".github/qa/qa-ui01-purchase-editor-live.mjs",
    ".github/workflows/qa-ui01-purchase-editor-live.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/evidencias/QA_UI_01_RECUPERACION_EDITORES_COMPRA_2026-12-02.md",
    "docs/evidencias/QA_UI_01_RECUPERACION_EDITORES_COMPRA_CERTIFICACION_LOCAL_2026-12-02.md",
))
BACKEND_EQUIVALENT = frozenset((
    "2cb185b8ee5714d594b17cf9f6a6f9b463518de6",
    "0cf03977fcdd3922949efc0b7c09067b75f408a6",
    "6ead81aa1090d13b8f5540623266655b4bf445a9",
    "058cca0fdda88932a968b9a488fe721901fec326",
    "aefc8a60118fd80aff010e4f9955e5a570104321",
    SOURCE, BASE,
))
FRONTEND_EQUIVALENT = frozenset((BASE,))
GUARDS = ("scripts", ".agents", "AGENTS.md", "docs/PROJECT_SCOPE_LOCK.md", "render.yaml",
          "Dockerfile", ".dockerignore")

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPOSITORY}/"+path], text=True))

def equivalent(left, right, paths):
    subprocess.check_call(["git", "merge-base", "--is-ancestor", left, right])
    subprocess.check_call(["git", "diff", "--exit-code", left, right, "--", *paths])

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
            os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and
            os.environ.get("GITHUB_WORKFLOW")=="QA - LIVE de recuperacion de editores de compra",
            "QA purchase LIVE identity")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and
            git("rev-parse","HEAD^")==BASE and git("rev-parse",BASE+"^")==SOURCE, "Exact QA parent chain")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Unexpected LIVE changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    return head

def plan():
    scope()
    r=api(f"actions/runs/{PRIOR}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["event"]=="push" and
            r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,
            "Local editor causal run not approved")
    j=api(f"actions/runs/{PRIOR}/jobs?per_page=100")
    expected={143700757577:"success",143701325734:"success",143705011569:"success",
              **dict.fromkeys((143701327845,143701328450,143701328540,143701328741,143701328788,
                               143701329092,143701329196,143701331197,143701331689,143701333289,143701334260),"skipped")}
    require(j["total_count"]==len(j["jobs"])==len(expected) and
            {q["id"]:q["conclusion"] for q in j["jobs"]}==expected,"Exact required local editor jobs")
    job=next(q for q in j["jobs"] if q["id"]==143701325734)
    steps={q["name"]:q["conclusion"] for q in job["steps"]}
    require(all(steps.get(s)=="success" for s in ("Scope y credenciales desechables",
            "Preparar API y MySQL aislado","Preparar navegador y frontend local",
            "Ejecutar cuatro casos nuevos de recuperacion y persistencia","Publicar evidencia individual de cierre")),
            "Local editor prerequisites")
    prior=api("actions/runs/46934000493")
    require(prior["head_sha"]==SOURCE and prior["head_branch"]=="qa" and prior["event"]=="push" and
            prior["status"]=="completed" and prior["conclusion"]=="success" and prior["run_attempt"]==1,
            "Prior LIVE selectors evidence")
    previous=api("actions/runs/46934000493/jobs?per_page=100")
    require(previous["total_count"]==3 and {q["id"]:q["conclusion"] for q in previous["jobs"]}==
            {143650473420:"success",143650587853:"success",143651265364:"success"},"Prior LIVE jobs")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["size_in_bytes"]==418 and
            a["workflow_run"]["id"]==PRIOR and a["workflow_run"]["head_sha"]==BASE and
            a["workflow_run"]["head_branch"]=="qa","Local editor JUnit metadata")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"])
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"Local editor JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist()==["qa-purchase-editor-results.xml"],"Local editor JUnit file")
        cases=list(ET.fromstring(z.read(z.namelist()[0])).iter("testcase"))
    expected_names={f"purchase-editor {w} recuperacion y persistencia de ambos editores" for w in (320,412,768,1920)}
    require(len(cases)==4 and {c.attrib["name"] for c in cases}==expected_names and
            all(c.find(t) is None for c in cases for t in ("failure","error","skipped")),
            "Four local editor cases must be green")
    print("QA_EDITOR_LIVE_CAUSAL=PASS prior=46947797112 units=25 browser=4 no_repeat=YES",flush=True)

def validate_headers(direct,proxied,head):
    b=single(direct,"X-Solqaryn-Backend-Commit")
    pb=single(proxied,"X-Solqaryn-Backend-Commit")
    f=single(proxied,"X-Solqaryn-Frontend-Commit")
    require(b in BACKEND_EQUIVALENT|{head} and pb==b and f in FRONTEND_EQUIVALENT|{head},
            "Unproven per-layer identity")
    require(single(proxied,"X-Solqaryn-Environment")=="QA","Wrong proxy environment")
    return b,f

def verify_live_identity():
    head=scope()
    headers=[]
    for origin in (BACKEND,PROXY):
        req=urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"})
        with request_open(req,timeout=20) as response:
            require(response.status==200,"Health status")
            body=json.load(response)
            require(body.get("status")=="ok" and body.get("service")=="Solqaryn API","Health contract")
            headers.append(response.headers)
    b,f=validate_headers(*headers,head)
    equivalent(b,head,("backend",*GUARDS))
    equivalent(f,head,("frontend",*GUARDS))
    status=api(f"commits/{f}/status")
    require(any(x.get("context")=="Vercel – solqaryn_qa" and x.get("state")=="success"
                for x in status.get("statuses",[])),"Vercel QA status not approved")
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed during identity")
    print(f"QA_EDITOR_LAYER_IDENTITY=PASS backend={b} frontend={f} head={head}",flush=True)
    return b,f

def self_test():
    h="a"*40
    b="2cb185b8ee5714d594b17cf9f6a6f9b463518de6"
    def headers(back,front=None,env="QA"):
        out=Message()
        out["X-Solqaryn-Backend-Commit"]=back
        if front:
            out["X-Solqaryn-Frontend-Commit"]=front
            out["X-Solqaryn-Environment"]=env
        return out
    require(validate_headers(headers(b),headers(b,BASE),h)==(b,BASE),"Known equivalent identities rejected")
    require(validate_headers(headers(h),headers(h,h),h)==(h,h),"Exact identities rejected")
    for d,p in ((headers(b),headers(b,b)),(headers(b),headers(b,SOURCE)),(headers(b),headers(h,BASE)),
                (headers(b),headers(b,BASE,"DEV")),(headers("c"*40),headers("c"*40,BASE))):
        try:
            validate_headers(d,p,h)
        except RuntimeError:
            continue
        raise AssertionError("Invalid identity accepted")
    duplicate=headers(b,BASE)
    duplicate["X-Solqaryn-Environment"]="QA"
    try:
        validate_headers(headers(b),duplicate,h)
    except RuntimeError:
        pass
    else:
        raise AssertionError("Duplicate environment accepted")
    print("QA_EDITOR_LIVE_IDENTITY_SELF_TEST=PASS",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["self-test"]:
        self_test()
    elif sys.argv[1:]==["plan"]:
        plan()
    elif sys.argv[1:]==["identity"]:
        verify_live_identity()
    else:
        raise SystemExit("Unknown QA purchase LIVE operation")
