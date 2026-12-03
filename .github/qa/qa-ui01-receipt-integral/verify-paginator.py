"""Causal QA-only repair of the receipt paginator hit target; preserve the earlier browser cases."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "4cccde1811cabbe543d4836594054560ef3d056d"
RUN = 47148103759
ARTIFACT = 15748477904
DIGEST = "17413d85f88e3a4791f7d8e44ea18184070e2ce282c701c6348d8fc93f019075"
FILES = set(["frontend/src/styles.scss",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-paginator.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
CSS = "frontend/src/styles.scss"
OLD = ":is(app-compras-list, app-ventas-list, app-centros-costo) mat-paginator"
NEW = ":is(app-compras-list, app-ventas-list, app-centros-costo, app-recepciones-compra-shell) mat-paginator"
CASE = "receipt-list poblado paginacion filtros y recuperacion"
APPROVED = {144401658242,144401867193,144401867240,144401867365,144401867466}
FAILED = {144401867443,144404742667,144407139645}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_PAGINATOR_BLOCKED: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True, timeout=60)

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True, timeout=60))

def main():
    head = os.environ.get("GITHUB_SHA", "")
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Cierre coordinado integral", "identity")
    require(re.fullmatch(r"[0-9a-f]{40}", head) and git("rev-parse", "HEAD").strip() == head
        and git("rev-parse", "HEAD^").strip() == BASE and api("branches/qa")["commit"]["sha"] == head, "exact parent and QA HEAD")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "exact changeset")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    prior_css = git("show", BASE + ":" + CSS)
    current_css = git("show", head + ":" + CSS)
    require(prior_css.count(OLD) == 2 and current_css == prior_css.replace(OLD, NEW), "only extend established native hit-area rules to receipt list")
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed" and run["conclusion"] == "failure"
        and run["run_attempt"] == 1 and run["event"] == "push", "exact failed run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs) and {i for i,x in jobs.items() if x["conclusion"] == "success"} == APPROVED
        and {i for i,x in jobs.items() if x["conclusion"] == "failure"} == FAILED
        and all(x["conclusion"] in ("success","failure","skipped") for x in jobs.values()), "exact approved and failed gates")
    plan = {s["name"]: s["conclusion"] for s in jobs[144401658242]["steps"]}
    require(plan.get("Scope Lock QA y plan de pruebas") == "success", "prior causal proof of eight profiles")
    steps = {s["name"]: s["conclusion"] for s in jobs[144401867443]["steps"]}
    require(steps.get("Scope y credenciales desechables") == "success"
        and steps.get("Ejecutar listado poblado sin repetir ocho perfiles") == "failure"
        and steps.get("Publicar evidencia individual de cierre") == "success", "exact browser failure")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:" + DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "failed JUnit identity")
    blob = subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"], timeout=90)
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names = z.namelist()
        require(len(names) == 1 and names[0].endswith("qa-receipt-integral-results.xml"), "exact failed XML")
        cases = list(ET.fromstring(z.read(names[0])).iter("testcase"))
    require(len(cases) == 1 and cases[0].get("name") == CASE and cases[0].find("failure") is not None
        and cases[0].find("skipped") is None, "exact prior failed list case")
    failure = ET.tostring(cases[0], encoding="unicode")
    require("mat-mdc-paginator-touch-target" in failure and "intercepts pointer events" in failure, "causal pointer interception")
    print("QA_RECEIPT_PAGINATOR_CAUSAL=PASS preserved_profiles=8 selected_cases=1", flush=True)

if __name__ == "__main__":
    main()
