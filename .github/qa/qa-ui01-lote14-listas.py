"""QA-only causal plan and safe LIVE evidence for the receipt/evaluation lists."""
import json
import os
import re
import subprocess
import sys

REPO = "solqaryn/Solqaryn"
BASE = "4313c37a034a8432a7423b280b8f7811d1f7f8b2"
CERTIFIED = "4e80eff5bd34a1a6594d9ca94d08a710a3a6c0f8"
FILES = ["frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.ts","frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.spec.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ci.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-equivalence/receipt-live.mjs",".github/qa/qa-ui01-equivalence/evaluation-live.mjs",".github/qa/qa-ui01-lote10-live.mjs","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md",".github/qa/qa-ui01-lote14-listas.py"]
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"

def need(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE14_NO_GO: " + label)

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
        need(git("rev-parse", CERTIFIED+":"+layer) == git("rev-parse", BASE+":"+layer), "documentary certification equivalence "+layer)
    run = json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/actions/runs/48632245401"], text=True, timeout=90))
    need(run["head_sha"] == CERTIFIED and run["head_branch"] == "qa" and run["status"] == "completed" and
         run["conclusion"] == "success" and run["run_attempt"] == 1, "approved lote 13")
    rows = [r for r in git("show", head+":"+MATRIX).splitlines() if re.fullmatch(r"\| \x60/[^\x60]*\x60 \|.*\| (?:NO )?CERTIFICADA \|", r)]
    need(len(rows)==150 and sum(r.endswith("| CERTIFICADA |") for r in rows)==44, "44 previous certifications")
    for path in ("/recepciones-compra", "/evaluaciones-proveedor"):
        need(any(r.startswith("| "+chr(96)+path+chr(96)+" |") and r.endswith("| NO CERTIFICADA |") for r in rows), "pending target "+path)
    print("QA_LOTE14_CAUSAL=PASS previous_certified=44 backend_unchanged=1 routes=2")

def result(filename):
    head = scope()
    with open(filename, encoding="utf-8") as f:
        report = json.load(f)
    need(report["repository"]==REPO and report["branch"]=="qa" and report["head"]==head and
         all(report[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and
         report["businessWrites"]==0 and report["skipped"]==0, "authenticated scope")
    for identity in (report["start"],report["end"]):
        for key,layer in (("front","frontend"),("back","backend")):
            sha=identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+layer)==git("rev-parse",head+":"+layer), "deployed "+layer)
    routes = {r["path"]:r for r in report["routes"]}
    need(len(report["routes"])==2 and set(routes)=={"/recepciones-compra","/evaluaciones-proveedor"}, "two exact routes")
    for path,r in routes.items():
        need(r["responsive"]==16 and r["businessWrites"]==0 and
             all(r[k]=="PASS" for k in ("listRecovery","invalidFilters","clearFilters")) and
             r["population"] in ("EMPTY","POPULATED"), "route controls "+path)
    receipt=routes["/recepciones-compra"]
    need(receipt["pageSize"]==("PASS" if receipt["population"]=="POPULATED" else "NOT_RUN_NO_RECORDS") and
         receipt["paging"] in (("PASS","NOT_APPLICABLE_SINGLE_PAGE") if receipt["population"]=="POPULATED" else ("NOT_RUN_NO_RECORDS",)), "receipt population")
    evaluation=routes["/evaluaciones-proveedor"]
    need(evaluation["inconsistentPage"]=="PASS" and evaluation["generationGuard"] in ("PASS","NOT_RUN_NO_CREATE_PERMISSION") and
         evaluation["detail"]==("PASS" if evaluation["population"]=="POPULATED" else "NOT_RUN_NO_RECORDS") and
         evaluation["combined"]==("PASS" if evaluation["population"]=="POPULATED" else "NOT_RUN_NO_RECORDS") and
         evaluation["paging"] in (("PASS","NOT_RUN_SINGLE_PAGE") if evaluation["population"]=="POPULATED" else ("NOT_RUN_NO_RECORDS",)), "evaluation population")
    print("QA_LOTE14_LIVE_RESULT=PASS routes=2 widths=16 writes=0")

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Unsupported mode")
