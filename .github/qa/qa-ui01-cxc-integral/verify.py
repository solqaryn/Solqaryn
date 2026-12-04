"""Exact QA changeset; preserve verified CxP LIVE evidence before CxC tests."""
import hashlib
import io
import json
import os
import runpy
import subprocess
import sys
import zipfile
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "46f88406ffd56d3d9c640d9055e750f53221e548"
RUN = 47412679968
ARTIFACT = 15880679766
DIGEST = "944f5bcbc62de0af0c63d15f4f60f4ca3175c678ef7ca18866cd43e93bfa0745"
FILES = frozenset(["frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts","frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.spec.ts",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/playwright.qa-cxc-integral.config.ts",".github/qa/qa-ui01-cxc-integral/verify.py",".github/workflows/qa-ui01-cxc-integral.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","docs/evidencias/QA_UI_01_MATRIZ_TABLAS_2026-11-30.md","CHANGELOG_AI.md"])
APPROVED = {145320103608,145320272630,145321907486}

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head, "exact QA batch")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("backend",*GUARDS,".github/qa/qa-ui01-cxp-integral",".github/qa/qa-ui01-equivalence/cxp-live.mjs",
        ".github/qa/qa-ui01-equivalence/verify-cxp-live.py",".github/workflows/qa-ui01-cxp-live.yml",
        ".github/workflows/qa-ui01-cxp-integral.yml","frontend/src/app/features/finanzas/cuentas-por-pagar","frontend/src/styles.scss"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["conclusion"]=="success"
        and r["status"]=="completed" and r["run_attempt"]==1 and r["event"]=="push","approved LIVE predecessor")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(jobs)==3 and set(jobs)==APPROVED
        and all(x["conclusion"]=="success" and x["status"]=="completed" for x in jobs.values()),"all three CxP LIVE gates")
    for job,names in ((145320103608,("Scope Lock y recuperación causal",)),
        (145320272630,("Fijar identidad exacta antes del navegador","Cuentas por pagar autenticadas - recuperacion responsive",
            "Comprobar estabilidad causal final","Publicar únicamente resultados sin datos de negocio")),
        (145321907486,("Cierre obligatorio del alcance LIVE",))):
        steps={s["name"]:s["conclusion"] for s in jobs[job]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"mandatory prior step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior LIVE artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"prior LIVE artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist()==["qa-cxp-live-results.json"],"exact LIVE report")
        report=json.loads(z.read("qa-cxp-live-results.json"))
    validator=runpy.run_path(".github/qa/qa-ui01-equivalence/verify-cxp-live.py")["validate_report"]
    validator(report,BASE)
    require(report["population"]=="EMPTY" and report["paging"]==report["detail"]==report["duplicate"]=="NOT_RUN_NO_RECORDS","exact observed population")
    print("QA_CXC_CAUSAL=PASS prior_cxp_live=3 population=EMPTY widths=16",flush=True)

if __name__=="__main__":
    main()
