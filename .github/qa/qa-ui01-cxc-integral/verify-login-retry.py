"""Recover the CxC browser login failure while retaining approved application gates."""
import copy
import hashlib
import io
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, normalize_log
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "47f108fde424452d519d5fdee2c13460d61d578e"
ORIGINAL = "46f88406ffd56d3d9c640d9055e750f53221e548"
RUN = 47417083175
ARTIFACT = 15884767219
DIGEST = "02759e0e9b6832873d6abce388a1744dfa38cae8db2686225d79f00795e56e89"
FILES = frozenset([".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/workflows/qa-ui01-cxc-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
PLAN_FAILED = "d6472d82505a64be39b6772baafdd398e48e3818"
PLAN_RUN = 47421955431
PLAN_FAILED_JOBS = {145352495428,145352689823}
PLAN_SKIPPED_JOBS = {145352687099,145352687297,145352687337,145352687368,145352687424,145352687443,145352687499,145352687538,145352687736,145352687770,145352687924,145352687938,145352688493,145352688757,145352688816,145352689840,145352689865,145352690673,145352691962}
PLAN_REPAIR_FILES = frozenset([".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/qa/qa-ui01-cierre-plan.py","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
CASE = "cxc real projection recovery navigation and payment readback"
APPROVED = {145335547908,145335711614,145335711616,145335711678,145335711842}
FAILED = {145335711560,145337893923,145341458761}
SKIPPED = {145335711924,145335712465,145335712534,145335712599,145335712655,145335712899,145335713010,145335713524,145335713538,145335713731,145335713861,145335714399,145341458570,145341459409,145341461924,145341462314}

def validate_failed_report(root):
    require(root.tag == "testsuites" and all(root.get(k) == v for k, v in {"tests":"1", "failures":"0", "errors":"1", "skipped":"0"}.items()), "exact failed report totals")
    suites = root.findall("testsuite")
    cases = list(root.iter("testcase"))
    require(len(suites) == len(cases) == 1 and suites[0].get("name") == "qa-cxc-integral.qa.ts"
        and all(suites[0].get(k) == v for k, v in {"tests":"1", "failures":"0", "errors":"1", "skipped":"0"}.items()), "exact failed suite")
    case = cases[0]
    require(case.get("name") == CASE and case.get("classname") == "qa-cxc-integral.qa.ts"
        and len(case.findall("error")) == 1 and case.find("failure") is None
        and case.find("skipped") is None, "exact failed case")
    error = case.find("error")
    require(error.get("type") == "TimeoutError" and error.get("message") == "page.waitForURL: Timeout 30000ms exceeded.", "exact timeout error metadata")
    diagnostic = normalize_log(error.text or "")
    require(all(x in diagnostic for x in ("page.waitForURL", "Timeout 30000ms exceeded", "at login (", "u.pathname==='/dashboard'", "qa-cxc-integral.qa.ts:67:73")), "observed browser login timeout")
    stages = [line for line in (case.findtext("system-out") or "").splitlines() if line.startswith("QA_CXC_STAGE=")]
    require(stages == ["QA_CXC_STAGE=fixture_and_api_isolation"], "exact executed stage")

def self_test_report(root):
    validate_failed_report(root)
    def must_reject(change):
        candidate = copy.deepcopy(root)
        change(candidate)
        try:
            validate_failed_report(candidate)
        except RuntimeError:
            return
        raise RuntimeError("negative JUnit accepted")
    for change in (
        lambda r: r.set("errors", "0"),
        lambda r: r.set("tests", "2"),
        lambda r: r.set("skipped", "1"),
        lambda r: r.find(".//testsuite").set("failures", "1"),
        lambda r: r.find(".//testcase").set("name", "different"),
        lambda r: r.find(".//testcase").remove(r.find(".//error")),
        lambda r: setattr(r.find(".//error"), "tag", "failure"),
        lambda r: r.find(".//error").set("type", "Error"),
        lambda r: r.find(".//error").set("message", "unrelated timeout"),
        lambda r: setattr(r.find(".//error"), "text", "TimeoutError: another test"),
        lambda r: setattr(r.find(".//system-out"), "text", "QA_CXC_STAGE=malformed_and_transport_recovery"),
        lambda r: ET.SubElement(r.find(".//testcase"), "skipped"),
        lambda r: ET.SubElement(r.find(".//testsuite"), "testcase", {"name":CASE}),
    ):
        must_reject(change)
    print("QA_CXC_JUNIT_PARSER_SELF_TEST=PASS authentic=1 negatives=13", flush=True)

def verify_failed_plan():
    r = api(f"actions/runs/{PLAN_RUN}")
    require(r["head_sha"]==PLAN_FAILED and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="failure" and r["run_attempt"]==1 and r["event"]=="push","exact prior plan failure")
    j = api(f"actions/runs/{PLAN_RUN}/jobs?per_page=100")
    jobs = {x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(j["jobs"])==len(jobs)==21 and set(jobs)==PLAN_FAILED_JOBS|PLAN_SKIPPED_JOBS
        and all(x["status"]=="completed" and x["conclusion"]==("failure" if i in PLAN_FAILED_JOBS else "skipped")
            for i,x in jobs.items()),"exact failed plan graph")
    require(any(s["name"]=="Scope Lock QA y plan de pruebas" and s["conclusion"]=="failure" for s in jobs[145352495428]["steps"])
        and jobs[145352688757]["name"]=="cxc-integral","browser did not run")
    log = normalize_log(subprocess.check_output(["gh","api","--allow-escape-sequences",
        f"repos/{REPOSITORY}/actions/jobs/145352495428/logs"],text=True,timeout=90))
    require(all(x in log for x in ("SOLQARYN PROJECT SCOPE GATE OK", "QA_CATALOG_RECOVERY_SELF_TEST=PASS",
        "QA_UI01_IDENTITY_SELF_TEST=PASS", "RuntimeError: exact failed case", "verify-login-retry.py")), "scope passed and exact parser failure")
    require(api(f"actions/runs/{PLAN_RUN}/artifacts?per_page=100")["total_count"]==0, "no new browser artifacts")
    print("QA_CXC_PLAN_RETRY_CAUSAL=PASS prior_browser=NOT_RUN scope=PASS",flush=True)

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==PLAN_FAILED
        and git("rev-parse",PLAN_FAILED+"^")==BASE and git("rev-parse",BASE+"^")==ORIGINAL
        and api("branches/qa")["commit"]["sha"]==head,"exact QA recovery chain")
    require(set(git("diff","--name-only",BASE,PLAN_FAILED).splitlines())==FILES,"original login repair changeset")
    require(set(git("diff","--name-only",PLAN_FAILED,head).splitlines())==PLAN_REPAIR_FILES,"exact parser repair changeset")
    subprocess.check_call(["git","diff","--check",BASE,PLAN_FAILED])
    subprocess.check_call(["git","diff","--check",PLAN_FAILED,head])
    equivalent(PLAN_FAILED,head,("frontend","backend",*GUARDS,".github/workflows", ".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts", ".github/qa/qa-ui01-cxc-integral/playwright.qa-cxc-integral.config.ts"))
    verify_failed_plan()
    equivalent(BASE,head,("frontend","backend",*GUARDS,".github/workflows/qa-ci.yml",".github/workflows/qa-live-certification.yml",
        ".github/qa/qa-ui01-cxc-integral/verify.py",".github/qa/qa-ui01-cxc-integral/playwright.qa-cxc-integral.config.ts",
        ".github/qa/qa-ui01-cxp-integral",".github/qa/qa-ui01-equivalence"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="failure" and r["run_attempt"]==1 and r["event"]=="push","exact failed predecessor")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(j["jobs"])==len(jobs)==24 and set(jobs)==APPROVED|FAILED|SKIPPED
        and all(x["status"]=="completed" and x["conclusion"]==("success" if i in APPROVED else "failure" if i in FAILED else "skipped")
            for i,x in jobs.items()),"prior complete job graph")
    for job_id,names in ((145335547908,("Scope Lock QA y plan de pruebas",)),
        (145335711614,("Contrato QA obligatorio","Certificar binding DB QA","Bloquear referencias DEV/PROD en identidad QA")),
        (145335711616,("Verificar inventario NuGet sin vulnerabilidades conocidas","Run dotnet build Solqaryn.sln --configuration Release --no-restore")),
        (145335711678,("Run npm audit --audit-level=high","Run npm audit --omit=dev --audit-level=high","Run npm run lint",
            "Regresión de listados de Solicitudes, Centros de costo y Cuentas por cobrar","Compilación de producción con evidencia de tamaño",
            "Verificar presupuestos y diagnóstico de contribuciones","Run node scripts/validate-environment-routing.mjs","Regresión QA visual de storefront y módulos institucionales")),
        (145335711842,("Verificar scope SOLQARYN","Impedir referencias residuales a la alternativa de Cuentas por cobrar","Bloquear temporales, conflictos y diffs inválidos"))):
        steps={s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"approved required gate")
    steps={s["name"]:s["conclusion"] for s in jobs[145335711560]["steps"]}
    require(all(steps.get(n)=="success" for n in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Compilar y comprobar frontend local","Publicar evidencia individual de cierre"))
        and steps.get("Ejecutar exclusivamente cuentas por cobrar")=="failure","exact browser failure")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","failed artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"failed artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxc-integral-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    self_test_report(root)
    print("QA_CXC_LOGIN_RETRY_CAUSAL=PASS prior_gates=5 source=IDENTICAL prior_case=FAIL",flush=True)

if __name__=="__main__":
    main()
