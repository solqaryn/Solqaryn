"""SOLQARYN QA-UI-01, five-route residual certification. Fail closed."""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

REPO = "solqaryn/Solqaryn"
BRANCH = "refs/heads/qa"
PARENT = "d47dca36eff3fd63ae3a4483177a567f5cc95e99"
FAILED_SCOPE_SHA = "ca1cb46455098aa3863d1c0b13df9157597538d4"
FAILED_SCOPE_RUN = 47847544047
FAILED_RESIDUAL_SHA = "c723e12cc67f854049a88e82503a99901487817a"
FAILED_RESIDUAL_RUN = 47847822787
FAILED_RBAC_SHA = "9727e3c1a98ee1875be5fd43173c0547ba558e9f"
FAILED_RBAC_RUN = 47849039321
FAILED_GUARD_SHA = "81dafa97f0f6bc23cd7f89f141afd08de053eb32"
FAILED_GUARD_RUN = 47850576926
FAILED_GUARD_ARTIFACT = 16073142303
FAILED_GUARD_DIGEST = "472678efdceb90d2f553389d8a51e0773c395e002ef49749b019e65a0680c5bb"
GUARD_REPAIR_FILES = {".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts",
                      ".github/qa/qa-ui01-five-integral/verify.py",
                      "docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md",
                      "CHANGELOG_AI.md"}
FAILED_RBAC_ARTIFACT = 16073457123
FAILED_RBAC_DIGEST = "da5236a8c9a1c6f7e7e43180f51afbc97c303e14da5f1f590187477ab70f1755"
FAILED_RESIDUAL_ARTIFACT = 16073166880
FAILED_RESIDUAL_DIGEST = "4c3f7357c99db3c6283f5c85da966f3c1933efd9b9ed6d7ad096742955e449b8"
RECOVERY_FILES = {".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts",
                  ".github/qa/qa-ui01-five-integral/verify.py",
                  ".github/workflows/qa-ui01-five-integral.yml",
                  "docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md",
                  "CHANGELOG_AI.md"}
REPAIR_FILES = {".github/qa/qa-ui01-five-integral/verify.py", "CHANGELOG_AI.md",
                "docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md"}
EXPECTED = {
    ".github/workflows/qa-ui01-five-integral.yml",
    ".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts",
    ".github/qa/qa-ui01-five-integral/qa-five-integral-setup.ts",
    ".github/qa/qa-ui01-five-integral/playwright.qa-five-integral.config.ts",
    ".github/qa/qa-ui01-five-integral/verify.py",
    "docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md",
    "CHANGELOG_AI.md",
}
APPROVED_CASE = "QA5-FINAL /productos filtros Marca Modelo Color Talla con variante propia y aislamiento"
CASES = {
    APPROVED_CASE,
    "QA5-FINAL /metodos-pago operaciones reales de UI, recuperación y persistencia",
    "QA5-FINAL /metodos-pago permisos granulares con perfiles e HTTP reales",
}
APPROVED_METHOD_UI = "QA5-FINAL /metodos-pago operaciones reales de UI, recuperación y persistencia"
RESIDUAL_CASES = CASES - {APPROVED_CASE, APPROVED_METHOD_UI}
# Direct Angular consumers of the four administrative product catalogs.
DIRECT = {
    "frontend/src/app/features/catalogos-producto/catalogo-producto-list.component.ts",
    "frontend/src/app/features/productos/productos-list.component.ts",
    "frontend/src/app/features/productos/producto-form.component.ts",
    "frontend/src/app/features/productos/producto-variantes.component.ts",
}
BASELINES = {
    46920019397: "6ead81aa1090d13b8f5540623266655b4bf445a9",
    46914406830: "2cb185b8ee5714d594b17cf9f6a6f9b463518de6",
    46960065484: "4f7c760780edbceaa5640e37a5aa9f0f1b0b193f",
    47129802842: "94441738214cce87f897f654e10fe7b7759e7164",
    47824061818: "1a3e2616da24138895a7e1202090f59fd5bcfac2",
    47829021855: "a186fa62846037e63e3df361c6389d4de550352f",
}

def need(ok, message):
    if not ok:
        raise RuntimeError("QA_UI01_FIVE_INTEGRAL_NO_GO: " + message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True, timeout=40))

def plan():
    need(os.getenv("CI") == "true" and
         os.getenv("GITHUB_REPOSITORY") == REPO and
         os.getenv("GITHUB_REF") == BRANCH and
         os.getenv("GITHUB_EVENT_NAME") == "push" and
         os.getenv("GITHUB_RUN_ATTEMPT") == "1" and
         os.getenv("GITHUB_WORKFLOW") == "QA - Cierre integral dirigido de cinco rutas",
         "identity/event/attempt")
    need(git("rev-parse", "HEAD") == os.environ.get("GITHUB_SHA") and
         git("rev-parse", "HEAD^") == FAILED_GUARD_SHA and
         git("rev-parse", FAILED_GUARD_SHA + "^") == FAILED_RBAC_SHA and
         git("rev-parse", FAILED_RBAC_SHA + "^") == FAILED_RESIDUAL_SHA and
         git("rev-parse", FAILED_RESIDUAL_SHA + "^") == FAILED_SCOPE_SHA and
         git("rev-parse", FAILED_SCOPE_SHA + "^") == PARENT,
         "pinned QA causal ancestors")
    original = set(git("diff", "--name-only", PARENT, FAILED_SCOPE_SHA).splitlines())
    correction = set(git("diff", "--name-only", FAILED_SCOPE_SHA, FAILED_RESIDUAL_SHA).splitlines())
    residual = set(git("diff", "--name-only", FAILED_RESIDUAL_SHA, FAILED_RBAC_SHA).splitlines())
    rb_fix = set(git("diff", "--name-only", FAILED_RBAC_SHA, FAILED_GUARD_SHA).splitlines())
    guard_fix = set(git("diff", "--name-only", FAILED_GUARD_SHA, "HEAD").splitlines())
    changed = set(git("diff", "--name-only", PARENT, "HEAD").splitlines())
    need(original == EXPECTED and changed == EXPECTED, "original batch allowlist unchanged")
    need(correction == REPAIR_FILES, "first scope correction only")
    need(residual == RECOVERY_FILES and rb_fix == RECOVERY_FILES,
         "preserve two previous causal corrections and restrict RBAC fix to arnes")
    need(guard_fix == GUARD_REPAIR_FILES, "guard navigation synchronization only")
    failed = gh(f"repos/{REPO}/actions/runs/{FAILED_SCOPE_RUN}")
    need(failed["head_sha"] == FAILED_SCOPE_SHA and failed["head_branch"] == "qa" and
         failed["status"] == "completed" and failed["conclusion"] == "failure",
         "prior scope failure provenance")
    subprocess.check_call(["git", "diff", "--check", PARENT, FAILED_SCOPE_SHA])
    subprocess.check_call(["git", "diff", "--check", FAILED_SCOPE_SHA, FAILED_RESIDUAL_SHA])
    subprocess.check_call(["git", "diff", "--check", FAILED_RESIDUAL_SHA, FAILED_RBAC_SHA])
    subprocess.check_call(["git", "diff", "--check", FAILED_RBAC_SHA, FAILED_GUARD_SHA])
    subprocess.check_call(["git", "diff", "--check", FAILED_GUARD_SHA, "HEAD"])
    subprocess.check_call(["git", "diff", "--exit-code", PARENT, "HEAD", "--",
                           "frontend/src", "backend", "scripts", ".agents", "AGENTS.md",
                           "docs/PROJECT_SCOPE_LOCK.md", "frontend/package.json", "frontend/package-lock.json"])
    previous = gh(f"repos/{REPO}/actions/runs/{FAILED_RESIDUAL_RUN}")
    need(previous["head_sha"] == FAILED_RESIDUAL_SHA and
         previous["head_branch"] == "qa" and previous["event"] == "push" and
         previous["run_attempt"] == 1 and previous["status"] == "completed" and
         previous["conclusion"] == "failure", "prior directed browser identity")
    jobs = gh(f"repos/{REPO}/actions/runs/{FAILED_RESIDUAL_RUN}/jobs")
    by_name = {j["name"]: j for j in jobs["jobs"]}
    need(jobs["total_count"] == 3 and len(by_name) == 3 and
         by_name["plan"]["conclusion"] == "success" and
         by_name["Cierre dirigido de cinco rutas y permisos financieros"]["conclusion"] == "failure" and
         by_name["required-closure"]["conclusion"] == "failure", "prior directed jobs")
    metadata = gh(f"repos/{REPO}/actions/artifacts/{FAILED_RESIDUAL_ARTIFACT}")
    need(metadata["digest"] == "sha256:" + FAILED_RESIDUAL_DIGEST and
         not metadata["expired"] and
         metadata["workflow_run"]["id"] == FAILED_RESIDUAL_RUN and
         metadata["workflow_run"]["head_sha"] == FAILED_RESIDUAL_SHA and
         metadata["workflow_run"]["head_branch"] == "qa", "authentic JUnit artifact")
    archived = subprocess.check_output(["gh", "api",
        f"repos/{REPO}/actions/artifacts/{FAILED_RESIDUAL_ARTIFACT}/zip"], timeout=120)
    need(hashlib.sha256(archived).hexdigest() == FAILED_RESIDUAL_DIGEST, "historical zip digest")
    with zipfile.ZipFile(io.BytesIO(archived)) as z:
        need(z.namelist() == ["qa-five-integral-results.xml"], "one exact JUnit member")
        old = ET.fromstring(z.read("qa-five-integral-results.xml"))
    old_cases = list(old.iter("testcase"))
    need(len(old_cases) == 3 and {c.get("name") for c in old_cases} == CASES,
         "exact prior case identities")
    for row in old_cases:
        if row.get("name") == APPROVED_CASE:
            need(all(row.find(tag) is None for tag in ("error", "failure", "skipped")),
                 "preserve approved product filters")
        else:
            need(row.find("error") is not None or row.find("failure") is not None,
                 "a previously approved method case must not repeat")
    latest_run = gh(f"repos/{REPO}/actions/runs/{FAILED_RBAC_RUN}")
    need(latest_run["head_sha"] == FAILED_RBAC_SHA and latest_run["head_branch"] == "qa" and
         latest_run["run_attempt"] == 1 and latest_run["event"] == "push" and
         latest_run["status"] == "completed" and latest_run["conclusion"] == "failure",
         "real RBAC predecessor identity")
    latest_jobs = gh(f"repos/{REPO}/actions/runs/{FAILED_RBAC_RUN}/jobs")
    current = {j["name"]: j for j in latest_jobs["jobs"]}
    need(latest_jobs["total_count"] == 3 and len(current) == 3 and
         current["plan"]["conclusion"] == "success" and
         current["Cierre dirigido de cinco rutas y permisos financieros"]["conclusion"] == "failure" and
         current["required-closure"]["conclusion"] == "failure",
         "only the RBAC test failed under fail-closed closure")
    meta = gh(f"repos/{REPO}/actions/artifacts/{FAILED_RBAC_ARTIFACT}")
    need(meta["digest"] == "sha256:" + FAILED_RBAC_DIGEST and not meta["expired"] and
         meta["workflow_run"]["head_sha"] == FAILED_RBAC_SHA and
         meta["workflow_run"]["id"] == FAILED_RBAC_RUN, "RBAC predecessor artifact")
    zip_bytes = subprocess.check_output(["gh", "api",
        f"repos/{REPO}/actions/artifacts/{FAILED_RBAC_ARTIFACT}/zip"], timeout=120)
    need(hashlib.sha256(zip_bytes).hexdigest() == FAILED_RBAC_DIGEST, "RBAC JUnit checksum")
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        need(z.namelist() == ["qa-five-integral-results.xml"], "exact RBAC JUnit path")
        second = ET.fromstring(z.read("qa-five-integral-results.xml"))
    secondary = list(second.iter("testcase"))
    need(len(secondary) == 2 and {c.get("name") for c in secondary} ==
         {APPROVED_METHOD_UI} | RESIDUAL_CASES, "exact two cases")
    for case in secondary:
        if case.get("name") == APPROVED_METHOD_UI:
            need(all(case.find(t) is None for t in ("error", "failure", "skipped")),
                 "approved real CRUD must not repeat")
        else:
            need(case.find("error") is not None or case.find("failure") is not None,
                 "only RBAC failure remains")
    current_test = Path(".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts").read_text(encoding="utf-8")
    need("getByRole('switch', { name: 'Activar ' + inactive.nombre, exact: true })" in current_test and
         "getByRole('switch', { name: 'Desactivar ' + active.nombre, exact: true })" in current_test,
         "exact accessible action names prevent Activar/Desactivar partial match")
    guard_run = gh(f"repos/{REPO}/actions/runs/{FAILED_GUARD_RUN}")
    need(guard_run["head_sha"] == FAILED_GUARD_SHA and guard_run["head_branch"] == "qa" and
         guard_run["status"] == "completed" and guard_run["conclusion"] == "failure" and
         guard_run["run_attempt"] == 1, "guard predecessor identity")
    guard_jobs = gh(f"repos/{REPO}/actions/runs/{FAILED_GUARD_RUN}/jobs")
    by_job = {j["name"]: j for j in guard_jobs["jobs"]}
    need(guard_jobs["total_count"] == len(by_job) == 3 and
         by_job["plan"]["conclusion"] == "success" and
         by_job["Cierre dirigido de cinco rutas y permisos financieros"]["conclusion"] == "failure" and
         by_job["required-closure"]["conclusion"] == "failure", "guard predecessor job graph")
    guard_meta = gh(f"repos/{REPO}/actions/artifacts/{FAILED_GUARD_ARTIFACT}")
    need(guard_meta["digest"] == "sha256:" + FAILED_GUARD_DIGEST and
         not guard_meta["expired"] and
         guard_meta["workflow_run"]["id"] == FAILED_GUARD_RUN and
         guard_meta["workflow_run"]["head_sha"] == FAILED_GUARD_SHA,
         "guard predecessor JUnit metadata")
    guard_bytes = subprocess.check_output(["gh", "api",
        f"repos/{REPO}/actions/artifacts/{FAILED_GUARD_ARTIFACT}/zip"], timeout=120)
    need(hashlib.sha256(guard_bytes).hexdigest() == FAILED_GUARD_DIGEST,
         "guard predecessor JUnit digest")
    with zipfile.ZipFile(io.BytesIO(guard_bytes)) as z:
        need(z.namelist() == ["qa-five-integral-results.xml"], "guard JUnit exact file")
        guard_root = ET.fromstring(z.read("qa-five-integral-results.xml"))
    guard_cases = list(guard_root.iter("testcase"))
    need(len(guard_cases) == 1 and guard_cases[0].get("name") in RESIDUAL_CASES and
         (guard_cases[0].find("error") is not None or guard_cases[0].find("failure") is not None),
         "only prior negative guard wait was unapproved")
    now = Path(".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts").read_text(encoding="utf-8")
    need("await page.waitForURL(u => u.origin === FRONT && u.pathname === '/dashboard'" in now and
         "expect(restrictedRequests, 'no business requests without MetodosPago:Ver').toEqual([]);" in now,
         "fail-closed guard must finish before URL assertion and issue no business requests")
    print("QA_UI01_FIVE_INTEGRAL_PRIOR=PASS approved=2 failed=1 ZIPs=3", flush=True)
    for path in DIRECT:
        need(Path(path).is_file(), "missing direct consumer " + path)
    identified = {str(path) for path in Path("frontend/src/app/features").rglob("*.ts")
                  if not path.name.endswith(".spec.ts") and
                  "CatalogoProductoService" in path.read_text(encoding="utf-8")}
    need(identified == DIRECT, "unreviewed direct catalog consumer: " + str(identified ^ DIRECT))
    previous = BASELINES[46920019397]
    # Inputs of the previous catalog consumer certificate are byte-identical
    # to the current application. This is NOT inferred from a workflow's color.
    for path in sorted(DIRECT | {
        "frontend/src/app/features/catalogos-producto/catalogo-producto-list.component.html",
        "frontend/src/app/features/productos/producto-combination-generator.component.ts",
        "frontend/src/app/features/compras/compra-form.component.ts",
        "frontend/src/app/features/ventas/venta-form.component.ts",
        "frontend/src/app/services/catalogo-producto.service.ts",
    }):
        need(git("rev-parse", previous + ":" + path) == git("rev-parse", "HEAD:" + path),
             "consumer changed after former certificate: " + path)
    # Recovered purchase editors are source-equivalent to the later LIVE certificate.
    for path in [
        "frontend/src/app/features/solicitudes-compra/solicitudes-compra-shell.component.ts",
        "frontend/src/app/features/ordenes-compra/orden-compra-form.component.ts",
    ]:
        latest = BASELINES[46960065484]
        need(git("rev-parse", latest + ":" + path) == git("rev-parse", "HEAD:" + path),
             "purchase selection dependency changed since LIVE certificate " + path)
    for run_id, sha in BASELINES.items():
        run = gh(f"repos/{REPO}/actions/runs/{run_id}")
        need(run["head_sha"] == sha and run["head_branch"] == "qa" and
             run["status"] == "completed" and run["conclusion"] == "success",
             "historical certificate identity and result: " + str(run_id))
    script = Path(".github/qa/qa-ui01-five-integral/qa-five-integral.qa.ts").read_text(encoding="utf-8")
    need(all(name in script for name in CASES), "three unmodified test names")
    need("http://localhost:5005" in script and
         "solqaryn_qa_route_audit" in script and "QA5_FINAL_METODOS_RBAC" in script,
         "real tenant/RBAC/API assertions")
    print("QA_UI01_FIVE_INTEGRAL_PLAN=PASS source_consumer_equivalence=YES direct=4 preserved_certificates=6", flush=True)

def junit(path):
    root = ET.parse(path).getroot()
    rows = list(root.iter("testcase"))
    names = [r.get("name") for r in rows]
    need(len(rows) == 1 and set(names) == RESIDUAL_CASES,
         "only one previously failed granular RBAC scenario")
    for row in rows:
        need(all(row.find(tag) is None for tag in ("error", "failure", "skipped")),
             "unapproved scenario " + str(row.get("name")))
    print("QA_UI01_FIVE_INTEGRAL_BROWSER=PASS preserved=2 recovered=1 skipped=0 failures=0", flush=True)

def self_test():
    need(len(DIRECT) == 4 and len(BASELINES) == 6 and len(CASES) == 3 and len(RESIDUAL_CASES) == 1 and len(EXPECTED) == 7,
         "scope cardinalities mismatch")
    print("QA_UI01_FIVE_INTEGRAL_SELFTEST=PASS", flush=True)

if __name__ == "__main__":
    self_test()
    if sys.argv[1:] == ["plan"]:
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Usage: verify.py plan | junit report.xml")
