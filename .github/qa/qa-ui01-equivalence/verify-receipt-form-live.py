"""Revalidate the changed receipt creation form in the designated QA deployment."""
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
from qa_catalog_recovery import GUARDS, api, equivalent, identity, stable
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "9ea6d6aad0733cca247c874b5113d3d13d2fa85c"
APP_BASE = "ce2dc03ac3c8e3b2dd7033972ef15b34e562df90"
RUN = 47165711357
ARTIFACT = 15757490253
DIGEST = "ca12352eec716394701632dc2c5a92cae5bb9cc21dc6dee918d4c0193216bd60"
FILES = frozenset([".github/qa/qa-ui01-equivalence/receipt-form-live.mjs",".github/workflows/qa-ui01-receipt-form-live.yml",".github/qa/qa-ui01-equivalence/verify-receipt-form-live.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
APPROVED = {144465100562,144465333464,144468122135,144468209905}
CASE = "receipt-form catalogo completo de ordenes aprobadas"
MARKER = "QA_RECEIPT_FORM_ALL_ORDERS=PASS seeded=102 later_page=PASS retry=PASS duplicate=REJECTED preselection=PASS widths=16 writes=0"

def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
        and os.environ.get("GITHUB_WORKFLOW") == "QA - Revalidacion LIVE del formulario de recepciones", "QA receipt form authentication only")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse","HEAD") == head
        and git("rev-parse","HEAD^") == BASE, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact QA read-only changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(APP_BASE, head, ("frontend","backend",*GUARDS))
    equivalent(BASE, head, (".github/qa/qa-ui01-receipt-integral", ".github/workflows/qa-ui01-receipt-integral.yml",
        ".github/workflows/qa-ui01-receipt-orders-retry.yml", ".github/qa/qa-ui01-equivalence/browser.mjs",
        ".github/qa/qa_catalog_recovery.py", ".github/qa/qa_ui01_live_identity.py", ".github/qa/qa_v9_transport.py"))
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    return head

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist() == ["qa-receipt-integral-results.xml"], "exact JUnit member")
        root = ET.fromstring(archive.read("qa-receipt-integral-results.xml"))
    cases = list(root.iter("testcase"))
    require(len(cases) == 1 and cases[0].get("name") == CASE
        and all(cases[0].find(tag) is None for tag in ("failure","error","skipped")), "exact approved case")
    require(MARKER in (cases[0].findtext("system-out") or "").splitlines(), "exact execution marker")

def plan():
    scope()
    r = api(f"actions/runs/{RUN}")
    require(r["head_sha"] == BASE and r["head_branch"] == "qa" and r["status"] == "completed" and r["conclusion"] == "success"
        and r["run_attempt"] == 1 and r["event"] == "push", "prior successful catalog recovery")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(j["jobs"]) == len(jobs) == 4 and set(jobs) == APPROVED
        and all(x["status"] == "completed" and x["conclusion"] == "success" for x in jobs.values()), "all prior quality gates")
    for job_id, names in ((144465100562, ("Scope Lock y conservacion causal de resultados aprobados",)),
        (144465333464, ("Scope y credenciales desechables","Ejecutar exclusivamente el catalogo completo de ordenes","Publicar evidencia individual de cierre")),
        (144468122135, ("Cierre obligatorio del catalogo completo de ordenes",)),
        (144468209905, ("Cierre causal obligatorio",))):
        steps = {s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n) == "success" for n in names), "prior mandatory execution")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    blob = subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"], timeout=90)
    validate_artifact(blob)
    print("QA_RECEIPT_FORM_LIVE_CAUSAL=PASS catalog_102_preserved=1 prior_regressions_preserved=2",flush=True)

def snapshot():
    head = scope()
    pair = stable(head)
    require(pair[1] == head, "exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-receipt-form-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_RECEIPT_FORM_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)

def validate_report(report, head):
    expected = {"sha","environment","anonymousRoutes","viewports","businessWrites","catalogRecovery","inconsistentPage","catalog","warehouses","laterPage","orderBalance","balanceRecovery","cancel"}
    require(set(report) == expected and report["sha"] == head and report["environment"] == "QA"
        and report["anonymousRoutes"] == 1 and report["viewports"] == 16 and report["businessWrites"] == 0
        and report["catalogRecovery"] == report["inconsistentPage"] == report["cancel"] == "PASS", "safe mandatory LIVE form report")
    require(report["catalog"] in {"EMPTY","POPULATED"} and report["warehouses"] in {"EMPTY","POPULATED"}, "observed catalogs")
    if report["catalog"] == "EMPTY":
        require(report["laterPage"] == report["orderBalance"] == report["balanceRecovery"] == "NOT_RUN_NO_APPROVED_ORDER", "empty catalog is not populated coverage")
    else:
        require(report["laterPage"] in {"PASS","NOT_RUN_SINGLE_PAGE"} and report["orderBalance"] == report["balanceRecovery"] == "PASS", "populated balance recovery")

def finish():
    head = scope()
    saved = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-receipt-form-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"] == head and saved["pair"][1] == head and tuple(saved["pair"]) == identity(head), "QA served identity changed")
    report = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-receipt-form-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    print("QA_RECEIPT_FORM_LIVE_RESULT "+" ".join(k+"="+report[k] for k in ("catalog","warehouses","laterPage","orderBalance","balanceRecovery")),flush=True)
    print("QA_RECEIPT_FORM_LIVE_IDENTITY_STABLE=PASS",flush=True)
    print("QA_RECEIPT_FORM_LIVE_EVIDENCE=PASS mandatory=2",flush=True)

if __name__ == "__main__":
    commands = {"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "unknown operation")
    commands[sys.argv[1]]()
