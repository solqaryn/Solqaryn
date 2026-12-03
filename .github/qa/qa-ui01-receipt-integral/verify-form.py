"""QA receipt form dependency recovery; preserve authentic approved LIVE evidence."""
import hashlib
import io
import json
import os
import subprocess
import zipfile

BASE = "dedca0af769348397e73c543cf3f6d24ace28e57"
RUN = 47155521372
ARTIFACT = 15749539080
DIGEST = "27f9c2cc21313383dd362a9da692ea941d88b840cda67e7858da823bac0bb0ba"
FILES = set(["frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-form.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
SUITE = ".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts"
EXPECTED = {
    "sha": BASE, "environment": "QA", "anonymousRoutes": 3, "viewports": 16,
    "businessWrites": 0, "list": "PASS", "negativeDetail": "PASS",
    "pagination": "NOT_RUN_NO_RECORDS", "pageSize": "NOT_RUN_NO_RECORDS",
    "populatedDetail": "NOT_RUN_NO_RECORDS", "details": [],
    "createForm": "PASS", "orderBalance": "NOT_RUN_NO_APPROVED_ORDER"
}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_FORM_BLOCKED: " + label)

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior evidence digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist() == ["qa-receipt-live-results.json"], "exact evidence member")
        report = json.loads(z.read("qa-receipt-live-results.json"))
    require(report == EXPECTED, "preserve exact approved and unexecuted LIVE scopes")
    return report

def git(*args):
    return subprocess.check_output(["git", *args], text=True, timeout=60)

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True, timeout=60))

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Cierre coordinado integral", "QA identity")
    require(git("rev-parse","HEAD").strip() == head and git("rev-parse","HEAD^").strip() == BASE
        and api("branches/qa")["commit"]["sha"] == head, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    old = git("show",BASE+":"+SUITE)
    new = git("show",head+":"+SUITE)
    require(new.startswith(old) and new.count("test('receipt-form recuperacion de catalogos y saldo'") == 1, "preserve previous cases")
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed"
        and run["conclusion"] == "success" and run["run_attempt"] == 1 and run["event"] == "push", "prior LIVE run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs) == 3 and {i:x["conclusion"] for i,x in jobs.items()} ==
        {144428340968:"success",144428571904:"success",144429942887:"success"}, "prior exact jobs")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    blob = subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    validate_artifact(blob)
    print("QA_RECEIPT_FORM_CAUSAL=PASS prior_live_preserved=YES selected_cases=2",flush=True)

if __name__ == "__main__":
    main()
