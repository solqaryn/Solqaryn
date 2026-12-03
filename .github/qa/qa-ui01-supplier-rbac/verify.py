"""Preserve the green catalogue recovery and choose exactly the new document RBAC batch."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE="a8b605e24517b1b16b6962ba1510d33ecbea214c"
FILES=set([".github/qa/qa-ui01-supplier-rbac/qa-supplier-rbac.qa.ts",".github/qa/qa-ui01-supplier-rbac/playwright.qa-supplier-rbac.config.ts",".github/qa/qa-ui01-supplier-rbac/verify.py",".github/workflows/qa-ui01-supplier-rbac.yml","docs/evidencias/QA_UI_01_RBAC_CATALOGOS_RECUPERACION_2026-12-02.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_RBAC_DOCUMENTOS_PROVEEDOR_2026-12-03.md"])
def check(ok,label):
    if not ok: raise RuntimeError("QA_SUPPLIER_RBAC_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True,timeout=60).strip()
def api(p): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+p],text=True,timeout=60))
def main():
    head=os.environ.get("GITHUB_SHA","")
    check(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - RBAC documental de proveedores","QA identity")
    check(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact HEAD")
    check(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md",".github/qa/qa-ui01-purchase-rbac",".github/qa/qa-ui01-equivalence",".github/workflows/qa-ui01-cierre-unico.yml"])
    r=api("actions/runs/47121307002")
    check(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,"previous successful run")
    j=api("actions/runs/47121307002/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    check(j["total_count"]==len(jobs)==16 and {i:x["conclusion"] for i,x in jobs.items() if x["conclusion"]!="skipped"}=={144305763981:"success",144306007348:"success",144306008014:"success",144308660354:"success"},"exact previous executed jobs")
    live={s["name"]:s["conclusion"] for s in jobs[144306007348]["steps"]}
    check(live.get("Comprobar referencias QA sin revelar valores")=="success" and live.get("Nueve interfaces autenticadas sin mutaciones de negocio")=="skipped","LIVE remained unexecuted")
    a=api("actions/artifacts/15731712188")
    digest="8ea664df31ac2d336f400f0a0f6137bde4017f8f649cbdefd11f64da086e1785"
    check(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==47121307002 and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","catalogue artifact identity")
    blob=subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/15731712188/zip"],timeout=90)
    check(hashlib.sha256(blob).hexdigest()==digest,"catalogue artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        check(len(files)==1 and files[0].endswith("qa-catalog-rbac-retry.xml"),"catalogue JUnit")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    expected={"QA-UI-01 RBAC individual de catálogos: "+a+" "+p for a in ("CREAR","EDITAR") for p in ("/colores","/tallas","/marcas","/modelos")}
    check(len(cases)==8 and {c.attrib["name"] for c in cases}==expected and all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"eight previous green cases")
    print("QA_SUPPLIER_RBAC_CAUSAL=PASS preserved_catalogue=8 live=NOT_RUN",flush=True)
if __name__=="__main__": main()
