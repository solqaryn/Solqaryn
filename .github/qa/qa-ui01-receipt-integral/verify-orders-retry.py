"""QA-only recovery: preserve exact approved evidence and run the failed catalog case."""
import hashlib
import io
import itertools
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "ce2dc03ac3c8e3b2dd7033972ef15b34e562df90"
RETRY_PARENT = "1f5ed98fd50a0193a5732e82173003edda045eb9"
RETRY_RUN = 47163159633
GUARD = ".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh"
RUN = 47160363353
ARTIFACT = 15754680228
DIGEST = "0e815fc62b06d02b77974e036fee2a427448582426e41eeb51b723a699875630"
SUITE = ".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts"
FILES = {
    SUITE,
    ".github/qa/qa-ui01-receipt-integral/verify-orders-retry.py",
    ".github/workflows/qa-ui01-receipt-integral.yml",
    ".github/workflows/qa-ui01-receipt-orders-retry.yml",
    "docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "CHANGELOG_AI.md",
}
RETRY_FILES = (FILES - {SUITE}) | {GUARD}
CASE = "receipt-form catalogo completo de ordenes aprobadas"
MARKERS = {
    "receipt-integral Crear": "QA_RECEIPT_INTEGRAL_CREAR=PASS",
    "receipt-form recuperacion de catalogos y saldo": "QA_RECEIPT_FORM_DEPENDENCIES=PASS catalogs=PASS recovery=PASS late_balance=PASS complete_order=PASS widths=16 writes=0",
}
APPROVED = {
    144445810374: "plan",
    144446034019: "ci / Backend Release y pruebas",
    144446034203: "ci / Frontend producción y routing",
    144446034271: "ci / Higiene y scope",
    144446034345: "smoke / QA disponibilidad, aislamiento y smoke",
}
FAILED = {
    "receipt-integral / Recuperacion de dependencias del formulario y alta idempotente",
    "receipt-integral / required-closure",
    "verify-required-closure",
}


def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_ORDERS_RETRY_BLOCKED: " + label)


def validate_cases(root):
    cases = list(root.iter("testcase"))
    require(len(cases) == 3 and {c.get("name") for c in cases} == set(MARKERS) | {CASE}, "exact three prior cases")
    for c in cases:
        name = c.get("name")
        if name in MARKERS:
            require(all(c.find(tag) is None for tag in ("failure", "error", "skipped")), "approved case has a negative marker")
            require(MARKERS[name] in (c.findtext("system-out") or "").splitlines(), "exact approved execution marker")
        else:
            failures = c.findall("failure")
            require(len(failures) == 1 and c.find("error") is None and c.find("skipped") is None, "exact failed case")
            failure = failures[0]
            detail = "".join(failure.itertext())
            require(failure.get("type") == "expect.toEqual" and "expect(seen).toEqual([1,2])" in detail and "-   2," in detail and "889" in detail, "exact retry synchronization failure")


def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "original JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist() == ["qa-receipt-integral-results.xml"], "exact JUnit member")
        validate_cases(ET.fromstring(archive.read("qa-receipt-integral-results.xml")))


def validate_run(run, result):
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed"
        and run["conclusion"] == "failure" and run["run_attempt"] == 1 and run["event"] == "push", "prior completed failed run")
    jobs = {j["id"]: j for j in result["jobs"]}
    require(result["total_count"] == len(result["jobs"]) == len(jobs), "all prior jobs")
    require({i: j["name"] for i, j in jobs.items() if j["conclusion"] == "success"} == APPROVED, "all five prior independent gates must be green")
    require({j["name"] for j in jobs.values() if j["conclusion"] == "failure"} == FAILED
        and sum(j["conclusion"] == "failure" for j in jobs.values()) == len(FAILED)
        and all(j["status"] == "completed" and j["conclusion"] in ("success", "failure", "skipped") for j in jobs.values()), "only the exact failed scenario and dependent closures")
    require(jobs[144446034221]["conclusion"] == "failure" and jobs[144448557577]["conclusion"] == "failure", "exact failed browser and closure jobs")
    steps = {s["name"]: s["conclusion"] for s in jobs[144446034221]["steps"]}
    require(steps.get("Scope y credenciales desechables") == "success" and steps.get("Ejecutar dependencias del formulario y regresion de Crear") == "failure"
        and steps.get("Publicar evidencia individual de cierre") == "success", "authentic browser failure and published evidence")
    scope = {s["name"]: s["conclusion"] for s in jobs[144445810374]["steps"]}
    require(scope.get("Scope Lock QA y plan de pruebas") == "success", "prior scope and causal proof")


def git(*args):
    return subprocess.check_output(["git", *args], text=True, timeout=60)


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True, timeout=60))


def verify_invocations():
    base = {"CI": "true", "GITHUB_REPOSITORY": "solqaryn/Solqaryn",
        "GITHUB_REF": "refs/heads/qa", "GITHUB_EVENT_NAME": "push", "GITHUB_RUN_ATTEMPT": "1"}
    callers = ("QA - Cierre coordinado integral", "QA - Recuperacion causal del catalogo de ordenes", "Unapproved workflow")
    keys = ("RECEIPT_LIST_ONLY", "RECEIPT_FORM_ONLY", "RECEIPT_ORDERS_RETRY_ONLY")
    expected = {
        (callers[0], "true", "false", "false"): "receipt-list ",
        (callers[0], "false", "true", "false"): "receipt-form |receipt-integral Crear$",
        (callers[0], "false", "false", "false"): "receipt-integral ",
        (callers[1], "false", "false", "true"): CASE + "$",
    }
    count = 0
    for caller, *flags in itertools.product(callers, ("true", "false", ""), ("true", "false", ""), ("true", "false", "")):
        env = {**base, "GITHUB_WORKFLOW": caller, **dict(zip(keys, flags))}
        result = subprocess.run(["bash", GUARD], env=env, capture_output=True, text=True, timeout=5)
        want = expected.get((caller, *flags))
        require((result.returncode == 0) == (want is not None)
            and result.stdout == ("" if want is None else want + "\n"), "caller/selector combination " + str((caller, *flags)))
        count += 1
    for key, value in (("CI","false"), ("GITHUB_REPOSITORY","other/repo"), ("GITHUB_REF","refs/heads/dev"),
            ("GITHUB_EVENT_NAME","workflow_dispatch"), ("GITHUB_RUN_ATTEMPT","2")):
        env = {**base, "GITHUB_WORKFLOW": callers[1], **dict(zip(keys, ("false","false","true"))), key: value}
        require(subprocess.run(["bash", GUARD], env=env, capture_output=True, timeout=5).returncode != 0,
            "reject invalid identity " + key)
        count += 1
    print("QA_RECEIPT_INVOCATION_SELF_TEST=PASS cases=" + str(count), flush=True)


def verify_blocked_retry(head):
    require(git("rev-parse", "HEAD^^").strip() == BASE, "original causal parent")
    require(set(git("diff","--name-only",BASE,RETRY_PARENT).splitlines()) == FILES, "original recovery changeset")
    require(set(git("diff","--name-only",RETRY_PARENT,head).splitlines()) == RETRY_FILES, "only invocation, verifier and documentation")
    require(git("show", RETRY_PARENT + ":" + SUITE) == git("show",head + ":" + SUITE), "corrected E2E entirely unchanged")
    subprocess.check_call(["git","diff","--check",RETRY_PARENT,head])
    run = api(f"actions/runs/{RETRY_RUN}")
    require(run["head_sha"] == RETRY_PARENT and run["head_branch"] == "qa" and run["status"] == "completed"
        and run["conclusion"] == "failure" and run["run_attempt"] == 1 and run["event"] == "push", "exact blocked prior recovery")
    result = api(f"actions/runs/{RETRY_RUN}/jobs?per_page=100")
    jobs = {j["id"]:j for j in result["jobs"]}
    require(result["total_count"] == len(result["jobs"]) == len(jobs) == 4
        and {i:j["conclusion"] for i,j in jobs.items()} ==
        {144458206422:"success",144458409473:"failure",144458939789:"failure",144459011445:"failure"}
        and all(j["status"] == "completed" for j in jobs.values()), "exact previous setup and closure results")
    plan = {s["name"]:s["conclusion"] for s in jobs[144458206422]["steps"]}
    require(plan.get("Scope Lock y conservacion causal de resultados aprobados") == "success", "prior approved causal verification")
    steps = {s["name"]:s["conclusion"] for s in jobs[144458409473]["steps"]}
    require(steps.get("Scope y credenciales desechables") == "failure"
        and all(steps.get(n) == "skipped" for n in ("Preparar API y MySQL aislado","Instalar dependencias bloqueadas por lockfile",
            "Descargar Chromium y comprobar arranque real","Compilar y comprobar frontend local",
            "Ejecutar exclusivamente el catalogo completo de ordenes","Publicar evidencia individual de cierre")), "no prior functional execution")
    require(api(f"actions/runs/{RETRY_RUN}/artifacts")["total_count"] == 0, "no prior browser artifact")
    print("QA_RECEIPT_ORDERS_SETUP_RECOVERY=PASS blocked_run=47163159633 browser_not_run=YES", flush=True)


def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Recuperacion causal del catalogo de ordenes"
        and os.environ.get("QA_BEFORE") == RETRY_PARENT, "QA identity and exact push parent")
    require(re.fullmatch(r"[0-9a-f]{40}", head) and git("rev-parse", "HEAD").strip() == head and git("rev-parse", "HEAD^").strip() == RETRY_PARENT
        and api("branches/qa")["commit"]["sha"] == head, "exact QA parent and HEAD")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES | {GUARD}, "exact cumulative test-only changeset")
    verify_invocations()
    verify_blocked_retry(head)
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    old = git("show", BASE + ":" + SUITE)
    new = git("show", head + ":" + SUITE)
    separator = "test('" + CASE + "'"
    require(old.count(separator) == new.count(separator) == 1 and old.split(separator)[0] == new.split(separator)[0], "all ten earlier scenarios remain byte-for-byte identical")
    validate_run(api(f"actions/runs/{RUN}"), api(f"actions/runs/{RUN}/jobs?per_page=100"))
    artifact = api(f"actions/artifacts/{ARTIFACT}")
    require(not artifact["expired"] and artifact["digest"] == "sha256:" + DIGEST and artifact["workflow_run"]["id"] == RUN
        and artifact["workflow_run"]["head_sha"] == BASE and artifact["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    validate_artifact(subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"], timeout=90))
    print("QA_RECEIPT_ORDERS_RETRY_CAUSAL=PASS independent_gates=5 preserved_cases=2 selected_cases=1", flush=True)


if __name__ == "__main__":
    main()
