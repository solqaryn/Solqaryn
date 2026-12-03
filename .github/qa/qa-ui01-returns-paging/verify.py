"""Prove the previous LIVE results and allow only the disposable paging scenario."""
import hashlib
import io
import json
import os
import subprocess
import zipfile

BASE = "a0bc4238ba92ae5e6a01f8cd9047935e6935d488"
FILES = set([".github/qa/qa-ui01-returns-paging/qa-returns-paging.qa.ts",".github/qa/qa-ui01-returns-paging/playwright.qa-returns-paging.config.ts",".github/qa/qa-ui01-returns-paging/verify.py",".github/workflows/qa-ui01-returns-paging.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
RUN = 47200977277
ARTIFACT = 15771083695
DIGEST = "92c9c78999a569a7cb58b25138662d2afe71903688e384b5101a8e935d3631f7"
EXPECTED = {"sha":"a0bc4238ba92ae5e6a01f8cd9047935e6935d488","environment":"QA","anonymousRoutes":3,"viewports":16,"businessWrites":0,"routes":{"cotizaciones":{"recovery":"PASS","inconsistentPage":"PASS","duplicate":"NOT_RUN_NO_RECORDS","population":"EMPTY","paging":"NOT_RUN_NO_RECORDS","filters":"PASS","populatedFilters":0,"emptyFilters":5,"clearFilters":"PASS","invalidSale":"NOT_APPLICABLE","saleFilter":"NOT_APPLICABLE","salePopulation":"NOT_APPLICABLE","viewports":16},"pedidos":{"recovery":"PASS","inconsistentPage":"PASS","duplicate":"PASS","population":"POPULATED","paging":"NOT_RUN_SINGLE_PAGE","filters":"PASS","populatedFilters":1,"emptyFilters":2,"clearFilters":"PASS","invalidSale":"NOT_APPLICABLE","saleFilter":"NOT_APPLICABLE","salePopulation":"NOT_APPLICABLE","viewports":16},"devoluciones":{"recovery":"PASS","inconsistentPage":"PASS","duplicate":"NOT_RUN_NO_RECORDS","population":"EMPTY","paging":"NOT_RUN_NO_RECORDS","filters":"PASS","populatedFilters":0,"emptyFilters":3,"clearFilters":"PASS","invalidSale":"PASS","saleFilter":"PASS","salePopulation":"EMPTY","viewports":16}}}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_RETURNS_PAGING_BLOCKED: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))

def main():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1"
        and os.environ.get("GITHUB_WORKFLOW")=="QA - Paginacion poblada de devoluciones de clientes","QA identity")
    head=os.environ["GITHUB_SHA"]
    require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==BASE
        and api("branches/qa")["commit"]["sha"]==head,"exact parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact disposable-test changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    for tree in ("frontend","backend","scripts",".agents"):
        require(git("rev-parse",BASE+":"+tree)==git("rev-parse",head+":"+tree),"unchanged "+tree)
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","prior LIVE run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==3
        and set(jobs)=={144592208971,144592570181,144594261997}
        and all(j["status"]=="completed" and j["conclusion"]=="success" for j in jobs.values()),"exact prior approved gates")
    for jid,names in ((144592208971,("Scope Lock y recuperación causal",)),
        (144592570181,("Fijar identidad exacta antes del navegador","Listados comerciales autenticados sin escrituras",
                       "Comprobar estabilidad causal final","Publicar únicamente resultados sin datos de negocio")),
        (144594261997,("Cierre obligatorio del alcance LIVE",))):
        steps={s["name"]:s["conclusion"] for s in jobs[jid]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"mandatory prior step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact provenance")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact SHA256")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-sales-lists-live-results.json"],"exact report member")
        report=json.loads(archive.read(archive.namelist()[0]))
    require(report==EXPECTED,"exact prior LIVE evidence and uncovered states")
    print("QA_RETURNS_PAGING_CAUSAL=PASS prior_live_routes=3 prior_visual=105 selected=1",flush=True)

if __name__=="__main__":
    main()
