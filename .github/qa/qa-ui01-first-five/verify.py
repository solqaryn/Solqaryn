"""QA_MANUAL_OWNER: first five catalog routes; fail closed on scope and omissions."""
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

BASE = "38dce1aa16d5346db212c4935c1277f8a87d81fa"
FAILED = "1a3e2616da24138895a7e1202090f59fd5bcfac2"
CORRECTION_FILES = {".github/workflows/qa-ui01-first-five.yml", ".github/qa/qa-ui01-first-five/verify.py",
                    "CHANGELOG_AI.md", "docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md"}
REPOSITORY = "solqaryn/Solqaryn"
EXPECTED_ROUTES = ("/colores", "/tallas", "/marcas", "/modelos", "/metodos-pago")
EXPECTED_FILES = {
    "frontend/src/app/features/metodos-pago/metodos-pago.component.ts",
    "frontend/src/app/features/metodos-pago/metodos-pago.component.spec.ts",
    ".github/workflows/qa-ci.yml",
    ".github/workflows/qa-ui01-first-five.yml",
    ".github/qa/qa-ui01-first-five/qa-first-five.qa.ts",
    ".github/qa/qa-ui01-first-five/playwright.qa-first-five.config.ts",
    ".github/qa/qa-ui01-first-five/verify.py",
    "docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md",
    "CHANGELOG_AI.md",
}
EXPECTED_CASES = {
    "QA5 " + route + " populated-filter-modal-tenant" for route in EXPECTED_ROUTES[:4]
} | {"QA5 /metodos-pago CRUD-validation-filters-retry-tenant"}

def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError("QA_UI01_FIVE_ROUTES_NO_GO: " + message)

def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], text=True).strip()

def plan() -> None:
    require(os.getenv("CI") == "true" and os.getenv("GITHUB_REPOSITORY") == REPOSITORY and
            os.getenv("GITHUB_REF") == "refs/heads/qa" and
            os.getenv("GITHUB_EVENT_NAME") == "push" and os.getenv("GITHUB_RUN_ATTEMPT") == "1" and
            os.getenv("GITHUB_WORKFLOW") == "QA - Primera tanda de cinco rutas",
            "identidad de la ejecución")
    require(git("rev-parse", "HEAD") == os.environ["GITHUB_SHA"] and
            git("rev-parse", "HEAD^") == FAILED and git("rev-parse", FAILED + "^") == BASE,
            "HEAD, intento fallido y raíz causal exactos")
    original = set(git("diff", "--name-only", BASE, FAILED).splitlines())
    correction = set(git("diff", "--name-only", FAILED, "HEAD").splitlines())
    require(original == EXPECTED_FILES, "intento original intacto: " + str(original ^ EXPECTED_FILES))
    require(correction == CORRECTION_FILES, "corrección sólo de YAML y trazabilidad: " + str(correction ^ CORRECTION_FILES))
    changed = set(git("diff", "--name-only", BASE, "HEAD").splitlines())
    require(changed == EXPECTED_FILES, "nueve archivos de QA, sin cambios externos")
    subprocess.check_call(["git", "diff", "--check", FAILED, "HEAD"])
    # El intento anterior quedó en FAILURE antes de crear jobs; no se ejecutaron pruebas funcionales.
    import json
    run = json.loads(subprocess.check_output(["gh", "api",
        "repos/solqaryn/Solqaryn/actions/runs/47824057615"], text=True))
    require(run["head_sha"] == FAILED and run["head_branch"] == "qa" and
            run["status"] == "completed" and run["conclusion"] == "failure" and
            run["run_attempt"] == 1 and run["event"] == "push",
            "procedencia del YAML original fallido")
    jobs = json.loads(subprocess.check_output(["gh", "api",
        "repos/solqaryn/Solqaryn/actions/runs/47824057615/jobs"], text=True))
    require(jobs["total_count"] == 0 and jobs["jobs"] == [], "fallo antes de ejecutar jobs")
    subprocess.check_call(["git", "diff", "--check", BASE, "HEAD"])
    subprocess.check_call(["git", "diff", "--exit-code", BASE, "HEAD", "--",
                           "backend", "scripts", ".agents", "AGENTS.md", "render.yaml", "docs/PROJECT_SCOPE_LOCK.md",
                           "frontend/package.json", "frontend/package-lock.json"])
    routes = Path("frontend/src/app/app.routes.ts").read_text(encoding="utf-8")
    catalog = Path("frontend/src/app/testing/qa-responsive-catalog.ts").read_text(encoding="utf-8")
    for route in EXPECTED_ROUTES:
        require("path: '" + route.lstrip("/") + "'" in routes, "ruta Angular " + route)
        require("'" + route + "'" in catalog, "ruta responsive " + route)
    source = Path("frontend/src/app/features/metodos-pago/metodos-pago.component.ts").read_text(encoding="utf-8")
    require("Validators.maxLength(40)" in source and
            "Validators.pattern(/^[A-Za-z0-9_]+$/)" in source and
            "readonly puedeCrear = computed(" in source and
            "result?.success !== true" in source and
            "this.acciones.vigente(contexto, accion)" in source,
            "contratos de métodos de pago y permisos")
    scenario = Path(".github/qa/qa-ui01-first-five/qa-first-five.qa.ts").read_text(encoding="utf-8")
    require(all(repr(route) in scenario for route in EXPECTED_ROUTES), "escenarios sobre las cinco rutas")
    print("QA_UI01_BATCH5_PLAN=PASS rutas=5 backend=INTACTO scope=STRICT", flush=True)

def junit(path: str) -> None:
    root = ET.parse(path).getroot()
    require(root.tag in ("testsuites", "testsuite"), "raíz JUnit")
    cases = list(root.iter("testcase"))
    names = [case.get("name") for case in cases]
    require(len(cases) == 5 and set(names) == EXPECTED_CASES and len(set(names)) == 5,
            "cinco casos únicos y nombres exactos: " + str(names))
    for case in cases:
        require(case.find("failure") is None and case.find("error") is None and
                case.find("skipped") is None, "un caso no acreditado: " + str(case.get("name")))
    print("QA_UI01_BATCH5_BROWSER=PASS rutas=5 casos=5 omisiones=0", flush=True)

if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "plan":
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Uso: verify.py plan | junit <reporte.xml>")
