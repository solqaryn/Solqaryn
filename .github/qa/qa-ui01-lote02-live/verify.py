"""Cierre LIVE de cinco listados: procedencia exacta y evidencia mínima."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

REPO = "solqaryn/Solqaryn"
BASE = "dc1d290ec83c5ab7dcc30ebc6c7be9702faa38f4"
FAILED = "ae02c5a0825305fcfe99b6a9968a95af0b9a4ff5"
DETAIL_FAILED = "4969ec605cb15dd7070dbef91cf89ddb938992d7"
RECOVERY = {".github/qa/qa-ui01-lote02-live/browser.mjs",".github/qa/qa-ui01-lote02-live/verify.py","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
CERTIFIED = "b7ebb6cb5620c155e83559aa9dd2cb9e030e8426"
FILES = {".github/workflows/qa-ui01-lote02-live.yml",".github/qa/qa-ui01-lote02-live/browser.mjs",".github/qa/qa-ui01-lote02-live/verify.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
DOCS = {"CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md"}
ROUTES = ["/categorias", "/sucursales", "/proveedores", "/clientes", "/tipo-clientes"]
APPROVED = {47892322017: {146885588418,146885888632,146890175910},
            47892321893: {146885584585}}

def need(value, label):
    if not value:
        raise SystemExit("QA_LOTE02_LIVE_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def gh(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"], text=True))

def scope():
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "runner identity")
    head = os.environ["GITHUB_SHA"]
    need(re.fullmatch("[a-f0-9]{40}", head) and git("rev-parse","HEAD")==head and
         git("rev-parse","HEAD^")==DETAIL_FAILED and git("rev-parse",DETAIL_FAILED+"^")==FAILED and
         git("rev-parse",FAILED+"^")==BASE and git("rev-parse",BASE+"^")==CERTIFIED, "source chain")
    return head

def plan():
    head = scope()
    need(gh("branches/qa")["commit"]["sha"]==head, "current QA head")
    need(set(git("diff","--name-only",BASE,FAILED).splitlines())==FILES, "original LIVE changeset")
    need(set(git("diff","--name-only",FAILED,DETAIL_FAILED).splitlines())==RECOVERY, "exact authentication recovery changeset")
    need(set(git("diff","--name-only",DETAIL_FAILED,head).splitlines())==RECOVERY, "exact detail recovery changeset")
    need(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY, "exact cumulative LIVE recovery changeset")
    need(set(git("diff","--name-only",BASE,head).splitlines())==FILES, "exact cumulative LIVE changeset")
    failed=gh("actions/runs/47909210753")
    need(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["status"]=="completed" and
         failed["conclusion"]=="failure" and failed["run_attempt"]==1 and failed["event"]=="push","causal LIVE failure")
    failed_jobs=gh("actions/runs/47909210753/jobs?per_page=100")
    need(failed_jobs["total_count"]==3 and {j["id"]:j["conclusion"] for j in failed_jobs["jobs"]}==
         {146941799880:"success",146942036270:"failure",146942912367:"failure"},"causal LIVE failure jobs")
    detail_failed=gh("actions/runs/47912835575")
    need(detail_failed["head_sha"]==DETAIL_FAILED and detail_failed["head_branch"]=="qa" and
         detail_failed["status"]=="completed" and detail_failed["conclusion"]=="failure" and
         detail_failed["run_attempt"]==1 and detail_failed["event"]=="push","causal detail failure")
    detail_jobs=gh("actions/runs/47912835575/jobs?per_page=100")
    need(detail_jobs["total_count"]==3 and {j["id"]:j["conclusion"] for j in detail_jobs["jobs"]}==
         {146954652216:"success",146954908807:"failure",146956558364:"failure"},"causal detail failure jobs")
    need(set(git("diff","--name-only",CERTIFIED,BASE).splitlines())==DOCS, "documentary intermediate")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",CERTIFIED,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    for rid,approved in APPROVED.items():
        run=gh(f"actions/runs/{rid}")
        need(run["head_sha"]==CERTIFIED and run["head_branch"]=="qa" and run["status"]=="completed" and
             run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","causal run "+str(rid))
        response=gh(f"actions/runs/{rid}/jobs?per_page=100")
        jobs=response["jobs"]
        need(response["total_count"]==len(jobs) and {j["id"] for j in jobs if j["conclusion"]=="success"}==approved and
             all(j["conclusion"] in ("success","skipped") for j in jobs),"causal jobs "+str(rid))
    artifacts=gh("actions/runs/47892322017/artifacts?per_page=100")["artifacts"]
    need(any(a["id"]==16092179849 and not a["expired"] and a["digest"]=="sha256:30569198e8c5de38f3e7134050ba667f686016f81b1a58e161e8ca766c864f6a" for a in artifacts),"causal JUnit")
    print("QA_LOTE02_LIVE_PLAN=PASS local_cases=32 schema=PASS source_equivalence=PASS")

def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","routes","businessWrites","skipped"},"report schema")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head,"report identity")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"security and completeness")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"served identity fields")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"served source equivalence "+tree)
    need([c["path"] for c in r["routes"]]==ROUTES,"exact five routes")
    for c in r["routes"]:
        need(set(c)=={"path","read","rbac","filters","detail","rows","responsive","recovered","businessWrites"},"route report fields")
        need(all(c[k] is True for k in ("read","rbac","filters","recovered")) and c["responsive"]==16 and c["businessWrites"]==0,"route controls "+c["path"])
        need(type(c["rows"]) is int and c["rows"]>=0 and c["detail"]==("verified" if c["rows"] else "empty-live-list"),"live row/detail reconciliation "+c["path"])
    print("QA_LOTE02_LIVE_RESULT=PASS routes=5 widths=16 writes=0")

if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Invalid mode")
