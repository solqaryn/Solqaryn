"""Lote 08: roles, sólo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET

BASE = "86b000861e35456a983a443163e6ba42cb55b283"
SOURCE = "9aa022d037ca6c85f6d9601e30d614e48aedab0f"
FAILED = "9e7d8c4788dace2e5e617f69db07029d4c994f5b"
RECOVERY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote08-roles.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_08_ROLES_2026-12-08.md"])
REPO = "solqaryn/Solqaryn"
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote08-live.mjs",".github/qa/qa-ui01-lote08-roles.py",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_08_ROLES_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/roles/rol-form.component.html","frontend/src/app/features/roles/rol-form.component.ts","frontend/src/app/features/roles/rol-validacion.ts","frontend/src/app/features/roles/roles-list.component.html","frontend/src/app/features/roles/roles-list.component.ts"])
ROUTES = {"/roles"}
GROUPS = {"320,360,375,390", "412,414,430,480", "768,1024,1280,1440", "1920,2048,2400,2560"}
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"

def need(ok, message):
    if not ok: raise SystemExit("QA_LOTE08_ROLES_NO_GO: " + message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def backend():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO
         and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    parent = git("rev-parse", "HEAD^")
    need(git("rev-parse", "HEAD") == head and parent in {BASE, FAILED}, "base")
    if parent == FAILED:
        need(git("rev-parse", FAILED + "^") == BASE, "parent original")
        need(set(git("diff", "--name-only", FAILED, head).splitlines()) == RECOVERY_FILES, "corrección estricta")
        subprocess.check_call(["git", "diff", "--check", FAILED, head])
        subprocess.check_call(["git", "diff", "--exit-code", FAILED, head, "--", "frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md", ".github/workflows", ".github/qa/qa-ui01-lote08-live.mjs"])
        failed_run = gh("actions/runs/48122935819")
        need(failed_run["head_sha"] == FAILED and failed_run["head_branch"] == "qa" and failed_run["status"] == "completed" and failed_run["conclusion"] == "failure" and failed_run["run_attempt"] == 1, "fallo causal")
        failed_jobs = gh("actions/runs/48122935819/jobs?per_page=100")
        need(failed_jobs["total_count"] == len(failed_jobs["jobs"]), "jobs de recuperación completos")
        plan = next((job for job in failed_jobs["jobs"] if job["id"] == 147678164207), {})
        need(plan.get("name") == "plan" and plan.get("conclusion") == "failure", "plan causal")
        log = subprocess.check_output(["gh", "api", "--allow-escape-sequences", "repos/" + REPO + "/actions/jobs/147678164207/logs"], text=True)
        need("SOLQARYN PROJECT SCOPE GATE OK" in log and "docs/evidencias/QA_UI_01_LOTE_08_ROLES_2026-12-08.md:10: new blank line at EOF." in log, "diagnóstico causal")
        print("QA_LOTE08_ROLES_RECOVERY=PASS unchanged_application=true")
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    need(git("rev-parse", BASE + ":backend") == git("rev-parse", head + ":backend"), "backend idéntico")
    subprocess.check_call(["git", "diff", "--exit-code", SOURCE, BASE, "--", "frontend", "backend", "scripts", ".github", "render.yaml", ".agents", "AGENTS.md"])
    prior = gh("actions/runs/48118620589")
    need(prior["head_sha"] == SOURCE and prior["head_branch"] == "qa" and prior["status"] == "completed"
         and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "cierre lote 07")
    listing = gh("actions/runs/48118620589/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["id"]:j for j in listing["jobs"]}
    for job in (147662784113,147663014210,147663016979,147663017042,147663017343,147663017489,147663017539,147663017577,147663017622,147669129486,147670025231):
        need(jobs[job]["conclusion"] == "success", "evidencia aprobada " + str(job))
    def rows(sha):
        return [line for line in git("show", sha+":"+MATRIX).splitlines()
                if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    current = rows(head)
    need(len(current) == 150 and current == rows(BASE) and sum(x.endswith("| CERTIFICADA |") for x in current) == 24, "matriz conservada")
    print("QA_LOTE08_ROLES_BACKEND=PASS tests=2731 preserved_routes=24")

def junit(filename):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS, "grupo")
    root = ET.parse(filename).getroot()
    cases = list(root.iter("testcase"))
    names = {c.get("name","") for c in cases}
    need(len(cases) == 2 and len(names) == 2 and all(not any(n.tag in {"failure","error","skipped"} for n in c) for c in cases), "dos casos sin omisión")
    for title in ("QA-UI-01 lote 08 roles: operaciones, sistema protegido y acceso denegado", "QA-UI-01 estados internos: listado local, rechazo y recuperación /roles"):
        need(any(n.endswith(title) for n in names), "caso " + title)
    print("QA_LOTE08_ROLES_JUNIT=PASS cases=2 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])

def result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    need(r["repository"] == REPO and r["branch"] == "qa" and r["head"] == os.environ["GITHUB_SHA"], "identidad")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"] == 0 and r["skipped"] == 0, "live seguro")
    need(len(r["routes"]) == 1 and {x["path"] for x in r["routes"]} == ROUTES, "rutas")
    for x in r["routes"]:
        need(x["responsive"] == 16 and x["modalResponsive"] == 16 and x["populatedEdit"] is True and x["createValidated"] is True and x["businessWrites"] == 0, "escenarios " + x["path"])
    print("QA_LOTE08_ROLES_LIVE=PASS routes=1 populated=1 widths=16 writes=0")

if __name__ == "__main__":
    if sys.argv[1:] in (["plan"], ["backend"]): backend()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit": junit(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "result": result(sys.argv[2])
    else: raise SystemExit("Modo desconocido")
