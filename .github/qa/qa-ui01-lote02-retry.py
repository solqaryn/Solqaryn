"""QA-UI-01 lote 02: recuperación de nueve casos exactos en QA manual."""
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

REPO = "solqaryn/Solqaryn"
BASE = "3d45f7262dbc232843d082f737e5b7bf847a82f7"
RUN = 47871205057
PLAN_FAILED = "e56a39dfea1fd32207c5e5e84443a2d8082c6ed0"
PLAN_FAILED_RUN = 47877547427
PLAN_FAILED_JOB = 146833210368
PLAN_RECOVERY_FILES = {".github/qa/qa-ui01-lote02-retry.py",".github/qa/qa-ui01-cierre-plan.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
E2E = "frontend/e2e/qa-functional-interactions.qa.ts"
DENIAL = "QA-UI-01 catálogos: denegación real de lectura y acceso directo"
PREFIX = "QA-UI-01 lote 02: mutaciones confirmadas y rechazadas "
GROUPS = {
    "320,360,375,390": 146811156486,
    "412,414,430,480": 146811156464,
    "768,1024,1280,1440": 146811156394,
    "1920,2048,2400,2560": 146811156553,
}
APPROVED_JOBS = {
    146810852469: "plan",
    146811156226: "smoke / QA disponibilidad, aislamiento y smoke",
    146811156233: "ci / Higiene y scope",
    146811156296: "ci / Frontend producción y routing",
    146811156335: "ci / Backend Release y pruebas",
}
FILES = {"frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md",".github/qa/qa-ui01-lote02-retry.py"}

def require(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE02_RECOVERY_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"], text=True))

def job_log(job):
    # GitHub CLI protege su salida de secuencias de terminal. Se autoriza
    # exclusivamente esta lectura en una tubería privada; nunca se imprime
    # el contenido sin procesar ni se ejecuta como comando.
    raw = subprocess.check_output(
        ["gh", "api", "--allow-escape-sequences", f"repos/{REPO}/actions/jobs/{job}/logs"],
        encoding="utf-8")
    return re.sub(r"\x1b\[[0-9;]*m", "", raw)

def verify_previous_plan_failure():
    run = api(f"actions/runs/{PLAN_FAILED_RUN}")
    require(run["head_sha"] == PLAN_FAILED and run["head_branch"] == "qa" and
            run["status"] == "completed" and run["conclusion"] == "failure" and
            run["run_attempt"] == 1 and run["event"] == "push", "procedencia del plan fallido")
    raw = api(f"actions/runs/{PLAN_FAILED_RUN}/jobs?per_page=100")
    jobs = {j["id"]: j for j in raw["jobs"]}
    require(raw["total_count"] == len(jobs), "inventario del plan completo")
    require(jobs[PLAN_FAILED_JOB]["name"] == "plan" and
            jobs[PLAN_FAILED_JOB]["conclusion"] == "failure", "fallo del plan previo")
    require(jobs[146833587873]["name"] == "verify-required-closure" and
            jobs[146833587873]["conclusion"] == "failure", "cierre bloqueado")
    require(all(j["conclusion"] == "skipped" for i,j in jobs.items()
                if i not in (PLAN_FAILED_JOB,146833587873)), "ningún navegador ejecutado")
    log = job_log(PLAN_FAILED_JOB)
    require("SOLQARYN PROJECT SCOPE GATE OK" in log and
            "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway" in log and
            "actions/jobs/146811156486/logs" in log, "causa exacta del fallo CLI")

def expected(group):
    require(group in GROUPS, "grupo de resoluciones no autorizado")
    return {PREFIX + "/clientes", PREFIX + "/proveedores"} | ({DENIAL} if group.startswith("1920,") else set())

def plan():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
            os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
            os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "identidad de recuperación")
    head = os.environ["GITHUB_SHA"]
    require(git("rev-parse", "HEAD") == head, "SHA exacto")
    parent = git("rev-parse", "HEAD^")
    require(parent in (BASE, PLAN_FAILED), "padre autorizado")
    if parent == PLAN_FAILED:
        require(git("rev-parse", PLAN_FAILED + "^") == BASE, "cadena causal exacta")
        require(set(git("diff", "--name-only", BASE, PLAN_FAILED).splitlines()) == FILES,
                "recuperación original intacta")
        require(set(git("diff", "--name-only", PLAN_FAILED, head).splitlines()) == PLAN_RECOVERY_FILES,
                "reparación exclusiva del verificador y documentación")
        subprocess.check_call(["git", "diff", "--exit-code", PLAN_FAILED, head, "--",
                               "frontend", "backend", ".github/workflows", "scripts", "render.yaml"])
        verify_previous_plan_failure()
    require(api("branches/qa")["commit"]["sha"] == head, "rama QA vigente")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "alcance del changeset")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    subprocess.check_call(["git", "diff", "--exit-code", BASE, head, "--", "frontend/src", "backend",
                           "frontend/package.json", "frontend/package-lock.json", "frontend/playwright.qa-responsive.config.ts",
                           "frontend/e2e/qa-responsive-setup.ts", "frontend/e2e/qa-closure-reader.ts", "scripts", "render.yaml",
                           ".agents", "AGENTS.md", ".github/workflows/qa-ci.yml"])
    before = git("show", f"{BASE}:{E2E}")
    after = git("show", f"{head}:{E2E}")
    begin = "test('QA-UI-01 catálogos: denegación real de lectura y acceso directo'"
    end = "/** Verifica rechazos y recuperación de cada mutación restante"
    tail = "// Segunda tanda: registros propios por caso"
    for s in (before, after):
        require(all(s.count(marker) == 1 for marker in (begin,end,tail)), "límites exactos del arnés")
    require(before.split(begin)[0] == after.split(begin)[0], "helpers y casos anteriores intactos")
    require(before.split(end)[1].split(tail)[0] == after.split(end)[1].split(tail)[0],
            "casos intermedios intactos")
    original = before.split(tail)[1]
    revised = after.split(tail)[1]
    anchor = "      const borrado = responseFor(page, endpoint, {}, 'DELETE');"
    require(original.count(anchor) == revised.count(anchor) == 1, "única operación DELETE dirigida")
    comment = "      // Clientes y Proveedores aplican DELETE como desactivación auditada."
    require(revised.count(comment) == 1 and original.split(anchor)[0] == revised.split(comment)[0],
            "escenarios y aserciones previos a DELETE intactos")
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed" and
            run["conclusion"] == "failure" and run["run_attempt"] == 1 and run["event"] == "push",
            "procedencia de ejecución fallida")
    raw = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {j["id"]: j for j in raw["jobs"]}
    require(raw["total_count"] == len(jobs), "inventario de jobs completo")
    for job, name in APPROVED_JOBS.items():
        j = jobs[job]
        require(j["name"] == name and j["conclusion"] == "success", "control previo " + name)
    require(jobs[146823225885]["name"] == "verify-required-closure" and
            jobs[146823225885]["conclusion"] == "failure", "cierre causal previo")
    failures = {j["id"] for j in jobs.values() if j["conclusion"] == "failure"}
    require(failures == set(GROUPS.values()) | {146823225885}, "sólo fallos de navegador y cierre")
    preserved = 0
    for group, job in GROUPS.items():
        j = jobs[job]
        require(j["name"] == "sweep / Rutas y tema - " + group and j["conclusion"] == "failure", "grupo previo " + group)
        log = job_log(job)
        passed = len(re.findall(r"(?m)^\S+Z\s+✓\s+\d+\s+", log))
        failed_titles = set(re.findall(r"(?m)^\S+Z\s+✘\s+\d+\s+.*? › (.*?) \(\d+(?:\.\d+)?s\)\s*$", log))
        require("Running 119 tests using 2 workers" in log, "total previo " + group)
        require(failed_titles == expected(group), "casos fallidos exactos " + group)
        require(passed == 119-len(failed_titles), "casos aprobados exactos " + group)
        preserved += passed
    require(preserved == 467, "total de casos preservados")
    print("QA_LOTE02_CAUSAL=PASS preserved=467 pending=9")

def junit(path):
    group = os.environ["QA_RESPONSIVE_WIDTHS"]
    cases = list(ET.parse(path).iter("testcase"))
    names = {c.attrib["name"] for c in cases}
    require(len(cases) == len(expected(group)) and names == expected(group),
            "casos exactos en JUnit: " + group)
    require(all(c.find(k) is None for c in cases for k in ("failure", "error", "skipped")),
            "resultados sin omisiones ni fallos")
    print(f"QA_LOTE02_RETRY=PASS group={group} cases={len(cases)}")

if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Modo no autorizado")
