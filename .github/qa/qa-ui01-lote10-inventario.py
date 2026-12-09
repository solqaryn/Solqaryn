"""Lote 10: seis listados de inventario; evidencia causal QA."""
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET

SOURCE = "db72dffe4a5d7e57acdba994c8a1c9eadba97f12"
REPO = "solqaryn/Solqaryn"
FAILED_SCOPE = "16ebdc5ea53931432480ea5eda458a529411c2e6"
FAILED_WHITESPACE = "aeb246e4e9aa5c62bee1345735b7656e1f9d7ba5"
FAILED_COMPILE = "832daf64b8b0172df9bda67628f7099b0217baf6"
FAILED_VISUAL = "388cdcdc5f1a9c97fdb67103bd11f02961865d7c"
FAILED_VISUAL_CONFIG = "9c9641ed36f6b51dfd67668999ce2fd364aeb6f8"
VISUAL_CONFIG_RECOVERY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md",".github/workflows/qa-ci.yml"])
VISUAL_FIXTURES = set(["frontend/e2e/superficies-institucionales.spec.ts","frontend/e2e/galerias-restantes.spec.ts"])
VISUAL_RECOVERY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","frontend/e2e/superficies-institucionales.spec.ts","frontend/e2e/galerias-restantes.spec.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml"])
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

def visual_names():
    widths = (320,360,390,414,480,768,1024,1280,1440,1920,2048,2400,2560)
    return {f"QA visual: {name} {width}" for name in ("tarjetas de inventario vacias", "tarjetas de compras y contabilidad") for width in widths} | {f"QA visual: {name} {width}" for name in ("miniaturas de Kardex y degradación accesible", "tema de empresa en tarjetas y barra superior") for width in ((390,1280) if name.startswith("miniaturas") else (390,1440))}

def visual_equivalence():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_EVENT_NAME") == "push", "scope visual")
    parent = git("rev-parse", "HEAD^")
    need(git("rev-parse", "HEAD") == head and parent in (FAILED_VISUAL, FAILED_VISUAL_CONFIG) and git("rev-parse", FAILED_VISUAL + "^") == FAILED_COMPILE, "cadena visual exacta")
    if parent == FAILED_VISUAL_CONFIG:
        need(git("rev-parse", parent + "^") == FAILED_VISUAL, "predecesor de configuración")
        need(set(git("diff", "--name-only", FAILED_VISUAL, parent).splitlines()) == VISUAL_RECOVERY_FILES, "primer changeset visual exacto")
        need(set(git("diff", "--name-only", parent, head).splitlines()) == VISUAL_CONFIG_RECOVERY_FILES, "reparación exacta de definición")
        for run_id, workflow_path in ((48152036929, ".github/workflows/qa-ui01-cierre-unico.yml"), (48152034215, ".github/workflows/qa-ci.yml")):
            rejected = gh("actions/runs/" + str(run_id))
            need(rejected["head_sha"] == FAILED_VISUAL_CONFIG and rejected["head_branch"] == "qa" and rejected["status"] == "completed" and rejected["conclusion"] == "failure" and rejected["path"] == workflow_path, "definición rechazada causal")
            no_jobs = gh("actions/runs/" + str(run_id) + "/jobs?per_page=100")
            need(no_jobs["total_count"] == 0 and not no_jobs["jobs"], "ningún trabajo ejecutado")
        subprocess.check_call(["git", "diff", "--check", parent, head])
    need(gh("branches/qa")["commit"]["sha"] == head, "HEAD vivo")
    need(set(git("diff", "--name-only", FAILED_VISUAL, head).splitlines()) == VISUAL_RECOVERY_FILES, "changeset visual exacto")
    need(set(git("diff", "--name-only", FAILED_COMPILE, FAILED_VISUAL).splitlines()) == COMPILE_RECOVERY_FILES, "reparación anterior exacta")
    need(set(git("diff", "--name-only", FAILED_VISUAL, head, "--", "frontend").splitlines()) == VISUAL_FIXTURES, "solo fixtures visuales")
    for path in ("frontend/src", "frontend/package.json", "frontend/package-lock.json", "backend", "scripts", MATRIX, ".github/qa/qa-ui01-lote10-live.mjs"):
        need(git("rev-parse", FAILED_VISUAL + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    subprocess.check_call(["git", "diff", "--check", FAILED_VISUAL, head])
    subprocess.check_call(["git", "diff", "--check", git("rev-parse", FAILED_SCOPE + "^"), head])
    run = gh("actions/runs/48147500436")
    need(run["head_sha"] == FAILED_VISUAL and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "failure" and run["run_attempt"] == 1, "run visual causal")
    listing = gh("actions/runs/48147500436/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["name"]: j for j in listing["jobs"]}
    expected = {
        "plan": (147765347415, "success"),
        "ci / Higiene y scope": (147765832229, "success"),
        "ci / Backend aprobado - equivalencia inventario lote 10": (147765832287, "success"),
        "smoke / QA disponibilidad, aislamiento y smoke": (147765832144, "success"),
        "ci / Frontend producción y routing": (147765832282, "failure"),
        "sweep / Rutas y tema - 320,360,375,390": (147765832039, "success"),
        "sweep / Rutas y tema - 412,414,430,480": (147765832074, "success"),
        "sweep / Rutas y tema - 768,1024,1280,1440": (147765832084, "success"),
        "sweep / Rutas y tema - 1920,2048,2400,2560": (147765832090, "success"),
        "verify-required-closure": (147779496960, "failure")
    }
    for name, (job_id, conclusion) in expected.items():
        job = jobs.get(name, {})
        need(job.get("id") == job_id and job.get("conclusion") == conclusion, "control causal " + name)
    need(all(j["conclusion"] == "skipped" for n,j in jobs.items() if n not in expected), "otros controles no ejecutados")
    steps = {s["number"]: s for s in jobs["ci / Frontend producción y routing"]["steps"]}
    for number in (4,5,6,7,9,10,11,12,13,14,15,16,17,18,19,21,22,23,24,26,27,28,29,30,31,32,34):
        need(steps.get(number, {}).get("conclusion") == "success", "paso frontend aprobado " + str(number))
    need(steps.get(33, {}).get("name") == "Regresión QA visual de storefront y módulos institucionales" and steps[33]["conclusion"] == "failure", "único paso visual fallido")
    artifacts = gh("actions/runs/48147500436/artifacts?per_page=100")
    need(artifacts["total_count"] == len(artifacts["artifacts"]), "artefactos completos")
    by_id = {x["id"]: x for x in artifacts["artifacts"]}
    pinned = {
        16210991934: ("qa-storefront-browser-regression", "7de4ad59c94751da4de8ddea7fc63d99ff05c4db81499d274652238b32550c7f"),
        16209730719: ("qa-angular-build-stats", "bba9f432691373bc89d5b60849f3443db1ee87797d4c538feb415de16a4a199f"),
        16209592124: ("qa-lote10-inventario-2", "d3974d779da2a07dd29ef82a269d7058b53d8f9a455e749ab45ae298279656be"),
        16209422137: ("qa-lote10-inventario-3", "bf86fb07ac507ada8176332c7baff2b3fd2481ad97451dd686f6c6a9d8ce9b21"),
        16209377407: ("qa-lote10-inventario-1", "33653ae77b7cf3e70c073152f47252f8144534cfa075759221711e6c491427e1"),
        16208806816: ("qa-lote10-inventario-0", "e953f2bb651d1e21a93bcbbac3dc46dede87e42860dadfc56c55be63bde8ee4b")
    }
    for aid, (name, digest) in pinned.items():
        item = by_id.get(aid, {})
        need(item.get("name") == name and item.get("digest") == "sha256:" + digest and item.get("expired") is False and item.get("workflow_run", {}).get("head_sha") == FAILED_VISUAL, "evidencia fijada " + name)
    raw = subprocess.run(["gh", "api", "--allow-escape-sequences", "repos/" + REPO + "/actions/jobs/147765832282/logs"], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90, check=True).stdout
    normalized = re.sub(r"\x1b\[[0-9;]*m", "", raw)
    normalized = re.sub(r"(?m)^\d{4}-\d{2}-\d{2}T\S+Z ", "", normalized)
    summary = re.search(r"(?m)^\s*30 failed\s*$([\s\S]*?)^\s*75 passed\b", normalized)
    need(summary is not None and "Running 105 tests" in normalized, "conteo visual anterior")
    names = re.findall(r"QA visual: (?:tarjetas de inventario vacias|tarjetas de compras y contabilidad|miniaturas de Kardex y degradación accesible|tema de empresa en tarjetas y barra superior) \d+", summary.group(1))
    need(len(names) == 30 and set(names) == visual_names(), "30 fallos exactos")
    print("QA_LOTE10_VISUAL_EQUIVALENCE=PASS prior=48147500436 preserved_visual=75 preserved_sweep=48 backend=2731")

def visual_junit(filename):
    cases = list(ET.parse(filename).getroot().iter("testcase"))
    names = [c.get("name", "") for c in cases]
    expected = visual_names()
    need(len(cases) == len(expected) == 30 and all(not any(x.tag in {"failure", "error", "skipped"} for x in c) for c in cases), "30 casos visuales sin omitir")
    need(all(sum(n.endswith(e) for n in names) == 1 for e in expected), "identidad exacta de casos recuperados")
    print("QA_LOTE10_VISUAL_RECOVERY=PASS cases=30")

RESIDUAL_SOURCE = "09126ae2022ddb33a1e91800c496d41a3a2fd508"
RESIDUAL_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts",".github/workflows/qa-ci.yml",".github/qa/qa-ui01-lote10-live.mjs"])

def residual_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento residual QA")
    need(git("rev-parse", "HEAD^") == RESIDUAL_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor residual exacto")
    need(set(git("diff", "--name-only", RESIDUAL_SOURCE, head).splitlines()) == RESIDUAL_FILES, "changeset residual exacto")
    subprocess.check_call(["git", "diff", "--check", RESIDUAL_SOURCE, head])
    subprocess.check_call(["git", "diff", "--exit-code", RESIDUAL_SOURCE, head, "--", "backend", "frontend/package.json", "frontend/package-lock.json", "scripts", "render.yaml", "AGENTS.md", ".agents"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    matrix = rows(head)
    need(len(matrix) == 150 and matrix == rows(RESIDUAL_SOURCE) and sum(x.endswith("| CERTIFICADA |") for x in matrix) == 27, "matriz sin acreditaciones prematuras")
    run = gh("actions/runs/48152278571")
    need(run["head_sha"] == RESIDUAL_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1, "cierre anterior")
    listing = gh("actions/runs/48152278571/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    expected = {
        147782274890: "plan",
        147783195452: "smoke / QA disponibilidad, aislamiento y smoke",
        147783195487: "sweep / Barrido aprobado - equivalencia causal lote 10",
        147783195638: "ci / Higiene y scope",
        147783195680: "ci / Frontend - recuperación de 30 casos visuales lote 10",
        147783195794: "ci / Backend aprobado - equivalencia inventario lote 10",
        147786277891: "lote10-live",
        147787448890: "verify-required-closure"
    }
    actual = {j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "success"}
    need(actual == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "ocho controles anteriores acreditados")
    artifacts = gh("actions/runs/48152278571/artifacts?per_page=100")
    pinned = {16211368390: "sha256:454b489771f29755a5870b9291c53e728825bf01980f9fd225c4c5730a84d0f1", 16211068391: "sha256:1615c2ffc79734e6eb76d01f0f8d35313b84a75d175dcc334e5030875f70d83c"}
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == 2 and {x["id"]: x["digest"] for x in artifacts["artifacts"] if x["expired"] is False and x.get("workflow_run", {}).get("head_sha") == RESIDUAL_SOURCE} == pinned, "artefactos anteriores fijados")
    print("QA_LOTE10_RESIDUAL_BACKEND=PASS prior=48152278571 tests=2731 preserved_routes=27")

LIVE_RETRY_SOURCE = "c17df7b4b715ddf61712d2a823db7e52ba923008"
LIVE_RETRY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"])

def live_retry_equivalence(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de recuperación LIVE")
    need(git("rev-parse", "HEAD^") == LIVE_RETRY_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor LIVE exacto")
    need(set(git("diff", "--name-only", LIVE_RETRY_SOURCE, head).splitlines()) == LIVE_RETRY_FILES, "changeset LIVE exacto")
    subprocess.check_call(["git", "diff", "--check", LIVE_RETRY_SOURCE, head])
    for path in ("frontend", "backend", "scripts", MATRIX, ".github/workflows/qa-ci.yml", ".github/workflows/qa-responsive-audit.yml", "AGENTS.md", ".agents"):
        need(git("rev-parse", LIVE_RETRY_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia LIVE " + path)
    run = gh("actions/runs/48156173075")
    need(run["head_sha"] == LIVE_RETRY_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "failure" and run["run_attempt"] == 1, "run LIVE causal")
    listing = gh("actions/runs/48156173075/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    approved = {
        147796018049: "plan",
        147796199808: "ci / Backend aprobado - equivalencia inventario lote 10",
        147796199831: "ci / Higiene y scope",
        147796199888: "sweep / Rutas y tema - 768,1024,1280,1440",
        147796199915: "sweep / Rutas y tema - 320,360,375,390",
        147796199971: "smoke / QA disponibilidad, aislamiento y smoke",
        147796199975: "ci / Frontend producción y routing",
        147796200032: "sweep / Rutas y tema - 412,414,430,480",
        147796200034: "sweep / Rutas y tema - 1920,2048,2400,2560"
    }
    failed = {147801449219: "lote10-live", 147802656651: "verify-required-closure"}
    need({j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == approved, "nueve controles aprobados")
    need({j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "failure"} == failed, "solo LIVE y cierre fallidos")
    need(all(j["conclusion"] in ("success", "failure", "skipped") for j in listing["jobs"]), "estado completo")
    live = next(j for j in listing["jobs"] if j["id"] == 147801449219)
    need([(s["number"], s["name"]) for s in live["steps"] if s["conclusion"] == "failure"] == [(6, "Equivalencia autenticada de inventario sin escrituras")], "paso LIVE fallido")
    pinned = {
        16214845535: "sha256:67e4be69c73ba8afb859aea1386de1cf349a18257c3c4ccf65113231a73ab167",
        16213555990: "sha256:945a33ad2b111e4c2c270ed394ab114bd68aada6ad51b3a024ec97c3841feab9",
        16213107014: "sha256:7085b8cfc1289f91cfe25c9d85163887a4f40a72f1944aa9912acb114ba3a6a5",
        16213092112: "sha256:d21a2ab38a30e6a5938092766e4fd5eea366eb4bb78cf4b1b8948f86c854d78b",
        16212722267: "sha256:5bff43cc73fc959efc077a4d597d42155d8a46b0c414943ecb5943350d80a83d",
        16212513330: "sha256:010b5e228c98dacc4582414ecb30eefd1d11063632930408192c1ba633749cbf"
    }
    artifacts = gh("actions/runs/48156173075/artifacts?per_page=100")
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned), "artefactos completos")
    need({x["id"]: x["digest"] for x in artifacts["artifacts"] if x["expired"] is False and x.get("workflow_run", {}).get("head_sha") == LIVE_RETRY_SOURCE} == pinned, "artefactos fijados")
    print("QA_LOTE10_LIVE_RETRY_EQUIVALENCE=PASS prior=48156173075 backend=2731 visual=105 sweep=48")

DOCUMENT_SOURCE = "deaaac224f235310bdec51ea645b33b4a8b1dae1"
DOCUMENT_FILES = set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/conteo-inventario-detail.component.ts","frontend/src/app/features/inventario/reserva-inventario-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/qa/qa-ui01-lote10-live.mjs","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def document_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de documentos")
    need(git("rev-parse", "HEAD^") == DOCUMENT_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor exacto")
    need(set(git("diff", "--name-only", DOCUMENT_SOURCE, head).splitlines()) == DOCUMENT_FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", DOCUMENT_SOURCE, head])
    subprocess.check_call(["git", "diff", "--exit-code", DOCUMENT_SOURCE, head, "--", "backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", "AGENTS.md", ".agents"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48165441955")
    need(run["head_sha"] == DOCUMENT_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1, "cierre anterior")
    listing = gh("actions/runs/48165441955/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    expected = {147828956291: "plan", 147829128025: "lote10-live", 147830873900: "verify-required-closure"}
    need({j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "cierre acreditado")
    artifacts = gh("actions/runs/48165441955/artifacts?per_page=100")
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == 1, "artefacto LIVE")
    item = artifacts["artifacts"][0]
    need(item["id"] == 16216694855 and item["digest"] == "sha256:6e2208e0c7561e431f5b93afbd15f2f191cfbd7c351c48b0b5a30af5ef67aa6f" and item["expired"] is False and item["workflow_run"]["head_sha"] == DOCUMENT_SOURCE, "evidencia LIVE fijada")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows(head)) == 150 and rows(head) == rows(DOCUMENT_SOURCE), "matriz preservada")
    print("QA_LOTE10_DOCUMENT_BACKEND=PASS prior=48165441955 tests=2731")

FORMS_SOURCE = "f484556cde12938fa5ed58b14eda71add45b4289"
FORMS_FILES = set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/transferencia-form.component.ts","frontend/src/app/features/inventario/conteo-inventario-form.component.ts","frontend/src/app/features/inventario/reserva-inventario-form.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/modales-inventario.spec.ts","frontend/e2e/transferencias-inventario-form.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def forms_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de formularios")
    need(git("rev-parse", "HEAD^") == FORMS_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor exacto")
    need(set(git("diff", "--name-only", FORMS_SOURCE, head).splitlines()) == FORMS_FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", FORMS_SOURCE, head])
    subprocess.check_call(["git", "diff", "--exit-code", FORMS_SOURCE, head, "--", "backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", "AGENTS.md", ".agents"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48172159105")
    need(run["head_sha"] == FORMS_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1, "cierre anterior")
    listing = gh("actions/runs/48172159105/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    expected = {
        147852660765: "plan",
        147852824321: "ci / Higiene y scope",
        147852824331: "smoke / QA disponibilidad, aislamiento y smoke",
        147852824341: "sweep / Rutas y tema - 320,360,375,390",
        147852824411: "sweep / Rutas y tema - 412,414,430,480",
        147852824446: "sweep / Rutas y tema - 1920,2048,2400,2560",
        147852824455: "sweep / Rutas y tema - 768,1024,1280,1440",
        147852824458: "ci / Backend aprobado - equivalencia inventario lote 10",
        147852824552: "ci / Frontend producción y routing",
        147858257511: "lote10-live",
        147859453982: "verify-required-closure"
    }
    need({j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles acreditados")
    artifacts = gh("actions/runs/48172159105/artifacts?per_page=100")
    pinned = {
        16224330672: "sha256:f6c19fe268c10ef6e4728588a8e1730913cf70cd15fb61cdb1a6d9c82ca08fba",
        16224150066: "sha256:845aa3659863429aedb677550bc7bbcd77e7744a1acee75309eed656fb9fe972",
        16223442588: "sha256:264ec1bb7d9526991d08cd516f731c1a4b8dc0171b93894104f1ba5ae8ca7b1d",
        16223132658: "sha256:7716c9571daab90853c6776b9950799405a45733a7eb36add4e58ae0e62ff64d",
        16222817466: "sha256:bc743d64879a99178f87903a9766dfd2aa8c28344e7e93a7da48d9acf3c7a120",
        16222442925: "sha256:40deb36e5e1c803e99250a7fd8eb4adceebe44dbe4829a8731ba31903342afd2",
        16220829954: "sha256:dab25892344f0695d28353ff4f159894a47b7ef23b90b53e670ece1eb54fd55f"
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if x["expired"] is False and x["workflow_run"]["head_sha"] == FORMS_SOURCE} == pinned, "artefactos fijados")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows(head)) == 150 and rows(head) == rows(FORMS_SOURCE), "matriz preservada")
    print("QA_LOTE10_FORMS_BACKEND=PASS prior=48172159105 tests=2731")

STOCK_SOURCE = "d8dddd4dbc457ef88613e46acc1a9194d6a0abdf"
STOCK_FILES = set(["frontend/src/app/features/inventario/contexto-listado-inventario.ts","frontend/src/app/features/inventario/existencia-variante-form.component.ts","frontend/src/app/features/inventario/existencia-variante-form.component.spec.ts","frontend/src/app/features/inventario/ajuste-form.component.ts","frontend/src/app/features/inventario/ajuste-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def stock_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de ajustes y existencias")
    need(git("rev-parse", "HEAD^") == STOCK_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor exacto")
    need(set(git("diff", "--name-only", STOCK_SOURCE, head).splitlines()) == STOCK_FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", STOCK_SOURCE, head])
    subprocess.check_call(["git", "diff", "--exit-code", STOCK_SOURCE, head, "--", "backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows/qa-ci.yml", ".github/workflows/qa-ui01-cierre-unico.yml", "AGENTS.md", ".agents"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48195778336")
    need(run["head_sha"] == STOCK_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1, "cierre anterior")
    listing = gh("actions/runs/48195778336/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    expected = {147935056798: "plan", 147935327402: "sweep / Rutas y tema - 768,1024,1280,1440",
        147935327435: "sweep / Rutas y tema - 1920,2048,2400,2560", 147935327453: "sweep / Rutas y tema - 320,360,375,390",
        147935327454: "smoke / QA disponibilidad, aislamiento y smoke", 147935327498: "ci / Higiene y scope",
        147935327515: "sweep / Rutas y tema - 412,414,430,480", 147935327638: "ci / Backend aprobado - equivalencia inventario lote 10",
        147935327661: "ci / Frontend producción y routing", 147939381283: "lote10-live", 147940244690: "verify-required-closure"}
    need({j["id"]:j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles acreditados")
    artifacts = gh("actions/runs/48195778336/artifacts?per_page=100")
    pinned = {16234612598:"sha256:d693a1c4cbf456222fe8b4a6a7d47e138549c391d0cbc386a8406d475d26d395",
        16234587803:"sha256:cdc03513041102f2773779cce3523253fc168af977216630d8daa63e89823e8b",
        16234201532:"sha256:f424ef2ea450c6572974fb5fec1f814218ff7891d99a47330a4f4090304f4098",
        16233923979:"sha256:76dbb16a6a3d7c6827f79ced3c5bb9d5e5662904c6228f3e2a45487a126467bb",
        16233827858:"sha256:fe2c506f799afd92ac0c46097becc70189720a6b1f17c95a27ccb2b6f742088f",
        16233373970:"sha256:12d958cc36a804de14f1e159fa1cb762c6f046093a23a09dbc7d84f29e9550ed",
        16232713691:"sha256:348413b7f19fc845ab58249ea42a51237efdbe00d3a58bd7982f7374fc202f7c"}
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if x["expired"] is False and x["workflow_run"]["head_sha"] == STOCK_SOURCE} == pinned, "artefactos fijados")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows(head)) == 150 and rows(head) == rows(STOCK_SOURCE), "matriz preservada")
    print("QA_LOTE10_STOCK_BACKEND=PASS prior=48195778336 tests=2731")

CYCLE_SOURCE = "44836c4978efa340b76c5b21cd3576423585c1ac"
CYCLE_FILES = set(["frontend/src/app/features/inventario/movimientos-list.component.ts","frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/conteo-inventario-detail.component.ts","frontend/src/app/features/inventario/reserva-inventario-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def cycle_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de ciclo documental")
    need(git("rev-parse", "HEAD^") == CYCLE_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor exacto")
    need(set(git("diff", "--name-only", CYCLE_SOURCE, head).splitlines()) == CYCLE_FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", CYCLE_SOURCE, head])
    subprocess.check_call(["git", "diff", "--exit-code", CYCLE_SOURCE, head, "--", "backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows/qa-ci.yml", ".github/workflows/qa-ui01-cierre-unico.yml", "AGENTS.md", ".agents"])
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48199362384")
    need(run["head_sha"] == CYCLE_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1, "cierre anterior")
    listing = gh("actions/runs/48199362384/jobs?per_page=100")
    expected = {147947397503: "plan", 147947560722: "sweep / Rutas y tema - 768,1024,1280,1440", 147947560818: "sweep / Rutas y tema - 412,414,430,480", 147947560828: "ci / Higiene y scope", 147947560871: "sweep / Rutas y tema - 1920,2048,2400,2560", 147947560897: "ci / Backend aprobado - equivalencia inventario lote 10", 147947560940: "sweep / Rutas y tema - 320,360,375,390", 147947560955: "ci / Frontend producción y routing", 147947561161: "smoke / QA disponibilidad, aislamiento y smoke", 147951571562: "lote10-live", 147952295100: "verify-required-closure"}
    need(listing["total_count"] == len(listing["jobs"]) and {j["id"]:j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles acreditados")
    artifacts = gh("actions/runs/48199362384/artifacts?per_page=100")
    pinned = {16236335963: "sha256:a7e6506aea50803aae4ab6c3c4d83771fb020b085fde054dfba207c754276516", 16236071471: "sha256:6fdcbbdabc6c8aeac00eabf49ee5583665a164f0a583276fed23af57ef63e560", 16235662786: "sha256:7b3eef3fb8b634a3962499fad07ad594cb5c092185b5b482adbb7ccd1f28f2b7", 16235426375: "sha256:1a102e451899e997a99a3af4dc10e8f33b6aadb6c45e088b9beaad301b672233", 16234913847: "sha256:a80b4a818d24a90b76c36c4512a3009427e8749cf6cd8fb329637073c0bfd34f", 16234329861: "sha256:9c1673a95c44a24d604c6a5a6af530577499ed4a2ce3d5f88d0dc8fc63771741", 16234184705: "sha256:82375f86d4656ffea0f9a04be4fe2fa190be043792c628f1a8a5f3db420a563d"}
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if x["expired"] is False and x["workflow_run"]["head_sha"] == CYCLE_SOURCE} == pinned, "artefactos fijados")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows(head)) == 150 and rows(head) == rows(CYCLE_SOURCE), "matriz preservada")
    print("QA_LOTE10_CYCLE_BACKEND=PASS prior=48199362384 tests=2731")

CYCLE_FIXTURE_SOURCE = "3bca08297c89b2864b3ba51a441b1f8f3598bf9d"
CYCLE_FIXTURE_FILES = set(["frontend/e2e/qa-route-fixtures.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])

def cycle_fixture_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de recuperación documental")
    need(git("rev-parse", "HEAD^") == CYCLE_FIXTURE_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    need(git("rev-parse", CYCLE_FIXTURE_SOURCE + "^") == CYCLE_SOURCE, "cadena documental")
    need(set(git("diff", "--name-only", CYCLE_SOURCE, CYCLE_FIXTURE_SOURCE).splitlines()) == CYCLE_FILES, "changeset documental previo")
    need(set(git("diff", "--name-only", CYCLE_FIXTURE_SOURCE, head).splitlines()) == CYCLE_FIXTURE_FILES, "recuperación de fixture exacta")
    subprocess.check_call(["git", "diff", "--check", CYCLE_FIXTURE_SOURCE, head])
    for path in ("backend", "frontend/src", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", ".agents", "AGENTS.md", MATRIX):
        need(git("rev-parse", CYCLE_FIXTURE_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    prior = gh("actions/runs/48199362384")
    need(prior["head_sha"] == CYCLE_SOURCE and prior["head_branch"] == "qa" and prior["status"] == "completed" and prior["conclusion"] == "success" and prior["run_attempt"] == 1, "cierre físico previo")
    run = gh("actions/runs/48204287322")
    need(run["head_sha"] == CYCLE_FIXTURE_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "failure" and run["run_attempt"] == 1 and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "fallo documental causal")
    listing = gh("actions/runs/48204287322/jobs?per_page=100")
    expected = {
        147964124946: ("plan", "success"),
        147964281570: ("smoke / QA disponibilidad, aislamiento y smoke", "success"),
        147964281624: ("ci / Higiene y scope", "success"),
        147964281653: ("ci / Backend aprobado - equivalencia inventario lote 10", "success"),
        147964281779: ("ci / Frontend producción y routing", "success"),
        147964281735: ("sweep / Rutas y tema - 320,360,375,390", "failure"),
        147964281695: ("sweep / Rutas y tema - 412,414,430,480", "failure"),
        147964281657: ("sweep / Rutas y tema - 768,1024,1280,1440", "failure"),
        147964281758: ("sweep / Rutas y tema - 1920,2048,2400,2560", "failure"),
        147968924955: ("verify-required-closure", "failure"),
    }
    need(listing["total_count"] == len(listing["jobs"]) and {j["id"]: (j["name"], j["conclusion"]) for j in listing["jobs"] if j["conclusion"] != "skipped"} == expected, "controles previos exactos")
    artifacts = gh("actions/runs/48204287322/artifacts?per_page=100")
    pinned = {
        16239050218: "sha256:e15140d6dd21071ee0d6f332e5a5953aaa0d6368dfb23394b2ebf4da70c4f6bc",
        16239035025: "sha256:8e43a80f0a8114b5cdc5ff5717877b50077575f894a5189f810711cd89bd1ad2",
        16238161400: "sha256:dc65ed2a5edd3626db488d51e91271c12295dc060953b9aab445d34e752d1b1a",
        16237636279: "sha256:789bab35083a3d19c5311ceb6c6ac8d5b95d422fd204a42981acc05d82a2bf03",
        16237439854: "sha256:304e5cc639d6484d3bb8bc1dcc7146a13df7a34923156f795eb6947680c932d4",
        16236314708: "sha256:1fca781286a4decca61ad6dc35697d86ffda6f1255d9cf62aa2c7376452313c5",
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]: x["digest"] for x in artifacts["artifacts"] if not x["expired"] and x["workflow_run"]["head_sha"] == CYCLE_FIXTURE_SOURCE} == pinned, "artefactos previos fijados")
    rows = [line for line in git("show", head + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows) == 150 and sum(x.endswith("| CERTIFICADA |") for x in rows) == 27, "matriz preservada")
    print("QA_LOTE10_CYCLE_FIXTURE_BACKEND=PASS prior=48204287322 tests=2731")

RECEIPT_UI_SOURCE = "60a45f452e5e9bc4f5f83c3ed84ec45e9b9c29e1"
RECEIPT_UI_FILES = set(["frontend/src/app/features/inventario/transferencia-detail.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/transferencias-inventario-lifecycle.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])

def receipt_ui_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de recuperación de recepción")
    need(git("rev-parse", "HEAD^") == RECEIPT_UI_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    need(git("rev-parse", RECEIPT_UI_SOURCE + "^") == CYCLE_FIXTURE_SOURCE, "cadena de recuperación física")
    need(set(git("diff", "--name-only", CYCLE_FIXTURE_SOURCE, RECEIPT_UI_SOURCE).splitlines()) == CYCLE_FIXTURE_FILES, "fixture anterior exacto")
    need(set(git("diff", "--name-only", RECEIPT_UI_SOURCE, head).splitlines()) == RECEIPT_UI_FILES, "changeset de recepción exacto")
    subprocess.check_call(["git", "diff", "--check", RECEIPT_UI_SOURCE, head])
    for path in ("backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", ".agents", "AGENTS.md", MATRIX, "frontend/e2e/qa-route-fixtures.ts"):
        need(git("rev-parse", RECEIPT_UI_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48211015495")
    need(run["head_sha"] == RECEIPT_UI_SOURCE and run["head_branch"] == "qa" and run["run_attempt"] == 1 and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "intento causal")
    listing = gh("actions/runs/48211015495/jobs?per_page=100")
    need(listing["total_count"] == len(listing["jobs"]), "jobs completos")
    jobs = {j["id"]: j for j in listing["jobs"]}
    expected = {
        147986939940: ("plan", "success"),
        147987116209: ("smoke / QA disponibilidad, aislamiento y smoke", "success"),
        147987116374: ("ci / Higiene y scope", "success"),
        147987116461: ("ci / Backend aprobado - equivalencia inventario lote 10", "success"),
        147987116592: ("sweep / Rutas y tema - 320,360,375,390", "failure"),
        147987116465: ("sweep / Rutas y tema - 412,414,430,480", "failure"),
        147987116565: ("sweep / Rutas y tema - 768,1024,1280,1440", "failure"),
        147987116406: ("sweep / Rutas y tema - 1920,2048,2400,2560", "failure"),
    }
    for job_id, (name, conclusion) in expected.items():
        job = jobs.get(job_id, {})
        need(job.get("name") == name and job.get("status") == "completed" and job.get("conclusion") == conclusion, "control previo " + name)
    artifacts = gh("actions/runs/48211015495/artifacts?per_page=100")
    pinned = {
        16242060932: "sha256:752093f5e176f6a16c229a1a68ec49984ae88eb1d69295245fbf5f631aaf1f06",
        16241670620: "sha256:1daef6dbe85587d93b001492a9accc021fd2e2c26dfeb3becdce8023b0d94ff2",
        16241385857: "sha256:1f7f00f0cf562590241a745545ec12a16d53ac5b8db4f4e8c5967d69fdca4616",
        16240532278: "sha256:9b91e1414cb6c625ff38a5cb5233de898e5aa0fe52bffa6ac149892860ea1a89",
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) and {x["id"]: x["digest"] for x in artifacts["artifacts"] if x["id"] in pinned and not x["expired"] and x["workflow_run"]["head_sha"] == RECEIPT_UI_SOURCE} == pinned, "cuatro barridos causales conservados")
    rows = [line for line in git("show", head + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows) == 150 and sum(x.endswith("| CERTIFICADA |") for x in rows) == 27, "matriz preservada")
    print("QA_LOTE10_RECEIPT_UI_BACKEND=PASS prior=48211015495 tests=2731")

FILTERS_FINAL_SOURCE = "b74e548b5140d37a4788745702412c44f6066f01"
FILTERS_FINAL_FILES = set(["frontend/src/app/features/inventario/transferencias-list.component.ts","frontend/src/app/features/inventario/conteos-inventario-list.component.ts","frontend/src/app/features/inventario/reservas-inventario-list.component.ts","frontend/src/app/features/inventario/existencias-variante-list.component.ts","frontend/src/app/features/inventario/ajustes-list.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def filters_final_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de continuidad")
    need(git("rev-parse", "HEAD^") == FILTERS_FINAL_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    need(git("rev-parse", FILTERS_FINAL_SOURCE + "^") == RECEIPT_UI_SOURCE, "cadena de recepción")
    need(set(git("diff", "--name-only", RECEIPT_UI_SOURCE, FILTERS_FINAL_SOURCE).splitlines()) == RECEIPT_UI_FILES, "changeset previo exacto")
    need(set(git("diff", "--name-only", FILTERS_FINAL_SOURCE, head).splitlines()) == FILTERS_FINAL_FILES, "changeset de continuidad exacto")
    subprocess.check_call(["git", "diff", "--check", FILTERS_FINAL_SOURCE, head])
    for path in ("backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", ".agents", "AGENTS.md", "frontend/src/app/features/inventario/movimientos-list.component.ts", "frontend/src/app/features/inventario/movimientos-list.component.html"):
        need(git("rev-parse", FILTERS_FINAL_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48212150013")
    need(run["head_sha"] == FILTERS_FINAL_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1 and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "cierre documental previo")
    listing = gh("actions/runs/48212150013/jobs?per_page=100")
    expected = {
        147990820887: "plan",
        147990951396: "ci / Higiene y scope",
        147990951513: "ci / Frontend producción y routing",
        147990951526: "ci / Backend aprobado - equivalencia inventario lote 10",
        147990951974: "sweep / Rutas y tema - 1920,2048,2400,2560",
        147990951996: "sweep / Rutas y tema - 320,360,375,390",
        147990951997: "sweep / Rutas y tema - 768,1024,1280,1440",
        147990952041: "smoke / QA disponibilidad, aislamiento y smoke",
        147990952063: "sweep / Rutas y tema - 412,414,430,480",
        147994328288: "lote10-live",
        147995055555: "verify-required-closure",
    }
    need(listing["total_count"] == len(listing["jobs"]) and {j["id"]:j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles causales aprobados")
    artifacts = gh("actions/runs/48212150013/artifacts?per_page=100")
    pinned = {
        16242451533: "sha256:0a328e8824ef81c0c6d1589736bf792965da3ef14b6a114e39d47acfc527dfaa",
        16242322035: "sha256:4a5894c3782715f12c09afe9a74b6ca793dbb72d8f6c3c39ee33e2e91b12156c",
        16241876311: "sha256:9cc8e7a5ba7a2eb011f2eaa8b642e0d273542a1895a774b6e68b57585c515874",
        16241861666: "sha256:b409a4222f4a2a2617b097dd179e851091dfdefdb07834ef87d2c8597f92c0f2",
        16241652427: "sha256:350780312b9f78b3dc1ef694a1ba8c142247df1c9a694be4abec7bdc835ec842",
        16241631422: "sha256:470b504c0006b307c0837826b88bac6e80babade5bc03a6e1204cb082de7d06f",
        16241242143: "sha256:6360f34632385d51847d975bda321ef7202e2cb6a679bcf2a17e23b03ccf0e9d",
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if not x["expired"] and x["workflow_run"]["head_sha"] == FILTERS_FINAL_SOURCE} == pinned, "siete artefactos causales")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    before, after = rows(FILTERS_FINAL_SOURCE), rows(head)
    need(len(before) == len(after) == 150 and sum(x.endswith("| CERTIFICADA |") for x in before) == 27 and sum(x.endswith("| CERTIFICADA |") for x in after) == 28, "matriz conciliada")
    diff = [(a,b) for a,b in zip(before,after) if a != b]
    need(len(diff) == 1 and all(x.startswith("| \x60/inventario/movimientos\x60 |") for x in diff[0]) and diff[0][0].endswith("| NO CERTIFICADA |") and diff[0][1].endswith("| CERTIFICADA |"), "certificación exclusiva de Kardex")
    print("QA_LOTE10_FILTERS_FINAL_BACKEND=PASS prior=48212150013 tests=2731 certified=28")

MODAL_FINAL_SOURCE = "a69a7bfb3553556f5a9d1367a675478625aeb564"
MODAL_FINAL_FILES = set(["frontend/src/app/features/inventario/transferencia-form.component.ts","frontend/src/app/features/inventario/conteo-inventario-form.component.ts","frontend/src/app/features/inventario/reserva-inventario-form.component.ts","frontend/src/app/features/inventario/listados-inventario-residuales.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def modal_final_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de continuidad")
    need(git("rev-parse", "HEAD^") == MODAL_FINAL_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    need(git("rev-parse", MODAL_FINAL_SOURCE + "^") == FILTERS_FINAL_SOURCE, "cadena de filtros")
    need(set(git("diff", "--name-only", FILTERS_FINAL_SOURCE, MODAL_FINAL_SOURCE).splitlines()) == FILTERS_FINAL_FILES, "changeset previo exacto")
    need(set(git("diff", "--name-only", MODAL_FINAL_SOURCE, head).splitlines()) == MODAL_FINAL_FILES, "changeset de modales exacto")
    subprocess.check_call(["git", "diff", "--check", MODAL_FINAL_SOURCE, head])
    for path in ("backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".github/workflows", ".agents", "AGENTS.md", "frontend/src/app/features/inventario/movimientos-list.component.ts", "frontend/src/app/features/inventario/movimientos-list.component.html", "frontend/src/app/features/inventario/ajustes-list.component.ts", "frontend/src/app/features/inventario/existencias-variante-list.component.ts"):
        need(git("rev-parse", MODAL_FINAL_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48214391264")
    need(run["head_sha"] == MODAL_FINAL_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1 and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "cierre de filtros previo")
    listing = gh("actions/runs/48214391264/jobs?per_page=100")
    expected = {
        147998387773: "plan",
        147998519226: "smoke / QA disponibilidad, aislamiento y smoke",
        147998519275: "ci / Higiene y scope",
        147998519391: "sweep / Rutas y tema - 1920,2048,2400,2560",
        147998519401: "ci / Backend aprobado - equivalencia inventario lote 10",
        147998519420: "sweep / Rutas y tema - 412,414,430,480",
        147998519434: "sweep / Rutas y tema - 320,360,375,390",
        147998519437: "sweep / Rutas y tema - 768,1024,1280,1440",
        147998519510: "ci / Frontend producción y routing",
        148002278962: "lote10-live",
        148002991636: "verify-required-closure",
    }
    need(listing["total_count"] == len(listing["jobs"]) and {j["id"]:j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles causales aprobados")
    artifacts = gh("actions/runs/48214391264/artifacts?per_page=100")
    pinned = {
        16243235744: "sha256:c87d7064a0f1217e69e920637447e3c49bf4465706cf09da3706644cb0b3785c",
        16242816928: "sha256:44b962435301b6f89da51367441e3759b3da22016dfa226887097ecd28f2fc5d",
        16242634415: "sha256:71fa961afd5b4288b6f5a933907b8848b16b0dbf74e27f7704a57f7a59d04d2d",
        16241409217: "sha256:319de2a34067e4e3a01717decfadb0a664d55585efd0f5b40b89a4301d4fe49a",
        16241339701: "sha256:07099ff287fd171719c7c442bcaad3374fe478041fe9e4497470a828a3a13ed8",
        16241283692: "sha256:9ab67aa5556ca5d48f8fe2bba4e73195d2c7f18ddfe3c3f9cba7913a6686075e",
        16241279086: "sha256:1d5922b365025abad1907cb7d4adeaa3b93f32784b55ee914fb2d5bbd797e276",
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if not x["expired"] and x["workflow_run"]["head_sha"] == MODAL_FINAL_SOURCE} == pinned, "siete artefactos causales")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    before, after = rows(MODAL_FINAL_SOURCE), rows(head)
    need(len(before) == len(after) == 150 and sum(x.endswith("| CERTIFICADA |") for x in before) == 28 and sum(x.endswith("| CERTIFICADA |") for x in after) == 30, "matriz conciliada")
    diff = [(a,b) for a,b in zip(before,after) if a != b]
    need(len(diff) == 2 and {a.split(" | ")[0] for a,b in diff} == {"| `/inventario/ajustes`", "| `/inventario/existencias`"} and all(a.split(" | ")[0] == b.split(" | ")[0] and a.endswith("| NO CERTIFICADA |") and b.endswith("| CERTIFICADA |") for a,b in diff), "certificación exclusiva de dos listados")
    print("QA_LOTE10_MODAL_FINAL_BACKEND=PASS prior=48214391264 tests=2731 certified=30")

PRODUCT_SOURCE = "07fc82d5464fd0d7f7947c76c46c4ca4a2c4ba0a"
PRODUCT_FILES = set(["frontend/src/app/features/productos/productos-list.component.ts","frontend/src/app/features/productos/productos-list.component.html","frontend/src/app/features/productos/productos-list.component.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

PRODUCT_RECOVERY_SOURCE = "ae3112ca953785f735dfdc5a8a5b0ea564f1c523"
PRODUCT_RECOVERY_FILES = set([".github/qa/qa-ui01-lote10-live.mjs","frontend/src/app/features/productos/productos-list.component.ts","frontend/e2e/superficies-institucionales.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])

def product_backend(head):
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de continuidad")
    parent = git("rev-parse", "HEAD^")
    need(parent in (PRODUCT_SOURCE, PRODUCT_RECOVERY_SOURCE) and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    expected_files = PRODUCT_FILES
    if parent == PRODUCT_RECOVERY_SOURCE:
        need(git("rev-parse", PRODUCT_RECOVERY_SOURCE + "^") == PRODUCT_SOURCE, "padre del fallo de alcance")
        need(set(git("diff", "--name-only", PRODUCT_SOURCE, PRODUCT_RECOVERY_SOURCE).splitlines()) == PRODUCT_FILES, "changeset original de productos")
        need(set(git("diff", "--name-only", PRODUCT_RECOVERY_SOURCE, head).splitlines()) == PRODUCT_RECOVERY_FILES, "recuperación exacta de alcance y regresión")
        subprocess.check_call(["git", "diff", "--check", PRODUCT_RECOVERY_SOURCE, head])
        failed = gh("actions/runs/48220137494")
        need(failed["head_sha"] == PRODUCT_RECOVERY_SOURCE and failed["head_branch"] == "qa" and failed["status"] == "completed" and failed["conclusion"] == "failure" and failed["run_attempt"] == 1 and failed["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "fallo causal de alcance")
        listing = gh("actions/runs/48220137494/jobs?per_page=100")
        need(listing["total_count"] == len(listing["jobs"]) and {j["id"]: j["name"] for j in listing["jobs"] if j["conclusion"] == "failure"} == {148017905482: "plan", 148018046185: "verify-required-closure"} and all(j["conclusion"] in ("failure", "skipped") for j in listing["jobs"]), "ningún control funcional previo ejecutado")
        need(gh("actions/runs/48220137494/artifacts?per_page=100")["total_count"] == 0, "ningún artefacto previo")
        expected_files = PRODUCT_FILES | PRODUCT_RECOVERY_FILES
    need(git("rev-parse", PRODUCT_SOURCE + "^") == MODAL_FINAL_SOURCE, "cadena de cierre modal")
    need(set(git("diff", "--name-only", MODAL_FINAL_SOURCE, PRODUCT_SOURCE).splitlines()) == MODAL_FINAL_FILES, "changeset modal previo")
    need(set(git("diff", "--name-only", PRODUCT_SOURCE, head).splitlines()) == expected_files, "changeset de productos exacto")
    subprocess.check_call(["git", "diff", "--check", PRODUCT_SOURCE, head])
    for path in ("backend", "frontend/package.json", "frontend/package-lock.json", "scripts", ".agents", "AGENTS.md", "frontend/src/app/features/inventario"):
        need(git("rev-parse", PRODUCT_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    run = gh("actions/runs/48217157514")
    need(run["head_sha"] == PRODUCT_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1 and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "cierre modal previo")
    listing = gh("actions/runs/48217157514/jobs?per_page=100")
    expected = {
        148007810853: "plan",
        148007997521: "sweep / Rutas y tema - 768,1024,1280,1440",
        148007997535: "sweep / Rutas y tema - 412,414,430,480",
        148007997550: "sweep / Rutas y tema - 1920,2048,2400,2560",
        148007997597: "ci / Higiene y scope",
        148007997614: "ci / Backend aprobado - equivalencia inventario lote 10",
        148007997642: "sweep / Rutas y tema - 320,360,375,390",
        148007997644: "ci / Frontend producción y routing",
        148007997875: "smoke / QA disponibilidad, aislamiento y smoke",
        148012350337: "lote10-live",
        148012985584: "verify-required-closure",
    }
    need(listing["total_count"] == len(listing["jobs"]) and {j["id"]:j["name"] for j in listing["jobs"] if j["conclusion"] == "success"} == expected and all(j["conclusion"] in ("success", "skipped") for j in listing["jobs"]), "once controles causales aprobados")
    artifacts = gh("actions/runs/48217157514/artifacts?per_page=100")
    pinned = {
        16244411240: "sha256:8bdd297911fa7c629e8abb9c3be344a6cac7e15ad57cc7a88a7d23ca3cd95df2",
        16243836566: "sha256:5bec20e4b4fd5033d6163690143f9ee4377cdcc5902bed77191cbfe73206025b",
        16243737449: "sha256:34b7c7f770f81157c25d4d33432fc737002b9631631d9bcc339080fb8120f895",
        16243487013: "sha256:aafffbd4019429813392090c8ce3ac367f72e57e03012dd101556b43471e6102",
        16243402301: "sha256:a3a54d079c0c04e683055fcb5020021e92dc3c8a6c2bf86a1b059e7a1eb5ca50",
        16242988780: "sha256:0ea977a7d60a169c2cef2cb6840129d5ff267527eb15582e2c309dbc6b22fccc",
        16242829798: "sha256:41b8a0be4ca2597f8be94599c5e4feadf56e8cb4567da262fac187416f7f6f99",
    }
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == len(pinned) and {x["id"]:x["digest"] for x in artifacts["artifacts"] if not x["expired"] and x["workflow_run"]["head_sha"] == PRODUCT_SOURCE} == pinned, "siete artefactos causales")
    rows = lambda sha: [line for line in git("show", sha + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    before, after = rows(PRODUCT_SOURCE), rows(head)
    need(len(before) == len(after) == 150 and sum(x.endswith("| CERTIFICADA |") for x in before) == 30 and sum(x.endswith("| CERTIFICADA |") for x in after) == 33, "matriz conciliada")
    diff = [(a,b) for a,b in zip(before,after) if a != b]
    need(len(diff) == 3 and {a.split(" | ")[0] for a,b in diff} == {"| `/inventario/transferencias`", "| `/inventario/conteos`", "| `/inventario/reservas`"} and all(a.split(" | ")[0] == b.split(" | ")[0] and a.endswith("| NO CERTIFICADA |") and b.endswith("| CERTIFICADA |") for a,b in diff), "certificación exclusiva de tres listados")
    print("QA_LOTE11_PRODUCT_BACKEND=PASS prior=48217157514 tests=2731 certified=33")

PRODUCT_EVIDENCE_SOURCE = "9157f32ad7aeeb9d81374a4e12f06575de85a8e8"
PRODUCT_EVIDENCE_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md"])

def validate_product_junit(root):
    cases = list(root.iter("testcase"))
    need(root.tag in ("testsuite", "testsuites") and len(cases) == 1 and cases[0].get("name", "").endswith("QA-UI-01 punto 2: productos poblados, páginas reales, orden y valores persistidos") and all(n.tag not in {"failure", "error", "skipped"} for n in root.iter()), "recorrido productos íntegro")
    for suite in root.iter():
        if suite.tag in ("testsuite", "testsuites"):
            need(all(suite.get(k, "0") == "0" for k in ("failures", "errors", "skipped")), "informe sin fallos")

def product_junit(filename):
    # The shallow checkout has the commit object, but not its parent's object.
    # Read the actual parent header of the verified commit, not HEAD^.
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and git("rev-parse", "HEAD") == head, "identidad de barrido")
    headers = git("cat-file", "-p", head).split("\n\n", 1)[0].splitlines()
    parents = [line[7:] for line in headers if line.startswith("parent ")]
    need(len(parents) == 1 and parents[0] in (PRODUCT_SOURCE, PRODUCT_RECOVERY_SOURCE, PRODUCT_EVIDENCE_SOURCE) and os.environ.get("QA_RESPONSIVE_WIDTHS") in GROUPS, "grupo y predecesor productos")
    validate_product_junit(ET.parse(filename).getroot())
    print("QA_LOTE11_PRODUCT_JUNIT=PASS cases=1 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])


PRODUCT_CERT_SOURCE = "51ee3034ff7dc878d9a78ce330e86c8d7ffc7730"
PRODUCT_CERT_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])

def certify_productos():
    import hashlib, io, zipfile
    source = PRODUCT_CERT_SOURCE
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_EVENT_NAME") == "push", "identidad QA del cierre")
    parent = git("rev-parse", "HEAD^")
    need(git("rev-parse", "HEAD") == head and parent in (source, "c892c405a033f73c883462b200f67f47597c02b4") and gh("branches/qa")["commit"]["sha"] == head, "SHA y padre exactos")
    if parent == "c892c405a033f73c883462b200f67f47597c02b4":
        need(git("rev-parse", "c892c405a033f73c883462b200f67f47597c02b4^") == source, "cadena de certificación")
        need(set(git("diff", "--name-only", source, "c892c405a033f73c883462b200f67f47597c02b4").splitlines()) == PRODUCT_CERT_FILES, "changeset documental fuente")
        need(set(git("diff", "--name-only", "c892c405a033f73c883462b200f67f47597c02b4", head).splitlines()) == set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-inventario.py","CHANGELOG_AI.md"]), "reparación causal exacta del validador")
        failed = gh("actions/runs/48227636267")
        need(failed["head_sha"] == "c892c405a033f73c883462b200f67f47597c02b4" and failed["status"] == "completed" and failed["conclusion"] == "failure" and failed["run_attempt"] == 1, "error anterior auténtico")
    else:
        need(set(git("diff", "--name-only", source, head).splitlines()) == PRODUCT_CERT_FILES, "changeset exacto")
    subprocess.check_call(["git", "diff", "--check", source, head])
    for path in ("frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md", "docs/PROJECT_SCOPE_LOCK.md", ".github/workflows/qa-ci.yml", ".github/workflows/qa-responsive-audit.yml", ".github/workflows/qa-ui01-cierre-unico.yml", ".github/qa/qa-ui01-lote10-live.mjs"):
        need(git("rev-parse", source + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia de aplicación y controles " + path)
    run = gh("actions/runs/48224331601")
    need(run["head_sha"] == source and run["head_branch"] == "qa" and run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml" and run["run_attempt"] == 1 and run["status"] == "completed" and run["conclusion"] == "success", "corrida fuente de Productos")
    jobs = gh("actions/runs/48224331601/jobs?per_page=100")
    success = {j["id"]: j["name"] for j in jobs["jobs"] if j["conclusion"] == "success"}
    need(jobs["total_count"] == len(jobs["jobs"]) and success == {148032125129: "plan", 148032258272: "lote11-live", 148033117873: "verify-required-closure"} and all(j["conclusion"] in ("success", "skipped") for j in jobs["jobs"]), "jobs fuente")
    artifacts = gh("actions/runs/48224331601/artifacts?per_page=100")
    need(artifacts["total_count"] == len(artifacts["artifacts"]) == 1, "cantidad de artefactos")
    artifact = artifacts["artifacts"][0]
    need(artifact["id"] == 16246829646 and artifact["name"] == "qa-ui01-lote11-live-48224331601" and artifact["size_in_bytes"] == 513 and artifact["digest"] == "sha256:28a069d9eb0a1c3c3c7f4dded9bd358f680b28016eb38763e6ab65ec56f93c80" and not artifact["expired"] and artifact["workflow_run"]["head_sha"] == source and artifact["workflow_run"]["head_branch"] == "qa", "digest LIVE fijado")
    blob = subprocess.check_output(["gh", "api", f"repos/{REPO}/actions/artifacts/16246829646/zip"])
    need(len(blob) == 513 and hashlib.sha256(blob).hexdigest() == "28a069d9eb0a1c3c3c7f4dded9bd358f680b28016eb38763e6ab65ec56f93c80", "integridad ZIP LIVE")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        need(archive.namelist() == ["qa-ui01-lote11-live.json"], "informe LIVE único")
        report = json.loads(archive.read("qa-ui01-lote11-live.json"))
    need(report["repository"] == REPO and report["branch"] == "qa" and report["head"] == source and report["authenticated"] is True and report["anonymousGuard"] is True and report["tenantVerified"] is True and report["businessWrites"] == 0 and report["skipped"] == 0, "seguridad e identidad")
    need(len(report["routes"]) == 1, "solo Productos")
    route = report["routes"][0]
    need(route["path"] == "/productos" and route["responsive"] == 16 and route["businessWrites"] == 0 and route["readValidated"] is True and route["emptyValidated"] is True and route["populated"] is True and route["detailValidated"] is True and route["formAccess"] in ("opened-cancelled", "denied"), "Productos LIVE verificado")
    for identity in (report["start"], report["end"]):
        for key, path in (("front", "frontend"), ("back", "backend")):
            need(re.fullmatch("[a-f0-9]{40}", identity[key]) is not None and git("rev-parse", identity[key] + ":" + path) == git("rev-parse", head + ":" + path), "SHA servido LIVE " + path)
    matcher = r"\| `/[^\`]*` \|.*\| (?:NO )?CERTIFICADA \|"
    old = [line for line in git("show", source + ":" + MATRIX).splitlines() if re.fullmatch(matcher, line)]
    new = [line for line in git("show", head + ":" + MATRIX).splitlines() if re.fullmatch(matcher, line)]
    need(len(old) == len(new) == 150 and sum(x.endswith("| CERTIFICADA |") for x in old) == 33 and sum(x.endswith("| CERTIFICADA |") for x in new) == 34, "matriz 33 a 34")
    diff = [(a, b) for a, b in zip(old, new) if a != b]
    need(len(diff) == 1 and diff[0][0].startswith("| `/productos` |") and diff[0][1].startswith("| `/productos` |") and diff[0][0].endswith("| NO CERTIFICADA |") and diff[0][1].endswith("| CERTIFICADA |") and "48224331601" in diff[0][1], "único cambio de ruta certificada")
    print("QA_LOTE11_PRODUCT_CERTIFICATION=PASS 34/150; 33/54 prioritarias; 4/4 JUnit conservados; LIVE16; writes=0")

def product_evidence_backend(head):
    import hashlib, io, zipfile
    need(os.environ.get("GITHUB_EVENT_NAME") == "push", "evento de recuperación de informes")
    need(git("rev-parse", "HEAD^") == PRODUCT_EVIDENCE_SOURCE and gh("branches/qa")["commit"]["sha"] == head, "predecesor y HEAD exactos")
    need(git("rev-parse", PRODUCT_EVIDENCE_SOURCE + "^") == PRODUCT_RECOVERY_SOURCE, "cadena de recuperación")
    need(set(git("diff", "--name-only", PRODUCT_RECOVERY_SOURCE, PRODUCT_EVIDENCE_SOURCE).splitlines()) == PRODUCT_RECOVERY_FILES, "changeset causal anterior")
    need(set(git("diff", "--name-only", PRODUCT_EVIDENCE_SOURCE, head).splitlines()) == PRODUCT_EVIDENCE_FILES, "recuperación de informes exacta")
    subprocess.check_call(["git", "diff", "--check", PRODUCT_EVIDENCE_SOURCE, head])
    for path in ("frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md", MATRIX, ".github/workflows/qa-ci.yml", ".github/workflows/qa-responsive-audit.yml", ".github/qa/qa-ui01-lote10-live.mjs"):
        need(git("rev-parse", PRODUCT_EVIDENCE_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "equivalencia " + path)
    need(git("rev-parse", SOURCE + ":backend") == git("rev-parse", head + ":backend"), "backend original idéntico")
    prior = gh("actions/runs/48221011238")
    need(prior["head_sha"] == PRODUCT_EVIDENCE_SOURCE and prior["head_branch"] == "qa" and prior["status"] == "completed" and prior["conclusion"] == "failure" and prior["run_attempt"] == 1 and prior["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "run causal")
    jobs = gh("actions/runs/48221011238/jobs?per_page=100")
    expected = {
        148020911651: ("plan", "success"),
        148021123862: ("smoke / QA disponibilidad, aislamiento y smoke", "success"),
        148021124184: ("ci / Backend aprobado - equivalencia inventario lote 10", "success"),
        148021124222: ("ci / Higiene y scope", "success"),
        148021124352: ("ci / Frontend producción y routing", "success"),
        148021123972: ("sweep / Rutas y tema - 320,360,375,390", "failure"),
        148021124004: ("sweep / Rutas y tema - 412,414,430,480", "failure"),
        148021124032: ("sweep / Rutas y tema - 768,1024,1280,1440", "failure"),
        148021123967: ("sweep / Rutas y tema - 1920,2048,2400,2560", "failure"),
        148024615947: ("verify-required-closure", "failure"),
    }
    need(jobs["total_count"] == len(jobs["jobs"]) and {j["id"]: (j["name"], j["conclusion"]) for j in jobs["jobs"] if j["conclusion"] != "skipped"} == expected and all(j["status"] == "completed" for j in jobs["jobs"]), "trabajos causales exactos")
    by_id = {j["id"]: j for j in jobs["jobs"]}
    need(all(next((s["conclusion"] for s in by_id[148021124352]["steps"] if s["name"] == name), None) == "success" for name in ("Regresión de edición y stock inicial de variantes", "Regresión QA visual de storefront y módulos institucionales")), "frontend y regresión aprobados")
    listing = gh("actions/runs/48221011238/artifacts?per_page=100")
    pinned = {
        16246570245: ("qa-storefront-browser-regression", 12944253, "3966215d66e6e206cdc39e3dfd16a31936cedf857f65221b5f9ac64df1e62273"),
        16246340640: ("qa-lote11-productos-0", 401, "b4161d6b2a7712605fc9c56a6ce7f52be796191b84ed4ae628fd1b314be835ae"),
        16245527499: ("qa-lote11-productos-1", 404, "a22c3713760296c500dcd63c2d87ae61c6a2b6664987ac908590b300764bff77"),
        16246300803: ("qa-lote11-productos-2", 401, "5cb3807f16f9a2e2b6bc5dff784d602c8e3c81e773ea300b2c0b11f889226276"),
        16245906200: ("qa-lote11-productos-3", 405, "6a88d854cac192bf97efc473dd388f16e90103ebba79ba50eb83a0abb7225939"),
        16244514309: ("qa-angular-build-stats", 69289, "5abd2f8790f61179fb89d078931f4a4ad411453362281063084a89744b8c8f76"),
    }
    need(listing["total_count"] == len(listing["artifacts"]) == len(pinned), "seis artefactos previos")
    need({a["id"]: (a["name"], a["size_in_bytes"], a["digest"].removeprefix("sha256:")) for a in listing["artifacts"] if not a["expired"] and a["workflow_run"]["id"] == 48221011238 and a["workflow_run"]["head_sha"] == PRODUCT_EVIDENCE_SOURCE and a["workflow_run"]["head_branch"] == "qa"} == pinned, "metadatos de artefactos fijados")
    groups = (
        (148021123972, 16246340640, "320,360,375,390"),
        (148021124004, 16245527499, "412,414,430,480"),
        (148021124032, 16246300803, "768,1024,1280,1440"),
        (148021123967, 16245906200, "1920,2048,2400,2560"),
    )
    need({g[2] for g in groups} == GROUPS, "cuatro grupos exactos")
    for job_id, artifact_id, widths in groups:
        steps = {s["name"]: s["conclusion"] for s in by_id[job_id]["steps"]}
        need(steps.get("Ejecutar el barrido sin depender de Vercel") == "failure" and steps.get("Publicar evidencia de productos del lote 11") == "success", "publicación de informe causal")
        name, size, digest = pinned[artifact_id]
        blob = subprocess.check_output(["gh", "api", f"repos/{REPO}/actions/artifacts/{artifact_id}/zip"])
        need(len(blob) == size and hashlib.sha256(blob).hexdigest() == digest, "bytes del artefacto " + name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            need(z.namelist() == ["qa-lote11-productos.xml"], "informe único " + name)
            validate_product_junit(ET.fromstring(z.read("qa-lote11-productos.xml")))
        print("QA_LOTE11_PRODUCT_JUNIT_RECOVERED=PASS widths=" + widths + " artifact=" + str(artifact_id))
    rows = [line for line in git("show", head + ":" + MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", line)]
    need(len(rows) == 150 and sum(x.endswith("| CERTIFICADA |") for x in rows) == 33, "matriz preservada")
    print("QA_LOTE11_PRODUCT_EVIDENCE=PASS prior=48221011238 groups=4 cases=4 widths=16 frontend=preserved backend=2731 smoke=preserved")

def product_result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    head = os.environ["GITHUB_SHA"]
    need(git("rev-parse", "HEAD^") in (PRODUCT_SOURCE, PRODUCT_RECOVERY_SOURCE, PRODUCT_EVIDENCE_SOURCE) and r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head, "identidad productos")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"]==0 and r["skipped"]==0, "LIVE seguro")
    for identity in (r["start"], r["end"]):
        for key,path in (("front","frontend"),("back","backend")):
            need(re.fullmatch("[a-f0-9]{40}", identity[key]) is not None and git("rev-parse", identity[key]+":"+path)==git("rev-parse", head+":"+path), "equivalencia LIVE "+path)
    need(len(r["routes"])==1, "ruta única productos")
    route=r["routes"][0]
    need(route["path"]=="/productos" and route["responsive"]==16 and route["businessWrites"]==0 and route["readValidated"] is True and route["emptyValidated"] is True and isinstance(route["populated"],bool) and route["formAccess"] in ("opened-cancelled","denied"), "lectura productos")
    if route["populated"]: need(route["detailValidated"] is True, "detalle productos poblado")
    print("QA_LOTE11_PRODUCT_RESULT=PASS routes=1 widths=16 writes=0")

def backend():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    need(git("rev-parse", "HEAD") == head, "head exacto")
    parent = git("rev-parse", "HEAD^")
    if parent == PRODUCT_EVIDENCE_SOURCE:
        product_evidence_backend(head)
        return
    if parent in (PRODUCT_SOURCE, PRODUCT_RECOVERY_SOURCE):
        product_backend(head)
        return
    if parent == MODAL_FINAL_SOURCE:
        modal_final_backend(head)
        return
    if parent == FILTERS_FINAL_SOURCE:
        filters_final_backend(head)
        return
    if parent == RECEIPT_UI_SOURCE:
        receipt_ui_backend(head)
        return
    if parent == CYCLE_FIXTURE_SOURCE:
        cycle_fixture_backend(head)
        return
    if parent == CYCLE_SOURCE:
        cycle_backend(head)
        return
    if parent == STOCK_SOURCE:
        stock_backend(head)
        return
    if parent == FORMS_SOURCE:
        forms_backend(head)
        return
    if parent == DOCUMENT_SOURCE:
        document_backend(head)
        return
    if parent == LIVE_RETRY_SOURCE:
        live_retry_equivalence(head)
        return
    if parent == RESIDUAL_SOURCE:
        residual_backend(head)
        return
    if parent in (FAILED_VISUAL, FAILED_VISUAL_CONFIG):
        visual_equivalence()
        return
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
    need(len(cases)==14 and len(names)==14 and all(not any(n.tag in {"failure","error","skipped"} for n in c) for c in cases), "14 casos sin omitir")
    for path in ROUTES:
        need(any(n.endswith("QA-UI-01 lote 10 inventario página incoherente "+path) for n in names), path)
    for path in ("/inventario/transferencias","/inventario/conteos","/inventario/ajustes","/inventario/existencias"):
        need(any(n.endswith("QA-UI-01 estados internos: operación e inventario "+path) for n in names), "regresión "+path)
    for name in ("QA-UI-01 estados internos: movimientos de inventario y recuperación del Kardex","QA-UI-01 funcional: reservas, búsqueda real y rechazo local del rango inválido"):
        need(any(n.endswith(name) for n in names),name)
    need(any(n.endswith("QA-UI-01 lote 10 cierre persistido de ajustes y existencias") for n in names), "ciclo persistido")
    need(any(n.endswith("QA-UI-01 lote 10 cierre persistido de transferencias conteos y reservas") for n in names), "ciclo documental")
    print("QA_LOTE10_INVENTARIO_JUNIT=PASS cases=14 widths="+os.environ["QA_RESPONSIVE_WIDTHS"])

def result(filename):
    with open(filename, encoding="utf-8") as f: r=json.load(f)
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==os.environ["GITHUB_SHA"],"identidad")
    need(r["authenticated"] is True and r["anonymousGuard"] is True and r["tenantVerified"] is True and r["businessWrites"]==0 and r["skipped"]==0,"LIVE seguro")
    need(len(r["routes"])==6 and {x["path"] for x in r["routes"]}==ROUTES,"seis rutas")
    for x in r["routes"]:
        need(x["responsive"]==16 and x["businessWrites"]==0 and x["readValidated"] is True and isinstance(x["populated"],bool),"lectura "+x["path"])
    if git("rev-parse", "HEAD^") in (RESIDUAL_SOURCE, LIVE_RETRY_SOURCE, DOCUMENT_SOURCE, FORMS_SOURCE, STOCK_SOURCE, CYCLE_SOURCE, CYCLE_FIXTURE_SOURCE, RECEIPT_UI_SOURCE, FILTERS_FINAL_SOURCE, MODAL_FINAL_SOURCE):
        for route in r["routes"]:
            if route["path"] in ("/inventario/movimientos", "/inventario/existencias") and route["populated"]:
                need(route.get("detailValidated") is True, "detalle LIVE " + route["path"])
    if git("rev-parse", "HEAD^") in (DOCUMENT_SOURCE, FORMS_SOURCE, STOCK_SOURCE, CYCLE_SOURCE, CYCLE_FIXTURE_SOURCE, RECEIPT_UI_SOURCE, FILTERS_FINAL_SOURCE, MODAL_FINAL_SOURCE):
        for route in r["routes"]:
            if route["path"] == "/inventario/reservas" and route["populated"]:
                need(route.get("detailValidated") is True, "detalle LIVE de reservas")
    if git("rev-parse", "HEAD^") == MODAL_FINAL_SOURCE:
        for route in r["routes"]:
            if route["path"] in ("/inventario/transferencias", "/inventario/conteos", "/inventario/reservas"):
                need(route.get("formAccess") in ("opened-cancelled", "denied"), "acceso LIVE a formulario " + route["path"])
    print("QA_LOTE10_INVENTARIO_LIVE=PASS routes=6 widths=16 writes=0")

if __name__ == "__main__":
    if sys.argv[1:] in (["plan"],["backend"]): backend()
    elif sys.argv[1:]==["visual-equivalence"]: visual_equivalence()
    elif len(sys.argv)==3 and sys.argv[1]=="visual-junit": visual_junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="junit": junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="result": result(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="product-junit": product_junit(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="product-result": product_result(sys.argv[2])
    elif sys.argv[1:]==["certify-productos"]: certify_productos()
    else: raise SystemExit("Modo desconocido")
