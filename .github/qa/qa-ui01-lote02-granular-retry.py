"""Recuperacion de los dos casos RBAC fallidos; sin cambios de aplicacion."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

REPO = "solqaryn/Solqaryn"
BASE = "219e31b98f31d000548bafa1fd9b5d5ba057844f"
RUN = 47883060669
SCHEMA_RUN = 47883060332
FILES = {"frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-schema-recovery.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md",".github/qa/qa-ui01-lote02-granular-retry.py"}
PREFIX = "QA-UI-01 lote 02 RBAC granular: "
FAILED = {PREFIX + "ACTIVAR", PREFIX + "DESACTIVAR"}
COMMON = {
    "QA-UI-01 formularios: alta y validación local /tipo-clientes/nuevo",
    "QA-UI-01 formularios: detalle de edición y recuperación /tipo-clientes/1/editar",
    "QA-UI-01 cierre formularios: altas y ediciones con MySQL /tipo-clientes",
    *("QA-UI-01 lote 02: mutaciones confirmadas y rechazadas " + p
      for p in ("/proveedores", "/clientes", "/tipo-clientes"))
}
ALL = COMMON | {PREFIX + x for x in (
    "VER", "CREAR", "EDITAR", "ACTIVAR", "DESACTIVAR", "ELIMINARLOGICO", "DENEGADO", "DEPENDENCIAS")}
ARTIFACTS = {
    "qa-lote02-granular-0": (16088379703, "1226c6ead1b800d73e809113249fa67b15d89bfa96a776cf2c1449f7628d78ac"),
    "qa-lote02-granular-1": (16088971300, "234616987e8927e5b19c554a3536ba18bb5c7c10c6ed7dd6eb32ebd1aeeb63b9"),
    "qa-lote02-granular-2": (16089436106, "d9cccf621bb679d43a8fba79d58a3603b69c2127b668c737eea920bde7373c30"),
    "qa-lote02-granular-3": (16087548896, "5e7dd76687c50d2c07dee08344a84d7666fdf787da0202786d8004959acbb4b3")
}

def require(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE02_GRANULAR_RETRY_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"], text=True))

def run_failed(run_id):
    run = api(f"actions/runs/{run_id}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and
            run["status"] == "completed" and run["conclusion"] == "failure" and
            run["run_attempt"] == 1 and run["event"] == "push", "ejecucion causal " + str(run_id))
    jobs = api(f"actions/runs/{run_id}/jobs?per_page=100")
    require(jobs["total_count"] == len(jobs["jobs"]), "inventario completo")
    return {j["id"]: j for j in jobs["jobs"]}

def cases_of(root, expected, failed):
    cases = list(root.iter("testcase"))
    require(len(cases) == len(expected) and {c.attrib["name"] for c in cases} == expected,
            "inventario exacto JUnit")
    require(not any(c.find("error") is not None or c.find("skipped") is not None for c in cases),
            "sin errores ni omisiones")
    require({c.attrib["name"] for c in cases if c.find("failure") is not None} == failed,
            "fallos exactos JUnit")
    return len(cases) - len(failed)

def plan():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
            os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
            os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "identidad")
    head = os.environ["GITHUB_SHA"]
    require(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == BASE, "SHA y padre")
    require(api("branches/qa")["commit"]["sha"] == head, "rama vigente")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "alcance exacto")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    subprocess.check_call(["git", "diff", "--exit-code", BASE, head, "--", "frontend/src", "backend",
                           "frontend/e2e/qa-closure-reader.ts", "frontend/playwright.qa-responsive.config.ts",
                           "frontend/package.json", "frontend/package-lock.json", "scripts", "render.yaml",
                           ".agents", "AGENTS.md", ".github/workflows/qa-ci.yml"])
    jobs = run_failed(RUN)
    approved = {146852684039,146852858308,146852858334,146852858445,146852858641,
                146852858692,146852858745,146852858938}
    require({j["id"] for j in jobs.values() if j["conclusion"] == "success"} == approved and
            {j["id"] for j in jobs.values() if j["conclusion"] == "failure"} == {146852858710,146859903764} and
            all(j["conclusion"] in ("success","failure","skipped") for j in jobs.values()), "jobs previos exactos")
    require(jobs[146852858710]["name"] == "sweep / Rutas y tema - 768,1024,1280,1440", "grupo fallido")
    schema = run_failed(SCHEMA_RUN)
    require(set(schema) == {146852686838} and schema[146852686838]["conclusion"] == "failure" and
            {s["name"] for s in schema[146852686838]["steps"] if s["conclusion"] == "failure"} ==
            {"Instalar solo cliente MySQL"}, "fallo independiente del cliente MySQL")
    items = api(f"actions/runs/{RUN}/artifacts?per_page=100")["artifacts"]
    by_name = {a["name"]: a for a in items}
    total = 0
    with tempfile.TemporaryDirectory() as work:
        for name, (aid, digest) in ARTIFACTS.items():
            a = by_name[name]
            require(a["id"] == aid and a["digest"] == "sha256:" + digest and not a["expired"], name)
            target = Path(work) / (name + ".zip")
            with target.open("wb") as stream:
                subprocess.check_call(["gh", "api", "--allow-escape-sequences",
                                       f"repos/{REPO}/actions/artifacts/{aid}/zip"], stdout=stream)
            require(hashlib.sha256(target.read_bytes()).hexdigest() == digest, "SHA256 " + name)
            with zipfile.ZipFile(target) as archive:
                require(archive.namelist() == ["qa-lote02-granular.xml"], "contenido " + name)
                root = ET.fromstring(archive.read("qa-lote02-granular.xml"))
            total += cases_of(root, ALL if name.endswith("-2") else COMMON,
                              FAILED if name.endswith("-2") else set())
    require(total == 30, "30 casos previos aprobados")
    print("QA_LOTE02_GRANULAR_RETRY_PLAN=PASS preserved=30 pending=2")

def junit(path):
    require(os.environ["QA_RESPONSIVE_WIDTHS"] == "768,1024,1280,1440", "grupo autorizado")
    require(cases_of(ET.parse(path).getroot(), FAILED, set()) == 2, "dos casos recuperados")
    print("QA_LOTE02_GRANULAR_RETRY=PASS cases=2")

if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "junit":
        junit(sys.argv[2])
    else:
        raise SystemExit("Modo no autorizado")
