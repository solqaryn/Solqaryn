"""QA-only, exact changeset and causal proof for a new local browser case."""
import hashlib
import io
import json
import os
import runpy
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "d5a36a79a4a092f598b1c6fb8e3d3320a28fb704"
FAILED = "1a5c42c5e4d8326626ebcd6f445b6b1e93a0da05"
FAILED_RUN = 47426714828
RUN = 47424744479
ARTIFACT = 15889498452
DIGEST = "6287ef45a1f6dea0edfa711b9bd74c956bb4c58f9b86d49feb3069f1d1024f20"
FILES = frozenset([".github/qa/qa-ui01-payment-form/qa-payment-form.qa.ts",".github/qa/qa-ui01-payment-form/playwright.qa-payment-form.config.ts",".github/qa/qa-ui01-payment-form/verify.py",".github/workflows/qa-ui01-payment-form.yml","docs/evidencias/QA_UI_01_FORMULARIO_COBROS_2026-12-04.md","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","CHANGELOG_AI.md"])
RECOVERY_FILES = frozenset([".github/qa/qa-ui01-payment-form/verify.py",".github/workflows/qa-ui01-payment-form.yml","docs/evidencias/QA_UI_01_FORMULARIO_COBROS_2026-12-04.md","CHANGELOG_AI.md"])
APPROVED = {145362189580,145362350249,145364174895}
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
MARKERS = (
    "QA_PAYMENT_LOGIN=PASS profile=admin",
    "QA_PAYMENT_TENANT_GATE=PASS profile=admin tenant=1",
    "QA_PAYMENT_INVALID_AMOUNT=PASS",
    "QA_PAYMENT_LOST_RESPONSE=PASS committed=1 browser=UNCONFIRMED",
    "QA_PAYMENT_RECOVERY=PASS same_key=PASS duplicates=0",
    "QA_PAYMENT_FULL=PASS paid_projection=EXCLUDED",
    "QA_PAYMENT_ANNUL=PASS cancelled_requests=0 confirmed_requests=1 projection=RESTORED",
    "QA_PAYMENT_LOGIN=PASS profile=reader",
    "QA_PAYMENT_TENANT_GATE=PASS profile=reader tenant=1",
    "QA_PAYMENT_READER=PASS guarded_route=DENIED business_requests=0",
    "QA_PAYMENT_FORM=PASS partial=PASS recovery=PASS full=PASS cancel=PASS annul=PASS projection=PASS reader=PASS widths=16",
)

def plan():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cobros desde formulario de factura"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==FAILED
        and git("rev-parse",FAILED+"^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact QA payment form changeset")
    require(set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES,"exact original changeset")
    require(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY_FILES,"exact recovery changeset")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact cumulative changeset")
    subprocess.check_call(["git","diff","--check",FAILED,head])
    subprocess.check_call(["git","diff","--check",BASE,head])
    failed=api(f"actions/runs/{FAILED_RUN}")
    require(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["status"]=="completed"
        and failed["conclusion"]=="failure" and failed["run_attempt"]==1 and failed["event"]=="push","exact failed predecessor")
    fj=api(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    failed_jobs={x["id"]:x for x in fj["jobs"]}
    require(fj["total_count"]==len(failed_jobs)==3
        and set(failed_jobs)=={145369031783,145369183683,145369186242}
        and all(x["status"]=="completed" for x in failed_jobs.values())
        and failed_jobs[145369031783]["conclusion"]=="failure"
        and failed_jobs[145369183683]["conclusion"]=="failure"
        and failed_jobs[145369186242]["conclusion"]=="skipped","failed predecessor jobs; browser not executed")
    failed_steps={x["name"]:x["conclusion"] for x in failed_jobs[145369031783]["steps"]}
    require(failed_steps.get("Scope Lock y evidencia causal CxC")=="failure","exact predecessor failing step")
    equivalent(BASE,head,("frontend","backend",*GUARDS,".github/qa/qa-ui01-cxc-integral",
        ".github/qa/qa-ui01-equivalence",".github/workflows/qa-ui01-cxc-integral.yml",
        ".github/workflows/qa-ui01-cxc-live.yml",".github/workflows/qa-ui01-cierre-unico.yml",
        ".github/workflows/qa-ci.yml",".github/qa/qa_catalog_recovery.py",".github/qa/qa_ui01_live_identity.py"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="success" and r["run_attempt"]==1 and r["event"]=="push","approved prior LIVE run")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)==APPROVED
        and all(x["status"]=="completed" and x["conclusion"]=="success" for x in jobs.values()),"three approved LIVE jobs")
    for i,names in ((145362189580,("Scope Lock y evidencia causal aprobada",)),
        (145362350249,("Fijar identidad exacta antes del navegador","Cuentas por cobrar autenticadas - lectura y recuperacion",
            "Comprobar estabilidad causal final","Publicar únicamente resultados sin datos de negocio")),
        (145364174895,("Cierre obligatorio del alcance LIVE",))):
        steps={s["name"]:s["conclusion"] for s in jobs[i]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior mandatory LIVE step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"prior authenticated report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxc-live-results.json"],"exact prior report member")
        report=json.loads(archive.read(archive.namelist()[0]))
    validator=runpy.run_path(".github/qa/qa-ui01-equivalence/verify-cxc-live.py")["validate_report"]
    validator(report,BASE)
    require(report["population"]=="EMPTY","exact observed LIVE population")
    print("QA_PAYMENT_CAUSAL=PASS prior_live=3 population=EMPTY application=IDENTICAL",flush=True)

def junit(path):
    root=ET.parse(path).getroot()
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1"
        and all(root.get(k)=="0" for k in ("errors","failures","skipped")) and len(cases)==1
        and cases[0].get("name")=="real payment form lost response recovery and annulment"
        and all(cases[0].find(k) is None for k in ("error","failure","skipped")),"exact successful browser case")
    out=(cases[0].findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in MARKERS)
        and [l for l in out if l.startswith("QA_PAYMENT_VIEWPORT=PASS width=")]
        ==["QA_PAYMENT_VIEWPORT=PASS width="+str(w) for w in WIDTHS],"complete payment markers")
    print("QA_PAYMENT_JUNIT=PASS cases=1 widths=16",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":
        junit(sys.argv[2])
    else:
        raise RuntimeError("unknown verification command")
