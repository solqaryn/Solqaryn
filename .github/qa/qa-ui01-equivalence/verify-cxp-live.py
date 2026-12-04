"""QA-only read-only accounts payable validation; preserve the previously approved MySQL evidence."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity, stable, normalize_log
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "9aa3e73b1ea240bc3c315a8db8dff7682f1c2c23"
RUN = 47383795748
FAILED = "2f752888a6a2b9ea10f5d4abe02ff9d2148e2d02"
FAILED_RUN = 47408695429
FAILED_PLAN = 145306082190
FAILED_LIVE = 145306253162
FAILED_CLOSURE = 145308052692
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
ARTIFACT = 15867450541
DIGEST = "644310898e516e694cdd5fecf64696c26438f1957e45b227254ed59c4c315998"
FILES = frozenset([".github/qa/qa-ui01-equivalence/cxp-live.mjs",".github/qa/qa-ui01-equivalence/verify-cxp-live.py",".github/workflows/qa-ui01-cxp-live.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","CHANGELOG_AI.md"])
APPROVED = {145218622196,145218821700,145221225652,145221304265}
SKIPPED = {145218822831,145218822898,145218822922,145218822975,145218823111,145218823207,145218823293,145218823366,145218823377,145218823527,145218823760,145218823854,145218824364,145218824691,145218824830,145218826210,145218826290}
CASE = "cxp real paging detail recovery and operation identity"
MARKER = "QA_CXP_INTEGRAL=PASS seeded=11 paging=PASS draft_filter=ISOLATED list_recovery=PASS detail_identity=PASS retry_key=PASS lost_response=RECONCILED rbac=PASS isolation=PASS widths=16 reversal=PASS annul=PASS generation=PASS"
PAGINATOR = "QA_CXP_PAGINATOR_HIT_AREA=PASS widths=16 pointer=PASS keyboard=PASS navigation=44px"

def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Validacion LIVE de cuentas por pagar", "QA accounts payable authentication only")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse","HEAD") == head
        and git("rev-parse","HEAD^") == FAILED, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",FAILED,head).splitlines()) == FILES, "exact QA read-only changeset")
    subprocess.check_call(["git","diff","--check",FAILED,head])
    equivalent(BASE, head, ("frontend","backend",*GUARDS,".github/qa/qa-ui01-cxp-integral",
        ".github/workflows/qa-ui01-cxp-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml",
        ".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa_catalog_recovery.py",
        ".github/qa/qa_ui01_live_identity.py",".github/qa/qa_v9_transport.py"))
    equivalent(FAILED, head, ("frontend","backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    return head

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist() == ["qa-cxp-integral-results.xml"], "exact JUnit member")
        root = ET.fromstring(archive.read("qa-cxp-integral-results.xml"))
    cases = list(root.iter("testcase"))
    require(root.get("tests") == "1" and all(root.get(k) == "0" for k in ("failures","errors","skipped"))
        and len(cases) == 1 and cases[0].get("name") == CASE
        and all(cases[0].find(tag) is None for tag in ("failure","error","skipped")), "exact approved case")
    require(all(m in (cases[0].findtext("system-out") or "").splitlines() for m in (MARKER,PAGINATOR)), "exact execution markers")

def verify_failed_live():
    r = api(f"actions/runs/{FAILED_RUN}")
    require(r["head_sha"] == FAILED and r["head_branch"] == "qa" and r["status"] == "completed"
        and r["conclusion"] == "failure" and r["run_attempt"] == 1 and r["event"] == "push", "exact failed LIVE execution")
    result = api(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in result["jobs"]}
    require(result["total_count"] == len(jobs) == 3 and set(jobs) == {FAILED_PLAN,FAILED_LIVE,FAILED_CLOSURE}
        and jobs[FAILED_PLAN]["conclusion"] == "success" and jobs[FAILED_LIVE]["conclusion"] == jobs[FAILED_CLOSURE]["conclusion"] == "failure", "exact failed LIVE job graph")
    steps = {s["name"]:s["conclusion"] for s in jobs[FAILED_LIVE]["steps"]}
    require(all(steps.get(n) == "success" for n in ("Comprobar referencias de acceso QA sin revelar valores",
        "Scope Lock de QA y sintaxis del navegador","Preparar Chromium sin recompilar la aplicación","Fijar identidad exacta antes del navegador"))
        and steps.get("Cuentas por pagar autenticadas sin escrituras") == "failure"
        and steps.get("Comprobar estabilidad causal final") == steps.get("Publicar únicamente resultados sin datos de negocio") == "skipped", "previous exact LIVE failure and unexecuted closure")
    raw = subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPOSITORY}/actions/jobs/{FAILED_LIVE}/logs"],text=True,timeout=90)
    log = normalize_log(raw)
    require("QA_CXP_LIVE=FAIL stage=responsive" in log and "QA_CXP_LIVE_IDENTITY=PASS backend="+BASE+" frontend="+FAILED in log, "previous responsive stage and identity proven")
    require(api(f"actions/runs/{FAILED_RUN}/artifacts?per_page=100")["total_count"] == 0,"no previous complete LIVE artifact")
    print("QA_CXP_LIVE_RETRY_CAUSAL=PASS previous_stage=responsive prior_live_result=NOT_CERTIFIED",flush=True)

def plan():
    scope()
    verify_failed_live()
    r = api(f"actions/runs/{RUN}")
    require(r["head_sha"] == BASE and r["head_branch"] == "qa" and r["status"] == "completed"
        and r["conclusion"] == "success" and r["run_attempt"] == 1 and r["event"] == "push", "prior successful CxP run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(j["jobs"]) == len(jobs) == 21 and set(jobs) == APPROVED | SKIPPED
        and all(x["status"] == "completed" and x["conclusion"] == ("success" if i in APPROVED else "skipped") for i,x in jobs.items()), "all prior gates and exact skips")
    for job_id, names in ((145218622196,("Scope Lock QA y plan de pruebas",)),
        (145218821700,("Scope y credenciales desechables","Reutilizar evidencia causal de compilacion de produccion","Ejecutar exclusivamente cuentas por pagar","Publicar evidencia individual de cierre")),
        (145221225652,("Cierre obligatorio de cuentas por pagar",)),
        (145221304265,("Bloquear verde con controles obligatorios omitidos",))):
        steps = {s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n) == "success" for n in names), "prior mandatory execution")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    validate_artifact(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90))
    print("QA_CXP_LIVE_CAUSAL=PASS prior_gates=4 local_cases=1",flush=True)

def snapshot():
    head = scope()
    pair = stable(head)
    require(pair[1] == head, "exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-cxp-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_CXP_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)


def validate_report(report, head):
    expected = {"sha","environment","anonymousRoutes","viewports","businessWrites","listRecovery","inconsistentPage","duplicate","population","paging","detail","paginator","validatedWidths","invalidFilters","clearFilters","filterCases","combinedState"}
    require(set(report) == expected and report["sha"] == head and report["environment"] == "QA"
        and report["anonymousRoutes"] == 1 and report["viewports"] == 16 and report["businessWrites"] == 0
        and type(report["filterCases"]) is int and report["filterCases"] == 6
        and report["validatedWidths"] == WIDTHS and all(type(w) is int for w in report["validatedWidths"])
        and all(report[k] == "PASS" for k in ("listRecovery","inconsistentPage","paginator","invalidFilters","clearFilters")), "safe mandatory LIVE report")
    require(report["population"] in {"EMPTY","POPULATED"} and report["combinedState"] in {"EMPTY","POPULATED"}, "observed states")
    if report["population"] == "EMPTY":
        require(report["paging"] == report["detail"] == report["duplicate"] == "NOT_RUN_NO_RECORDS", "empty data cannot certify populated coverage")
    else:
        require(report["paging"] in {"PASS","NOT_RUN_SINGLE_PAGE"} and report["detail"] == report["duplicate"] == "PASS", "populated evidence")

def self_test():
    good = {"sha":BASE,"environment":"QA","anonymousRoutes":1,"viewports":16,"businessWrites":0,"listRecovery":"PASS","inconsistentPage":"PASS","paginator":"PASS","validatedWidths":WIDTHS,"invalidFilters":"PASS","clearFilters":"PASS","filterCases":6,"population":"EMPTY","duplicate":"NOT_RUN_NO_RECORDS","paging":"NOT_RUN_NO_RECORDS","detail":"NOT_RUN_NO_RECORDS","combinedState":"EMPTY"}
    for r in (good,{**good,"population":"POPULATED","paging":"PASS","detail":"PASS","duplicate":"PASS"},{**good,"population":"POPULATED","paging":"NOT_RUN_SINGLE_PAGE","detail":"PASS","duplicate":"PASS"}):
        validate_report(r,BASE)
    negatives = [{"sha":"other"},{"environment":"DEV"},{"anonymousRoutes":0},{"viewports":15},{"businessWrites":1},{"filterCases":5},{"filterCases":True},{"listRecovery":"FAIL"},{"inconsistentPage":"FAIL"},{"paginator":"FAIL"},{"validatedWidths":WIDTHS[:-1]},{"validatedWidths":list(reversed(WIDTHS))},{"validatedWidths":[320]*16},{"invalidFilters":"FAIL"},{"clearFilters":"FAIL"},{"detail":"PASS"},{"population":"POPULATED"},{"paging":"PASS"},{"duplicate":"PASS"},{"combinedState":"UNKNOWN"},{"extra":True}]
    for change in negatives:
        try:
            validate_report({**good,**change},BASE)
        except (RuntimeError,TypeError,KeyError):
            continue
        raise RuntimeError("negative evidence accepted")
    print("QA_CXP_LIVE_REPORT_SELF_TEST=PASS cases="+str(3+len(negatives)),flush=True)

def finish():
    head = scope()
    saved = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-cxp-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"] == head and saved["pair"][1] == head and tuple(saved["pair"]) == identity(head), "QA served identity changed")
    report = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-cxp-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    print("QA_CXP_LIVE_RESULT "+" ".join(k+"="+report[k] for k in ("population","paging","detail","duplicate","combinedState")),flush=True)
    print("QA_CXP_LIVE_IDENTITY_STABLE=PASS",flush=True)

if __name__ == "__main__":
    commands = {"plan":plan,"snapshot":snapshot,"finish":finish,"self-test":self_test}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "unknown operation")
    commands[sys.argv[1]]()
