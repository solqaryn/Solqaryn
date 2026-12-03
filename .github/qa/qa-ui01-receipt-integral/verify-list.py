"""Verify the eight approved profiles and select only the new receipt list case."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "843b653ca78ee8384a3f7c3178c89137ac6c206e"
RUN = 47142840020
ARTIFACT = 15745621598
DIGEST = "b0dfd90631070cd41c430d29a80f43b33ee4e0d21986e2a2e13143230e2d0e41"
FILES = set(["frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.ts","frontend/src/app/features/recepciones-compra/recepciones-compra-shell.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/verify-list.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
SUITE = ".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts"

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_LIST_BLOCKED: " + label)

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
    previous = git("show", BASE + ":" + SUITE)
    current = git("show", head + ":" + SUITE)
    require(current.startswith(previous) and current.count("test('receipt-list poblado paginacion filtros y recuperacion'") == 1, "approved eight browser cases unchanged")
    r = api(f"actions/runs/{RUN}")
    require(r["head_sha"] == BASE and r["head_branch"] == "qa" and r["status"] == "completed" and r["conclusion"] == "success"
        and r["run_attempt"] == 1 and r["event"] == "push", "prior successful run")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs), "all prior jobs")
    require({i for i,x in jobs.items() if x["conclusion"] == "success"} ==
        {144382739843,144382982930,144382982957,144382983074,144382983655,144382983873,144386043596,144389262640}, "exact prior green gates")
    steps = {x["name"]: x["conclusion"] for x in jobs[144382983655]["steps"]}
    require(all(steps.get(k) == "success" for k in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Ejecutar ocho escenarios exclusivos de recepciones","Publicar evidencia individual de cierre")), "real prior browser")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:" + DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "JUnit artifact identity")
    blob = subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"], timeout=90)
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names = z.namelist()
        require(len(names) == 1 and names[0].endswith("qa-receipt-integral-results.xml"), "exact prior XML")
        cases = list(ET.fromstring(z.read(names[0])).iter("testcase"))
    expected = {"receipt-integral " + x for x in ("Crear","Editar","Confirmar","Aprobar","Rechazar","Anular","Lector","SinAcceso")}
    require(len(cases) == 8 and {c.attrib["name"] for c in cases} == expected
        and all(c.find(k) is None for k in ("failure","error","skipped")), "eight prior cases pass")
    print("QA_RECEIPT_LIST_CAUSAL=PASS preserved_profiles=8 selected_cases=1", flush=True)

if __name__ == "__main__":
    main()
