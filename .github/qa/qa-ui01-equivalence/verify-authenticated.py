"""QA-only authenticated LIVE continuation after the owner configured the existing test account."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity, stable
from qa_ui01_live_identity import REPOSITORY, git, require

BASE="79a86fabe8f4d760b64320c436ff19e6600f249e"
FILES=frozenset([".github/qa/qa-ui01-equivalence/verify-authenticated.py",".github/workflows/qa-ui01-equivalence-authenticated.yml","docs/evidencias/QA_UI_01_FORMULARIOS_DOCUMENTOS_PROVEEDOR_2026-12-03.md","docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
BROWSER=".github/qa/qa-ui01-equivalence/browser.mjs"
RUN=47128255037
PRIOR=47125718093
RESIDUAL=47025892137
BLOCKED=47121307002
RETRIED={"supplier-form facturas Editar","supplier-form notas Editar"}
FORMS={"supplier-form "+d+" "+a for d in ("facturas","devoluciones","notas") for a in ("Crear","Editar","Identificador")}

def scope():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPOSITORY
            and os.environ.get("GITHUB_REF")=="refs/heads/qa"
            and os.environ.get("GITHUB_EVENT_NAME")=="push"
            and os.environ.get("GITHUB_RUN_ATTEMPT")=="1"
            and os.environ.get("GITHUB_WORKFLOW")=="QA - Equivalencia LIVE autenticada","QA authenticated continuation only")
    head=os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}",head) is not None and git("rev-parse","HEAD")==head
            and git("rev-parse","HEAD^")==BASE,"Exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"Exact QA changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE,head,("frontend","backend",*GUARDS,BROWSER,
                         ".github/qa/qa_catalog_recovery.py",
                         ".github/qa/qa_ui01_live_identity.py",
                         ".github/qa/qa_v9_transport.py",
                         ".github/qa/qa-ui01-supplier-forms",
                         ".github/workflows/qa-ui01-supplier-forms-retry.yml"))
    require(api("branches/qa")["commit"]["sha"]==head,"QA HEAD changed")
    return head

def run_check(run_id,sha,conclusion,expected_jobs=None):
    run=api(f"actions/runs/{run_id}")
    require(run["head_sha"]==sha and run["head_branch"]=="qa" and run["status"]=="completed"
            and run["conclusion"]==conclusion and run["run_attempt"]==1 and run["event"]=="push",
            "Exact historical run "+str(run_id))
    jobs=api(f"actions/runs/{run_id}/jobs?per_page=100")
    require(jobs["total_count"]==len(jobs["jobs"]),"Complete historical jobs")
    result={j["id"]:j for j in jobs["jobs"]}
    if expected_jobs is not None:
        require({i:j["conclusion"] for i,j in result.items() if j["conclusion"]!="skipped"}==expected_jobs,
                "Exact historical job results "+str(run_id))
    return result

def artifact(run_id,sha,aid,digest):
    a=api(f"actions/artifacts/{aid}")
    require(not a["expired"] and a["digest"]=="sha256:"+digest
            and a["workflow_run"]["id"]==run_id and a["workflow_run"]["head_sha"]==sha
            and a["workflow_run"]["head_branch"]=="qa","Exact historical artifact "+str(aid))
    return a

def junit(run_id,sha,aid,digest,filename,expected,failed):
    artifact(run_id,sha,aid,digest)
    blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{aid}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==digest,"JUnit artifact bytes")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        files=z.namelist()
        require(len(files)==1 and files[0].endswith(filename),"Exact JUnit file")
        cases=list(ET.fromstring(z.read(files[0])).iter("testcase"))
    require(len(cases)==len(expected) and {c.attrib["name"] for c in cases}==expected,"Exact JUnit case set")
    require(all(c.find("error") is None and c.find("skipped") is None for c in cases),"No omitted/error cases")
    require({c.attrib["name"] for c in cases if c.find("failure") is not None}==failed,"Exact JUnit outcomes")

def plan():
    head=scope()
    run_check(RUN,BASE,"success",{144330533787:"success",144330735314:"success",144333251979:"success"})
    prior_sha="85b0adfa3222f21a36490f8d0fb0a9d728f7e94a"
    run_check(PRIOR,prior_sha,"failure",{144321426627:"success",144321624473:"success",
              144321624596:"success",144321624639:"success",144321624742:"failure",
              144321625000:"success",144324050770:"failure",144326840823:"failure"})
    equivalent(prior_sha,head,("frontend","backend",*GUARDS))
    junit(PRIOR,prior_sha,15732377929,"55b622cd7a77c8e3a8f8dc777f4a05b61daafa73938d18e9b8998ac2614fd7d8",
          "qa-supplier-forms-results.xml",FORMS,RETRIED)
    junit(RUN,BASE,15734467532,"1d6ea0a6b11063b685693a2c418d827f349cf0d883bc16e3af7fbdaa38f6f366",
          "qa-supplier-forms-results.xml",RETRIED,set())
    residual_sha="2dd9bff2d15b170210f3f4a608325b536977b643"
    run_check(RESIDUAL,residual_sha,"success",{143978583842:"success",143978686247:"success",143980245902:"success"})
    artifact(RESIDUAL,residual_sha,15681576721,"2c4162b5ae09f2770064268f393c8543540effb026b8f809fc06647af7ba49c1")
    equivalent(residual_sha,head,("backend",*GUARDS,BROWSER))
    previous=run_check(BLOCKED,"a8b605e24517b1b16b6962ba1510d33ecbea214c","success")
    live=previous[144306007348]
    steps={s["name"]:s["conclusion"] for s in live["steps"]}
    require(live["conclusion"]=="success"
            and steps.get("Comprobar referencias QA sin revelar valores")=="success"
            and steps.get("Nueve interfaces autenticadas sin mutaciones de negocio")=="skipped"
            and steps.get("Distinguir prueba aprobada de prueba no ejecutada")=="success",
            "Historical LIVE authenticated stage was not executed")
    print("QA_LIVE_AUTH_CONTINUATION_CAUSAL=PASS supplier_forms=9 residual_local=9 no_repeat=YES",flush=True)

def snapshot():
    head=scope()
    pair=stable(head)
    require(pair[1]==head,"Exact QA frontend")
    path=Path(os.environ["RUNNER_TEMP"])/"qa-ui01-authenticated-pair.json"
    path.write_text(json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print(f"QA_LIVE_AUTH_IDENTITY=PASS backend={pair[0]} frontend={pair[1]}",flush=True)

def finish():
    head=scope()
    path=Path(os.environ["RUNNER_TEMP"])/"qa-ui01-authenticated-pair.json"
    saved=json.loads(path.read_text(encoding="utf-8"))
    require(saved["head"]==head and saved["pair"][1]==head
            and tuple(saved["pair"])==identity(head),"Served QA identity changed during authenticated browser checks")
    print("QA_LIVE_AUTH_IDENTITY_STABLE=PASS",flush=True)

if __name__=="__main__":
    commands={"plan":plan,"snapshot":snapshot,"finish":finish}
    require(len(sys.argv)==2 and sys.argv[1] in commands,"Unknown operation")
    commands[sys.argv[1]]()
