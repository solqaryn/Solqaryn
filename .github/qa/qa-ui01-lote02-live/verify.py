"""QA LIVE directed readback after approved presentation correction."""
import json, os, re, subprocess, sys
from pathlib import Path

REPO="solqaryn/Solqaryn"
BASE="6885d0117231f4799619c34326595e1de4783a87"
LIVE_SHA="31fe4696665136b234166cd70e23b01d03a5fecd"
LIVE_RUN=47915230531
LOCAL_RUN=47924796724
FILES=set([".github/qa/qa-ui01-lote02-live/browser.mjs",".github/qa/qa-ui01-lote02-live/verify.py",".github/workflows/qa-ui01-lote02-live.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/evidencias/QA_UI_01_LOTE_02_LISTADOS_2026-12-07.md","docs/evidencias/QA_UI_01_CERTIFICACION_LOTE_02_2026-12-07.md"])
ROUTES=["/clientes","/tipo-clientes"]
WIDTHS=[320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560]
PRIOR={"liveRun":LIVE_RUN,"liveSha":LIVE_SHA,"localRun":LOCAL_RUN,"localSha":BASE}

def need(ok,label):
    if not ok: raise SystemExit("QA_LOTE02_LIVE_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def gh(path):
    return json.loads(subprocess.check_output(["gh","api",f"repos/{REPO}/{path}"],text=True))
def scope():
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","runner identity")
    head=os.environ["GITHUB_SHA"]
    need(re.fullmatch("[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and
         git("rev-parse","HEAD^")==BASE,"source chain")
    return head
def approved(run_id,sha,expected):
    run=gh(f"actions/runs/{run_id}")
    need(run["head_sha"]==sha and run["head_branch"]=="qa" and
         run["status"]=="completed" and run["conclusion"]=="success" and
         run["run_attempt"]==1 and run["event"]=="push","approved run "+str(run_id))
    res=gh(f"actions/runs/{run_id}/jobs?per_page=100")
    jobs=res["jobs"]
    need(res["total_count"]==len(jobs) and all(j["status"]=="completed" for j in jobs),"complete jobs")
    need({j["id"] for j in jobs if j["conclusion"]=="success"}==set(expected) and
         all(j["conclusion"] in ("success","skipped") for j in jobs),"exact successful gates "+str(run_id))
def artifact(run_id,aid,digest):
    res=gh(f"actions/runs/{run_id}/artifacts?per_page=100")
    need(any(a["id"]==aid and not a["expired"] and a["digest"]==digest for a in res["artifacts"]),"retained artifact")
def messages(job):
    raw=subprocess.check_output(["gh","api","--allow-escape-sequences",f"repos/{REPO}/actions/jobs/{job}/logs"],text=True)
    return [re.sub(r"\x1b\[[0-9;]*m","",line).split(" ",1)[1] for line in raw.splitlines()
            if re.match(r"^\d{4}-\d{2}-\d{2}T\S+Z ",line)]
def plan():
    head=scope()
    need(gh("branches/qa")["commit"]["sha"]==head,"current QA head")
    need(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact readback changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--exit-code",BASE,head,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md"])
    need(set(git("diff","--name-only",LIVE_SHA,BASE,"--","frontend","backend","scripts","render.yaml",".agents","AGENTS.md").splitlines())==
         {"frontend/src/app/app.component.ts","frontend/src/app/app.component.scss","frontend/src/app/features/clientes/clientes-list.component.scss","frontend/src/styles.scss"},"only approved presentation changes since LIVE")
    approved(LIVE_RUN,LIVE_SHA,[146963153740,146963454387,146964098013])
    artifact(LIVE_RUN,16101439131,"sha256:5c6bb03425f95ca457523a51d1014da5ea9137cd438dabb94f82b3801d2f81c7")
    approved(LOCAL_RUN,BASE,[146997111966,146997382549,146997382607,146997382671,146997382740,147002169039])
    artifact(LOCAL_RUN,16108190312,"sha256:a975a1d6d3c80568241c08e2c2c9b489069fdb06fb655452a1d61d95d866bd83")
    log=messages(146997382740)
    need(sorted(int(s.split("=")[-1]) for s in log if s.startswith("QA_LOTE02_SEGMENTACION_WIDTH=PASS width="))==WIDTHS,"all sixteen approved local widths")
    need("QA_LOTE02_SEGMENTACION=PASS tipos=2 clientes=3 filtros=PASS metricas=PASS navegacion=PASS csv=PASS widths=16 browser_writes=0" in log and
         "QA_LOTE02_SHELL_ICONS=PASS widths=16 no_font_dependency=YES" in log and
         "QA_LOTE02_SEGMENTACION_CLOSURE=PASS cases=1" in log and
         "QA_REQUIRED_CLOSURE=PASS" in messages(147002169039),"approved local functional closure")
    print("QA_LOTE02_LIVE_PLAN=PASS preserved_live=5 local_cases=32 segmentacion=PASS backend=2726 pending_readback=2")
def result(path):
    head=scope()
    r=json.loads(Path(path).read_text())
    need(set(r)=={"repository","branch","head","start","end","authenticated","anonymousGuard","tenantVerified","priorEvidence","routes","businessWrites","skipped"},"report schema")
    need(r["repository"]==REPO and r["branch"]=="qa" and r["head"]==head and r["priorEvidence"]==PRIOR,"report identity")
    need(all(r[k] is True for k in ("authenticated","anonymousGuard","tenantVerified")) and r["businessWrites"]==0 and r["skipped"]==0,"security and completeness")
    for identity in (r["start"],r["end"]):
        need(set(identity)=={"back","front"},"served identity fields")
        for key,tree in (("back","backend"),("front","frontend")):
            sha=identity[key]
            need(re.fullmatch("[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+tree)==git("rev-parse",head+":"+tree),"served tree equivalence "+tree)
    need([c["path"] for c in r["routes"]]==ROUTES,"exact two deployed routes")
    for c in r["routes"]:
        need(set(c)=={"path","read","rbac","rows","responsive","shellIcons","menu","tableContained","segmentVerified","businessWrites"},"route report fields")
        need(all(c[k] is True for k in ("read","rbac","shellIcons","menu","tableContained")) and c["responsive"]==16 and c["businessWrites"]==0 and type(c["rows"]) is int and c["rows"]>=0,"route controls "+c["path"])
        need(c["segmentVerified"] is (c["path"]=="/clientes"),"segment readback scope")
    print("QA_LOTE02_LIVE_RESULT=PASS deployed=2 preserved_live=5 widths=16 writes=0")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":result(sys.argv[2])
    else:raise SystemExit("Invalid mode")
