"""Recuperación causal de login del lote 07, sólo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET

REPO = "solqaryn/Solqaryn"
BASE = "833f03c5b55e26930552e35bf0e4a67a849a6f49"
RUN = 48106841354
BACKEND_JOB = 147621056629
FAILED_JOB = 147621057081
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote07-login-recovery.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_07_DESCUENTOS_IMPUESTOS_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/core/auth/login-concurrency.spec.ts","frontend/src/app/features/login/login.component.html","frontend/src/app/features/login/login.component.ts"])
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
CASE = "QA-UI-01 catálogos: denegación real de lectura y acceso directo"
GROUPS = {"320,360,375,390", "412,414,430,480", "768,1024,1280,1440", "1920,2048,2400,2560"}

def need(ok, message):
    if not ok: raise SystemExit("QA_LOTE07_LOGIN_NO_GO: " + message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def log(job):
    raw = subprocess.check_output(["gh", "api", "--allow-escape-sequences", "repos/" + REPO + "/actions/jobs/" + str(job) + "/logs"], text=True)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", raw)

def rows(ref):
    return [line for line in git("show", ref + ":" + MATRIX).splitlines()
            if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]

def scope():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO
         and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
         and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "identidad QA")
    need(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == BASE, "procedencia exacta")
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    subprocess.check_call(["git", "diff", "--exit-code", BASE, head, "--", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md"])
    current = rows(head)
    need(len(current) == 150 and current == rows(BASE) and sum(x.endswith("| CERTIFICADA |") for x in current) == 22, "22 certificaciones intactas")
    return head

def backend(head):
    need(git("rev-parse", BASE + ":backend") == git("rev-parse", head + ":backend"), "backend intacto")
    run = gh(f"actions/runs/{RUN}")
    need(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["event"] == "push" and run["run_attempt"] == 1, "run causal")
    listing = gh(f"actions/runs/{RUN}/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {job["id"]: job for job in listing["jobs"]}
    need(jobs[BACKEND_JOB]["conclusion"] == "success" and jobs[BACKEND_JOB]["status"] == "completed", "backend causal")
    need(jobs[FAILED_JOB]["conclusion"] == "failure" and jobs[FAILED_JOB]["status"] == "completed", "fallo causal")
    need(re.search(r"Passed!\s+- Failed:\s+0, Passed:\s+2731, Skipped:\s+0, Total:\s+2731", log(BACKEND_JOB)), "2731 pruebas reales")
    failure = log(FAILED_JOB)
    need(CASE in failure and "TimeoutError: page.waitForURL" in failure and 'navigated to "http://127.0.0.1:4200/perfil"' in failure and "136 passed" in failure, "diagnóstico causal")
    schema = gh("actions/runs/47952309602")
    need(schema["head_sha"] == "72c5ea8958ef1aa7f35e5566a7b874c4024bbd90" and schema["head_branch"] == "qa" and schema["conclusion"] == "success", "esquema aprobado")
    need(git("rev-parse", schema["head_sha"] + ":backend") == git("rev-parse", head + ":backend"), "esquema equivalente")
    print("QA_LOTE07_BACKEND_EQUIVALENCE=PASS tests=2731")

def junit(filename):
    group = os.environ.get("QA_RESPONSIVE_WIDTHS", "")
    need(group in GROUPS, "grupo")
    root = ET.parse(filename).getroot()
    cases = list(root.iter("testcase"))
    need(len(cases) == 1 and cases[0].get("name", "").endswith(CASE)
         and not any(node.tag in {"failure", "error", "skipped"} for node in cases[0]), "caso exacto aprobado")
    output = "\n".join((node.text or "") for node in root.iter("system-out"))
    need("QA_LOTE07_LOGIN_DENEGACION=PASS widths=" + group + " routes=4" in output, "4 rutas en cada ancho")
    print("QA_LOTE07_LOGIN_JUNIT=PASS cases=1 widths=" + group)

if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        backend(scope())
        print("QA_LOTE07_LOGIN_PLAN=PASS preserved_routes=22")
    elif sys.argv[1:] == ["backend"]:
        backend(scope())
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Modo desconocido")
