"""Select exactly the supplier-editor hardening batch; preserve all independent green evidence."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

BASE="44667d344d85aa47d544e49a2f3d6b19115b462e"
FILES=set(["frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts",".github/qa/qa-ui01-supplier-forms/qa-supplier-forms.qa.ts",".github/qa/qa-ui01-supplier-forms/playwright.qa-supplier-forms.config.ts",".github/qa/qa-ui01-supplier-forms/verify.py",".github/workflows/qa-ui01-supplier-forms.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_RBAC_DOCUMENTOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_FORMULARIOS_DOCUMENTOS_PROVEEDOR_2026-12-03.md"])
FORMS=["frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts","frontend/src/app/features/compras/devoluciones-proveedor/devoluciones-proveedor.components.ts","frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts"]
CLASSES=("FacturaProveedorFormComponent","DevolucionProveedorFormComponent","NotaCreditoProveedorFormComponent")
def require(ok,label):
    if not ok: raise RuntimeError("QA_SUPPLIER_FORMS_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True,timeout=60).strip()
def api(path): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))
def outside_form(text,name):
    anchor=text.index("export class "+name)
    start=text.rindex("@Component",0,anchor)
    end=text.index("@Component",anchor)
    return (text[:start].replace("import { DetalleProveedorConsulta, idDetalleProveedor }","import { DetalleProveedorConsulta }"),text[end:])
def main():
    head=os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    require(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact HEAD and parent")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md","frontend/e2e","frontend/package.json","frontend/package-lock.json","frontend/angular.json",".github/qa/qa-ui01-supplier-rbac",".github/workflows/qa-ui01-supplier-rbac.yml",".github/qa/qa-ui01-purchase-rbac"])
    for path,cls in zip(FORMS,CLASSES):
        before=subprocess.check_output(["git","show",BASE+":"+path],text=True)
        after=Path(path).read_text()
        require(outside_form(before,cls)==outside_form(after,cls),"list and detail unchanged "+cls)
    run=api("actions/runs/47123708279")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed" and run["conclusion"]=="success" and run["run_attempt"]==1,"RBAC prior")
    jobs=api("actions/runs/47123708279/jobs?per_page=100")
    require(jobs["total_count"]==3 and {x["id"]:x["conclusion"] for x in jobs["jobs"]}=={144314226965:"success",144314538149:"success",144317307200:"success"},"prior closure")
    a=api("actions/artifacts/15730213549")
    digest="8265230b5bb5b91e676c77614aedb6129bb72356a93cde17644b35d88cb8c1d7"
    require(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==47123708279 and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/15730213549/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==digest,"artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        require(len(files)==1 and files[0].endswith("qa-supplier-rbac-results.xml"),"JUnit artifact")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    expected={"supplier-rbac "+d+" "+s for d in ("facturas","devoluciones","notas") for s in ("Crear","Editar","Confirmar","Aprobar","Rechazar","Anular","Lector","SinAcceso")}
    require(len(cases)==24 and {c.attrib["name"] for c in cases}==expected and all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"all 24 approved cases")
    print("QA_SUPPLIER_FORMS_CAUSAL=PASS preserved_rbac=24 unaffected_lists_details=3",flush=True)
if __name__=="__main__": main()
