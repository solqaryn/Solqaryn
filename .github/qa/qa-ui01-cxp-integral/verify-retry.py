"""Recover the failed CxP browser case with a strictly scoped CSS correction."""
import hashlib
import io
import json
import os
import subprocess
import xml.etree.ElementTree as ET
import zipfile

BASE = "0c0b7340334aa25ace51c811084db7c9b28b8e8a"
FILES = set(["frontend/src/styles.scss",".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts",".github/workflows/qa-ui01-cxp-integral.yml",".github/qa/qa-ui01-cxp-integral/verify-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
RUN = 47211991288
ARTIFACT = 15779081354
DIGEST = "dac2abb55bccaccd61434570aa2f89c992276d09bdaf91d15b5adafe277c51f6"
APPROVED = {144631527365,144631687062,144631687129,144631687135,144631687217}
FAILED = {144631687032,144638933799,144639028647}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_CXP_RETRY_BLOCKED: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60)

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=90))

def main():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    head=os.environ["GITHUB_SHA"]
    require(git("rev-parse","HEAD").strip()==head and git("rev-parse","HEAD^").strip()==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact parent and current QA HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact repair scope")
    subprocess.check_call(["git","diff","--check",BASE,head])
    require(set(git("diff","--name-only",BASE,head,"--","frontend").splitlines())=={"frontend/src/styles.scss"},"only scoped frontend CSS")
    for tree in ("backend","scripts",".agents","frontend/src/app","frontend/package.json","frontend/package-lock.json",
        "frontend/angular.json","frontend/e2e",".github/workflows/qa-ci.yml",".github/qa/qa-ui01-cxp-integral/verify.py"):
        require(git("rev-parse",BASE+":"+tree)==git("rev-parse",head+":"+tree),"unchanged "+tree)
    previous=git("show",BASE+":frontend/src/styles.scss")
    old=":is(app-compras-list, app-ventas-list, app-centros-costo, app-recepciones-compra-shell) mat-paginator"
    new=":is(app-compras-list, app-ventas-list, app-centros-costo, app-recepciones-compra-shell, app-cuentas-por-pagar) mat-paginator"
    require(previous.count(old)==2,"approved touch-target precedent")
    expected=previous.replace(old,new)
    start=expected.index("  app-auditoria-list .audit-results-card mat-paginator {")
    end=expected.index("  app-auditoria-list .audit-results-card .mat-mdc-paginator-range-actions button {",start)
    mobile=expected[start:end].replace("app-auditoria-list .audit-results-card","app-cuentas-por-pagar .panel")
    anchor="\n.mat-mdc-option {"
    require(expected.count(anchor)==1,"stylesheet insertion point")
    expected=expected.replace(anchor,"\n/* Keep the CxP paginator controls inside the card on narrow screens. */\n@media (max-width: 480px) {\n"+mobile+"}\n"+anchor)
    require(git("show",head+":frontend/src/styles.scss")==expected,"only CxP gets new visual rules")
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="failure" and run["run_attempt"]==1 and run["event"]=="push","exact failed run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==23
        and {i for i,j in jobs.items() if j["conclusion"]=="success"}==APPROVED
        and {i for i,j in jobs.items() if j["conclusion"]=="failure"}==FAILED
        and all(j["status"]=="completed" and j["conclusion"] in {"success","failure","skipped"} for j in jobs.values()),"exact previous gates")
    steps_required={
        144631527365:("Scope Lock QA y plan de pruebas",),
        144631687217:("Verificar scope SOLQARYN","Bloquear temporales, conflictos y diffs inválidos"),
        144631687062:("Verificar inventario NuGet sin vulnerabilidades conocidas","Run dotnet build Solqaryn.sln --configuration Release --no-restore",
            'Run dotnet test Solqaryn.sln --configuration Release --no-build --filter "Category!=Integration" --logger "trx;LogFileName=qa-tests.trx"'),
        144631687129:("Certificar proxy QA y noindex","Certificar binding DB QA","Bloquear referencias DEV/PROD en identidad QA"),
        144631687135:("Run npm run lint","Run npm audit --audit-level=high","Run npm audit --omit=dev --audit-level=high",
            "Regresión de cuentas por pagar y aplicaciones no confirmadas","Compilación de producción con evidencia de tamaño",
            "Verificar presupuestos y diagnóstico de contribuciones","Regresión QA visual de storefront y módulos institucionales"),
        144631687032:("Scope y credenciales desechables","Preparar API y MySQL aislado","Compilar y comprobar frontend local","Publicar evidencia individual de cierre"),
    }
    for jid,names in steps_required.items():
        steps={s["name"]:s["conclusion"] for s in jobs[jid]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior mandatory step "+str(jid))
    require(next(s["conclusion"] for s in jobs[144631687032]["steps"] if s["name"]=="Ejecutar exclusivamente cuentas por pagar")=="failure","prior browser failure")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","failed artifact identity")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"failed JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxp-integral-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.get("tests")=="1" and root.get("skipped")=="0" and len(cases)==1
        and cases[0].get("name")=="cxp real paging detail recovery and operation identity","exact failed case")
    require(any(cases[0].find(k) is not None for k in ("failure","error")),"not an approved prior browser case")
    diagnostic=ET.tostring(cases[0],encoding="unicode")
    require("locator.click" in diagnostic and "mat-mdc-paginator-touch-target" in diagnostic,"exact pointer obstruction")
    print("QA_CXP_RETRY_CAUSAL=PASS preserved_jobs=5 selected_cases=1 scoped_css=YES",flush=True)

if __name__=="__main__":
    main()
