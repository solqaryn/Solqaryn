"""Recover the CxC browser login failure while retaining approved application gates."""
import hashlib
import io
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, normalize_log
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "47f108fde424452d519d5fdee2c13460d61d578e"
ORIGINAL = "46f88406ffd56d3d9c640d9055e750f53221e548"
RUN = 47417083175
ARTIFACT = 15884767219
DIGEST = "02759e0e9b6832873d6abce388a1744dfa38cae8db2686225d79f00795e56e89"
FILES = frozenset([".github/qa/qa-ui01-cxc-integral/qa-cxc-integral.qa.ts",".github/qa/qa-ui01-cxc-integral/verify-login-retry.py",".github/workflows/qa-ui01-cxc-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_COBRAR_2026-12-04.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
APPROVED = {145335547908,145335711614,145335711616,145335711678,145335711842}
FAILED = {145335711560,145337893923,145341458761}
SKIPPED = {145335711924,145335712465,145335712534,145335712599,145335712655,145335712899,145335713010,145335713524,145335713538,145335713731,145335713861,145335714399,145341458570,145341459409,145341461924,145341462314}

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral"
        and git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and git("rev-parse",BASE+"^")==ORIGINAL
        and api("branches/qa")["commit"]["sha"]==head,"exact QA recovery chain")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact login repair changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,".github/workflows/qa-ci.yml",".github/workflows/qa-live-certification.yml",
        ".github/qa/qa-ui01-cxc-integral/verify.py",".github/qa/qa-ui01-cxc-integral/playwright.qa-cxc-integral.config.ts",
        ".github/qa/qa-ui01-cxp-integral",".github/qa/qa-ui01-equivalence"))
    r=api(f"actions/runs/{RUN}")
    require(r["head_sha"]==BASE and r["head_branch"]=="qa" and r["status"]=="completed"
        and r["conclusion"]=="failure" and r["run_attempt"]==1 and r["event"]=="push","exact failed predecessor")
    j=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={x["id"]:x for x in j["jobs"]}
    require(j["total_count"]==len(j["jobs"])==len(jobs)==24 and set(jobs)==APPROVED|FAILED|SKIPPED
        and all(x["status"]=="completed" and x["conclusion"]==("success" if i in APPROVED else "failure" if i in FAILED else "skipped")
            for i,x in jobs.items()),"prior complete job graph")
    for job_id,names in ((145335547908,("Scope Lock QA y plan de pruebas",)),
        (145335711614,("Contrato QA obligatorio","Certificar binding DB QA","Bloquear referencias DEV/PROD en identidad QA")),
        (145335711616,("Verificar inventario NuGet sin vulnerabilidades conocidas","Run dotnet build Solqaryn.sln --configuration Release --no-restore")),
        (145335711678,("Run npm audit --audit-level=high","Run npm audit --omit=dev --audit-level=high","Run npm run lint",
            "Regresión de listados de Solicitudes, Centros de costo y Cuentas por cobrar","Compilación de producción con evidencia de tamaño",
            "Verificar presupuestos y diagnóstico de contribuciones","Run node scripts/validate-environment-routing.mjs","Regresión QA visual de storefront y módulos institucionales")),
        (145335711842,("Verificar scope SOLQARYN","Impedir referencias residuales a la alternativa de Cuentas por cobrar","Bloquear temporales, conflictos y diffs inválidos"))):
        steps={s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"approved required gate")
    steps={s["name"]:s["conclusion"] for s in jobs[145335711560]["steps"]}
    require(all(steps.get(n)=="success" for n in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Compilar y comprobar frontend local","Publicar evidencia individual de cierre"))
        and steps.get("Ejecutar exclusivamente cuentas por cobrar")=="failure","exact browser failure")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","failed artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"failed artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxc-integral-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(len(cases)==1 and cases[0].get("name")=="cxc real projection recovery navigation and payment readback"
        and cases[0].find("failure") is not None and cases[0].find("skipped") is None,"exact failed case")
    diagnostic=normalize_log(ET.tostring(cases[0].find("failure"),encoding="unicode"))
    require(all(x in diagnostic for x in ("page.waitForURL","Timeout 30000ms exceeded","login")),"observed browser login timeout")
    print("QA_CXC_LOGIN_RETRY_CAUSAL=PASS prior_gates=5 source=IDENTICAL prior_case=FAIL",flush=True)

if __name__=="__main__":
    main()
