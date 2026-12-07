"""Recuperación exclusiva de integración de clientes; QA manual."""
import json, os, subprocess, sys, xml.etree.ElementTree as ET
REPO="solqaryn/Solqaryn"
PARENT="31fe4696665136b234166cd70e23b01d03a5fecd"
RUN=47915230531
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
    need(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==PARENT and
         gh("branches/qa")["commit"]["sha"]==head,"source chain")
    need(set(git("diff","--name-only",PARENT,head).splitlines())==FILES,"exact changeset")
    subprocess.check_call(["git","diff","--check",PARENT,head])
    subprocess.check_call(["git","diff","--exit-code",PARENT,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md"])
    run=gh(f"actions/runs/{RUN}")
    need(run["head_sha"]==PARENT and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]=="success" and run["run_attempt"]==1,"LIVE causal closure")
    jobs=gh(f"actions/runs/{RUN}/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"])==3 and
         {j["id"]:j["conclusion"] for j in jobs["jobs"]}=={146963153740:"success",146963454387:"success",146964098013:"success"},"LIVE jobs")
    artifacts=gh(f"actions/runs/{RUN}/artifacts?per_page=100")["artifacts"]
    need(any(a["id"]==16101439131 and not a["expired"] and a["digest"]=="sha256:5c6bb03425f95ca457523a51d1014da5ea9137cd438dabb94f82b3801d2f81c7" for a in artifacts),"LIVE report")
    print("QA_LOTE02_SEGMENTACION_PLAN=PASS preserved_live=5 preserved_local=32 pending=1")
def junit(path):
    cases=list(ET.parse(path).iter("testcase"))
    need(len(cases)==1 and cases[0].attrib.get("name")=="QA-UI-01 lote 02: integración real de clasificaciones y segmentación","exact one case")
    need(all(cases[0].find(k) is None for k in ("failure","error","skipped")),"no failures or omissions")
    print("QA_LOTE02_SEGMENTACION_CLOSURE=PASS cases=1")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="junit":junit(sys.argv[2])
    else:raise SystemExit("Invalid mode")
