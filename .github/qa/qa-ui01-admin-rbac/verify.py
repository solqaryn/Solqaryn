"""QA-only administrative RBAC gate; preserve proven purchase evidence."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE="04c2b6d69e0069f5343ac052978c1b229fa8a8af"
FILES=set([".github/qa/qa-ui01-admin-rbac/qa-admin-rbac.qa.ts",".github/qa/qa-ui01-admin-rbac/qa-admin-rbac-setup.ts",".github/qa/qa-ui01-admin-rbac/playwright.qa-admin-rbac.config.ts",".github/qa/qa-ui01-admin-rbac/verify.py",".github/workflows/qa-ui01-admin-rbac.yml","frontend/src/app/app.routes.ts","frontend/src/app/app.routes.reportes-administrativos.spec.ts","docs/evidencias/QA_UI_01_RBAC_ADMINISTRATIVO_2026-12-02.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_RBAC_GRANULAR_COMPRAS_2026-12-02.md","docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md"])
def check(ok,label):
    if not ok: raise RuntimeError("QA_ADMIN_RBAC_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True).strip()
def api(p): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+p],text=True))
def main():
    head=os.environ.get("GITHUB_SHA","")
    check(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - RBAC administrativo y aislamiento de reportes","QA identity")
    check(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact HEAD")
    check(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact change set")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md",".github/qa/qa-ui01-purchase-rbac",".github/qa/qa-ui01-equivalence","frontend",":(exclude)frontend/src/app/app.routes.ts",":(exclude)frontend/src/app/app.routes.reportes-administrativos.spec.ts"])
    prior=git("show",BASE+":frontend/src/app/app.routes.ts")
    current=git("show",head+":frontend/src/app/app.routes.ts")
    old="path: 'administrativos', canActivate: [permisoGuard], data: { modulo: 'ReportesAdministrativos', accion: 'Ver' }"
    new=old[:-2]+", soloAdministrador: true }"
    check(prior.count(old)==1 and prior.replace(old,new)==current,"only strengthen administrative route")
    r=api("actions/runs/47038362020")
    check(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,"prior purchase run")
    j=api("actions/runs/47038362020/jobs?per_page=100")
    check(j["total_count"]==3 and {x["id"]:x["conclusion"] for x in j["jobs"]}=={144020176150:"success",144020362385:"success",144021791825:"success"},"prior purchase closure")
    a=api("actions/artifacts/15686787674")
    digest="27ed54763e0ca678fb7e690dd0ad13c54f78f1738309f9e827603c724be2739e"
    check(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==47038362020 and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact identity")
    blob=subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/15686787674/zip"])
    check(hashlib.sha256(blob).hexdigest()==digest,"artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        check(len(files)==1 and files[0].endswith("qa-purchase-rbac-results.xml"),"prior JUnit")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    expected={"purchase-rbac "+s for s in ("Crear","Editar","Confirmar","Aprobar","Rechazar","Anular","Lector","SinAcceso")}
    check(len(cases)==8 and {c.attrib["name"] for c in cases}==expected and all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"eight preserved green cases")
    print("QA_ADMIN_RBAC_CAUSAL=PASS preserved_purchase=8",flush=True)
if __name__=="__main__": main()
