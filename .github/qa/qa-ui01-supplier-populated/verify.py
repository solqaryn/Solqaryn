"""Preserve the authenticated supplier LIVE result and run only new populated-state scenarios."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile

BASE="915f082d0fe63d4d1ec4993cd35821f96178d142"
FILES=set([".github/qa/qa-ui01-supplier-populated/qa-supplier-populated.qa.ts",".github/qa/qa-ui01-supplier-populated/playwright.qa-supplier-populated.config.ts",".github/qa/qa-ui01-supplier-populated/verify.py",".github/workflows/qa-ui01-supplier-populated.yml","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_PROVEEDORES_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_DOCUMENTOS_POBLADOS_PROVEEDOR_2026-12-03.md"])
RUN=47131843512
ARTIFACT=15738685043
DIGEST="6b4068b12eabd602273689671e77a15a2137b62be2a9246cca6f8aa03c406b87"

def require(ok,label):
    if not ok: raise RuntimeError("QA_SUPPLIER_POPULATED_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True,timeout=60).strip()
def api(path): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))
def main():
    head=os.environ.get("GITHUB_SHA","")
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Documentos poblados de proveedores","QA identity")
    require(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact HEAD and parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml",
        "docs/PROJECT_SCOPE_LOCK.md",".github/qa/qa-ui01-equivalence",".github/qa/qa-ui01-supplier-rbac",
        ".github/qa/qa-ui01-supplier-forms",".github/workflows/qa-ui01-supplier-live.yml",
        ".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-purchase-rbac"])
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","exact prior run")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and {i:x["conclusion"] for i,x in jobs.items()}==
        {144343362341:"success",144343612067:"success",144345770656:"success"},"exact prior jobs")
    steps={s["name"]:s["conclusion"] for s in jobs[144343612067]["steps"]}
    require(all(steps.get(s)=="success" for s in ("Fijar identidad exacta antes del navegador",
        "Listados, detalles y formularios de proveedores sin escrituras","Comprobar estabilidad causal final",
        "Publicar únicamente resultados sin datos de negocio")),"prior LIVE actually executed")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        require(len(files)==1 and files[0].endswith("qa-supplier-live-results.json"),"prior exact JSON")
        report=json.loads(z.read(files[0]))
    require(set(report)=={"sha","environment","anonymousRoutes","viewports","businessWrites","families"}
        and report["sha"]==BASE and report["environment"]=="QA" and report["anonymousRoutes"]==6
        and report["viewports"]==16 and report["businessWrites"]==0,"prior LIVE scope")
    families=report["families"]
    require(len(families)==3 and {x["family"] for x in families}=={"facturas","devoluciones","notas"},"prior three families")
    for x in families:
        require(set(x)=={"family","list","negativeDetail","pagination","createForm","populatedDetail","editForm"}
            and x["list"]==x["negativeDetail"]==x["createForm"]=="PASS"
            and x["pagination"]=="NOT_APPLICABLE_SINGLE_PAGE" and x["populatedDetail"]=="NOT_RUN_NO_RECORDS"
            and x["editForm"]=="NOT_RUN_NO_EDITABLE_RECORD","preserve exact prior coverage and omissions")
    print("QA_SUPPLIER_POPULATED_CAUSAL=PASS preserved_live=6 preserved_create=3 populated_live=NOT_RUN",flush=True)
if __name__=="__main__": main()
