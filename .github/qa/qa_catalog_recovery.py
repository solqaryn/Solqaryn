"""Exact QA catalogue gate recovery and optional authenticated LIVE readback.

Logs from GitHub Actions are untrusted data: capture privately, strip terminal
control sequences, inspect fixed evidence markers, and never echo raw logs.
No IAM, schema, business-data, deployment or external-account mutation.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from qa_ui01_live_identity import BACKEND, PROXY, REPOSITORY, git, require, single
from qa_v9_transport import request_open

CATALOG_SOURCE = "d825f601ff178da703b8ba3bd41833bfe0ef2ce0"
CATALOG_FAILED = "0ba710980286a5abb0d56eb6e09e886fd6d11836"
CATALOG_FAILED_FILES = frozenset(["frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","docs/evidencias/QA_UI_01_RBAC_ADMINISTRATIVO_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_RBAC_CATALOGOS_RECUPERACION_2026-12-02.md"])
CATALOG_RECOVERY_FILES = frozenset([".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa_catalog_recovery.py","docs/evidencias/QA_UI_01_RBAC_CATALOGOS_RECUPERACION_2026-12-02.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
GUARDS = ("scripts", ".agents", "AGENTS.md", "docs/PROJECT_SCOPE_LOCK.md",
          "render.yaml", "Dockerfile", ".dockerignore")
ANSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")

def normalize_log(raw):
    return CONTROL.sub("", ANSI.sub("", raw))

def read_job_log(job):
    require(isinstance(job, int) and job > 0, "Invalid historical QA job ID")
    # gh protects interactive terminals by default. Here stdout/stderr are
    # captured, not printed. The opt-in is restricted to this fixed QA log.
    require(job in (144028916416, 144040541446), "Unexpected historical QA job")
    result = subprocess.run(
        ["gh", "api", "--allow-escape-sequences",
         f"repos/{REPOSITORY}/actions/jobs/{job}/logs"],
        text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        timeout=90, check=True)
    require(bool(result.stdout), "Historical QA log absent")
    return normalize_log(result.stdout)

def api(path):
    return json.loads(subprocess.check_output(
        ["gh", "api", f"repos/{REPOSITORY}/" + path], text=True, timeout=45))

def equivalent(left, right, paths):
    subprocess.check_call(["git", "merge-base", "--is-ancestor", left, right])
    subprocess.check_call(["git", "diff", "--quiet", left, right, "--", *paths])

def scope():
    require(os.environ.get("CI") == "true"
            and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
            and os.environ.get("GITHUB_REF") == "refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME") == "push"
            and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
            and os.environ.get("GITHUB_WORKFLOW") == "QA - Cierre coordinado integral",
            "QA-only catalogue recovery")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None
            and git("rev-parse", "HEAD") == head
            and git("rev-parse", "HEAD^") == CATALOG_FAILED
            and git("rev-parse", CATALOG_FAILED + "^") == CATALOG_SOURCE,
            "Exact catalogue recovery chain")
    require(set(git("diff", "--name-only", CATALOG_SOURCE, CATALOG_FAILED).splitlines())
            == CATALOG_FAILED_FILES, "Exact first recovery diff")
    require(set(git("diff", "--name-only", CATALOG_FAILED, head).splitlines())
            == CATALOG_RECOVERY_FILES, "Exact second recovery diff")
    subprocess.check_call(["git", "diff", "--check", CATALOG_SOURCE, CATALOG_FAILED])
    subprocess.check_call(["git", "diff", "--check", CATALOG_FAILED, head])
    equivalent(CATALOG_FAILED, head, ("frontend", "backend", *GUARDS))
    equivalent(CATALOG_SOURCE, head, ("frontend/src", "frontend/package.json",
        "frontend/package-lock.json", "frontend/angular.json", "backend", *GUARDS))
    require(api("branches/qa")["commit"]["sha"] == head, "Current QA HEAD")
    return head

def verify_failed_plan():
    scope()
    r = api("actions/runs/47044423080")
    require(r["head_sha"] == CATALOG_FAILED and r["head_branch"] == "qa"
            and r["status"] == "completed" and r["conclusion"] == "failure"
            and r["event"] == "push" and r["run_attempt"] == 1,
            "Exact previous failed run")
    j = api("actions/runs/47044423080/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs) == 15, "Exact preceding job count")
    require({i: x["conclusion"] for i, x in jobs.items()
             if x["conclusion"] != "skipped"}
            == {144040541446: "failure", 144040669659: "failure"},
            "Previous recovery failed before execution")
    require(jobs[144040668594]["name"] == "sweep"
            and jobs[144040668594]["conclusion"] == "skipped",
            "Eight E2E scenarios must be unexecuted")
    steps = {x["name"]: x["conclusion"] for x in jobs[144040541446]["steps"]}
    require(steps.get("Scope Lock QA y plan de pruebas") == "failure",
            "Exact failed step")
    log = read_job_log(144040541446)
    markers = (
        "SOLQARYN PROJECT SCOPE GATE OK",
        "QA_UI01_IDENTITY_SELF_TEST=PASS",
        "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway",
        "actions/jobs/144028916416/logs",
        "returned non-zero exit status 1",
    )
    require(all(x in log for x in markers), "Previous failure cause not proven")
    require("QA_CATALOG_RETRY_CAUSAL=PASS" not in log,
            "Previous recovery plan unexpectedly completed")
    artifacts = api("actions/runs/47044423080/artifacts?per_page=100")
    require(artifacts["total_count"] == 0, "Unexpected previous test artifacts")
    print("QA_CATALOG_PREEXECUTION_RECOVERY=PASS prior=47044423080 executed_e2e=0", flush=True)

def identity(head):
    observed = []
    for origin in (BACKEND, PROXY):
        with request_open(urllib.request.Request(origin + "/health",
                          headers={"Cache-Control": "no-cache"}), 20) as response:
            body = json.load(response)
            require(response.status == 200 and body.get("status") == "ok"
                    and body.get("service") == "Solqaryn API", "Health contract")
            observed.append(response.headers)
        with request_open(urllib.request.Request(origin + "/health/ready",
                          headers={"Cache-Control": "no-cache"}), 20) as response:
            body = json.load(response)
            require(response.status == 200 and body.get("status") == "ready"
                    and body.get("database") == "connected", "QA readiness")
    backend = single(observed[0], "X-Solqaryn-Backend-Commit")
    proxied = single(observed[1], "X-Solqaryn-Backend-Commit")
    frontend = single(observed[1], "X-Solqaryn-Frontend-Commit")
    require(all(re.fullmatch(r"[a-f0-9]{40}", s) for s in (backend, frontend))
            and backend == proxied
            and single(observed[1], "X-Solqaryn-Environment") == "QA",
            "QA layer identity")
    equivalent(backend, head, ("backend", *GUARDS))
    # An older QA frontend may be observed while Vercel is building. Never
    # authenticate on it, and never accept another branch as a fallback.
    subprocess.check_call(["git", "merge-base", "--is-ancestor", frontend, head])
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    if frontend == head:
        equivalent(frontend, head, ("frontend", *GUARDS))
        statuses = api(f"commits/{frontend}/status").get("statuses", [])
        require(any(s.get("context") == "Vercel – solqaryn_qa"
                    and s.get("state") == "success" for s in statuses),
                "Exact Vercel QA status not approved")
    return backend, frontend

def stable(head):
    previous, count = None, 0
    for attempt in range(30):
        pair = identity(head)
        count = (count + 1 if pair == previous else 1) if pair[1] == head else 0
        if count == 3:
            return pair
        previous = pair
        if attempt < 29:
            time.sleep(10)
    raise RuntimeError("Exact stable QA frontend not observed")

def snapshot():
    head = scope()
    pair = stable(head)
    path = Path(os.environ["RUNNER_TEMP"]) / "qa-catalog-live-pair.json"
    path.write_text(json.dumps({"head": head, "pair": list(pair)}), encoding="utf-8")
    print(f"QA_CATALOG_LIVE_IDENTITY=PASS backend={pair[0]} frontend={pair[1]}", flush=True)

def finish():
    head = scope()
    path = Path(os.environ["RUNNER_TEMP"]) / "qa-catalog-live-pair.json"
    saved = json.loads(path.read_text(encoding="utf-8"))
    require(saved["head"] == head and tuple(saved["pair"]) == identity(head)
            and saved["pair"][1] == head, "Deployed QA layers changed during browser validation")
    print("QA_CATALOG_LIVE_STABLE=PASS", flush=True)

def self_test():
    from unittest.mock import patch
    raw = "\x1b[31m2 failed\x1b[0m\n\x1b[32m106 passed\x1b[0m (15.7m)\x07"
    require(normalize_log(raw) == "2 failed\n106 passed (15.7m)",
            "ANSI log normalization")
    require(normalize_log("two unrelated results") == "two unrelated results",
            "Log normalization must not manufacture evidence")
    head, old = "a" * 40, "b" * 40
    with patch("time.sleep"):
        with patch(__name__ + ".identity", side_effect=[
                (old, old), (old, head), (head, head), (head, head), (head, head)]) as mock:
            require(stable(head) == (head, head) and mock.call_count == 5,
                    "Require three identical exact frontend samples")
        with patch(__name__ + ".identity", return_value=(old, old)) as mock:
            try:
                stable(head)
            except RuntimeError as error:
                require(str(error) == "Exact stable QA frontend not observed"
                        and mock.call_count == 30, "Bounded old deployment rejection")
            else:
                raise AssertionError("Old frontend accepted")
    print("QA_CATALOG_RECOVERY_SELF_TEST=PASS", flush=True)

if __name__ == "__main__":
    commands = {"self-test": self_test, "snapshot": snapshot, "finish": finish}
    require(len(sys.argv) == 2 and sys.argv[1] in commands, "Unknown recovery operation")
    commands[sys.argv[1]]()
