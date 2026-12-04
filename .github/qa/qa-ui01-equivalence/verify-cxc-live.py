"""QA-only read-only accounts receivable validation; preserve the previously approved MySQL evidence."""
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

BASE = "dd0eae0a84227484a95da13cbccab1b8f3a0d9bf"
RUN = 47423212798
ARTIFACT = 15889856875
DIGEST = "d278c75c74b5a8f22067dc525c23869ab12ebe325d23a85ba226615bf8b0364d"
FILES = frozenset([".github/qa/qa-ui01-equivalence/cxc-live.mjs",".github/qa/qa-ui01-equivalence/verify-cxc-live.py",".github/workflows/qa-ui01-cxc-live.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","CHANGELOG_AI.md"])
APPROVED = {145356884282,145357047244,145359114720,145359163270}
SKIPPED = {145357048068,145357048202,145357048464,145357048583,145357048740,145357048992,145357049083,145357049102,145357049192,145357049281,145357049547,145357049548,145357049553,145357049560,145357050075,145357051231,145357051664,145357052595}
WIDTHS = [320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
CASE = "cxc real projection recovery navigation and payment readback"
MARKERS = (
    "QA_CXC_ANONYMOUS_GUARD=PASS tenant_request=REVOKED business_reads=0",
    "QA_CXC_LOGIN=PASS profile=admin",
    "QA_CXC_TENANT_GATE=PASS profile=admin tenant=1",
    "QA_CXC_STAGE=fixture_and_api_isolation",
    "QA_CXC_STAGE=malformed_and_transport_recovery",
    "QA_CXC_STAGE=real_navigation",
    "QA_CXC_STAGE=payments_readback",
    "QA_CXC_LOGIN=PASS profile=reader",
    "QA_CXC_TENANT_GATE=PASS profile=reader tenant=1",
    "QA_CXC_INTEGRAL=PASS real_fixture=PASS recovery=PASS malformed=PASS navigation=PASS partial=PASS paid_exclusion=PASS annulment=PASS rbac=PASS isolation=PASS widths=16",
)

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Validacion LIVE de cuentas por cobrar","QA CxC read-only scope")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head
        and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact QA identity")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact LIVE changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,".github/qa/qa-ui01-cxc-integral",
        ".github/workflows/qa-ui01-cxc-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml",
        ".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa_catalog_recovery.py",
        ".github/qa/qa_ui01_live_identity.py",".github/qa/qa_v9_transport.py"))
    return head

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"approved JUnit SHA256")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxc-integral-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.tag=="testsuites" and root.get("tests")=="1"
        and all(root.get(k)=="0" for k in ("failures","errors","skipped"))
        and len(cases)==1 and cases[0].get("name")==CASE and cases[0].get("classname")=="qa-cxc-integral.qa.ts"
        and all(cases[0].find(k) is None for k in ("failure","error","skipped")),"exact approved JUnit case")
    out=(cases[0].findtext("system-out") or "").splitlines()
    require(all(out.count(m)==1 for m in MARKERS) and [l for l in out if l.startswith("QA_CXC_VIEWPORT=PASS width=")]
        ==["QA_CXC_VIEWPORT=PASS width="+str(w) for w in WIDTHS],"approved functional markers and 16 viewports")

def plan():
    scope()
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="success" and r["run_attempt"]==1 and r["event"]=="push","prior approved CxC run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in result["jobs"]}
    require(result["total_count"]==len(jobs)==22 and set(jobs)==APPROVED|SKIPPED
        and all(x["status"]=="completed" and x["conclusion"]==("success" if i in APPROVED else "skipped") for i,x in jobs.items()),"prior mandatory graph")
    for job_id,names in ((145356884282,("Scope Lock QA y plan de pruebas",)),
        (145357047244,("Scope y credenciales desechables","Preparar API y MySQL aislado","Compilar y comprobar frontend local",
            "Ejecutar exclusivamente cuentas por cobrar","Publicar evidencia individual de cierre")),
        (145359114720,("Cierre obligatorio de cuentas por cobrar",)),
        (145359163270,("Bloquear verde con controles obligatorios omitidos",))):
        steps={s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior required step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    validate_artifact(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90))
    print("QA_CXC_LIVE_CAUSAL=PASS prior_gates=4 local_cases=1",flush=True)

def snapshot():
    head = scope()
    pair = stable(head)
    require(pair[1] == head, "exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-cxc-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_CXC_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)



def validate_report(report,head):
    fixed=("readGrant","transport","envelope","shape","nullrow","reload","refresh")
    require(set(report)=={"sha","environment","anonymousRoutes","viewports","businessWrites","population","duplicate","balance",
        "cancelled","detail","paymentLink","validatedWidths","errorWidths",*fixed}
        and report["sha"]==head and report["environment"]=="QA"
        and type(report["anonymousRoutes"]) is int and report["anonymousRoutes"]==1
        and type(report["viewports"]) is int and report["viewports"]==16
        and type(report["businessWrites"]) is int and report["businessWrites"]==0
        and all(report[k]==WIDTHS and all(type(w) is int for w in report[k]) for k in ("validatedWidths","errorWidths"))
        and all(report[k]=="PASS" for k in fixed),"mandatory authenticated read-only results")
    require(report["population"] in {"EMPTY","POPULATED"},"observed population")
    if report["population"]=="EMPTY":
        require(all(report[k]=="NOT_RUN_NO_RECORDS" for k in ("duplicate","balance","cancelled","detail","paymentLink")),"empty data is not populated evidence")
    else:
        require(all(report[k]=="PASS" for k in ("duplicate","balance","cancelled","detail"))
            and report["paymentLink"] in {"PASS","NOT_AUTHORIZED"},"populated read-only evidence")

def self_test():
    good={"sha":BASE,"environment":"QA","anonymousRoutes":1,"viewports":16,"businessWrites":0,
        "population":"EMPTY","duplicate":"NOT_RUN_NO_RECORDS","balance":"NOT_RUN_NO_RECORDS","cancelled":"NOT_RUN_NO_RECORDS",
        "detail":"NOT_RUN_NO_RECORDS","paymentLink":"NOT_RUN_NO_RECORDS","validatedWidths":WIDTHS,"errorWidths":WIDTHS,
        **{k:"PASS" for k in ("readGrant","transport","envelope","shape","nullrow","reload","refresh")}}
    populated={**good,"population":"POPULATED",**{k:"PASS" for k in ("duplicate","balance","cancelled","detail","paymentLink")}}
    for r in (good,populated,{**populated,"paymentLink":"NOT_AUTHORIZED"}):
        validate_report(r,BASE)
    negatives=[{"sha":"other"},{"environment":"DEV"},{"anonymousRoutes":0},{"viewports":15},{"businessWrites":1},{"businessWrites":False},
        {"population":"UNKNOWN"},{"population":"POPULATED"},{"duplicate":"PASS"},{"balance":"PASS"},{"detail":"PASS"},{"paymentLink":"PASS"},
        {"validatedWidths":WIDTHS[:-1]},{"errorWidths":list(reversed(WIDTHS))},{"readGrant":"FAIL"},{"transport":"FAIL"},
        {"shape":"FAIL"},{"nullrow":"FAIL"},{"reload":"FAIL"},{"refresh":"FAIL"},{"extra":True}]
    for change in negatives:
        try:
            validate_report({**good,**change},BASE)
        except (RuntimeError,TypeError,KeyError):
            continue
        raise RuntimeError("invalid report accepted")
    print("QA_CXC_LIVE_REPORT_SELF_TEST=PASS cases="+str(3+len(negatives)),flush=True)

def finish():
    head = scope()
    saved = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-cxc-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"] == head and saved["pair"][1] == head and tuple(saved["pair"]) == identity(head), "QA served identity changed")
    report = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-cxc-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    print("QA_CXC_LIVE_RESULT "+" ".join(k+"="+report[k] for k in ("population","duplicate","balance","cancelled","detail","paymentLink")),flush=True)
    print("QA_CXC_LIVE_IDENTITY_STABLE=PASS",flush=True)

if __name__ == "__main__":
    commands = {"plan":plan,"snapshot":snapshot,"finish":finish,"self-test":self_test}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "unknown operation")
    commands[sys.argv[1]]()
