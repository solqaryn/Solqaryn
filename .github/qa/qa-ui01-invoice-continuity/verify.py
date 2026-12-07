"""Exact QA provenance and non-skippable invoice-component result checks."""
import json
import os
import re
import subprocess
import sys
import unittest
import urllib.request
from pathlib import Path

REPO = "solqaryn/Solqaryn"
BASE = "ad1d1dc03d28dd6fb05ca12196b37476fb0a12de"
RUN = 47754024649
WORKFLOW = "QA - Continuidad agrupada de factura"
EXPECTED_TESTS = 34
PREFIX = ".github/qa/qa-ui01-invoice-continuity/"
FILES = frozenset({
    PREFIX + "factura-view.continuity.spec.ts", PREFIX + "verify.py",
    ".github/workflows/qa-ui01-invoice-continuity.yml",
    "docs/evidencias/QA_UI_01_RECUPERACION_TENANT_2026-12-07.md",
    "CHANGELOG_AI.md", "CHANGELOG_AI_HISTORICO_ad1d1dc0.md",
})
SUCCESS_JOBS = frozenset({146422980567,146423074856,146423074868,146423074882,
    146423074947,146423075018,146423075020,146423075054,146423075073,146429783826})
SKIPPED_JOBS = frozenset({146423075573,146423075719,146423075783,146423076349,
    146423076351,146423076357,146423076395,146423076474,146423076586,146423076622,
    146423076688,146423076725,146429783876,146429783952,146429785397,146429785767})
ARTIFACTS = {
    16031899146: "8c7ec21882d8022ea0b637e80a30d90bdfbf89d605c83ab6d8cf53e595548a47",
    16032194711: "2e84ea62b70cbcbff01c6ed2b0387c95b1f102ee01bc68ff004943f5834c9e9d",
    16033089258: "94e2e35af8ed138922aa7cfd1281c2a8dd695757263c4d83f321b8ab4709df24",
    16033805182: "5783ee968abdc7c17bd2a40c2673c355c4743ac680222a896cc191cb84c70f4d",
    16032853861: "b11af7a04928d6db8fb7274d609fb2de98d5c46b708fbe4a1158fb2ba0c44f75",
    16033003157: "27fa66c86a02f64d536dc4d046defad3d050d6cc569e6aed5fd9ee75a548ca8b",
}

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(path):
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + "/" + path,
        headers={"Authorization": "Bearer " + os.environ["GH_TOKEN"],
                 "Accept": "application/vnd.github+json", "User-Agent": "solqaryn-qa-invoice"})
    with urllib.request.urlopen(request, timeout=45) as response:
        return json.load(response)

def prior_run(run):
    require(run.get("id") == RUN and run.get("head_sha") == BASE and run.get("head_branch") == "qa"
        and run.get("status") == "completed" and run.get("conclusion") == "success"
        and run.get("event") == "push" and run.get("run_attempt") == 1, "Previous run provenance changed")

def plan():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == WORKFLOW,
        "Not an authorized QA invocation")
    require(git("rev-parse", "HEAD") == head and not git("status", "--porcelain"), "Checkout is not exact and clean")
    subprocess.check_call(["git", "merge-base", "--is-ancestor", BASE, head])
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "Unexpected changeset")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    subprocess.check_call(["git", "diff", "--exit-code", BASE, head, "--", "frontend", "backend", "scripts", ".agents"])
    require(git("rev-parse", head + ":CHANGELOG_AI_HISTORICO_ad1d1dc0.md") ==
        git("rev-parse", BASE + ":CHANGELOG_AI.md"), "Prior changelog was not preserved byte-for-byte")
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD advanced")
    prior_run(api(f"actions/runs/{RUN}"))
    payload = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {job["id"]: job for job in payload["jobs"]}
    require(payload["total_count"] == len(jobs) == 26 and set(jobs) == SUCCESS_JOBS | SKIPPED_JOBS,
        "Previous job graph changed")
    require(all(job["status"] == "completed" and job["conclusion"] ==
        ("success" if key in SUCCESS_JOBS else "skipped") for key, job in jobs.items()), "Previous results changed")
    for job, step in ((146422980567, "Scope Lock QA y plan de pruebas"),
                      (146429783826, "Bloquear verde con controles obligatorios omitidos")):
        require(any(s["name"] == step and s["conclusion"] == "success" for s in jobs[job]["steps"]),
            "Missing previous mandatory gate")
    artifacts = {a["id"]: a for a in api(f"actions/runs/{RUN}/artifacts?per_page=100")["artifacts"]}
    for key, digest in ARTIFACTS.items():
        artifact = artifacts.get(key, {})
        require(not artifact.get("expired", True) and artifact.get("digest") == "sha256:" + digest
            and artifact.get("workflow_run", {}).get("id") == RUN
            and artifact.get("workflow_run", {}).get("head_sha") == BASE
            and artifact.get("workflow_run", {}).get("head_branch") == "qa", "Previous artifact mismatch: " + str(key))
    print("QA_INVOICE_CONTINUITY_PLAN=PASS baseline=" + BASE + " previous_success=10 previous_skipped=16 application=IDENTICAL")

def validate_report(text):
    text = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", text)
    file_lines = [line.strip() for line in re.findall(r"(?m)^\s*Test Files\s+([^\r\n]+)", text)]
    test_lines = [line.strip() for line in re.findall(r"(?m)^\s*Tests\s+([^\r\n]+)", text)]
    require(file_lines == ["1 passed (1)"] and test_lines == [f"{EXPECTED_TESTS} passed ({EXPECTED_TESTS})"],
        "Missing, duplicated, failed or skipped invoice test summary")
    require("factura-view.continuity.spec.ts" in text, "Wrong test file")
    return {"tests": EXPECTED_TESTS, "passed": EXPECTED_TESTS, "failed": 0, "skipped": 0,
            "scope": "component_with_mocked_services", "live_business_writes": 0,
            "integral_qa_ui_01": "NOT_CERTIFIED"}

def report(path):
    result = validate_report(Path(path).read_text())
    result.update({"repository": REPO, "branch": "qa", "sha": os.environ["GITHUB_SHA"],
                   "run_id": int(os.environ["GITHUB_RUN_ID"]), "prior_run": RUN, "prior_sha": BASE})
    Path(path).with_suffix(".json").write_text(json.dumps(result, indent=2) + "\n")
    print("QA_INVOICE_CONTINUITY=PASS cases=" + str(EXPECTED_TESTS) + " failures=0 skipped=0")

class VerifierTests(unittest.TestCase):
    def good(self):
        return "factura-view.continuity.spec.ts\n Test Files 1 passed (1)\n      Tests 34 passed (34)\n"
    def test_valid(self):
        self.assertEqual(validate_report(self.good())["passed"], 34)
    def test_ansi(self):
        self.assertEqual(validate_report("\x1b[32m" + self.good().replace("(1)\n", "(1)  \n").replace("(34)\n", "(34)  \n") + "\x1b[0m")["failed"], 0)
    def test_missing(self):
        with self.assertRaises(RuntimeError): validate_report("")
    def test_skipped(self):
        with self.assertRaises(RuntimeError): validate_report(self.good().replace("34 passed (34)", "33 passed | 1 skipped (34)"))
    def test_failure(self):
        with self.assertRaises(RuntimeError): validate_report(self.good().replace("34 passed (34)", "1 failed | 33 passed (34)"))
    def test_fewer(self):
        with self.assertRaises(RuntimeError): validate_report(self.good().replace("34", "33"))
    def test_duplicate(self):
        with self.assertRaises(RuntimeError): validate_report(self.good() * 2)
    def test_wrong_file(self):
        with self.assertRaises(RuntimeError): validate_report(self.good().replace("factura-view.continuity.spec.ts", "other.spec.ts"))
    def test_old_sha(self):
        with self.assertRaises(RuntimeError): prior_run({"id": RUN, "head_sha": "73518199"})
    def test_valid_run(self):
        prior_run({"id": RUN, "head_sha": BASE, "head_branch": "qa", "status": "completed",
                   "conclusion": "success", "event": "push", "run_attempt": 1})

if __name__ == "__main__":
    if sys.argv[1:] == ["self-test"]:
        unittest.main(argv=[sys.argv[0]])
    elif sys.argv[1:] == ["plan"]:
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "report":
        report(sys.argv[2])
    else:
        raise SystemExit("Usage: verify.py self-test|plan|report LOG")
