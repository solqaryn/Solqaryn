"""Lote 02: cambios de seguridad y regresión dirigida, sólo QA manual."""
import json
import os
import subprocess
import sys
import xml.etree.ElementTree as ET

REPO = "solqaryn/Solqaryn"
BASE = "0a1852c8d90c44d845d3c526285019570be32c46"
RUN = 47879030808
FILES = {"backend/src/Application/Services/TipoClienteService.cs","backend/src/Application/Interfaces/ITipoClienteRepository.cs","backend/src/Infrastructure/Repositories/TipoClienteRepository.cs","backend/tests/Solqaryn.Tests/TipoClienteServiceTests.cs","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.ts","frontend/src/app/features/tipo-clientes/tipo-cliente-form.component.html","frontend/src/app/features/clientes/clientes-list.component.ts","frontend/src/app/features/proveedores/proveedores-list.component.ts","frontend/e2e/qa-closure-reader.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md",".github/qa/qa-ui01-lote02-granular.py"}
GROUPS = {
    "320,360,375,390", "412,414,430,480", "768,1024,1280,1440", "1920,2048,2400,2560"
}
ARTIFACTS = {
    16085069991: "sha256:51777b98d90ac36ae8b78e2ef924996a9b423631dfb229b8abc5bb2b9ebadf31",
    16086119078: "sha256:6362be0ec8ff6b94064b6576e47022bc150ee61d074ced2669ced241c45848ab",
    16086407938: "sha256:fa4b846e74479ca869593c4b7d075fe5ba792fe8bc6c08f7e305ada3dc48cfac",
    16084759738: "sha256:ec68e9c2cfa8f34190c5a670d6190a19195efbb578a3a2b7dd57d5ad6fc43933"
}
PREFIX = "QA-UI-01 lote 02: mutaciones confirmadas y rechazadas "
RBAC = "QA-UI-01 lote 02 RBAC granular: "

def require(condition, label):
    if not condition:
        raise SystemExit("QA_LOTE02_GRANULAR_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"], text=True))

def plan():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
            os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
            os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "identidad")
    head = os.environ["GITHUB_SHA"]
    require(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == BASE, "SHA y padre")
    require(api("branches/qa")["commit"]["sha"] == head, "rama vigente")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "alcance exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed" and
            run["conclusion"] == "success" and run["run_attempt"] == 1, "recuperación anterior acreditada")
    raw = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {j["id"]: j for j in raw["jobs"]}
    require(raw["total_count"] == len(jobs), "inventario completo")
    approved = {146838432087,146838673989,146838674065,146838674123,146838674032,146844429795}
    require({j["id"] for j in jobs.values() if j["conclusion"] == "success"} == approved and
            all(j["conclusion"] in ("success","skipped") for j in jobs.values()), "seis jobs verdes")
    artifacts = api(f"actions/runs/{RUN}/artifacts?per_page=100")
    require({a["id"]: a["digest"] for a in artifacts["artifacts"] if not a["expired"]} == ARTIFACTS,
            "cuatro informes previos exactos")
    print("QA_LOTE02_GRANULAR_PLAN=PASS previous_run=47879030808 previous_cases=476")

def junit(path):
    group = os.environ["QA_RESPONSIVE_WIDTHS"]
    require(group in GROUPS, "resoluciones autorizadas")
    expected = {PREFIX + p for p in ("/proveedores","/clientes","/tipo-clientes")} | {
        "QA-UI-01 formularios: alta y validación local /tipo-clientes/nuevo",
        "QA-UI-01 formularios: detalle de edición y recuperación /tipo-clientes/1/editar",
        "QA-UI-01 cierre formularios: altas y ediciones con MySQL /tipo-clientes"
    }
    if group == "768,1024,1280,1440":
        expected |= {RBAC + a for a in ("VER","CREAR","EDITAR","ACTIVAR","DESACTIVAR","ELIMINARLOGICO","DENEGADO","DEPENDENCIAS")}
    cases = list(ET.parse(path).iter("testcase"))
    require(len(cases) == len(expected) and {c.attrib["name"] for c in cases} == expected,
            "casos exactos " + group)
    require(all(c.find(k) is None for c in cases for k in ("failure","error","skipped")), "sin omisiones ni fallos")
    print(f"QA_LOTE02_GRANULAR=PASS group={group} cases={len(cases)}")

if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Modo no autorizado")
