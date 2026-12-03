"""Causal receipt recovery: keep prior evidence and revalidate the affected shared UTC contract."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "4c1d9c686a075e1a66c1580c661fdfe3c22210c2"
RUN = 47136986874
ARTIFACT = 15740721353
DIGEST = "9e5b90e12732168003730ee52e39e91d5b82d40dd72e618f7ec3937018e0af34"
FILES = set(["backend/src/Application/Services/RecepcionCompraService.cs","backend/tests/Solqaryn.Tests/N23RecepcionCompraFechasUtcTests.cs",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-recovery.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","CHANGELOG_AI.md"])

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RECEIPT_UTC_RECOVERY_BLOCKED: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True, timeout=60).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/solqaryn/Solqaryn/" + path], text=True, timeout=60))

def main():
    head = os.environ.get("GITHUB_SHA", "")
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == "solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and os.environ.get("GITHUB_WORKFLOW") == "QA - Cierre coordinado integral", "identity")
    require(re.fullmatch(r"[0-9a-f]{40}", head) and git("rev-parse", "HEAD") == head
        and git("rev-parse", "HEAD^") == BASE and api("branches/qa")["commit"]["sha"] == head, "exact parent and current QA")
    require(set(git("diff", "--name-only", BASE, head).splitlines()) == FILES, "exact recovery scope")
    subprocess.check_call(["git", "diff", "--check", BASE, head])
    run = api(f"actions/runs/{RUN}")
    require(run["head_sha"] == BASE and run["head_branch"] == "qa" and run["status"] == "completed"
        and run["conclusion"] == "failure" and run["run_attempt"] == 1 and run["event"] == "push", "exact prior failure")
    j = api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs = {x["id"]: x for x in j["jobs"]}
    require(j["total_count"] == len(jobs), "all previous jobs")
    for i in (144361670605, 144362084249, 144362084374, 144362084423, 144362085053):
        require(jobs[i]["conclusion"] == "success", "previous approved job " + str(i))
    for i in (144362085013, 144365479634, 144367983694):
        require(jobs[i]["conclusion"] == "failure", "previous failed job " + str(i))
    plan_steps = {s["name"]: s["conclusion"] for s in jobs[144361670605]["steps"]}
    require(plan_steps.get("Scope Lock QA y plan de pruebas") == "success", "prior scope and supplier causal check")
    steps = {s["name"]: s["conclusion"] for s in jobs[144362085013]["steps"]}
    require(all(steps.get(s) == "success" for s in ("Scope y credenciales desechables", "Preparar API y MySQL aislado",
        "Compilar y comprobar frontend local", "Publicar evidencia individual de cierre"))
        and steps.get("Ejecutar ocho escenarios exclusivos de recepciones") == "failure", "actual browser failure")
    a = api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"] == "sha256:" + DIGEST and a["workflow_run"]["id"] == RUN
        and a["workflow_run"]["head_sha"] == BASE and a["workflow_run"]["head_branch"] == "qa", "artifact identity")
    blob = subprocess.check_output(["gh", "api", f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"], timeout=90)
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        names = z.namelist()
        require(len(names) == 1 and names[0].endswith("qa-receipt-integral-results.xml"), "exact prior JUnit")
        cases = list(ET.fromstring(z.read(names[0])).iter("testcase"))
    expected = {"receipt-integral " + x for x in ("Crear", "Editar", "Confirmar", "Aprobar", "Rechazar", "Anular", "Lector", "SinAcceso")}
    require(len(cases) == 8 and {c.attrib["name"] for c in cases} == expected, "eight actual previous cases")
    for c in cases:
        require(c.find("error") is None and c.find("skipped") is None, "no error or omitted case")
        f = c.find("failure")
        if c.attrib["name"] == "receipt-integral Anular":
            require(f is not None and "fechaAnulacionUtc" in ET.tostring(f, encoding="unicode"), "exact UTC mismatch")
        else:
            require(f is None, "previous passed case " + c.attrib["name"])
    print("QA_RECEIPT_UTC_RECOVERY_CAUSAL=PASS prior_passed=7 prior_failed=1 revalidate_shared_contract=8", flush=True)

if __name__ == "__main__":
    main()
