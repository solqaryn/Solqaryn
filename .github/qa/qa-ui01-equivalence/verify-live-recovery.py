"""Recover the LIVE-only failed gate without touching the independent residual runner."""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_ui01_live_identity import BACKEND, PROXY, REPOSITORY, git, require, single
from qa_v9_transport import request_open

BASE="7a27eb82e9ec69adfe458bf970eee22604244bae"
FILES=frozenset([".github/qa/qa-ui01-equivalence/verify-live-recovery.py",".github/workflows/qa-ui01-equivalence-live-recovery.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md"])
GUARDS=("scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md","render.yaml","Dockerfile",".dockerignore")
def api(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/"+path],text=True))
def equivalent(left,right,paths):
    subprocess.check_call(["git","merge-base","--is-ancestor",left,right])
    subprocess.check_call(["git","diff","--exit-code",left,right,"--",*paths])
def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
            os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Recuperacion LIVE con despliegue estable","QA-only recovery")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact recovery parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Exact recovery changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,".github/qa/qa-ui01-equivalence/verify.py",".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa-ui01-equivalence/qa-equivalence-residual.qa.ts",".github/qa/qa-ui01-equivalence/playwright.qa-equivalence-residual.config.ts",".github/workflows/qa-ui01-equivalence.yml"))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def plan():
    scope()
    r=api("actions/runs/47009954412")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["run_attempt"]==1 and r["event"]=="push","Exact previous run")
    j=api("actions/runs/47009954412/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs) and {143924921852,143925174102,143925174144}.issubset(jobs),"Previous job identities")
    require(jobs[143924921852]["conclusion"]=="success" and jobs[143925174102]["conclusion"]=="failure","Prior plan and failed LIVE")
    steps={x["name"]:x["conclusion"] for x in jobs[143925174102]["steps"]}
    require(steps.get("Identidad por capa, readiness y denegaciones reales")=="failure" and steps.get("Preparar navegador")=="skipped" and steps.get("Rutas protegidas y funcionalidad LIVE con cuenta QA existente")=="skipped","Exact failed step and unexecuted browser")
    # The local job is independent: never cancel or relaunch it from this workflow.
    print("QA_EQUIVALENCE_RECOVERY_PLAN=PASS prior=47009954412 local_job=143925174144 no_repeat=YES",flush=True)
def identity():
    head=scope()
    headers=[]
    for origin in (BACKEND,PROXY):
        with request_open(urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"}),20) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ok" and body.get("service")=="Solqaryn API","Health contract")
            headers.append(response.headers)
        with request_open(urllib.request.Request(origin+"/health/ready",headers={"Cache-Control":"no-cache"}),20) as response:
            body=json.load(response)
            require(response.status==200 and body.get("status")=="ready" and body.get("database")=="connected","Readiness")
    backend=single(headers[0],"X-Solqaryn-Backend-Commit")
    proxy_backend=single(headers[1],"X-Solqaryn-Backend-Commit")
    frontend=single(headers[1],"X-Solqaryn-Frontend-Commit")
    require(all(re.fullmatch(r"[a-f0-9]{40}",s) for s in (backend,frontend)) and backend==proxy_backend and single(headers[1],"X-Solqaryn-Environment")=="QA","Layer identity")
    equivalent(backend,head,("backend",*GUARDS))
    equivalent(frontend,head,("frontend",*GUARDS))
    require(any(s.get("context")=="Vercel – solqaryn_qa" and s.get("state")=="success" for s in api(f"commits/{frontend}/status").get("statuses",[])),"Vercel QA status")
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    print(f"QA_EQUIVALENCE_LAYER_IDENTITY=PASS backend={backend} frontend={frontend} head={head}",flush=True)
    return backend,frontend

def stable():
    # QA Vercel builds every QA push, including test/documentation-only changes.
    # Require the exact new frontend SHA, then consecutive identical verified pairs.
    head=os.environ["GITHUB_SHA"]
    previous=None
    count=0
    for attempt in range(18):
        current=identity()
        if current[1]==head:
            count=count+1 if current==previous else 1
            if count==3:
                print(f"QA_LIVE_STABLE_PAIR=PASS backend={current[0]} frontend={current[1]}",flush=True)
                return current
        else:
            count=0
        previous=current
        if attempt<17:
            time.sleep(10)
    raise RuntimeError("Exact frontend deployment and stable pair not observed")

def anonymous_checks(pair):
    paths=[
        "/auditoria?page=1&pageSize=25",
        "/api/periodos-contables?page=1&pageSize=20",
        "/solicitudes-compra?page=1&pageSize=10",
        "/ordenes-compra?page=1&pageSize=10",
        "/colores","/tallas","/marcas","/modelos",
        "/reportes-administrativos/resumen","/reportes-administrativos/usuarios-accesos",
        "/reportes-administrativos/roles-permisos","/reportes-administrativos/auditoria-resumen",
    ]+[f"/reportes-administrativos/exportar/{kind}?formato={fmt}" for kind in ("usuarios","roles","auditoria") for fmt in ("csv","xlsx","pdf")]
    require(len(paths)==21 and len(set(paths))==21,"Endpoint set")
    for index,path in enumerate(paths,1):
        for origin in (BACKEND,PROXY):
            try:
                with request_open(urllib.request.Request(origin+path,headers={"Cache-Control":"no-cache"}),20):
                    raise RuntimeError(f"Anonymous data exposed: check {index}")
            except urllib.error.HTTPError as err:
                try:
                    require(err.code==401,f"Unexpected anonymous status {err.code} check {index}")
                    if origin==PROXY:
                        require(single(err.headers,"X-Solqaryn-Environment")=="QA","Wrong proxy environment")
                finally:
                    err.close()
        print(f"QA_EQUIVALENCE_ANONYMOUS_{index}=PASS",flush=True)
    return identity()==pair

def anonymous():
    # Do not accept a mixed deployment as a certified set. Only restart after an
    # independently validated equivalent deployment transition, never an HTTP
    # assertion failure. Both attempts require all 42 real denials and stable SHA.
    for attempt in (1,2):
        pair=stable()
        if anonymous_checks(pair):
            print("QA_EQUIVALENCE_ANONYMOUS=PASS endpoints=21 direct_and_proxy=42",flush=True)
            return
        print("QA_EQUIVALENCE_DEPLOYMENT_TRANSITION verified_equivalent=YES",flush=True)
    raise RuntimeError("Served layers changed during both bounded public checks")

def snapshot():
    pair=stable()
    path=Path(os.environ["RUNNER_TEMP"])/"qa-ui01-live-recovery-pair.json"
    path.write_text(json.dumps({"head":os.environ["GITHUB_SHA"],"pair":list(pair)}),encoding="utf-8")
    print("QA_EQUIVALENCE_BROWSER_START=PASS",flush=True)
def finish():
    path=Path(os.environ["RUNNER_TEMP"])/"qa-ui01-live-recovery-pair.json"
    saved=json.loads(path.read_text(encoding="utf-8"))
    require(saved["head"]==os.environ["GITHUB_SHA"] and tuple(saved["pair"])==identity(),"Served layers changed during browser checks")
    print("QA_EQUIVALENCE_BROWSER_STABLE=PASS",flush=True)
def self_test():
    from unittest.mock import patch
    head="a"*40
    old="b"*40
    with patch.dict(os.environ,{"GITHUB_SHA":head}), patch("time.sleep"):
        with patch(__name__+".identity",side_effect=[(old,old),(old,head),(head,head),(head,head),(head,head)]) as mock:
            require(stable()==(head,head) and mock.call_count==5,"Stabilization must reject old frontend and reset on backend change")
        with patch(__name__+".identity",return_value=(old,old)):
            try:
                stable()
            except RuntimeError as e:
                require(str(e)=="Exact frontend deployment and stable pair not observed","Expected stability failure")
            else:
                raise AssertionError("Stale frontend accepted")
        with patch(__name__+".stable",return_value=(old,head)), patch(__name__+".anonymous_checks",side_effect=[False,True]) as checks:
            anonymous()
            require(checks.call_count==2,"Bounded equivalent transition recovery")
        with patch(__name__+".stable",return_value=(old,head)), patch(__name__+".anonymous_checks",side_effect=RuntimeError("Unexpected anonymous status")) as checks:
            try:
                anonymous()
            except RuntimeError as e:
                require(str(e)=="Unexpected anonymous status" and checks.call_count==1,"HTTP failures must never retry")
            else:
                raise AssertionError("Failed HTTP assertion accepted")
    print("QA_EQUIVALENCE_STABILITY_SELF_TEST=PASS",flush=True)
if __name__=="__main__":
    commands={"plan":plan,"anonymous":anonymous,"snapshot":snapshot,"finish":finish,"self-test":self_test}
    require(len(sys.argv)==2 and sys.argv[1] in commands,"Unknown recovery operation")
    commands[sys.argv[1]]()
