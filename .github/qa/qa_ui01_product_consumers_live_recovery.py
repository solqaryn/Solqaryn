"""One-shot QA product LIVE recovery; exact causal and per-layer equivalence.

No business writes, no credentials, no changes to the existing general identity gate.
An old frontend SHA is never accepted merely because the backend is equivalent.
"""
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

CAUSAL = "ca80ef86e19fcca5bfe7ddd8dca4325f3d0cccc3"
FAILED_RECOVERY = "377069704babfaececdb4a690eac318bf6673899"
FAILED_RECOVERY_RUN = 46909565830
FIX_FILES = frozenset((
    ".github/qa/qa_ui01_product_consumers_live_recovery.py",
    ".github/workflows/qa-ui01-product-consumers-live-recovery.yml",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_CERTIFICACION_LOCAL_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_2026-12-02.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "CHANGELOG_AI.md",
))
PREVIOUS_BACKEND = "afa65622659d402390e8086e3a58e1ceb79ce6d7"
PRIOR_RUN = 46898073948
ARTIFACT = 15614456834
DIGEST = "c2af9a8fb835f5f7c53a91b57111eb11aade0ec1dedd6103e056618220bc2568"
RECOVERY_FILES = frozenset((
    ".github/qa/qa-ui01-product-consumers-live.py",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_2026-12-02.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    ".github/qa/qa_ui01_product_consumers_live_recovery.py",
    ".github/workflows/qa-ui01-product-consumers-live-recovery.yml",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_CERTIFICACION_LOCAL_2026-12-02.md",
))
CAUSAL_FILES = frozenset((
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/qa/qa-ui01-product-consumers-live.mjs",
    ".github/qa/qa-ui01-product-consumers-live.py",
    ".github/qa/qa-ui01-product-consumers/playwright.qa-product-consumers.config.ts",
    ".github/qa/qa-ui01-product-consumers/qa-product-consumers.qa.ts",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    ".github/workflows/qa-ui01-product-consumers.yml",
    "CHANGELOG_AI.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md",
    "docs/evidencias/QA_UI_01_CONSUMIDORES_PRODUCTOS_2026-12-02.md",
    "docs/evidencias/QA_UI_01_FORMULARIO_PRODUCTOS_CERTIFICACION_2026-12-02.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_RESIDUAL_CATALOGOS_PLAN_2026-12-01.md",
    "frontend/src/app/features/productos/producto-combination-generator.component.html",
    "frontend/src/app/features/productos/producto-combination-generator.component.ts",
    "frontend/src/app/features/productos/producto-variantes.component.html",
    "frontend/src/app/features/productos/producto-variantes.component.ts",
))

def api(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/"+path],text=True))

def changed(a,b):
    return set(git("diff","--name-only",a,b).splitlines())

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY and
            os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and
            os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("QA_PRODUCT_LIVE_RECOVERY")=="1",
            "QA product LIVE recovery identity")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head and
            git("rev-parse","HEAD^")==FAILED_RECOVERY and
            git("rev-parse",FAILED_RECOVERY+"^")==CAUSAL and git("rev-parse",CAUSAL+"^")==PREVIOUS_BACKEND,
            "Exact corrective parent chain required")
    require(changed(FAILED_RECOVERY,head)==FIX_FILES and
            changed(CAUSAL,FAILED_RECOVERY)==RECOVERY_FILES and
            changed(CAUSAL,head)==RECOVERY_FILES and changed(PREVIOUS_BACKEND,CAUSAL)==CAUSAL_FILES,
            "Unexpected changeset, equivalence not proven")
    subprocess.check_call(["git","diff","--check",CAUSAL,head])
    # Dockerfile copies only backend/. Preserve all source/build inputs, infra and scope.
    subprocess.check_call(["git","diff","--exit-code",PREVIOUS_BACKEND,head,"--","backend",".dockerignore","render.yaml","scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    subprocess.check_call(["git","diff","--exit-code",CAUSAL,head,"--","frontend","backend","render.yaml","scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    return head

def verify_prior():
    head=scope()
    failed=api(f"actions/runs/{FAILED_RECOVERY_RUN}")
    require(failed["head_sha"]==FAILED_RECOVERY and failed["head_branch"]=="qa" and
            failed["status"]=="completed" and failed["conclusion"]=="failure" and failed["run_attempt"]==1 and
            failed["event"]=="push","Failed recovery identity mismatch")
    failed_data=api(f"actions/runs/{FAILED_RECOVERY_RUN}/jobs?per_page=100")
    require(failed_data["total_count"]==len(failed_data["jobs"])==3,"Incomplete failed recovery jobs")
    failed_jobs={j["id"]:j for j in failed_data["jobs"]}
    require({i:j["conclusion"] for i,j in failed_jobs.items()}=={
        143560961120:"failure",143561225022:"failure",143561227026:"skipped"},
        "Previous recovery did not stop before LIVE")
    failed_steps={s["name"]:s["conclusion"] for s in failed_jobs[143560961120]["steps"]}
    require(failed_steps.get("Scope Lock, pruebas negativas de identidad y evidencia causal")=="failure",
            "Unexpected failed recovery stage")
    print("QA_PRODUCT_RECOVERY_PREDECESSOR=PASS prior=46909565830 live_not_started=YES",flush=True)
    run=api(f"actions/runs/{PRIOR_RUN}")
    require(run["head_sha"]==CAUSAL and run["head_branch"]=="qa" and run["status"]=="completed" and
            run["conclusion"]=="failure" and run["run_attempt"]==1,"Original causal run mismatch")
    data=api(f"actions/runs/{PRIOR_RUN}/jobs?per_page=100")
    require(data["total_count"]==len(data["jobs"])==14,"Original jobs incomplete")
    jobs={j["id"]:j for j in data["jobs"]}
    require({i for i,j in jobs.items() if j["conclusion"]=="success"}=={143519788931,143519975545} and
            {i for i,j in jobs.items() if j["conclusion"]=="failure"}=={143523073388,143545662128,143545739487} and
            all(j["conclusion"] in ("success","failure","skipped") for j in jobs.values()),"Unexpected original conclusions")
    local={s["name"]:s["conclusion"] for s in jobs[143519975545]["steps"]}
    require(all(local.get(s)=="success" for s in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
            "Preparar navegador y frontend local","Ejecutar solo los cuatro casos fallidos","Publicar evidencia individual residual")),
            "Local unit/build/browser evidence not approved")
    live={s["name"]:s["conclusion"] for s in jobs[143523073388]["steps"]}
    require(live.get("Scope y esperar SHA QA exacto y readiness")=="failure" and
            live.get("Validar consumidores desplegados sin escrituras de negocio")=="skipped" and
            live.get("Comprobar revocación independiente")=="success","Previous LIVE was not stopped before IAM")
    artifact=api(f"actions/artifacts/{ARTIFACT}")
    require(not artifact["expired"] and artifact["size_in_bytes"]==582 and artifact["digest"]=="sha256:"+DIGEST and
            artifact["workflow_run"]["id"]==PRIOR_RUN and artifact["workflow_run"]["head_sha"]==CAUSAL and
            artifact["workflow_run"]["head_branch"]=="qa","Prior JUnit artifact mismatch")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"])
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"Prior artifact digest mismatch")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        paths=[n for n in z.namelist() if n.endswith("qa-product-consumers-results.xml")]
        require(len(paths)==1,"Prior JUnit missing")
        cases=list(ET.fromstring(z.read(paths[0])).iter("testcase"))
    widths=(320,412,768,1920)
    expected={f"residual {w} /productos formulario modal y selectores activos por empresa" for w in widths}
    expected|={f"consumers {w} {name}" for w in widths for name in ("generador de combinaciones persistidas","administrador de variantes persistidas")}
    require(len(cases)==12 and {c.attrib.get("name") for c in cases}==expected and
            all(c.find("failure") is None and c.find("error") is None and c.find("skipped") is None for c in cases),
            "Prior individual browser results incomplete")
    print("QA_PRODUCT_LIVE_RECOVERY_CAUSAL=PASS prior=46898073948 browser=12 unit=4 runtime_unchanged=YES",flush=True)
    return head

def validate_headers(direct,proxied,head):
    b=single(direct,"X-Solqaryn-Backend-Commit")
    pb=single(proxied,"X-Solqaryn-Backend-Commit")
    f=single(proxied,"X-Solqaryn-Frontend-Commit")
    # Separate allowlists only after the exact tree proof. No old frontend.
    require(b in {PREVIOUS_BACKEND,CAUSAL,FAILED_RECOVERY,head} and pb==b,
            "Unproven direct/proxy backend identity")
    require(f in {CAUSAL,FAILED_RECOVERY,head},"Unproven frontend identity")
    require(single(proxied,"X-Solqaryn-Environment")=="QA","Wrong proxy environment")
    return b,f

def verify_live_identity():
    head=scope()
    headers=[]
    for origin in (BACKEND,PROXY):
        req=urllib.request.Request(origin+"/health",headers={"Cache-Control":"no-cache"})
        with request_open(req,timeout=20) as response:
            require(response.status==200,"Health status mismatch")
            body=json.load(response)
            require(body.get("status")=="ok" and body.get("service")=="Solqaryn API","Health contract mismatch")
            headers.append(response.headers)
    b,f=validate_headers(*headers,head)
    status=api(f"commits/{f}/status")
    require(any(x.get("context")=="Vercel – solqaryn_qa" and x.get("state")=="success"
                for x in status.get("statuses",[])),"Vercel QA status not approved")
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed during identity read")
    print(f"QA_PRODUCT_LAYER_IDENTITY=PASS backend={b} frontend={f} head={head}",flush=True)
    return b,f

def self_test():
    head="a"*40
    unrelated="b"*40
    def headers(b,f=None,env="QA"):
        h=Message()
        h["X-Solqaryn-Backend-Commit"]=b
        if f is not None:
            h["X-Solqaryn-Frontend-Commit"]=f
            h["X-Solqaryn-Environment"]=env
        return h
    for b,f in ((PREVIOUS_BACKEND,CAUSAL),(PREVIOUS_BACKEND,FAILED_RECOVERY),
                (PREVIOUS_BACKEND,head),(CAUSAL,CAUSAL),(FAILED_RECOVERY,head),(head,head)):
        require(validate_headers(headers(b),headers(b,f),head)==(b,f),"Valid layer identity rejected")
    for direct,proxy in ((headers(PREVIOUS_BACKEND),headers(PREVIOUS_BACKEND,PREVIOUS_BACKEND)),
                         (headers(PREVIOUS_BACKEND),headers(CAUSAL,head)),
                         (headers(unrelated),headers(unrelated,head)),
                         (headers(PREVIOUS_BACKEND),headers(PREVIOUS_BACKEND,unrelated)),
                         (headers(PREVIOUS_BACKEND),headers(PREVIOUS_BACKEND,head,"DEV"))):
        try:
            validate_headers(direct,proxy,head)
        except RuntimeError:
            continue
        raise AssertionError("Invalid layer identity accepted")
    duplicate=headers(PREVIOUS_BACKEND,head)
    duplicate["X-Solqaryn-Frontend-Commit"]=head
    try:
        validate_headers(headers(PREVIOUS_BACKEND),duplicate,head)
    except RuntimeError:
        pass
    else:
        raise AssertionError("Duplicate header accepted")
    print("QA_PRODUCT_LAYER_IDENTITY_SELF_TEST=PASS",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["self-test"]:
        self_test()
    elif sys.argv[1:]==["plan"]:
        verify_prior()
    elif sys.argv[1:]==["identity"]:
        verify_live_identity()
    else:
        raise SystemExit("Unknown recovery operation")
