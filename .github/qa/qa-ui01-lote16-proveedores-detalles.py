"""QA-only causal plan and safe evidence for three supplier document details."""
import json
import os
import re
import subprocess
import sys

REPO = "solqaryn/Solqaryn"
BASE = "7f7b3b47ade26fe2858e5eb495a33c94e216fbe8"
CERTIFIED = "8f4f9aa69493def6482b9ef574793ae3a801fab9"
FILES = [".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-equivalence/supplier-live.mjs",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote16-proveedores-detalles.py",".github/qa/qa-ui01-supplier-populated/qa-supplier-populated.qa.ts",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-supplier-populated.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","frontend/src/app/features/compras/detalle-proveedor-consulta.spec.ts","frontend/src/app/features/compras/detalle-proveedor-consulta.ts","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts"]
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
ROUTES = {"/facturas-proveedor/1", "/devoluciones-proveedor/1", "/notas-credito-proveedor/1"}

def need(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE16_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def scope():
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "strict QA scope")
    head = os.environ["GITHUB_SHA"]
    need(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head and
         git("rev-parse", "HEAD^") == BASE, "exact head and predecessor")
    return head

def plan():
    head = scope()
    need(set(git("diff", "--name-only", BASE, head).splitlines()) == set(FILES), "exact changeset")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    need(git("rev-parse", BASE+"^") == CERTIFIED, "previous certification commit")
    for layer in ("backend", "scripts", ".agents", "AGENTS.md", "render.yaml", MATRIX):
        need(git("rev-parse", BASE+":"+layer) == git("rev-parse", head+":"+layer), "preserved "+layer)
    for layer in ("frontend", "backend", "scripts", ".agents", "render.yaml"):
        need(git("rev-parse", CERTIFIED+":"+layer) == git("rev-parse", BASE+":"+layer), "previous certificate equivalence "+layer)
    run = json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/actions/runs/48655411503"], text=True, timeout=90))
    need(run["head_sha"] == CERTIFIED and run["head_branch"] == "qa" and run["status"] == "completed" and
         run["conclusion"] == "success" and run["run_attempt"] == 1, "approved lote 15")
    rows = [r for r in git("show", head+":"+MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", r)]
    need(len(rows)==150 and sum(r.endswith("| CERTIFICADA |") for r in rows)==49, "49 previous certifications")
    for path in ROUTES:
        need(any(r.startswith("| "+chr(96)+path+chr(96)+" |") and r.endswith("| NO CERTIFICADA |") for r in rows), "pending target "+path)
    print("QA_LOTE16_CAUSAL=PASS previous_certified=49 backend_unchanged=1 routes=3")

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
    need(len(report["routes"])==3 and set(routes)==ROUTES, "three exact routes")
    for path,r in routes.items():
        need(r["responsive"]==16 and r["businessWrites"]==0 and
             r["invalidId"]==r["missingAndRetry"]=="PASS" and
             r["populated"] in ("PASS","NOT_RUN_NO_RECORDS"), "route controls "+path)
    print("QA_LOTE16_LIVE_RESULT=PASS routes=3 widths=16 writes=0")

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Unsupported mode")
