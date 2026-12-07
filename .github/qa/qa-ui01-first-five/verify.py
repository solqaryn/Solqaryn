"""QA_MANUAL_OWNER: first five catalog routes; fail closed on scope and omissions."""
import hashlib
import io
import json
import os
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

BASE = "38dce1aa16d5346db212c4935c1277f8a87d81fa"
FAILED = "1a3e2616da24138895a7e1202090f59fd5bcfac2"
RECOVERY = "a2ea9739211ff8c9faf169e6b6459ad325d535be"
FAILED_BROWSER_RUN = 47824254673
FAILED_BROWSER_ARTIFACT = 16062870374
FAILED_BROWSER_DIGEST = "10fdb4a9e75cbec47db043214e4b786335a627cb3e918ecde3eed2a47d4b1355"
RESIDUAL_SHA = "9afc5920291afb8382427fd777ba79571339fef5"
FAULT_INJECTION_SHA = "e9f17c730c92246210b3ab8ac29d44a97a0a31ad"
ORIGIN_GUARD_SHA = "59d85b56780751f345aeba29eda801755b20a243"
ORIGIN_FIX_FILES = {
    ".github/qa/qa-ui01-first-five/qa-first-five.qa.ts",
    ".github/qa/qa-ui01-first-five/verify.py",
    "CHANGELOG_AI.md",
    "docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md",
}
RESIDUAL_RUN = 47825552587
RESIDUAL_ARTIFACT = 16061114657
RESIDUAL_DIGEST = "cc68fbce77837ac31bd283dcde26d89f83e343297053df5310f3ae65778cc684"
FINAL_RECOVERY_FILES = {".github/workflows/qa-ui01-first-five.yml", ".github/qa/qa-ui01-first-five/verify.py",
                       ".github/qa/qa-ui01-first-five/qa-first-five.qa.ts", "CHANGELOG_AI.md",
                       "docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md"}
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
APPROVED_PREVIOUS = {"QA5 " + r + " populated-filter-modal-tenant" for r in ("/colores", "/marcas", "/modelos")}
APPROVED_SECOND = {"QA5 /tallas populated-filter-modal-tenant"}
PENDING_ONLY = EXPECTED_CASES - APPROVED_PREVIOUS - APPROVED_SECOND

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
            git("rev-parse", "HEAD^") == ORIGIN_GUARD_SHA and
            git("rev-parse", ORIGIN_GUARD_SHA + "^") == FAULT_INJECTION_SHA and
            git("rev-parse", FAULT_INJECTION_SHA + "^") == RESIDUAL_SHA and
            git("rev-parse", RESIDUAL_SHA + "^") == RECOVERY and
            git("rev-parse", RECOVERY + "^") == FAILED and
            git("rev-parse", FAILED + "^") == BASE,
            "HEAD y seis generaciones de procedencia exactas")
    original = set(git("diff", "--name-only", BASE, FAILED).splitlines())
    correction = set(git("diff", "--name-only", FAILED, RECOVERY).splitlines())
    residual = set(git("diff", "--name-only", RECOVERY, RESIDUAL_SHA).splitlines())
    only_failure = set(git("diff", "--name-only", RESIDUAL_SHA, FAULT_INJECTION_SHA).splitlines())
    origin_fix = set(git("diff", "--name-only", FAULT_INJECTION_SHA, ORIGIN_GUARD_SHA).splitlines())
    frontend_origin_fix = set(git("diff", "--name-only", ORIGIN_GUARD_SHA, "HEAD").splitlines())
    require(original == EXPECTED_FILES, "intento original intacto: " + str(original ^ EXPECTED_FILES))
    require(correction == CORRECTION_FILES, "recuperación inicial estricta: " + str(correction ^ CORRECTION_FILES))
    require(residual == FINAL_RECOVERY_FILES,
            "reparación anterior limitada a dos pruebas pendientes: " + str(residual ^ FINAL_RECOVERY_FILES))
    require(only_failure == FINAL_RECOVERY_FILES,
            "intento anterior limitado al test de Métodos de pago: " + str(only_failure ^ FINAL_RECOVERY_FILES))
    require(origin_fix == ORIGIN_FIX_FILES,
            "corrección anterior limitada al arnés y evidencia: " + str(origin_fix ^ ORIGIN_FIX_FILES))
    require(frontend_origin_fix == ORIGIN_FIX_FILES,
            "la corrección UI localhost está limitada a arnés y evidencia: " + str(frontend_origin_fix ^ ORIGIN_FIX_FILES))
    changed = set(git("diff", "--name-only", BASE, "HEAD").splitlines())
    require(changed == EXPECTED_FILES, "nueve archivos de QA, sin cambios externos")
    subprocess.check_call(["git", "diff", "--check", FAILED, RECOVERY])
    subprocess.check_call(["git", "diff", "--check", RECOVERY, RESIDUAL_SHA])
    subprocess.check_call(["git", "diff", "--check", RESIDUAL_SHA, FAULT_INJECTION_SHA])
    subprocess.check_call(["git", "diff", "--check", FAULT_INJECTION_SHA, ORIGIN_GUARD_SHA])
    subprocess.check_call(["git", "diff", "--check", ORIGIN_GUARD_SHA, "HEAD"])
    # El intento anterior quedó en FAILURE antes de crear jobs; no se ejecutaron pruebas funcionales.
    run = json.loads(subprocess.check_output(["gh", "api",
        "repos/solqaryn/Solqaryn/actions/runs/47824057615"], text=True))
    require(run["head_sha"] == FAILED and run["head_branch"] == "qa" and
            run["status"] == "completed" and run["conclusion"] == "failure" and
            run["run_attempt"] == 1 and run["event"] == "push",
            "procedencia del YAML original fallido")
    jobs = json.loads(subprocess.check_output(["gh", "api",
        "repos/solqaryn/Solqaryn/actions/runs/47824057615/jobs"], text=True))
    require(jobs["total_count"] == 0 and jobs["jobs"] == [], "fallo antes de ejecutar jobs")
    previous = json.loads(subprocess.check_output(["gh", "api", f"repos/{REPOSITORY}/actions/runs/{FAILED_BROWSER_RUN}"], text=True))
    require(previous["head_sha"] == RECOVERY and previous["head_branch"] == "qa" and
            previous["status"] == "completed" and previous["conclusion"] == "failure" and
            previous["run_attempt"] == 1 and previous["event"] == "push",
            "procedencia exacta del navegador fallido")
    previous_jobs = json.loads(subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/runs/{FAILED_BROWSER_RUN}/jobs"], text=True))
    by_name = {j["name"]: j for j in previous_jobs["jobs"]}
    require(previous_jobs["total_count"] == 3 and len(by_name) == 3 and
            by_name["plan"]["conclusion"] == "success" and
            by_name["Lote QA: cinco rutas, estado poblado, recuperación y aislamiento"]["conclusion"] == "failure" and
            by_name["required-closure"]["conclusion"] == "failure",
            "tres jobs previos exactos y sus conclusiones")
    report_meta = json.loads(subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/artifacts/{FAILED_BROWSER_ARTIFACT}"], text=True))
    require(not report_meta["expired"] and report_meta["digest"] == "sha256:" + FAILED_BROWSER_DIGEST
            and report_meta["workflow_run"]["id"] == FAILED_BROWSER_RUN
            and report_meta["workflow_run"]["head_sha"] == RECOVERY
            and report_meta["workflow_run"]["head_branch"] == "qa", "identidad ZIP del JUnit anterior")
    report_zip = subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/artifacts/{FAILED_BROWSER_ARTIFACT}/zip"], timeout=120)
    require(hashlib.sha256(report_zip).hexdigest() == FAILED_BROWSER_DIGEST,
            "digest auténtico del JUnit fallido")
    with zipfile.ZipFile(io.BytesIO(report_zip)) as archive:
        require(archive.namelist() == ["qa-first-five-results.xml"], "miembro exacto del ZIP")
        previous_report = ET.fromstring(archive.read("qa-first-five-results.xml"))
    cases = list(previous_report.iter("testcase"))
    require(len(cases) == 5 and {c.get("name") for c in cases} == EXPECTED_CASES,
            "cinco nombres anteriores")
    for c in cases:
        name = c.get("name")
        if name in APPROVED_PREVIOUS:
            require(c.find("failure") is None and c.find("error") is None and c.find("skipped") is None,
                    "caso anterior aprobado preservado: " + str(name))
        else:
            require(c.find("failure") is not None or c.find("error") is not None,
                    "caso anterior realmente fallido: " + str(name))
    require("await uiLogin(page, caso.path === '/tallas')" in Path(
        ".github/qa/qa-ui01-first-five/qa-first-five.qa.ts").read_text(encoding="utf-8"),
        "el login estricto de las otras tres rutas se conserva")
    residual_run = json.loads(subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/runs/{RESIDUAL_RUN}"], text=True))
    require(residual_run["head_sha"] == RESIDUAL_SHA and residual_run["head_branch"] == "qa" and
            residual_run["status"] == "completed" and residual_run["conclusion"] == "failure" and
            residual_run["run_attempt"] == 1 and residual_run["event"] == "push",
            "procedencia exacta de la ejecución dos escenarios")
    residual_jobs = json.loads(subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/runs/{RESIDUAL_RUN}/jobs"], text=True))
    by_job = {j["name"]: j for j in residual_jobs["jobs"]}
    require(residual_jobs["total_count"] == len(by_job) == 3 and
            by_job["plan"]["conclusion"] == "success" and
            by_job["Lote QA: cinco rutas, estado poblado, recuperación y aislamiento"]["conclusion"] == "failure" and
            by_job["required-closure"]["conclusion"] == "failure",
            "jobs causales del segundo intento")
    residual_meta = json.loads(subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/artifacts/{RESIDUAL_ARTIFACT}"], text=True))
    require(not residual_meta["expired"] and residual_meta["digest"] == "sha256:" + RESIDUAL_DIGEST
            and residual_meta["workflow_run"]["id"] == RESIDUAL_RUN
            and residual_meta["workflow_run"]["head_sha"] == RESIDUAL_SHA
            and residual_meta["workflow_run"]["head_branch"] == "qa",
            "identidad exacta JUnit de dos escenarios")
    residual_zip = subprocess.check_output(["gh", "api",
        f"repos/{REPOSITORY}/actions/artifacts/{RESIDUAL_ARTIFACT}/zip"], timeout=120)
    require(hashlib.sha256(residual_zip).hexdigest() == RESIDUAL_DIGEST, "digest JUnit dos escenarios")
    with zipfile.ZipFile(io.BytesIO(residual_zip)) as archive:
        require(archive.namelist() == ["qa-first-five-results.xml"], "ruta del informe anterior")
        residual_report = ET.fromstring(archive.read("qa-first-five-results.xml"))
    residual_cases = list(residual_report.iter("testcase"))
    require(len(residual_cases) == 2 and {c.get("name") for c in residual_cases} ==
            APPROVED_SECOND | PENDING_ONLY, "dos escenarios exactos en recuperación")
    for case in residual_cases:
        if case.get("name") in APPROVED_SECOND:
            require(case.find("failure") is None and case.find("error") is None and
                    case.find("skipped") is None, "Tallas aprobada causalmente")
        else:
            require(case.find("failure") is not None or case.find("error") is not None,
                    "Métodos de pago no aprobado en intento anterior")
    scenario_file = Path(".github/qa/qa-ui01-first-five/qa-first-five.qa.ts").read_text(encoding="utf-8")
    require("let caidaActiva = true" in scenario_file and
            "caidaActiva = false;" in scenario_file and
            "await expect(page.getByRole('alert')).toContainText" in scenario_file and
            "const UI_API_ORIGIN = 'http://localhost:5005';" in scenario_file and
            "const matcher = (u: URL) => u.origin === UI_API_ORIGIN && u.pathname === '/metodos-pago';" in scenario_file and
            "return url.origin === UI_API_ORIGIN && url.pathname === '/metodos-pago'" in scenario_file and
            "apiUrl: 'http://localhost:5005'" in Path("frontend/src/environments/environment.ts").read_text(encoding="utf-8"),
            "503 únicamente para la URL exacta del frontend Angular; no para el documento")
    print("QA_UI01_BATCH5_PRIOR=PASS approved=4 failed=1 causal_artifacts=2", flush=True)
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
    require(len(cases) == 1 and set(names) == PENDING_ONLY,
            "sólo Métodos de pago debe reejecutarse: " + str(names))
    for case in cases:
        require(case.find("failure") is None and case.find("error") is None and
                case.find("skipped") is None, "un caso no acreditado: " + str(case.get("name")))
    print("QA_UI01_BATCH5_BROWSER=PASS approved_prior=4 executed_residual=1 routes=5 omissions=0", flush=True)

if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "plan":
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Uso: verify.py plan | junit <reporte.xml>")
