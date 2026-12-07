"""SOLQARYN QA-UI-01, five-route residual certification. Fail closed."""
import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET

REPO = "solqaryn/Solqaryn"
BRANCH = "refs/heads/qa"
PARENT = "d47dca36eff3fd63ae3a4483177a567f5cc95e99"
FAILED_SCOPE_SHA = "ca1cb46455098aa3863d1c0b13df9157597538d4"
FAILED_SCOPE_RUN = 47847544047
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
CASES = {
    "QA5-FINAL /productos filtros Marca Modelo Color Talla con variante propia y aislamiento",
    "QA5-FINAL /metodos-pago operaciones reales de UI, recuperación y persistencia",
    "QA5-FINAL /metodos-pago permisos granulares con perfiles e HTTP reales",
}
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
         git("rev-parse", "HEAD^") == FAILED_SCOPE_SHA and
         git("rev-parse", FAILED_SCOPE_SHA + "^") == PARENT, "pinned QA causal ancestors")
    original = set(git("diff", "--name-only", PARENT, FAILED_SCOPE_SHA).splitlines())
    correction = set(git("diff", "--name-only", FAILED_SCOPE_SHA, "HEAD").splitlines())
    changed = set(git("diff", "--name-only", PARENT, "HEAD").splitlines())
    need(original == EXPECTED and changed == EXPECTED, "original batch allowlist unchanged")
    need(correction == REPAIR_FILES, "scope token correction only")
    failed = gh(f"repos/{REPO}/actions/runs/{FAILED_SCOPE_RUN}")
    need(failed["head_sha"] == FAILED_SCOPE_SHA and failed["head_branch"] == "qa" and
         failed["status"] == "completed" and failed["conclusion"] == "failure",
         "prior scope failure provenance")
    subprocess.check_call(["git", "diff", "--check", PARENT, FAILED_SCOPE_SHA])
    subprocess.check_call(["git", "diff", "--check", FAILED_SCOPE_SHA, "HEAD"])
    subprocess.check_call(["git", "diff", "--exit-code", PARENT, "HEAD", "--",
                           "frontend/src", "backend", "scripts", ".agents", "AGENTS.md",
                           "docs/PROJECT_SCOPE_LOCK.md", "frontend/package.json", "frontend/package-lock.json"])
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
    need(len(rows) == 3 and set(names) == CASES and len(set(names)) == 3, "three unique residual scenarios")
    for row in rows:
        need(all(row.find(tag) is None for tag in ("error", "failure", "skipped")),
             "unapproved scenario " + str(row.get("name")))
    print("QA_UI01_FIVE_INTEGRAL_BROWSER=PASS new=3 skipped=0 failures=0", flush=True)

def self_test():
    need(len(DIRECT) == 4 and len(BASELINES) == 6 and len(CASES) == 3 and len(EXPECTED) == 7,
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
