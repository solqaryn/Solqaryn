"""Verify the certified returns pagination case before the exact CxP batch."""
import hashlib
import io
import json
import os
import subprocess
import zipfile
import xml.etree.ElementTree as ET

BASE = "eb91bb8aab8cf698476335e531a8aa07ae3ddc6a"
FILES = set(["frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.spec.ts",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts",".github/qa/qa-ui01-cxp-integral/verify.py",".github/workflows/qa-ui01-cxp-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
RUN = 47207476331
ARTIFACT = 15776901625
DIGEST = "de74fb5d7b18990a2bc5d394e1808acd7ab88d8cd4ac79ff2a3a6322138f9c2a"
MARKER = "QA_RETURNS_PAGING=PASS seeded=23 drafts=21 confirmed=1 canceled=1 page2_recovery=PASS filters_reset=PASS rbac=PASS isolation=PASS widths=16"

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_CXP_BLOCKED: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))

def main():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    head=os.environ["GITHUB_SHA"]
    require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact parent and QA HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    for tree in ("backend","scripts",".agents"):
        require(git("rev-parse",BASE+":"+tree)==git("rev-parse",head+":"+tree),"unchanged "+tree)
    require(set(git("diff","--name-only",BASE,head,"--","frontend").splitlines())=={"frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts","frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.spec.ts"},"exact frontend impact")
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","previous run")
    jobs=api(f"actions/runs/{RUN}/jobs?per_page=100")
    by_id={j["id"]:j for j in jobs["jobs"]}
    require(jobs["total_count"]==len(by_id)==len(jobs["jobs"])==3 and set(by_id)=={144615518249,144615761188,144618392892}
        and all(j["status"]=="completed" and j["conclusion"]=="success" for j in by_id.values()),"previous gates")
    for jid,names in ((144615518249,("Scope Lock y recuperacion causal de resultados aprobados",)),
        (144615761188,("Scope y credenciales desechables","Ejecutar paginacion poblada no ejercitada","Publicar evidencia individual de cierre")),
        (144618392892,("Cierre obligatorio de paginacion poblada",))):
        steps={s["name"]:s["conclusion"] for s in by_id[jid]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"previous mandatory step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact provenance")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact SHA256")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-returns-paging-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.get("tests")=="1" and all(root.get(k)=="0" for k in ("failures","errors","skipped"))
        and len(cases)==1 and cases[0].get("name")=="returns populated second-page recovery and filters"
        and all(cases[0].find(k) is None for k in ("failure","error","skipped"))
        and MARKER in (cases[0].findtext("system-out") or "").splitlines(),"previous approved case")
    print("QA_CXP_CAUSAL=PASS returns_paging_preserved=YES new_e2e=1",flush=True)

if __name__=="__main__":
    main()
