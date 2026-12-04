"""Recover the observed browser assertion; keep the entire application identical."""
import hashlib
import io
import json
import os
import re
import subprocess
import xml.etree.ElementTree as ET
import zipfile

BASE = "2e2eb71ed424d7eb1c2769493bf082e0ecfd2ac4"
ORIGINAL = "0c0b7340334aa25ace51c811084db7c9b28b8e8a"
FILES = set([".github/qa/qa-ui01-cxp-integral/qa-cxp-integral.qa.ts",".github/qa/qa-ui01-cxp-integral/verify-browser-retry.py",".github/qa/qa-ui01-cierre-plan.py",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ui01-cxp-integral.yml","docs/evidencias/QA_UI_01_CUENTAS_POR_PAGAR_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
RUN = 47375743420
ARTIFACT = 15861389572
DIGEST = "75dd4d6bee12660bb8f473050b34fef23b672f05f609d79dbca24aeed667972a"

def require(ok,label):
    if not ok:
        raise RuntimeError("QA_CXP_BROWSER_RETRY_BLOCKED: "+label)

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
        and git("rev-parse",BASE+"^").strip()==ORIGINAL and api("branches/qa")["commit"]["sha"]==head,"exact causal chain")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact browser repair")
    subprocess.check_call(["git","diff","--check",BASE,head])
    for tree in ("frontend","backend","scripts",".agents",".github/workflows/qa-ci.yml",
        ".github/qa/qa-ui01-cxp-integral/verify.py",".github/qa/qa-ui01-cxp-integral/verify-retry.py",
        ".github/qa/qa-ui01-cxp-integral/playwright.qa-cxp-integral.config.ts"):
        require(git("rev-parse",BASE+":"+tree)==git("rev-parse",head+":"+tree),"unchanged "+tree)
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="failure" and run["run_attempt"]==1 and run["event"]=="push","previous browser run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==21
        and {i for i,j in jobs.items() if j["conclusion"]=="success"}=={145190237147}
        and {i for i,j in jobs.items() if j["conclusion"]=="failure"}=={145190421583,145192958313,145193049646}
        and all(j["status"]=="completed" and j["conclusion"] in {"success","failure","skipped"} for j in jobs.values()),"previous exact job results")
    require(any(s["name"]=="Scope Lock QA y plan de pruebas" and s["conclusion"]=="success" for s in jobs[145190237147]["steps"]),"approved prior causal plan")
    previous=api("actions/runs/47211991288/jobs?per_page=100")
    prior={j["id"]:j for j in previous["jobs"]}
    require(previous["total_count"]==len(previous["jobs"])==len(prior)==23
        and {i for i,j in prior.items() if j["conclusion"]=="success"}=={144631527365,144631687062,144631687129,144631687135,144631687217}
        and {i for i,j in prior.items() if j["conclusion"]=="failure"}=={144631687032,144638933799,144639028647},"original approved gates")
    original_run=api("actions/runs/47211991288")
    require(original_run["head_sha"]==ORIGINAL and original_run["head_branch"]=="qa" and original_run["status"]=="completed"
        and original_run["run_attempt"]==1 and original_run["conclusion"]=="failure","original causal SHA")
    steps={s["name"]:s["conclusion"] for s in jobs[145190421583]["steps"]}
    require(all(steps.get(n)=="success" for n in ("Scope y credenciales desechables","Preparar API y MySQL aislado",
        "Compilacion de produccion y presupuestos del ajuste visual","Compilar y comprobar frontend local","Publicar evidencia individual de cierre"))
        and steps.get("Ejecutar exclusivamente cuentas por pagar")=="failure","preserve production build and locate browser failure")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","artifact provenance")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"artifact SHA256")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-cxp-integral-results.xml"],"exact JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases=list(root.iter("testcase"))
    require(root.get("tests")=="1" and root.get("skipped")=="0" and len(cases)==1
        and cases[0].get("name")=="cxp real paging detail recovery and operation identity"
        and cases[0].find("failure") is not None,"exact failed browser case")
    failure=cases[0].find("failure")
    diagnostic=re.sub(r"\x1b\[[0-9;]*m","",ET.tostring(failure,encoding="unicode"))
    require(all(x in diagnostic for x in ("mat-mdc-paginator-touch-target","toHaveCount","Expected: 4","Received: 1")),"observed auxiliary target count")
    print("QA_CXP_BROWSER_RETRY_CAUSAL=PASS prior_general=5 production_build=REUSED source=IDENTICAL selected_cases=1",flush=True)

if __name__=="__main__":
    main()
