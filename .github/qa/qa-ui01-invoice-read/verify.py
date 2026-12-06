"""Validate causal evidence and new invoice read case."""
import hashlib
import io
import os
import runpy
import subprocess
import sys
import tempfile
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "9d18a12b32481f72a416c6d8d6e89624f55e1b04"
RUN = 47696123916
ARTIFACT = 16006767865
DIGEST = "f9815d351616d0638ab3ff11f2839a3d235ca8fb88f488f7d731bff9ace8b733"
FILES = frozenset(["frontend/src/app/features/facturas/factura-view.component.ts","frontend/src/app/features/facturas/factura-view.component.html","frontend/src/app/features/facturas/factura-view.component.scss",".github/qa/qa-ui01-invoice-read/qa-invoice-read.qa.ts",".github/qa/qa-ui01-invoice-read/playwright.qa-invoice-read.config.ts",".github/qa/qa-ui01-invoice-read/verify.py",".github/workflows/qa-ui01-invoice-read.yml","docs/evidencias/QA_UI_01_LECTURA_FACTURA_2026-12-06.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","docs/evidencias/QA_UI_01_VISTA_FACTURA_2026-12-04.md"])
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
MARKERS = (
    "QA_INVOICE_READ_ANONYMOUS_GUARD=PASS profile=admin tenant_intent=ABSENT business_requests=0",
    "QA_INVOICE_READ_LOGIN=PASS profile=admin",
    "QA_INVOICE_READ_TENANT_GATE=PASS profile=admin tenant=1",
    "QA_INVOICE_READ_NOT_FOUND=PASS real_404=PASS hidden_actions=PASS",
    "QA_INVOICE_READ_TRANSPORT=PASS loading=PASS keyboard_retry=PASS real_recovery=PASS",
    "QA_INVOICE_READ_CORRUPTION=PASS invalid_envelopes=6 real_recoveries=6",
    "QA_INVOICE_READ_SECURITY=PASS forbidden=PASS hidden_actions=PASS invoice_unchanged=PASS writes=0",
    "QA_INVOICE_READ=PASS real_404=PASS transport=PASS corrupt=6 widths=16 recovery=PASS",
)
def plan():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Lectura y recuperacion de factura"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact QA read identity")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact scoped invoice read changes")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("backend",*GUARDS,".github/qa/qa-ui01-invoice-view",".github/workflows/qa-ui01-invoice-view.yml",
        ".github/qa/qa-ui01-payment-online",".github/workflows/qa-ui01-payment-online.yml",".github/qa/qa-ui01-payment-form",".github/workflows/qa-ui01-payment-form.yml"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="success" and r["run_attempt"]==1 and r["event"]=="push","prior invoice certification")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)=={146229390309,146229507164,146230520947}
        and all(x["status"]=="completed" and x["conclusion"]=="success" for x in jobs.values()),"three prior approved jobs")
    for i,names in ((146229390309,("Scope Lock y evidencia causal de factura",)),
        (146229507164,("Scope y credenciales desechables","Ejecutar exclusivamente vista y exportacion de factura","Publicar evidencia individual de cierre")),
        (146230520947,("Cierre obligatorio de vista de factura",))):
        steps={s["name"]:s["conclusion"] for s in jobs[i]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior mandatory invoice step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior invoice artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"prior invoice artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive, tempfile.TemporaryDirectory() as temp:
        require(archive.namelist()==["qa-invoice-view-results.xml"],"exact prior invoice artifact member")
        report=Path(temp)/archive.namelist()[0]
        report.write_bytes(archive.read(archive.namelist()[0]))
        runpy.run_path(".github/qa/qa-ui01-invoice-view/verify.py")["junit"](report)
    print("QA_INVOICE_READ_CAUSAL=PASS prior_invoice=3 prior_pdf=7 prior_widths=32 backend=IDENTICAL",flush=True)

def junit(path):
    root=ET.parse(path).getroot()
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1"
        and all(root.get(k)=="0" for k in ("errors","failures","skipped")) and len(cases)==1
        and cases[0].get("name")=="invoice read recovery and fail closed invalid documents"
        and all(cases[0].find(k) is None for k in ("error","failure","skipped")),"exact successful invoice read case")
    out=(cases[0].findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in MARKERS),"all mandatory read recovery markers")
    require([l for l in out if l.startswith("QA_INVOICE_READ_VIEWPORT=PASS width=")]==
        ["QA_INVOICE_READ_VIEWPORT=PASS width="+str(w) for w in WIDTHS],"16 exact responsive checks")
    print("QA_INVOICE_READ_JUNIT=PASS cases=1 corrupt=6 widths=16",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":
        junit(sys.argv[2])
    else:
        raise RuntimeError("unknown verification command")
