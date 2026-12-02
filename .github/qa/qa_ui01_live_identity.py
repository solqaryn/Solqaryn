"""QA-only deployment identity, including one explicitly proven post-V10 equivalent tree."""
import json
import os
import re
import subprocess
import sys
import urllib.request
from qa_v9_transport import request_open

POST_V10_BASE = "b5ec1209c823cf085bb68b4c3101a3a2c441476e"
POST_V10_FILES = frozenset((
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    ".github/qa/qa-ui01-live-auth.py",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    ".github/qa/qa_ui01_live_identity.py",
    "docs/evidencias/QA_UI_01_V10_APLICACION_CERTIFICACION_2026-12-01.md",
))
REPOSITORY = "solqaryn/Solqaryn"
BACKEND = "https://solqaryn.onrender.com"
PROXY = "https://solqarynqa-nu.vercel.app/api"

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def verify_post_v10_tree(head):
    require(git("rev-parse", "HEAD")==head and git("rev-parse", "HEAD^")==POST_V10_BASE,
            "Post-V10 parent or HEAD mismatch")
    changed = set(git("diff","--name-only",POST_V10_BASE,head).splitlines())
    require(changed==POST_V10_FILES,"Post-V10 runtime equivalence not proven")
    subprocess.check_call(["git","diff","--check",POST_V10_BASE,head])
    return POST_V10_BASE

def allowed_shas():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1",
            "QA one-shot identity required")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head,
            "Invalid QA HEAD")
    allowed={head}
    equivalent=os.environ.get("QA_EQUIVALENT_SHA","")
    if equivalent:
        require(equivalent==POST_V10_BASE and os.environ.get("GITHUB_EVENT_NAME")=="push",
                "Unapproved equivalent deployment")
        allowed.add(verify_post_v10_tree(head))
    return allowed

def single(headers,key):
    values=headers.get_all(key,[])
    require(len(values)==1,"Missing or duplicate "+key)
    return values[0].strip()

def validate_headers(direct, proxied, allowed):
    backend=single(direct,"X-Solqaryn-Backend-Commit")
    proxy_backend=single(proxied,"X-Solqaryn-Backend-Commit")
    frontend=single(proxied,"X-Solqaryn-Frontend-Commit")
    require(backend in allowed and proxy_backend==backend and frontend in allowed,
            "Deployed SHA or direct/proxy equivalence mismatch")
    require(single(proxied,"X-Solqaryn-Environment")=="QA","Wrong proxy environment")
    return backend,frontend

def verify_live_identity():
    allowed=allowed_shas()
    headers=[]
    for origin in (BACKEND,PROXY):
        req=urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"})
        with request_open(req,timeout=20) as response:
            require(response.status==200,"Health status mismatch")
            health=json.load(response)
            require(health.get("status")=="ok" and health.get("service")=="Solqaryn API","Health contract mismatch")
            headers.append(response.headers)
    backend,frontend=validate_headers(*headers,allowed)
    return backend,frontend

def self_test():
    from email.message import Message
    a,b,c="a"*40,"b"*40,"c"*40
    def headers(back,front=None,env="QA"):
        h=Message()
        h["X-Solqaryn-Backend-Commit"]=back
        if front:
            h["X-Solqaryn-Frontend-Commit"]=front
            h["X-Solqaryn-Environment"]=env
        return h
    require(validate_headers(headers(a),headers(a,b),{a,b})==(a,b),"Equivalent identity rejected")
    require(validate_headers(headers(a),headers(a,a),{a})==(a,a),"Exact identity rejected")
    for direct,proxy,allowed in ((headers(a),headers(b,a),{a,b}),
                                 (headers(a),headers(a,c),{a,b}),
                                 (headers(c),headers(c,a),{a,b}),
                                 (headers(a),headers(a,b,"DEV"),{a,b}),
                                 (headers(a),headers(a,b),{a})):
        try:
            validate_headers(direct,proxy,allowed)
        except RuntimeError:
            continue
        raise AssertionError("Invalid identity accepted")
    duplicate=headers(a,b)
    duplicate["X-Solqaryn-Environment"]="QA"
    try:
        validate_headers(headers(a),duplicate,{a,b})
    except RuntimeError:
        pass
    else:
        raise AssertionError("Duplicate identity header accepted")
    print("QA_UI01_IDENTITY_SELF_TEST=PASS",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["self-test"]:
        self_test()
    elif not sys.argv[1:]:
        backend,frontend=verify_live_identity()
        status=json.loads(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/commits/{frontend}/status"],text=True))
        require(any(x.get("context")=="Vercel – solqaryn_qa" and x.get("state")=="success"
                    for x in status.get("statuses",[])),"Vercel QA status not approved")
        print(f"QA_DEPLOYED_BOTH_SHA=PASS backend={backend} frontend={frontend} head={os.environ['GITHUB_SHA']}",flush=True)
    else:
        raise SystemExit("Unknown identity operation")
