"""QA-only invoice view certification; retain approved online and general runs."""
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

BASE = "8443281dcf04fe5b3d4f5de706f414fafd686552"
GENERAL = "17e8463f1582908523d44e5c28bfbd9cdcf19ac7"
FAILED = "592e1d0f4855f9c06b4093371ab1995e46933fe8"
FAILED_RUN = 47444379526
FAILED_ARTIFACT = 15898358850
FAILED_DIGEST = "4d02b2dad977a5ed681c4aa47ee82c5dca61796d95c483e999d50a0673017aa1"
RECOVERY_FILES = frozenset([".github/qa/qa-ui01-invoice-view/qa-invoice-view.qa.ts",".github/qa/qa-ui01-invoice-view/verify.py",".github/qa/qa-ui01-invoice-view/playwright.qa-invoice-view.config.ts",".github/workflows/qa-ui01-invoice-view.yml","docs/evidencias/QA_UI_01_VISTA_FACTURA_2026-12-04.md","CHANGELOG_AI.md"])
LOGIN_FAILED = "97d828f86e4136e76d2e1a50b2717a3f73bd60a7"
LOGIN_FAILED_RUN = 47445587001
LOGIN_FAILED_ARTIFACT = 15898439617
LOGIN_FAILED_DIGEST = "880a4d1865e04a5f684606b37acd3afe3d72281d296fa8640ad8d1913acbc336"
LOGIN_RECOVERY_FILES = frozenset([".github/qa/qa-ui01-invoice-view/qa-invoice-view.qa.ts",".github/qa/qa-ui01-invoice-view/verify.py",".github/workflows/qa-ui01-invoice-view.yml","docs/evidencias/QA_UI_01_VISTA_FACTURA_2026-12-04.md","CHANGELOG_AI.md"])
RUN = 47434153659
GENERAL_RUN = 47432571639
ARTIFACT = 15895092644
DIGEST = "2f48d4855bc5c74e13b4a46ac5ab6909bffa1f867bccd4e31a2d364749ed0773"
FILES = frozenset([".github/qa/qa-ui01-invoice-view/qa-invoice-view.qa.ts",".github/qa/qa-ui01-invoice-view/playwright.qa-invoice-view.config.ts",".github/qa/qa-ui01-invoice-view/verify.py",".github/workflows/qa-ui01-invoice-view.yml","docs/evidencias/QA_UI_01_VISTA_FACTURA_2026-12-04.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_FORMULARIO_COBROS_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","docs/evidencias/QA_UI_01_PAGOS_ONLINE_2026-12-04.md"])
PRIOR_RECOVERY = frozenset([".github/qa/qa-ui01-payment-online/qa-payment-online.qa.ts",".github/qa/qa-ui01-payment-online/verify.py",".github/workflows/qa-ui01-payment-online.yml","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_PAGOS_ONLINE_2026-12-04.md"])
GENERAL_OK = set([145389376610,145389517114,145389517152,145389517307,145389517316,145389517318,145389517400,145389517415,145389517418,145399111535])
GENERAL_SKIPPED = set([145389518226,145389518412,145389518419,145389518608,145389518643,145389518791,145389518974,145389518990,145389519118,145389519325,145389519350,145389519634,145399112063,145399112284,145399112557,145399112750])
FORMATS = ["a4","carta","legal","oficio","a5","pos58","pos80"]
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
MARKERS = (
    "QA_INVOICE_LOGIN=PASS profile=admin",
    "QA_INVOICE_TENANT_GATE=PASS profile=admin tenant=1",
    "QA_INVOICE_DETAIL=PASS loading=PASS persisted=PASS lines=PASS total=PASS",
    "QA_INVOICE_EXPORT=PASS real_files=7 rejected_format=PASS retry=PASS private=PASS",
    "QA_INVOICE_NAVIGATION=PASS history=PASS payment_link=PASS preference=PASS",
    "QA_INVOICE_LOGIN=PASS profile=reader",
    "QA_INVOICE_TENANT_GATE=PASS profile=reader tenant=1",
    "QA_INVOICE_SECURITY=PASS tenant=PASS denied=PASS reader=PASS invoice_unchanged=PASS writes=0",
    "QA_INVOICE_VIEW=PASS detail=PASS pdf=7 widths=32 history=PASS navigation=PASS rbac=PASS",
)
def approved_run(run,sha,ok,skipped):
    r=api(f"actions/runs/{run}")
    require(r["head_sha"]==sha and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="success" and r["run_attempt"]==1 and r["event"]=="push","prior run provenance")
    j=api(f"actions/runs/{run}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==len(ok|skipped) and set(jobs)==ok|skipped
        and all(x["status"]=="completed" and x["conclusion"]==("success" if i in ok else "skipped") for i,x in jobs.items()),"exact prior job graph")
    return jobs

def plan():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Vista y exportacion de factura"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==LOGIN_FAILED
        and git("rev-parse",LOGIN_FAILED+"^")==FAILED
        and git("rev-parse",FAILED+"^")==BASE
        and git("rev-parse",BASE+"^")==GENERAL and api("branches/qa")["commit"]["sha"]==head,"exact QA invoice identity")
    require(set(git("diff","--name-only",GENERAL,BASE).splitlines())==PRIOR_RECOVERY,"approved application-equivalent recovery")
    require(set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES,"exact original invoice changeset")
    require(set(git("diff","--name-only",FAILED,LOGIN_FAILED).splitlines())==RECOVERY_FILES,"exact first invoice recovery changeset")
    require(set(git("diff","--name-only",LOGIN_FAILED,head).splitlines())==LOGIN_RECOVERY_FILES,"exact login recovery changeset")
    subprocess.check_call(["git","diff","--check",LOGIN_FAILED,head])
    equivalent(LOGIN_FAILED,head,("frontend","backend",*GUARDS,".github/qa/qa-ui01-invoice-view/playwright.qa-invoice-view.config.ts"))
    failed_login_evidence()
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact cumulative invoice changeset")
    subprocess.check_call(["git","diff","--check",FAILED,head])
    equivalent(FAILED,head,("frontend","backend",*GUARDS,".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cierre-plan.py"))
    failed_evidence()
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(GENERAL,head,("frontend","backend",*GUARDS,".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cierre-plan.py"))
    equivalent(BASE,head,(".github/qa/qa-ui01-payment-online",".github/workflows/qa-ui01-payment-online.yml",".github/qa/qa-ui01-payment-form",".github/workflows/qa-ui01-payment-form.yml"))
    jobs=approved_run(RUN,BASE,{145394883842,145395062461,145397204750},set())
    for i,names in ((145394883842,("Scope Lock y evidencia causal de pagos online",)),
        (145395062461,("Scope y credenciales desechables","Ejecutar exclusivamente pagos online","Publicar evidencia individual de cierre")),
        (145397204750,("Cierre obligatorio de pagos online",))):
        steps={s["name"]:s["conclusion"] for s in jobs[i]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior online mandatory steps")
    general=approved_run(GENERAL_RUN,GENERAL,GENERAL_OK,GENERAL_SKIPPED)
    require(any(s["name"]=="Bloquear verde con controles obligatorios omitidos" and s["conclusion"]=="success"
        for s in general[145399111535]["steps"]),"prior general mandatory closure")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior online report identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"prior online report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive, tempfile.TemporaryDirectory() as temp:
        require(archive.namelist()==["qa-payment-online-results.xml"],"exact prior report member")
        report=Path(temp)/archive.namelist()[0]
        report.write_bytes(archive.read(archive.namelist()[0]))
        runpy.run_path(".github/qa/qa-ui01-payment-online/verify.py")["junit"](report)
    print("QA_INVOICE_CAUSAL=PASS online=3 general=10 application=IDENTICAL",flush=True)

def failed_evidence():
    r=api(f"actions/runs/{FAILED_RUN}")
    require(r["head_sha"]==FAILED and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="failure" and r["run_attempt"]==1 and r["event"]=="push","exact failed invoice attempt")
    j=api(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)=={145429974335,145430135407,145431646663}
        and all(x["status"]=="completed" for x in jobs.values())
        and jobs[145429974335]["conclusion"]=="success"
        and jobs[145430135407]["conclusion"]=="failure"
        and jobs[145431646663]["conclusion"]=="failure","exact failed invoice jobs")
    p={s["name"]:s["conclusion"] for s in jobs[145429974335]["steps"]}
    require(p.get("Scope Lock y evidencia causal de factura")=="success","prior scope approved")
    browser={s["name"]:s["conclusion"] for s in jobs[145430135407]["steps"]}
    require(all(browser.get(n)=="success" for n in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Comprobar cliente MySQL del runner","Descargar Chromium y comprobar arranque real",
        "Compilar y comprobar frontend local","Publicar evidencia individual de cierre"))
        and {n for n,c in browser.items() if c=="failure"}=={"Ejecutar exclusivamente vista y exportacion de factura"},
        "only browser residual failed")
    a=api(f"actions/artifacts/{FAILED_ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+FAILED_DIGEST
        and a["workflow_run"]["id"]==FAILED_RUN and a["workflow_run"]["head_sha"]==FAILED
        and a["workflow_run"]["head_branch"]=="qa","failed evidence identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{FAILED_ARTIFACT}/zip"],timeout=90)
    validate_failed_blob(blob)
    print("QA_INVOICE_PRIOR_SUBSET=PASS pdf=7 widths=32 navigation=PASS residual=OWNERSHIP application=IDENTICAL",flush=True)

def validate_failed_blob(blob):
    require(hashlib.sha256(blob).hexdigest()==FAILED_DIGEST,"failed report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-invoice-view-results.xml"],"exact failed report member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1" and root.get("failures")=="1"
        and root.get("errors")=="0" and root.get("skipped")=="0" and len(cases)==1
        and cases[0].get("name")=="invoice real detail, seven PDF downloads, preference and authorization",
        "exact failed original case")
    case=cases[0]
    failure=case.find("failure")
    require(failure is not None and failure.get("type")=="expect.toBe"
        and failure.get("message")=="GET /facturas/1 HTTP 404"
        and "qa-invoice-view.qa.ts:258:13" in (failure.text or "")
        and case.find("error") is None and case.find("skipped") is None,"exact ownership failure")
    out=(case.findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in MARKERS[:5])
        and all(m not in out for m in MARKERS[5:]),"prior stages only; reader not certified")
    require([l for l in out if l.startswith("QA_INVOICE_PDF=PASS format=")]==
        ["QA_INVOICE_PDF=PASS format="+f for f in FORMATS],"seven prior real downloads")
    require([l for l in out if l.startswith("QA_INVOICE_VIEWPORT=PASS format=")]==
        ["QA_INVOICE_VIEWPORT=PASS format="+f+" width="+str(w) for f in ("a4","pos80") for w in WIDTHS],
        "32 prior exact responsive cases")

def failed_login_evidence():
    r=api(f"actions/runs/{LOGIN_FAILED_RUN}")
    require(r["head_sha"]==LOGIN_FAILED and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="failure" and r["run_attempt"]==1 and r["event"]=="push","exact failed login attempt")
    j=api(f"actions/runs/{LOGIN_FAILED_RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)=={145434099304,145434263357,145435914812}
        and all(x["status"]=="completed" for x in jobs.values())
        and jobs[145434099304]["conclusion"]=="success"
        and jobs[145434263357]["conclusion"]=="failure"
        and jobs[145435914812]["conclusion"]=="failure","exact failed login job graph")
    p={s["name"]:s["conclusion"] for s in jobs[145434099304]["steps"]}
    require(p.get("Scope Lock y evidencia causal de factura")=="success","approved previous causal gate")
    browser={s["name"]:s["conclusion"] for s in jobs[145434263357]["steps"]}
    require(all(browser.get(n)=="success" for n in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Comprobar cliente MySQL del runner","Descargar Chromium y comprobar arranque real",
        "Compilar y comprobar frontend local","Publicar evidencia individual de cierre"))
        and {n for n,c in browser.items() if c=="failure"}=={"Ejecutar exclusivamente vista y exportacion de factura"},
        "only previous residual browser failed")
    closure={s["name"]:s["conclusion"] for s in jobs[145435914812]["steps"]}
    require(closure.get("Cierre obligatorio de vista de factura")=="failure","dependent previous closure")
    a=api(f"actions/artifacts/{LOGIN_FAILED_ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+LOGIN_FAILED_DIGEST
        and a["workflow_run"]["id"]==LOGIN_FAILED_RUN and a["workflow_run"]["head_sha"]==LOGIN_FAILED
        and a["workflow_run"]["head_branch"]=="qa","exact failed login artifact")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{LOGIN_FAILED_ARTIFACT}/zip"],timeout=90)
    validate_login_failed_blob(blob)
    print("QA_INVOICE_LOGIN_RECOVERY_CAUSAL=PASS failed_before_auth=TRUE prior_scope=PASS application=IDENTICAL",flush=True)

def validate_login_failed_blob(blob):
    require(hashlib.sha256(blob).hexdigest()==LOGIN_FAILED_DIGEST,"failed login report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-invoice-view-results.xml"],"exact failed login report member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1" and root.get("failures")=="1"
        and root.get("errors")=="0" and root.get("skipped")=="0" and len(cases)==1
        and cases[0].get("name")=="invoice ownership and reader authorization residual"
        and cases[0].get("classname")=="qa-invoice-view.qa.ts","exact failed residual case")
    case=cases[0]
    failure=case.find("failure")
    require(failure is not None and failure.get("type")=="expect.toBeNull"
        and failure.get("message")=="expect(received).toBeNull()"
        and all(x in (failure.text or "") for x in ('Received: "1"',"qa-invoice-view.qa.ts:46:99",
            "qa-invoice-view.qa.ts:314:5","solqaryn_empresa_solicitada_id"))
        and case.find("error") is None and case.find("skipped") is None,"exact pre-login tenant-intent failure")
    require(not any(l.startswith("QA_INVOICE_") for l in (case.findtext("system-out") or "").splitlines()),
        "no functional browser stage was completed")

RESIDUAL_MARKERS = (
    "QA_INVOICE_ANONYMOUS_GUARD=PASS profile=reader tenant_intent=ABSENT business_requests=0",
    "QA_INVOICE_LOGIN=PASS profile=reader",
    "QA_INVOICE_TENANT_GATE=PASS profile=reader tenant=1",
    "QA_INVOICE_UNOWNED=PASS reader_http=404 no_document=PASS tenant=PASS denied=PASS",
    "QA_INVOICE_OWNED=PASS reader_http=200 actions_hidden=PASS guarded_payment=DENIED business_requests=0",
    "QA_INVOICE_RESTORED=PASS owner=ORIGINAL reader_http=404 invoice_unchanged=PASS",
    "QA_INVOICE_RESIDUAL=PASS ownership=PASS rbac=PASS tenant=PASS restore=PASS",
)
def junit(path):
    root=ET.parse(path).getroot()
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1"
        and all(root.get(k)=="0" for k in ("errors","failures","skipped")) and len(cases)==1
        and cases[0].get("name")=="invoice ownership and reader authorization residual"
        and all(cases[0].find(k) is None for k in ("error","failure","skipped")),"exact successful residual case")
    out=(cases[0].findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in RESIDUAL_MARKERS),"all mandatory ownership markers")
    require(not any(l.startswith(("QA_INVOICE_PDF=PASS","QA_INVOICE_VIEWPORT=PASS")) for l in out),"do not replay approved stages")
    print("QA_INVOICE_JUNIT=PASS residual=1 ownership=PASS",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":
        junit(sys.argv[2])
    else:
        raise RuntimeError("unknown verification command")
