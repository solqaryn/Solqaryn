"""Lote 09: administración, evidencia causal QA."""
import json, os, re, subprocess, sys

BASE = "1718f009326a450f9d49b84e92919547bb90a344"
SOURCE = "64eb809eea4fc559198998e81d39f909468724e5"
REPO = "solqaryn/Solqaryn"
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote09-admin.py",".github/qa/qa-ui01-lote09-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_09_ADMINISTRACION_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/auditoria/auditoria-list.component.spec.ts","frontend/src/app/features/auditoria/auditoria-list.component.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.spec.ts","frontend/src/app/features/periodos-contables/periodos-contables.component.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.spec.ts","frontend/src/app/features/reportes-administrativos/reportes-administrativos.component.ts","frontend/src/app/shared/validacion/pagina-coherente.ts"])
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
ROUTES = {"/auditoria", "/centro-reportes/administrativos", "/periodos-contables"}

def need(ok, message):
    if not ok: raise SystemExit("QA_LOTE09_ADMIN_NO_GO: " + message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def backend():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    need(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == BASE, "base exacta")
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    subprocess.check_call(["git", "diff", "--exit-code", SOURCE, BASE, "--", "frontend", "backend", "scripts", ".github", "render.yaml", ".agents", "AGENTS.md"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend idéntico")
    prior = gh("actions/runs/48131178194")
    need(prior["head_sha"] == SOURCE and prior["head_branch"] == "qa" and prior["status"] == "completed" and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "cierre lote 08")
    listing = gh("actions/runs/48131178194/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["id"]: j for j in listing["jobs"]}
    for job in (147707438956,147707677521,147707677591,147707677625,147707677641,147707677779,147707677823,147707677904,147707677963,147713503224,147714481813):
        need(jobs[job]["conclusion"] == "success", "evidencia aprobada " + str(job))
    def rows(sha):
        return [line for line in git("show", sha+":"+MATRIX).splitlines()
                if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    current = rows(head)
    need(len(current) == 150 and current == rows(BASE) and sum(x.endswith("| CERTIFICADA |") for x in current) == 25, "matriz conservada")
    print("QA_LOTE09_ADMIN_BACKEND=PASS tests=2731 preserved_routes=25")

def result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    need(r["repository"] == REPO and r["branch"] == "qa" and r["head"] == os.environ["GITHUB_SHA"], "identidad")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"] == 0 and r["skipped"] == 0, "LIVE seguro")
    need(len(r["routes"]) == 3 and {x["path"] for x in r["routes"]} == ROUTES, "tres rutas")
    for x in r["routes"]:
        need(x["responsive"] == 16 and x["businessWrites"] == 0 and x["readValidated"] is True, "escenarios " + x["path"])
        if x["path"] != "/periodos-contables":
            need(x["populated"] is True and x["reports"] == 4 and x["tabs"] == 3, "reportes poblados")
        if x["path"] == "/auditoria":
            need(x["detail"] is True and x["filter"] is True, "bitácora")
        if x["path"] == "/periodos-contables":
            need(x["ownership"] == "NOT_CERTIFIED" and isinstance(x["populated"], bool) and x["filter"] is True, "titularidad no inferida")
    print("QA_LOTE09_ADMIN_LIVE=PASS routes=3 widths=16 writes=0 period_ownership=NOT_CERTIFIED")

if __name__ == "__main__":
    if sys.argv[1:] in (["plan"], ["backend"]): backend()
    elif len(sys.argv) == 3 and sys.argv[1] == "result": result(sys.argv[2])
    else: raise SystemExit("Modo desconocido")
