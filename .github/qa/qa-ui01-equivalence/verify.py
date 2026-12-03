"""Read-only QA deployment provenance and causal local evidence."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_ui01_live_identity import BACKEND, PROXY, REPOSITORY, git, require, single
from qa_v9_transport import request_open

BASE = "da39f483382cf6031598e33d836bfa9325649991"
APP = "bdc546c8ade0f0910fcaa3a15a5e71be2243cd5d"
CERT = "3f98bc34cb42102d35b7933f4c518ffff6872c1e"
FILES = frozenset([".github/qa/qa-ui01-equivalence/verify.py",".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa-ui01-equivalence/qa-equivalence-residual.qa.ts",".github/qa/qa-ui01-equivalence/playwright.qa-equivalence-residual.config.ts",".github/workflows/qa-ui01-equivalence.yml","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md"])
GUARDS = ("scripts", ".agents", "AGENTS.md", "docs/PROJECT_SCOPE_LOCK.md", "render.yaml", "Dockerfile", ".dockerignore")
def api(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/"+path],text=True))
def equivalent(left,right,paths):
    subprocess.check_call(["git","merge-base","--is-ancestor",left,right])
    subprocess.check_call(["git","diff","--exit-code",left,right,"--",*paths])
def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
            os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Equivalencia desplegada y recuperacion de nueve interfaces","QA-only identity")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE,"Exact parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APP,head,("frontend","backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"]==head,"Current QA HEAD")
    return head
def plan():
    scope()
    for run,sha,expected in (
        (46993713325,CERT,{143867295846,143867483809,143869783119}),
        (46963857094,"4de60d75ebd031f1f03fe0d3f9624c8f22be6308",{143759149079,143759339053,143762431721}),
        (46960065484,"4f7c760780edbceaa5640e37a5aa9f0f1b0b193f",{143745247011,143745554452,143748435327})):
        r=api(f"actions/runs/{run}")
        require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,"Prior causal run")
        jobs=api(f"actions/runs/{run}/jobs?per_page=100")
        require(jobs["total_count"]==len(jobs["jobs"]) and {j["id"] for j in jobs["jobs"] if j["conclusion"]=="success"}==expected and all(j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),"Prior required jobs")
    for aid,rid,sha,digest,filename,expected in (
      (15664673965,46993713325,CERT,"9abf7cc44d680ebac070dd3b94c19bd32f1ac6c18d584c4a6949e7a2b3e43b52","qa-administration-results.xml",{"administration reportes recuperacion filtros y nueve exportaciones"}),
      (15650605996,46963857094,"4de60d75ebd031f1f03fe0d3f9624c8f22be6308","3f46dc1f2534099b1fcdf6bfe0aa4c05a6a8b3658477a2592c9a355404bb1c12","qa-purchase-lifecycle-results.xml",{"purchase-lifecycle ordenes tabla poblada y decisiones reales","purchase-lifecycle solicitudes tabla poblada y decisiones reales"})):
        a=api(f"actions/artifacts/{aid}")
        require(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==rid and a["workflow_run"]["head_sha"]==sha and a["workflow_run"]["head_branch"]=="qa","Artifact provenance")
        blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{aid}/zip"])
        require(hashlib.sha256(blob).hexdigest()==digest,"Artifact bytes")
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            files=z.namelist()
            require(len(files)==1 and files[0].endswith(filename),"JUnit file")
            cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
        require(len(cases)==len(expected) and {c.attrib["name"] for c in cases}==expected and all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"Green JUnit cases")
    print("QA_EQUIVALENCE_CAUSAL=PASS",flush=True)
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
def anonymous():
    before=identity()
    paths=[
        "/auditoria?page=1&pageSize=25",
        "/api/periodos-contables?page=1&pageSize=20",
        "/solicitudes-compra?page=1&pageSize=10",
        "/ordenes-compra?page=1&pageSize=10",
        "/colores","/tallas","/marcas","/modelos",
        "/reportes-administrativos/resumen","/reportes-administrativos/usuarios-accesos",
        "/reportes-administrativos/roles-permisos","/reportes-administrativos/auditoria-resumen",
    ]+[f"/reportes-administrativos/exportar/{kind}?formato={fmt}" for kind in ("usuarios","roles","auditoria") for fmt in ("csv","xlsx","pdf")]
    for index,path in enumerate(paths,1):
        for origin in (BACKEND,PROXY):
            try:
                with request_open(urllib.request.Request(origin+path,headers={"Cache-Control":"no-cache"}),20):
                    raise RuntimeError(f"Anonymous data exposed: check {index}")
            except urllib.error.HTTPError as err:
                require(err.code==401,f"Unexpected anonymous status {err.code} check {index}")
                if origin==PROXY:
                    require(single(err.headers,"X-Solqaryn-Environment")=="QA","Wrong proxy environment")
                err.close()
        print(f"QA_EQUIVALENCE_ANONYMOUS_{index}=PASS",flush=True)
    require(identity()==before,"Served layers changed during public checks")
    print(f"QA_EQUIVALENCE_ANONYMOUS=PASS endpoints={len(paths)} direct_and_proxy=42",flush=True)
if __name__=="__main__":
    if sys.argv[1:]==["plan"]: plan()
    elif sys.argv[1:]==["identity"]: identity()
    elif sys.argv[1:]==["anonymous"]: anonymous()
    else: raise SystemExit("Unknown operation")
