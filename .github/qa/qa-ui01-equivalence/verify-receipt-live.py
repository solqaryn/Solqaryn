"""Read-only QA receipt equivalence after the local populated list certificate."""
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

BASE = "f54dec6ccc3e56179ebc30da78eb883f256372d1"
RUN = 47150928581
ARTIFACT = 15749535593
DIGEST = "4fb17076cfb0ec23e46889ea4145dc8ac0f82c58ab5d77fd56859c4e39bf715e"
FILES = frozenset([".github/qa/qa-ui01-equivalence/receipt-live.mjs",".github/qa/qa-ui01-equivalence/verify-receipt-live.py",".github/workflows/qa-ui01-receipt-live.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
APPROVED = {144411856468,144412089825,144412089860,144412089902,144412089915,144412090366,144414634745,144418844163}
CASE = "receipt-list poblado paginacion filtros y recuperacion"
MARKER = "QA_RECEIPT_LIST=PASS documents=22 pages=3 widths=16 late_read=PASS recovery=PASS"

def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
        and os.environ.get("GITHUB_WORKFLOW") == "QA - Equivalencia LIVE de recepciones de compra", "QA receipt authentication only")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse","HEAD") == head
        and git("rev-parse","HEAD^") == BASE, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact QA read-only changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE, head, ("frontend","backend",*GUARDS,
        ".github/qa/qa-ui01-receipt-integral", ".github/workflows/qa-ui01-receipt-integral.yml",
        ".github/qa/qa-ui01-equivalence/browser.mjs", ".github/qa/qa_catalog_recovery.py",
        ".github/qa/qa_ui01_live_identity.py", ".github/qa/qa_v9_transport.py"))
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    return head

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "previous JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist() == ["qa-receipt-integral-results.xml"], "exact JUnit member")
        root = ET.fromstring(archive.read("qa-receipt-integral-results.xml"))
    cases = list(root.iter("testcase"))
    require(len(cases) == 1 and cases[0].get("name") == CASE
        and all(cases[0].find(tag) is None for tag in ("failure","error","skipped")), "exact approved list case")
    require(MARKER in (cases[0].findtext("system-out") or "").splitlines(), "exact receipt list execution marker")

def plan():
    scope()
    r = api(f"actions/runs/{RUN}")
    require(r["head_sha"] == BASE and r["head_branch"] == "qa" and r["status"] == "completed" and r["conclusion"] == "success"
        and r["run_attempt"] == 1 and r["event"] == "push", "prior green receipt list run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs) and {i for i,x in jobs.items() if x["conclusion"] == "success"} == APPROVED
        and all(x["conclusion"] in ("success","skipped") for x in jobs.values()), "exact prior quality gates")
    for job_id, names in ((144411856468, ("Scope Lock QA y plan de pruebas",)),
        (144412089915, ("Scope y credenciales desechables","Ejecutar listado poblado sin repetir ocho perfiles","Publicar evidencia individual de cierre")),
        (144414634745, ("Cierre obligatorio del listado poblado",)),(144418844163, ("Bloquear verde con controles obligatorios omitidos",))):
        steps = {s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n) == "success" for n in names), "prior mandatory execution")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    blob = subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"], timeout=90)
    validate_artifact(blob)
    print("QA_RECEIPT_LIVE_CAUSAL=PASS profiles_preserved=8 populated_list_preserved=1",flush=True)

def snapshot():
    head = scope()
    pair = stable(head)
    require(pair[1] == head, "exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-receipt-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_RECEIPT_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)

def validate_report(report, head):
    expected = {"sha","environment","anonymousRoutes","viewports","businessWrites","list","negativeDetail","pagination","pageSize","populatedDetail","details","createForm","orderBalance"}
    require(set(report) == expected and report["sha"] == head and report["environment"] == "QA"
        and report["anonymousRoutes"] == 3 and report["viewports"] == 16 and report["businessWrites"] == 0
        and report["list"] == report["negativeDetail"] == "PASS", "safe mandatory LIVE report")
    require(report["pagination"] in {"PASS","NOT_APPLICABLE_SINGLE_PAGE","NOT_RUN_NO_RECORDS"}
        and report["pageSize"] in {"PASS","NOT_RUN_NO_RECORDS"}
        and (report["pagination"] == "NOT_RUN_NO_RECORDS") == (report["pageSize"] == "NOT_RUN_NO_RECORDS"), "pagination coverage")
    details = report["details"]
    require(isinstance(details,list) and len(details) <= 3, "bounded populated detail coverage")
    require(all(set(x) == {"state","cancelDialog"} and x["state"] in {"Borrador","Recibida","Anulada"}
        and x["cancelDialog"] in {"PASS","NOT_APPLICABLE_STATE_OR_PERMISSION"}
        and (x["state"] != "Anulada" or x["cancelDialog"] != "PASS") for x in details)
        and len({x["state"] for x in details}) == len(details), "exact detail states")
    require(report["populatedDetail"] == ("PASS" if details else "NOT_RUN_NO_RECORDS"), "explicit unavailable detail")
    require(report["createForm"] in {"PASS","NOT_RUN_NO_CREATE_PERMISSION"}
        and report["orderBalance"] in {"PASS","NOT_RUN_NO_FORM","NOT_RUN_NO_APPROVED_ORDER"}
        and (report["createForm"] != "PASS") == (report["orderBalance"] == "NOT_RUN_NO_FORM"), "explicit form coverage")

def finish():
    head = scope()
    saved = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-receipt-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"] == head and saved["pair"][1] == head and tuple(saved["pair"]) == identity(head), "QA served identity changed")
    report = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-receipt-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    print("QA_RECEIPT_LIVE_RESULT "+" ".join(k+"="+report[k] for k in ("pagination","pageSize","populatedDetail","createForm","orderBalance")),flush=True)
    print("QA_RECEIPT_LIVE_IDENTITY_STABLE=PASS",flush=True)
    print("QA_RECEIPT_LIVE_EVIDENCE=PASS mandatory=2",flush=True)

if __name__ == "__main__":
    commands = {"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "unknown operation")
    commands[sys.argv[1]]()
