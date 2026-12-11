"""Strict QA evidence for the two operation detail routes."""
import json
import os
import re
import subprocess
import sys

REPO = "solqaryn/Solqaryn"
BASE = "fbed7a509579fd94151fd37695435c2d80011ea6"
FAILED = "4328be673a9ca1ae2a71850675f5b0d0ab1e6e0a"
FAILED_READER = "fa53fa7766f1b8ae5b34dd73e764e129c38b73f2"
READER_RECOVERY_FILES = [".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md"]
RECOVERY_FILES = [".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/compra-detail.component.ts","frontend/src/app/features/ventas/venta-detail.component.ts"]
FILES = [".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote21-detalles.py",".github/qa/qa-ui01-operaciones-detalles/playwright.qa-operaciones-detalles.config.ts",".github/qa/qa-ui01-operaciones-detalles/qa-operaciones-detalles.qa.ts",".github/workflows/qa-ci.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-operaciones-detalles.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/compra-detail.component.html","frontend/src/app/features/compras/compra-detail.component.scss","frontend/src/app/features/compras/compra-detail.component.ts","frontend/src/app/features/ventas/detalles-operaciones.spec.ts","frontend/src/app/features/ventas/venta-detail.component.html","frontend/src/app/features/ventas/venta-detail.component.scss","frontend/src/app/features/ventas/venta-detail.component.ts","frontend/src/app/shared/detalle-documental/detalle-operacion.ts"]
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
ROUTES = {"/compras/1", "/ventas/1"}

def need(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE21_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def scope():
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "strict QA scope")
    head = os.environ["GITHUB_SHA"]
    need(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head, "exact head")
    parent = git("rev-parse", "HEAD^")
    need(parent in (BASE, FAILED, FAILED_READER), "exact predecessor")
    if parent == FAILED_READER:
        need(git("rev-parse", FAILED_READER+"^") == FAILED and git("rev-parse", FAILED+"^") == BASE, "failed run ancestry")
        need(set(git("diff", "--name-only", FAILED_READER, head).splitlines()) == set(READER_RECOVERY_FILES), "exact reader recovery changeset")
        subprocess.check_call(["git", "diff", "--check", FAILED_READER, head])
    if parent == FAILED:
        need(git("rev-parse", FAILED+"^") == BASE, "failed run parent")
        need(set(git("diff", "--name-only", FAILED, head).splitlines()) == set(RECOVERY_FILES), "exact recovery changeset")
        subprocess.check_call(["git", "diff", "--check", FAILED, head])
    return head

def plan():
    head = scope()
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == set(FILES), "exact changeset")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    for layer in ("backend", "scripts", ".agents", "AGENTS.md", "render.yaml", MATRIX):
        need(git("rev-parse", BASE+":"+layer) == git("rev-parse", head+":"+layer), "preserved "+layer)
    rows = [r for r in git("show", head+":"+MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", r)]
    need(len(rows)==150 and sum(r.endswith("| CERTIFICADA |") for r in rows)==59, "59 previous certifications")
    for path in ROUTES:
        need(any(r.startswith("| "+chr(96)+path+chr(96)+" |") and r.endswith("| NO CERTIFICADA |") for r in rows), "pending target "+path)
    if git("rev-parse", "HEAD^") == FAILED:
        run = json.loads(subprocess.check_output(["gh", "api", "repos/"+REPO+"/actions/runs/48677927131"], text=True))
        need(run["head_sha"]==FAILED and run["head_branch"]=="qa" and run["status"]=="completed" and
             run["conclusion"]=="failure" and run["run_attempt"]==1, "confirmed previous failure")
        print("QA_LOTE21_RECOVERY=PASS prior=48677927131")
    if git("rev-parse", "HEAD^") == FAILED_READER:
        run = json.loads(subprocess.check_output(["gh", "api", "repos/"+REPO+"/actions/runs/48679532061"], text=True))
        need(run["head_sha"]==FAILED_READER and run["head_branch"]=="qa" and run["status"]=="completed" and
             run["conclusion"]=="failure" and run["run_attempt"]==1, "confirmed reader fixture failure")
        jobs = json.loads(subprocess.check_output(["gh", "api", "repos/"+REPO+"/actions/runs/48679532061/jobs?per_page=100"], text=True))
        failed_jobs = {j["id"]:j["conclusion"] for j in jobs["jobs"]}
        need(failed_jobs.get(149626540421)=="failure" and failed_jobs.get(149626408063)=="success", "prior local failure and scope pass")
        print("QA_LOTE21_READER_RECOVERY=PASS prior=48679532061")
    print("QA_LOTE21_CAUSAL=PASS previous_certified=59 backend_unchanged=1 routes=2")

def result(filename):
    head = scope()
    with open(filename, encoding="utf-8") as f:
        report = json.load(f)
    need(report["repository"]==REPO and report["branch"]=="qa" and report["head"]==head and
         all(report[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and
         report["businessWrites"]==0 and report["skipped"]==0, "authenticated scope")
    need(report["start"]==report["end"], "stable deployed identity")
    for identity in (report["start"],report["end"]):
        for key,layer in (("front","frontend"),("back","backend")):
            sha=identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+layer)==git("rev-parse",head+":"+layer), "deployed "+layer)
    routes = {r["path"]:r for r in report["routes"]}
    need(len(report["routes"])==2 and set(routes)==ROUTES, "two exact routes")
    for path,r in routes.items():
        need(r["responsive"]==16 and r["businessWrites"]==0 and r["invalidId"]=="PASS" and r["missingAndRetry"]=="PASS" and
             r["population"] in ("EMPTY","POPULATED") and
             r["identity"]==("PASS" if r["population"]=="POPULATED" else "NOT_RUN_NO_RECORDS"), "route controls "+path)
        expected = ("POPULATED","EMPTY") if path=="/compras/1" else ("NOT_APPLICABLE",)
        need(r["documents"] in (expected if r["population"]=="POPULATED" else ("NOT_RUN_NO_RECORDS",)), "documents scope "+path)
    print("QA_LOTE21_LIVE_RESULT=PASS routes=2 widths=16 writes=0")

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Unsupported mode")
