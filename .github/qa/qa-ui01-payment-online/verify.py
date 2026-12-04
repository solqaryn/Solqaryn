"""QA-only payment online scope and evidence. Prior manual payment is not replayed."""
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

BASE = "30a5779fbd487b91712c0021e58137b8ebcc1f3b"
APPROVED = "13325805bf3c83618e1e324790a3a329186038e3"
RUN = 47429236207
ARTIFACT = 15893016971
DIGEST = "faa1b36ae4bc7e64250454b6aaba430155213f2ef7d9ec33f40c9f4d9fedf64e"
FILES = frozenset(["frontend/src/app/features/facturas/factura-pagos.component.ts","frontend/src/app/features/facturas/factura-pagos.component.spec.ts",".github/qa/qa-ui01-payment-online/qa-payment-online.qa.ts",".github/qa/qa-ui01-payment-online/playwright.qa-payment-online.config.ts",".github/qa/qa-ui01-payment-online/verify.py",".github/workflows/qa-ui01-payment-online.yml","docs/evidencias/QA_UI_01_PAGOS_ONLINE_2026-12-04.md","CHANGELOG_AI.md"])
DOCS = frozenset(["CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_FORMULARIO_COBROS_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md"])
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
MARKERS = (
    "QA_ONLINE_LOGIN=PASS profile=admin",
    "QA_ONLINE_TENANT_GATE=PASS profile=admin tenant=1",
    "QA_ONLINE_UNCONFIGURED=PASS invalid_amounts=4 writes=0",
    "QA_ONLINE_HISTORY=PASS states=3 filters=4 https_only=PASS",
    "QA_ONLINE_RECOVERY=PASS loading=PASS transport=PASS corrupt=4",
    "QA_ONLINE_ISOLATION=PASS cross_tenant=DENIED reader_write=DENIED invoice_unchanged=PASS",
    "QA_ONLINE_LOGIN=PASS profile=reader",
    "QA_ONLINE_TENANT_GATE=PASS profile=reader tenant=1",
    "QA_ONLINE_READER=PASS guarded_route=DENIED business_requests=0",
    "QA_ONLINE_FORM=PASS provider_unconfigured=PASS persisted_history=PASS filters=PASS recovery=PASS isolation=PASS widths=16",
)
def plan():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Pagos online de factura"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and git("rev-parse",BASE+"^")==APPROVED and api("branches/qa")["commit"]["sha"]==head,"exact QA online changeset")
    require(set(git("diff","--name-only",APPROVED,BASE).splitlines())==DOCS,"exact approved documentary delta")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact online files")
    subprocess.check_call(["git","diff","--check",APPROVED,BASE])
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APPROVED,BASE,("frontend","backend",*GUARDS,".github"))
    equivalent(BASE,head,("backend",*GUARDS,".github/qa/qa-ui01-payment-form",".github/workflows/qa-ui01-payment-form.yml"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==APPROVED and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1 and r["event"]=="push","approved payment run")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)=={145377846207,145378022659,145380366301}
        and all(x["status"]=="completed" and x["conclusion"]=="success" for x in jobs.values()),"three approved jobs")
    for i,names in ((145377846207,("Scope Lock y evidencia causal CxC",)),
        (145378022659,("Scope y credenciales desechables","Ejecutar exclusivamente formulario de cobros","Publicar evidencia individual de cierre")),
        (145380366301,("Cierre obligatorio del formulario de cobros",))):
        steps={s["name"]:s["conclusion"] for s in jobs[i]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior mandatory payment step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN and a["workflow_run"]["head_sha"]==APPROVED and a["workflow_run"]["head_branch"]=="qa","prior artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"prior report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive, tempfile.TemporaryDirectory() as temp:
        require(archive.namelist()==["qa-payment-form-results.xml"],"exact prior report member")
        report=Path(temp)/archive.namelist()[0]
        report.write_bytes(archive.read(archive.namelist()[0]))
        runpy.run_path(".github/qa/qa-ui01-payment-form/verify.py")["junit"](report)
    print("QA_ONLINE_CAUSAL=PASS prior_manual=3 backend=IDENTICAL",flush=True)

def junit(path):
    root=ET.parse(path).getroot()
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1"
        and all(root.get(k)=="0" for k in ("errors","failures","skipped")) and len(cases)==1
        and cases[0].get("name")=="online payment real rejection, persisted filters, recovery and tenant boundaries"
        and all(cases[0].find(k) is None for k in ("error","failure","skipped")),"exact successful browser case")
    out=(cases[0].findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in MARKERS)
        and [l for l in out if l.startswith("QA_ONLINE_VIEWPORT=PASS width=")]
        ==["QA_ONLINE_VIEWPORT=PASS width="+str(w) for w in WIDTHS],"complete online markers")
    print("QA_ONLINE_JUNIT=PASS cases=1 widths=16",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":
        junit(sys.argv[2])
    else:
        raise RuntimeError("unknown verification command")
