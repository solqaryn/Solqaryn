"""QA-only read-only evaluation validation; preserve the previously approved MySQL evidence."""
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

BASE = "3e59cb6c9348c24ed197f3ce6c6d8ae8ac5456b1"
RUN = 47178087348
ARTIFACT = 15762366345
DIGEST = "8f2bfd6a6a0a8fa8e08d312793c4b619542ae99e051c466c9a454abdf2eeb50a"
FILES = frozenset([".github/qa/qa-ui01-equivalence/evaluation-live.mjs",".github/qa/qa-ui01-equivalence/verify-evaluation-live.py",".github/workflows/qa-ui01-evaluation-live.yml","docs/evidencias/QA_UI_01_EVALUACIONES_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md"])
APPROVED = {144509412327,144509716382,144509716407,144509716430,144509716471,144509716915,144511778601,144518326941}
SKIPPED = {144509717568,144509717585,144509717958,144509718244,144509718253,144509718405,144509718903,144509719204,144509719539,144518326579,144518327886,144518328044,144518329777}
CASE = "evaluation populated list detail and generation"
MARKER = "QA_EVALUATION_POPULATED=PASS seeded=21 generated=1 paging=PASS recovery=PASS stale_detail=REJECTED rbac=PASS isolation=PASS widths=16"

def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Validacion LIVE de evaluaciones de proveedor", "QA evaluation authentication only")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse","HEAD") == head
        and git("rev-parse","HEAD^") == BASE, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact QA read-only changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE, head, ("frontend","backend",*GUARDS,".github/qa/qa-ui01-receipt-integral",
        ".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml",
        ".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa_catalog_recovery.py",
        ".github/qa/qa_ui01_live_identity.py",".github/qa/qa_v9_transport.py"))
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    return head

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist() == ["qa-receipt-integral-results.xml"], "exact JUnit member")
        root = ET.fromstring(archive.read("qa-receipt-integral-results.xml"))
    cases = list(root.iter("testcase"))
    require(root.get("tests") == "1" and all(root.get(k) == "0" for k in ("failures","errors","skipped"))
        and len(cases) == 1 and cases[0].get("name") == CASE
        and all(cases[0].find(tag) is None for tag in ("failure","error","skipped")), "exact approved case")
    require(MARKER in (cases[0].findtext("system-out") or "").splitlines(), "exact execution marker")

def plan():
    scope()
    r = api(f"actions/runs/{RUN}")
    require(r["head_sha"] == BASE and r["head_branch"] == "qa" and r["status"] == "completed"
        and r["conclusion"] == "success" and r["run_attempt"] == 1 and r["event"] == "push", "prior successful evaluation run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(j["jobs"]) == len(jobs) == 21 and set(jobs) == APPROVED | SKIPPED
        and all(x["status"] == "completed" and x["conclusion"] == ("success" if i in APPROVED else "skipped") for i,x in jobs.items()), "all prior gates and exact skips")
    for job_id, names in ((144509412327,("Scope Lock QA y plan de pruebas",)),
        (144509716471,("Scope y credenciales desechables","Ejecutar exclusivamente evaluaciones de proveedor","Publicar evidencia individual de cierre")),
        (144511778601,("Cierre obligatorio de evaluaciones de proveedor",)),
        (144518326941,("Bloquear verde con controles obligatorios omitidos",))):
        steps = {s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n) == "success" for n in names), "prior mandatory execution")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    validate_artifact(subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90))
    print("QA_EVALUATION_LIVE_CAUSAL=PASS prior_gates=8 local_cases=1",flush=True)

def snapshot():
    head = scope()
    pair = stable(head)
    require(pair[1] == head, "exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-evaluation-live-pair.json").write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_EVALUATION_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)

def validate_report(report, head):
    expected = {"sha","environment","anonymousRoutes","viewports","businessWrites","listRecovery","inconsistentPage","invalidFilters","clearFilters","population","paging","detail","combined","filteredState","generationGuard"}
    require(set(report) == expected and report["sha"] == head and report["environment"] == "QA"
        and report["anonymousRoutes"] == 1 and report["viewports"] == 16 and report["businessWrites"] == 0
        and all(report[k] == "PASS" for k in ("listRecovery","inconsistentPage","invalidFilters","clearFilters")), "safe mandatory LIVE report")
    require(report["population"] in {"EMPTY","POPULATED"} and report["filteredState"] in {"EMPTY","POPULATED"}
        and report["generationGuard"] in {"PASS","NOT_RUN_NO_CREATE_PERMISSION"}, "observed states")
    if report["population"] == "EMPTY":
        require(report["paging"] == report["detail"] == report["combined"] == "NOT_RUN_NO_RECORDS", "empty data not populated coverage")
    else:
        require(report["paging"] in {"PASS","NOT_RUN_SINGLE_PAGE"} and report["detail"] == report["combined"] == "PASS", "populated evidence")

def self_test():
    head = BASE
    good = {"sha":head,"environment":"QA","anonymousRoutes":1,"viewports":16,"businessWrites":0,
        "listRecovery":"PASS","inconsistentPage":"PASS","invalidFilters":"PASS","clearFilters":"PASS",
        "population":"EMPTY","paging":"NOT_RUN_NO_RECORDS","detail":"NOT_RUN_NO_RECORDS","combined":"NOT_RUN_NO_RECORDS",
        "filteredState":"EMPTY","generationGuard":"NOT_RUN_NO_CREATE_PERMISSION"}
    valid = [good,{**good,"population":"POPULATED","paging":"PASS","detail":"PASS","combined":"PASS","generationGuard":"PASS"},
        {**good,"population":"POPULATED","paging":"NOT_RUN_SINGLE_PAGE","detail":"PASS","combined":"PASS"}]
    for r in valid:
        validate_report(r,head)
    negatives = [{"sha":"other"},{"environment":"DEV"},{"anonymousRoutes":0},{"viewports":15},{"businessWrites":1},
        {"listRecovery":"FAIL"},{"inconsistentPage":"FAIL"},{"invalidFilters":"FAIL"},{"clearFilters":"FAIL"},
        {"detail":"PASS"},{"population":"POPULATED"},{"paging":"PASS"},{"generationGuard":"UNKNOWN"},{"filteredState":"UNKNOWN"},{"extra":True}]
    for change in negatives:
        try:
            validate_report({**good,**change},head)
        except Exception:
            continue
        raise RuntimeError("negative evidence accepted")
    print("QA_EVALUATION_LIVE_REPORT_SELF_TEST=PASS cases="+str(len(valid)+len(negatives)),flush=True)

def finish():
    head = scope()
    saved = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-evaluation-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"] == head and saved["pair"][1] == head and tuple(saved["pair"]) == identity(head), "QA served identity changed")
    report = json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-evaluation-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    print("QA_EVALUATION_LIVE_RESULT "+" ".join(k+"="+report[k] for k in ("population","paging","detail","combined","filteredState","generationGuard")),flush=True)
    print("QA_EVALUATION_LIVE_IDENTITY_STABLE=PASS",flush=True)

if __name__ == "__main__":
    commands = {"plan":plan,"snapshot":snapshot,"finish":finish,"self-test":self_test}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "unknown operation")
    commands[sys.argv[1]]()
