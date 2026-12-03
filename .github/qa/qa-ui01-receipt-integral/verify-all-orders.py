"""QA-only causal proof for approved-order pagination in receipt creation."""
import hashlib
import io
import json
import os
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "bebc7d77dbc007906b5c17fa798140a52fea63a7"
RUN = 47157419821
ARTIFACT = 15751318642
DIGEST = "59c6d06e6ae269db1788558b0737d760b28c4d8bdaa057acc9b8232893d25e37"
FILES = set(["frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-all-orders.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
SUITE = ".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts"
MARKERS = {
    "receipt-integral Crear": "QA_RECEIPT_INTEGRAL_CREAR=PASS",
    "receipt-form recuperacion de catalogos y saldo": "QA_RECEIPT_FORM_DEPENDENCIES=PASS catalogs=PASS recovery=PASS late_balance=PASS complete_order=PASS widths=16 writes=0"
}
JOBS = {144435170735,144435596391,144435596454,144435596645,144435596744,144435596760,144438627467,144441830055}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_ORDERS_BLOCKED: " + label)

def validate_cases(cases):
    require(len(cases) == 2 and {c.get("name") for c in cases} == set(MARKERS), "exact two approved cases")
    for c in cases:
        require(all(c.find(k) is None for k in ("failure","error","skipped")), "all previous cases passed")
        require(MARKERS[c.get("name")] in (c.findtext("system-out") or "").splitlines(), "exact execution marker")

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior evidence digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist() == ["qa-receipt-integral-results.xml"], "exact evidence member")
        validate_cases(list(ET.fromstring(z.read(z.namelist()[0])).iter("testcase")))

def git(*args):
    return subprocess.check_output(["git", *args], text=True, timeout=60)

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Cierre coordinado integral", "QA identity")
    require(git("rev-parse","HEAD").strip() == head and git("rev-parse","HEAD^").strip() == BASE
        and api("branches/qa")["commit"]["sha"] == head, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    old = git("show",BASE+":"+SUITE)
    new = git("show",head+":"+SUITE)
    require(new.startswith(old) and new.count("test('receipt-form catalogo completo de ordenes aprobadas'") == 1, "preserve all previous cases")
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed"
        and run["conclusion"] == "success" and run["run_attempt"] == 1 and run["event"] == "push", "prior green run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]:x for x in j["jobs"]}
    require(j["total_count"] == len(jobs) and {i for i,x in jobs.items() if x["conclusion"] == "success"} == JOBS
        and all(x["conclusion"] in ("success","skipped") for x in jobs.values()), "exact prior quality gates")
    for job_id,names in ((144435170735,("Scope Lock QA y plan de pruebas",)),(144435596760,("Scope y credenciales desechables","Ejecutar dependencias del formulario y regresion de Crear","Publicar evidencia individual de cierre")),(144438627467,("Cierre obligatorio de dependencias y alta",)),(144441830055,("Bloquear verde con controles obligatorios omitidos",))):
        steps = {s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n) == "success" for n in names), "prior mandatory step")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:"+DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "prior artifact identity")
    blob = subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    validate_artifact(blob)
    print("QA_RECEIPT_ALL_ORDERS_CAUSAL=PASS prior_form_cases=2 selected_cases=3",flush=True)

if __name__ == "__main__":
    main()
