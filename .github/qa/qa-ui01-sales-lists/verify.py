"""Verify prior approved LIVE evidence and the exact QA sales-list changeset."""
import hashlib
import io
import json
import os
import subprocess
import zipfile

BASE = "57ab4fd1b071c24ef80bbdba9f1fb2d45064cd78"
FILES = set(["frontend/src/app/features/cotizaciones/cotizaciones.components.ts","frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts","frontend/src/app/features/ventas/devoluciones-cliente/devoluciones-cliente.components.ts","frontend/src/app/shared/detalle-documental/pagina-comercial.ts","frontend/src/app/features/ventas/listados-comerciales.spec.ts",".github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts",".github/qa/qa-ui01-sales-lists/playwright.qa-sales-lists.config.ts",".github/qa/qa-ui01-sales-lists/verify.py",".github/workflows/qa-ui01-sales-lists.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","docs/evidencias/QA_UI_01_EVALUACIONES_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md"])
RUN = 47185204774
ARTIFACT = 15763898507
DIGEST = "e396c2be5cbf669efe9c6787ab2e9b5b2871db37909b6b828be20783ba04d9b6"
EXPECTED = {"sha":"57ab4fd1b071c24ef80bbdba9f1fb2d45064cd78","environment":"QA","anonymousRoutes":1,"viewports":16,"businessWrites":0,"listRecovery":"PASS","inconsistentPage":"PASS","invalidFilters":"PASS","clearFilters":"PASS","population":"EMPTY","paging":"NOT_RUN_NO_RECORDS","detail":"NOT_RUN_NO_RECORDS","combined":"NOT_RUN_NO_RECORDS","filteredState":"EMPTY","generationGuard":"PASS"}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_SALES_LIST_BLOCKED: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))

def verify_report(blob):
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"LIVE ZIP digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist()==["qa-evaluation-live-results.json"],"LIVE report member")
        require(json.loads(z.read(z.namelist()[0]))==EXPECTED,"exact observed and unavailable scenarios")

def main():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    head=os.environ["GITHUB_SHA"]
    require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","prior green LIVE run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==3 and set(jobs)=={144535138710,144535327504,144537087729}
        and all(j["status"]=="completed" and j["conclusion"]=="success" for j in jobs.values()),"prior exact jobs")
    for job,names in ((144535138710,("Scope Lock y recuperación causal",)),
        (144535327504,("Fijar identidad exacta antes del navegador","Evaluaciones autenticadas sin escrituras","Comprobar estabilidad causal final","Publicar únicamente resultados sin datos de negocio")),
        (144537087729,("Cierre obligatorio del alcance LIVE",))):
        steps={s["name"]:s["conclusion"] for s in jobs[job]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior mandatory execution")
    artifact=api(f"actions/artifacts/{ARTIFACT}")
    require(not artifact["expired"] and artifact["digest"]=="sha256:"+DIGEST and artifact["workflow_run"]["id"]==RUN
        and artifact["workflow_run"]["head_sha"]==BASE and artifact["workflow_run"]["head_branch"]=="qa","artifact identity")
    verify_report(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90))
    print("QA_SALES_LIST_CAUSAL=PASS evaluation_live_preserved=YES selected_cases=3",flush=True)

if __name__=="__main__":
    main()
