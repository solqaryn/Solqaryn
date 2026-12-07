"""Recuperación exclusiva de integración de clientes; QA manual."""
import json, os, subprocess, sys, xml.etree.ElementTree as ET
REPO="solqaryn/Solqaryn"
PARENT="31fe4696665136b234166cd70e23b01d03a5fecd"
RUN=47915230531
FAILED="f6d08c602fe75972ab4d25f9f3325688789843ef"
FAILED_RUN=47921029351
FAILED_JOB=146983746191
RECOVERY=set(["frontend/src/app/features/clientes/clientes-list.component.scss","frontend/src/styles.scss",".github/qa/qa-ui01-lote02-segmentacion/browser.qa.ts",".github/qa/qa-ui01-lote02-segmentacion/verify.py",".github/workflows/qa-ui01-lote02-segmentacion.yml",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md","docs/evidencias/QA_UI_01_CERTIFICACION_LOTE_02_2026-12-07.md"])
FILES=set(["CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md","docs/evidencias/QA_UI_01_CERTIFICACION_LOTE_02_2026-12-07.md",".github/workflows/qa-ui01-lote02-segmentacion.yml",".github/qa/qa-ui01-lote02-segmentacion/browser.qa.ts",".github/qa/qa-ui01-lote02-segmentacion/playwright.config.ts",".github/qa/qa-ui01-lote02-segmentacion/verify.py"])
def need(ok,label):
    if not ok: raise SystemExit("QA_SEGMENTACION_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def gh(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPO}/{path}"],text=True))
def plan():
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","runner identity")
    head=os.environ["GITHUB_SHA"]
    need(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==FAILED and
         git("rev-parse",FAILED+"^")==PARENT and gh("branches/qa")["commit"]["sha"]==head,"source chain")
    need(set(git("diff","--name-only",PARENT,FAILED).splitlines())==FILES,"original exact changeset")
    need(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY,"exact recovery changeset")
    subprocess.check_call(["git","diff","--check",FAILED,head])
    runtime={"frontend/src/app/features/clientes/clientes-list.component.scss","frontend/src/styles.scss"}
    need(set(git("diff","--name-only",PARENT,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md").splitlines())==runtime,"only client presentation changed")
    original_global=git("show",FAILED+":frontend/src/styles.scss")
    current_global=git("show",head+":frontend/src/styles.scss")
    anchor="@media print {"
    need(original_global.count(anchor)==current_global.count(anchor)==1 and
         current_global.split(anchor)[1]==original_global.split(anchor)[1] and
         current_global.split(anchor)[0].startswith(original_global.split(anchor)[0]),"scoped global style append")
    failed=gh(f"actions/runs/{FAILED_RUN}")
    need(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["status"]=="completed" and
         failed["conclusion"]=="failure" and failed["run_attempt"]==1 and failed["event"]=="push","causal failure")
    previous=gh(f"actions/runs/{FAILED_RUN}/jobs?per_page=100")
    need(previous["total_count"]==len(previous["jobs"])==1 and previous["jobs"][0]["id"]==FAILED_JOB and
         previous["jobs"][0]["conclusion"]=="failure","failed job")
    steps={s["name"]:s["conclusion"] for s in previous["jobs"][0]["steps"]}
    need(all(steps.get(k)=="success" for k in (
        "Procedencia y conservación de las aprobaciones LIVE","Scope y credenciales desechables",
        "Preparar API y MySQL aislado","Preparar navegador y frontend local")) and
         steps.get("Ejecutar exclusivamente la integración de segmentación")=="failure" and
         steps.get("Conservar evidencia del caso dirigido")=="skipped","exact failed step")
    log=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{FAILED_JOB}/logs"],text=True)
    need("QA_LOTE02_SEGMENTACION_PLAN=PASS preserved_live=5 preserved_local=32 pending=1" in log and
         "Expected: <= 2" in log and "Received:    21" in log and
         "Timeout 15000ms exceeded while waiting on the predicate" in log and
         "150 |" in log and "toBeLessThanOrEqual(2)" in log,"confirmed geometry failure")
    print("QA_LOTE02_SEGMENTACION_RECOVERY=PASS prior_overflow=21 tolerance=2")
    run=gh(f"actions/runs/{RUN}")
    need(run["head_sha"]==PARENT and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]=="success" and run["run_attempt"]==1,"LIVE causal closure")
    jobs=gh(f"actions/runs/{RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"])==3 and
         {j["id"]:j["conclusion"] for j in jobs["jobs"]}=={146963153740:"success",146963454387:"success",146964098013:"success"},"LIVE jobs")
    artifacts=gh(f"actions/runs/{RUN}/artifacts?per_page=100")["artifacts"]
    need(any(a["id"]==16101439131 and not a["expired"] and a["digest"]=="sha256:5c6bb03425f95ca457523a51d1014da5ea9137cd438dabb94f82b3801d2f81c7" for a in artifacts),"LIVE report")
    print("QA_LOTE02_SEGMENTACION_PLAN=PASS preserved_live=5 preserved_local=32 pending=1 layout_recovery=YES")
def junit(path):
    cases=list(ET.parse(path).iter("testcase"))
    need(len(cases)==1 and cases[0].attrib.get("name")=="QA-UI-01 lote 02: integración real de clasificaciones y segmentación","exact one case")
    need(all(cases[0].find(k) is None for k in ("failure","error","skipped")),"no failures or omissions")
    print("QA_LOTE02_SEGMENTACION_CLOSURE=PASS cases=1")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    else:raise SystemExit("Invalid mode")
