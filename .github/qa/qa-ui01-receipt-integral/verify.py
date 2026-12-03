"""Preserve the three approved populated supplier families; select only new receipt controls."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE="ecaf9eff3716bf8bbd3a8b8bfb56a2a3a0087c98"
FILES=set(["frontend/src/app/features/recepciones-compra/recepcion-compra-detail.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.ts","frontend/src/app/features/recepciones-compra/recepcion-compra-form.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/playwright.qa-receipt-integral.config.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-setup.ts",".github/qa/qa-ui01-receipt-integral/verify.py",".github/workflows/qa-ui01-receipt-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_DOCUMENTOS_POBLADOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md"])
RUN=47134013377
ARTIFACT=15738932657
DIGEST="eb5cac811e010db419957a1de9b1f6f20754e74e764fbd13e2edea012657eba2"
def require(ok,label):
    if not ok: raise RuntimeError("QA_RECEIPT_INTEGRAL_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True,timeout=60).strip()
def api(path): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))
def main():
    head=os.environ.get("GITHUB_SHA","")
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    require(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact HEAD and parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md",
        "frontend/src/app/features/compras","frontend/src/app/shared","frontend/src/app/services","frontend/src/app/core",
        "frontend/e2e","frontend/package.json","frontend/package-lock.json","frontend/angular.json",
        ".github/qa/qa-ui01-equivalence",".github/qa/qa-ui01-supplier-populated",".github/qa/qa-ui01-supplier-rbac",
        ".github/qa/qa-ui01-supplier-forms",".github/workflows/qa-ui01-supplier-populated.yml"])
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","exact prior run")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and {i:x["conclusion"] for i,x in jobs.items()}==
        {144351069961:"success",144351280469:"success",144353614272:"success"},"exact prior jobs")
    steps={s["name"]:s["conclusion"] for s in jobs[144351280469]["steps"]}
    require(all(steps.get(s)=="success" for s in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Ejecutar tres escenarios poblados sin repetir pruebas previas","Publicar evidencia individual de cierre")),"prior browser actually executed")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        require(len(files)==1 and files[0].endswith("qa-supplier-populated-results.xml"),"exact preceding JUnit")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    expected={"supplier-populated "+x for x in ("facturas","devoluciones","notas")}
    require(len(cases)==3 and {x.attrib["name"] for x in cases}==expected and all(x.find(k) is None for x in cases for k in ("failure","error","skipped")),"three preceding cases green")
    print("QA_RECEIPT_INTEGRAL_CAUSAL=PASS preserved_populated=3 documents=46",flush=True)
if __name__=="__main__": main()
