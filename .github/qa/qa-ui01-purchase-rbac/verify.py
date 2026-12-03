"""Preserve the exact prior results while selecting only new granular purchase cases."""
import hashlib
import io
import json
import os
import re
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE="2dd9bff2d15b170210f3f4a608325b536977b643"
FILES=set([".github/qa/qa-ui01-purchase-rbac/qa-purchase-rbac.qa.ts",".github/qa/qa-ui01-purchase-rbac/qa-purchase-rbac-setup.ts",".github/qa/qa-ui01-purchase-rbac/playwright.qa-purchase-rbac.config.ts",".github/qa/qa-ui01-purchase-rbac/verify.py",".github/workflows/qa-ui01-purchase-rbac.yml","docs/evidencias/QA_UI_01_RBAC_GRANULAR_COMPRAS_2026-12-02.md","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md"])
def check(ok,label):
    if not ok: raise RuntimeError("QA_PURCHASE_RBAC_BLOCKED: "+label)
def git(*args): return subprocess.check_output(["git",*args],text=True).strip()
def api(p): return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+p],text=True))
def main():
    head=os.environ.get("GITHUB_SHA","")
    check(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn" and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Permisos granulares de solicitudes y ordenes de compra","QA identity")
    check(re.fullmatch(r"[0-9a-f]{40}",head) and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact HEAD")
    check(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact change set")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","render.yaml","docs/PROJECT_SCOPE_LOCK.md",".github/qa/qa-ui01-equivalence",".github/qa/qa-ui01-purchase-lifecycle"])
    r=api("actions/runs/47025892137")
    check(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed" and r["conclusion"]=="success" and r["run_attempt"]==1,"prior local run")
    j=api("actions/runs/47025892137/jobs?per_page=100")
    check(j["total_count"]==3 and {x["id"]:x["conclusion"] for x in j["jobs"]}=={143978583842:"success",143978686247:"success",143980245902:"success"},"prior local closure")
    a=api("actions/artifacts/15681576721")
    digest="2c4162b5ae09f2770064268f393c8543540effb026b8f809fc06647af7ba49c1"
    check(not a["expired"] and a["digest"]=="sha256:"+digest and a["workflow_run"]["id"]==47025892137 and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior artifact identity")
    blob=subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/actions/artifacts/15681576721/zip"])
    check(hashlib.sha256(blob).hexdigest()==digest,"prior artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        check(len(files)==1 and files[0].endswith("qa-equivalence-residual-results.xml"),"prior JUnit")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    expected={"equivalence residual "+s for s in ("auditoria","periodos","solicitudes","ordenes","colores","tallas","marcas","modelos","reportes")}
    check(len(cases)==9 and {c.attrib["name"] for c in cases}==expected and all(c.find(k) is None for c in cases for k in ("failure","error","skipped")),"nine previous green cases")
    print("QA_PURCHASE_RBAC_CAUSAL=PASS preserved_local=9",flush=True)
if __name__=="__main__": main()
