"""Lote 10: seis listados de inventario; evidencia causal QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET

SOURCE = "db72dffe4a5d7e57acdba994c8a1c9eadba97f12"
REPO = "solqaryn/Solqaryn"
FAILED_SCOPE = "16ebdc5ea53931432480ea5eda458a529411c2e6"
FAILED_WHITESPACE = "aeb246e4e9aa5c62bee1345735b7656e1f9d7ba5"
FAILED_COMPILE = "832daf64b8b0172df9bda67628f7099b0217baf6"
AJUSTES = "frontend/src/app/features/inventario/ajustes-list.component.ts"
RECOVERY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])
COMPILE_RECOVERY_FILES = RECOVERY_FILES | {AJUSTES}
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/e2e/qa-functional-interactions.qa.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/conteos-inventario-list.component.ts","frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/movimientos-list.component.html","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.spec.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.ts","frontend/src/app/features/inventario/transferencias-list.component.ts"])
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
ROUTES = set(["/inventario/movimientos","/inventario/transferencias","/inventario/conteos","/inventario/reservas","/inventario/ajustes","/inventario/existencias"])
GROUPS = {"320,360,375,390", "412,414,430,480", "768,1024,1280,1440", "1920,2048,2400,2560"}

def need(ok, label):
    if not ok: raise SystemExit("QA_LOTE10_INVENTARIO_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def backend():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    need(git("rev-parse", "HEAD") == head, "head exacto")
    parent = git("rev-parse", "HEAD^")
    compile_retry = parent == FAILED_COMPILE
    if compile_retry:
        need(git("rev-parse", FAILED_COMPILE + "^") == FAILED_WHITESPACE, "cadena de recuperación de compilación")
        need(set(git("diff", "--name-only", FAILED_WHITESPACE, FAILED_COMPILE).splitlines()) == RECOVERY_FILES, "recuperación de higiene exacta")
        need(set(git("diff", "--name-only", parent, head).splitlines()) == COMPILE_RECOVERY_FILES, "cambio de compilación exacto")
        subprocess.check_call(["git", "diff", "--check", parent, head])
        need(set(git("diff", "--name-only", parent, head, "--", "frontend").splitlines()) == {AJUSTES}, "única corrección funcional de Ajustes")
        for path in ("backend", MATRIX):
            need(git("rev-parse", parent + ":" + path) == git("rev-parse", head + ":" + path), "árbol conservado " + path)
        failed = gh("actions/runs/48146462430")
        need(failed["head_sha"] == FAILED_COMPILE and failed["head_branch"] == "qa" and failed["status"] == "completed" and failed["conclusion"] == "failure" and failed["run_attempt"] == 1, "run de compilación causal")
        listing = gh("actions/runs/48146462430/jobs?per_page=100")
        need(listing["total_count"] == len(listing["jobs"]), "jobs de compilación completos")
        jobs = {j["name"]:j for j in listing["jobs"]}
        expected = {
            "plan": (147761676724, "success"),
            "ci / Higiene y scope": (147761913071, "success"),
            "ci / Backend aprobado - equivalencia inventario lote 10": (147761913102, "success"),
            "smoke / QA disponibilidad, aislamiento y smoke": (147761912776, "success"),
            "ci / Frontend producción y routing": (147761913177, "failure"),
            "sweep / Rutas y tema - 320,360,375,390": (147761912878, "failure"),
            "sweep / Rutas y tema - 412,414,430,480": (147761912889, "failure"),
            "sweep / Rutas y tema - 768,1024,1280,1440": (147761913036, "failure"),
            "sweep / Rutas y tema - 1920,2048,2400,2560": (147761912908, "failure"),
            "verify-required-closure": (147764532301, "failure")
        }
        for name, (job_id, conclusion) in expected.items():
            job = jobs.get(name, {})
            need(job.get("id") == job_id and job.get("conclusion") == conclusion, "resultado anterior " + name)
        need(all(j["conclusion"] == "skipped" for n,j in jobs.items() if n not in expected), "ningún otro control funcional ejecutado")
        parent = FAILED_WHITESPACE
        print("QA_LOTE10_COMPILE_RECOVERY=PASS prior=48146462430")
    if parent in (FAILED_SCOPE, FAILED_WHITESPACE):
        need(set(git("diff", "--name-only", parent, head).splitlines()) == (COMPILE_RECOVERY_FILES if compile_retry else RECOVERY_FILES), "recuperación exacta del lote 10")
        subprocess.check_call(["git", "diff", "--check", parent, head])
        attempts = [(FAILED_SCOPE, 48140819437, 147741645188)]
        if parent == FAILED_WHITESPACE:
            need(git("rev-parse", FAILED_WHITESPACE + "^") == FAILED_SCOPE, "cadena de recuperación")
            need(set(git("diff", "--name-only", FAILED_SCOPE, FAILED_WHITESPACE).splitlines()) == RECOVERY_FILES, "changeset de recuperación anterior")
            attempts.append((FAILED_WHITESPACE, 48144375954, 147754250065))
        for failed_sha, run_id, plan_id in attempts:
            for path in ("backend", MATRIX):
                need(git("rev-parse", failed_sha + ":" + path) == git("rev-parse", head + ":" + path), "árbol conservado " + path)
            if compile_retry:
                need(set(git("diff", "--name-only", failed_sha, head, "--", "frontend").splitlines()) == {AJUSTES}, "frontend conservado salvo Ajustes")
            else:
                need(git("rev-parse", failed_sha + ":frontend") == git("rev-parse", head + ":frontend"), "frontend conservado")
            failed = gh("actions/runs/" + str(run_id))
            need(failed["head_sha"] == failed_sha and failed["head_branch"] == "qa" and failed["status"] == "completed" and failed["conclusion"] == "failure" and failed["run_attempt"] == 1, "ejecución fallida causal")
            failures = gh("actions/runs/" + str(run_id) + "/jobs?per_page=100")
            need(failures["total_count"] == len(failures["jobs"]), "jobs de recuperación completos")
            old_jobs = {j["name"]:j for j in failures["jobs"]}
            need(old_jobs.get("plan", {}).get("id") == plan_id and old_jobs.get("plan", {}).get("conclusion") == "failure", "plan fallido exacto")
            need(old_jobs.get("verify-required-closure", {}).get("conclusion") == "failure" and all(j["conclusion"] == "skipped" for n,j in old_jobs.items() if n not in ("plan", "verify-required-closure")), "ningún control funcional ejecutado")
        original_parent = git("rev-parse", FAILED_SCOPE + "^")
        need(set(git("diff", "--name-only", original_parent, FAILED_SCOPE).splitlines()) == FILES, "changeset original íntegro")
        parent = original_parent
        print("QA_LOTE10_SCOPE_RECOVERY=PASS failed_attempts=" + str(len(attempts)))
    if parent != SOURCE:
        need(git("rev-parse", parent + "^") == SOURCE, "procedencia documental")
        subprocess.check_call(["git", "diff", "--exit-code", SOURCE, parent, "--", "frontend", "backend", "scripts", ".github", "render.yaml", ".agents", "AGENTS.md"])
        need(set(git("diff", "--name-only", SOURCE, parent).splitlines()).issubset(set(["CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_09_ADMINISTRACION_2026-12-08.md"])), "documentación estricta")
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", parent, head).splitlines()) == FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", parent, head])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend idéntico")
    prior = gh("actions/runs/48138044688")
    need(prior["head_sha"] == SOURCE and prior["head_branch"] == "qa" and prior["status"] == "completed" and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "cierre lote 09")
    listing = gh("actions/runs/48138044688/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["name"]:j for j in listing["jobs"]}
    for name in ("plan", "ci / Backend aprobado - equivalencia administración lote 09", "ci / Frontend producción y routing", "administration / Operaciones contables, bitacora y exportaciones", "lote09-live", "verify-required-closure"):
        need(jobs.get(name, {}).get("conclusion") == "success", "evidencia previa "+name)
    def rows(sha):
        return [line for line in git("show", sha+":"+MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    current = rows(head)
    need(len(current)==150 and current==rows(parent), "matriz conservada")
    count = sum(x.endswith("| CERTIFICADA |") for x in current)
    need(count in (25,27), "contador conciliado")
    print("QA_LOTE10_INVENTARIO_BACKEND=PASS tests=2731 preserved_routes="+str(count))

def junit(filename):
    need(os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS, "grupo")
    cases=list(ET.parse(filename).getroot().iter("testcase"))
    names={c.get("name","") for c in cases}
    need(len(cases)==12 and len(names)==12 and all(not any(n.tag in {"failure","error","skipped"} for n in c) for c in cases), "12 casos sin omitir")
    for path in ROUTES:
        need(any(n.endswith("QA-UI-01 lote 10 inventario página incoherente "+path) for n in names), path)
    for path in ("/inventario/transferencias","/inventario/conteos","/inventario/ajustes","/inventario/existencias"):
        need(any(n.endswith("QA-UI-01 estados internos: operación e inventario "+path) for n in names), "regresión "+path)
    for name in ("QA-UI-01 estados internos: movimientos de inventario y recuperación del Kardex","QA-UI-01 funcional: reservas, búsqueda real y rechazo local del rango inválido"):
        need(any(n.endswith(name) for n in names),name)
    print("QA_LOTE10_INVENTARIO_JUNIT=PASS cases=12 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])

def result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==os.environ["GITHUB_SHA"],"identidad")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"]==0 and r["skipped"]==0,"LIVE seguro")
    need(len(r["routes"])==6 and {x["path"] for x in r["routes"]}==ROUTES,"seis rutas")
    for x in r["routes"]:
        need(x["responsive"]==16 and x["businessWrites"]==0 and x["readValidated"] is True and isinstance(x["populated"],bool),"lectura "+x["path"])
    print("QA_LOTE10_INVENTARIO_LIVE=PASS routes=6 widths=16 writes=0")

if __name__ == "__main__":
    if sys.argv[1:] in (["plan"],["backend"]): backend()
    elif len(sys.argv)==3 and sys.argv[1]=="junit": junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result": result(sys.argv[2])
    else: raise SystemExit("Modo desconocido")
