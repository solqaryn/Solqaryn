"""QA-UI-01 /metodos-pago deployed read-only equivalence: strict scope and result."""
import json,os,re,subprocess,sys
from pathlib import Path
REPO="solqaryn/Solqaryn"
BASE="814f844444f9a7fc50cbf71fda4b8970851685b3"
FAILED_YAML_SHA="d307811b9ab9b5313f66089fc69684b5d7d3e553"
FAILED_YAML_RUN=47853132438
FAILED_LOGIN_SHA="502dcc2dd94cecbea1cd017e939db5a141d47dbb"
FAILED_LOGIN_RUN=47853352545
FAILED_RESPONSE_SHA="6596ac04ff533dce9260876ab936b56e3b6a334c"
FAILED_RESPONSE_RUN=47859526914
FAILED_ROW_SHA="c573c524a5bb720431d0452eee245a378a9a4284"
FAILED_ROW_RUN=47860246515
ROW_REPAIR_FILES={
".github/qa/qa-ui01-metodos-live/browser.mjs",
".github/qa/qa-ui01-metodos-live/verify.py",
"CHANGELOG_AI.md",
"docs/evidencias/QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md",
}
RESPONSE_REPAIR_FILES={
".github/qa/qa-ui01-metodos-live/browser.mjs",
".github/qa/qa-ui01-metodos-live/verify.py",
"CHANGELOG_AI.md",
"docs/evidencias/QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md",
}
LOGIN_REPAIR_FILES={
".github/qa/qa-ui01-metodos-live/browser.mjs",
".github/qa/qa-ui01-metodos-live/verify.py",
"CHANGELOG_AI.md",
"docs/evidencias/QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md",
}
REPAIR_FILES={
".github/workflows/qa-ui01-metodos-live.yml",
".github/qa/qa-ui01-metodos-live/verify.py",
"CHANGELOG_AI.md",
"docs/evidencias/QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md",
}
BASE_RUN=47851971468
FILES={
".github/qa/qa-ui01-metodos-live/browser.mjs",
".github/qa/qa-ui01-metodos-live/verify.py",
".github/workflows/qa-ui01-metodos-live.yml",
"docs/evidencias/QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md",
"docs/evidencias/QA_UI_01_CERTIFICACION_INTEGRAL_CATALOGOS_2026-12-07.md",
"docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
"docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md",
"CHANGELOG_AI.md",
}
def need(ok,msg):
    if not ok:raise RuntimeError("QA_UI01_METODOS_LIVE_NO_GO:"+msg)
def git(*args):return subprocess.check_output(["git",*args],text=True).strip()
def gh(route):return json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/"+route],text=True,timeout=40))
def plan():
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
      os.environ.get("GITHUB_REF")=="refs/heads/qa" and
      os.environ.get("GITHUB_EVENT_NAME")=="push" and
      os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and
      os.environ.get("GITHUB_WORKFLOW")=="QA - Equivalencia desplegada de MetodosPago","runner identity")
    head=os.environ["GITHUB_SHA"]
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and
      git("rev-parse","HEAD^")==FAILED_ROW_SHA and git("rev-parse",FAILED_ROW_SHA+"^")==FAILED_RESPONSE_SHA and git("rev-parse",FAILED_RESPONSE_SHA+"^")==FAILED_LOGIN_SHA and git("rev-parse",FAILED_LOGIN_SHA+"^")==FAILED_YAML_SHA and git("rev-parse",FAILED_YAML_SHA+"^")==BASE,"source parents")
    changed=set(git("diff","--name-only",BASE,head).splitlines())
    original=set(git("diff","--name-only",BASE,FAILED_YAML_SHA).splitlines())
    repair=set(git("diff","--name-only",FAILED_YAML_SHA,FAILED_LOGIN_SHA).splitlines())
    login_repair=set(git("diff","--name-only",FAILED_LOGIN_SHA,FAILED_RESPONSE_SHA).splitlines())
    response_repair=set(git("diff","--name-only",FAILED_RESPONSE_SHA,FAILED_ROW_SHA).splitlines())
    row_repair=set(git("diff","--name-only",FAILED_ROW_SHA,head).splitlines())
    need(original==FILES and changed==FILES,"original exact allowlist preserved")
    need(repair==REPAIR_FILES,"only YAML and documentation correction")
    need(login_repair==LOGIN_REPAIR_FILES,"login diagnostic correction only")
    need(response_repair==RESPONSE_REPAIR_FILES,"only precise stage diagnostics")
    need(row_repair==ROW_REPAIR_FILES,"only exact column comparison correction")
    failed=gh("actions/runs/"+str(FAILED_YAML_RUN))
    need(failed["head_sha"]==FAILED_YAML_SHA and failed["head_branch"]=="qa" and
      failed["status"]=="completed" and failed["conclusion"]=="failure" and
      failed["run_attempt"]==1,"original parser failure identity")
    failed_jobs=gh("actions/runs/"+str(FAILED_YAML_RUN)+"/jobs")
    need(failed_jobs["total_count"]==0 and failed_jobs["jobs"]==[],
      "parser failure was before any actual work")
    subprocess.check_call(["git","diff","--check",BASE,FAILED_YAML_SHA])
    subprocess.check_call(["git","diff","--check",FAILED_YAML_SHA,FAILED_LOGIN_SHA])
    subprocess.check_call(["git","diff","--check",FAILED_LOGIN_SHA,FAILED_RESPONSE_SHA])
    subprocess.check_call(["git","diff","--check",FAILED_RESPONSE_SHA,FAILED_ROW_SHA])
    subprocess.check_call(["git","diff","--check",FAILED_ROW_SHA,head])
    row_run=gh("actions/runs/"+str(FAILED_ROW_RUN))
    need(row_run["head_sha"]==FAILED_ROW_SHA and row_run["head_branch"]=="qa" and
      row_run["status"]=="completed" and row_run["conclusion"]=="failure" and
      row_run["run_attempt"]==1,"exact failed row assertion SHA")
    row_jobs=gh("actions/runs/"+str(FAILED_ROW_RUN)+"/jobs")
    names={j["name"]:j["conclusion"] for j in row_jobs["jobs"]}
    need(row_jobs["total_count"]==3 and names=={"plan":"success","live":"failure",
      "required-closure":"failure"},"previous failed row browser isolated")
    browser=Path(".github/qa/qa-ui01-metodos-live/browser.mjs").read_text(encoding="utf-8")
    need("td:nth-child(2) code" in browser and "td:nth-child(3) strong" in browser and
      "exact method code cells" in browser and "exact method name cells" in browser and
      "businessWrites===0" in browser,"exact persisted row identities and zero writes")
    response_run=gh("actions/runs/"+str(FAILED_RESPONSE_RUN))
    need(response_run["head_sha"]==FAILED_RESPONSE_SHA and response_run["head_branch"]=="qa"
      and response_run["status"]=="completed" and response_run["conclusion"]=="failure"
      and response_run["run_attempt"]==1,"prior failed response provenance")
    prior=gh("actions/runs/"+str(FAILED_RESPONSE_RUN)+"/jobs")
    stages={j["name"]:j["conclusion"] for j in prior["jobs"]}
    need(prior["total_count"]==3 and stages=={"plan":"success","live":"failure",
      "required-closure":"failure"},"previous result not falsely certified")
    browser=Path(".github/qa/qa-ui01-metodos-live/browser.mjs").read_text(encoding="utf-8")
    need("QA_METODOS_LIVE_STAGE=login_response" in browser and
      "QA_METODOS_LIVE_STAGE=methods_get" in browser and
      "check(response.status()===200,'authentication HTTP '+response.status())" in browser
      and "businessWrites===0" in browser,"auth and no-business-write gates remain")
    login_run=gh("actions/runs/"+str(FAILED_LOGIN_RUN))
    need(login_run["head_sha"]==FAILED_LOGIN_SHA and login_run["head_branch"]=="qa" and
      login_run["status"]=="completed" and login_run["conclusion"]=="failure" and
      login_run["run_attempt"]==1,"prior login failure SHA and status")
    login_jobs=gh("actions/runs/"+str(FAILED_LOGIN_RUN)+"/jobs")
    by_name={x["name"]:x for x in login_jobs["jobs"]}
    need(login_jobs["total_count"]==3 and set(by_name)=={"plan","live","required-closure"} and
      by_name["plan"]["conclusion"]=="success" and by_name["live"]["conclusion"]=="failure" and
      by_name["required-closure"]["conclusion"]=="failure","only LIVE was negative")
    test=Path(".github/qa/qa-ui01-metodos-live/browser.mjs").read_text(encoding="utf-8")
    need("check(response.status()===200,'authentication HTTP '+response.status())" in test and
      "await page.waitForFunction(() =>" in test and
      "envelope?.success===true" in test and
      "await expect(page.locator('nav[aria-label=" in test,
      "authentication response and tenant guard preserved")
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts",".agents","AGENTS.md","docs/PROJECT_SCOPE_LOCK.md"])
    p=gh("actions/runs/"+str(BASE_RUN))
    need(p["head_sha"]==BASE and p["head_branch"]=="qa" and
      p["status"]=="completed" and p["conclusion"]=="success" and p["run_attempt"]==1,
      "only deploy after full local RBAC certification")
    jobs=gh("actions/runs/"+str(BASE_RUN)+"/jobs")
    names={j["name"]:j for j in jobs["jobs"]}
    need(jobs["total_count"]==3 and len(names)==3 and
      set(names)=={"plan","Cierre dirigido de cinco rutas y permisos financieros","required-closure"} and
      all(j["conclusion"]=="success" for j in jobs["jobs"]),"all prior jobs green")
    m=Path("docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md").read_text(encoding="utf-8")
    tick=chr(96)
    for route in ("colores","tallas","marcas","modelos"):
      matches=[x for x in m.splitlines() if x.startswith("| "+tick+"/"+route+tick+" |")]
      need(len(matches)==1 and matches[0].endswith("| CERTIFICADA |"),"four catalogs "+route)
    need(any(x.startswith("| "+tick+"/metodos-pago"+tick+" |") and x.endswith("| NO CERTIFICADA |")
      for x in m.splitlines()),"fifth route no premature certificate")
    print("QA_UI01_METODOS_LIVE_PLAN=PASS catalog_routes=4 local_RBAC=PASS frontend_backend_unchanged=YES",flush=True)
def result(path):
    r=json.loads(Path(path).read_text(encoding="utf-8"))
    required={"repository","branch","head","frontendSha","backendSha","authenticated","anonymousGuard",
      "tenantVerified","responsesFromQA","errorRecovery","viewports","displayedRows",
      "crossLayerStable","businessWrites","skipped"}
    need(set(r)==required,"report fields must not contain records/secrets")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==os.environ["GITHUB_SHA"],"qa identity")
    need(all(re.fullmatch("[a-f0-9]{40}",r[x]) for x in ("frontendSha","backendSha")),"served git IDs")
    need(all(r[x] is True for x in ("authenticated","anonymousGuard","tenantVerified","responsesFromQA","errorRecovery","crossLayerStable")),"functional controls")
    need(r["viewports"]==16 and isinstance(r["displayedRows"],int) and r["displayedRows"]>=0 and
      r["businessWrites"]==0 and r["skipped"]==0,"no omissions or business writes")
    print("QA_UI01_METODOS_LIVE_RESULT=PASS width=16 reads=REAL mutations=0",flush=True)
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("usage: verify.py plan|result FILE")
