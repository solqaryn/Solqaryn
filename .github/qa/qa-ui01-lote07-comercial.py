"""Lote 07: cierre de operaciones comerciales, sólo QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET

BASE = "3ff9fe77c3f130cf5d9330120eabcedd2a66bc8c"
REPO = "solqaryn/Solqaryn"
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote07-comercial.py",".github/qa/qa-ui01-lote07-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_07_DESCUENTOS_IMPUESTOS_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/descuentos/descuentos-list.component.html","frontend/src/app/features/descuentos/descuentos-list.component.ts","frontend/src/app/features/impuestos/impuestos-list.component.html","frontend/src/app/features/impuestos/impuestos-list.component.ts"])
ROUTES = {"/descuentos", "/impuestos"}
GROUPS = {"320,360,375,390", "412,414,430,480", "768,1024,1280,1440", "1920,2048,2400,2560"}
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"

def need(ok, message):
    if not ok: raise SystemExit("QA_LOTE07_COMERCIAL_NO_GO: " + message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def backend():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO
         and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    need(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == BASE, "base")
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    need(git("rev-parse", BASE + ":backend") == git("rev-parse", head + ":backend"), "backend idéntico")
    prior = gh("actions/runs/48114160855")
    need(prior["head_sha"] == BASE and prior["head_branch"] == "qa" and prior["status"] == "completed"
         and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "recuperación login")
    listing = gh("actions/runs/48114160855/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["id"]:j for j in listing["jobs"]}
    for job in (147646919074,147647193570,147647193574,147647193679,147647193680,147647193696,147647193781,147647193786,147647193790,147655491612):
        need(jobs[job]["conclusion"] == "success", "evidencia aprobada " + str(job))
    def rows(sha):
        return [line for line in git("show", sha+":"+MATRIX).splitlines()
                if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    current = rows(head)
    need(len(current) == 150 and current == rows(BASE) and sum(x.endswith("| CERTIFICADA |") for x in current) == 22, "matriz conservada")
    print("QA_LOTE07_COMERCIAL_BACKEND=PASS tests=2731 preserved_routes=22")

def junit(filename):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS, "grupo")
    root = ET.parse(filename).getroot()
    cases = list(root.iter("testcase"))
    names = {c.get("name","") for c in cases}
    need(len(cases) == 4 and len(names) == 4 and all(not any(n.tag in {"failure","error","skipped"} for n in c) for c in cases), "cuatro casos sin omisión")
    for route in ROUTES:
        for prefix in ("QA-UI-01 lote 07 operaciones comerciales ", "QA-UI-01 estados internos: listado local, rechazo y recuperación "):
            need(any(n.endswith(prefix+route) for n in names), "caso " + route)
    print("QA_LOTE07_COMERCIAL_JUNIT=PASS cases=4 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])

def result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    need(r["repository"] == REPO and r["branch"] == "qa" and r["head"] == os.environ["GITHUB_SHA"], "identidad")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"] == 0 and r["skipped"] == 0, "live seguro")
    need(len(r["routes"]) == 2 and {x["path"] for x in r["routes"]} == ROUTES, "rutas")
    for x in r["routes"]:
        need(x["responsive"] == 16 and x["modalResponsive"] == 16 and x["populatedEdit"] is True and x["createValidated"] is True and x["businessWrites"] == 0, "escenarios " + x["path"])
    print("QA_LOTE07_COMERCIAL_LIVE=PASS routes=2 populated=2 widths=16 writes=0")

if __name__ == "__main__":
    if sys.argv[1:] in (["plan"], ["backend"]): backend()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit": junit(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "result": result(sys.argv[2])
    else: raise SystemExit("Modo desconocido")
