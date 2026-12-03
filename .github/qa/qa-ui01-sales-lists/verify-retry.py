"""Recover only the two failed commercial cases and 17 unfinished visual cases."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

BASE = "b0fab09712aa75b60776b5f755e0cd8083c3d3ae"
FILES = set([".github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts",".github/qa/qa-ui01-sales-lists/verify-retry.py",".github/workflows/qa-ui01-sales-lists-retry.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
PARENT = "bd617c1dd3ff4ecf2e75ebfe61e2c52a202faa92"
REPAIR_FILES = set([".github/qa/qa-ui01-sales-lists/verify-retry.py",".github/workflows/qa-ui01-sales-lists-retry.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","CHANGELOG_AI.md"])
RUN = 47189015610
ARTIFACT = 15765728135
DIGEST = "52915d4c1988a7a334b47db48d977dc24e8f4751122c54a5acffcc6400a17cd7"

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_SALES_LIST_RETRY_BLOCKED: "+label)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=90))

CSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
PASS_LINE = re.compile(r"^\S+\s+✓\s+(\d+)\s+(e2e/.+?)\s+\([^)]+\)[ \t]*$", re.M)
LAST_VISUAL = "e2e/superficies-institucionales.spec.ts:106:7 › QA visual: tarjetas de compras y contabilidad 2048"

def validate_visual_log(raw):
    logs=CSI.sub("",raw.decode("utf-8")).replace("\r\n","\n")
    done=PASS_LINE.findall(logs)
    require("Running 105 tests using 1 worker" in logs
        and [int(n) for n,_ in done]==list(range(1,89))
        and len({title for _,title in done})==88
        and done[-1][1]==LAST_VISUAL,"exact 88 prior passed visual results")

def self_test():
    lines=["2026-12-03T19:51:45.1406338Z Running 105 tests using 1 worker"]
    lines += [f"2026-12-03T19:52:00.0000000Z   \x1b[32m✓\x1b[0m   {i} e2e/fixture.spec.ts:1:1 › case {i} (1.0s)" for i in range(1,88)]
    lines += ["2026-12-03T19:55:54.8166642Z   ✓   88 "+LAST_VISUAL+" (3.7s)"]
    def encoded(items):
        return ("\n".join(items)+"\n").encode("utf-8")
    validate_visual_log(encoded(lines))
    validate_visual_log(encoded(lines).replace(b"\n",b"\r\n"))
    negatives=[lines[:-1],lines[:40]+lines[41:],lines+[lines[-1]],lines[:1]+[lines[1].replace("case 1","case 2")]+lines[2:],lines[:-1]+[lines[-1].replace("2048","2400")],lines[1:]]
    for bad in negatives:
        try:
            validate_visual_log(encoded(bad))
        except RuntimeError:
            continue
        raise RuntimeError("visual log self-test accepted invalid evidence")
    print("QA_VISUAL_LOG_SELF_TEST=PASS cases=8",flush=True)

def main():
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Recuperacion dirigida de listados comerciales","QA identity")
    head=os.environ["GITHUB_SHA"]
    require(git("rev-parse","HEAD")==head and git("rev-parse","HEAD^")==PARENT and git("rev-parse","HEAD^^")==BASE and api("branches/qa")["commit"]["sha"]==head,"exact parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact test-only changeset")
    require(set(git("diff","--name-only",PARENT,head).splitlines())==REPAIR_FILES,"exact ANSI reader repair")
    subprocess.check_call(["git","diff","--check",BASE,head])
    subprocess.check_call(["git","diff","--check",PARENT,head])
    require(git("rev-parse",PARENT+":.github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts")
        ==git("rev-parse",head+":.github/qa/qa-ui01-sales-lists/qa-sales-lists.qa.ts"),"functional test unchanged")
    require(git("rev-parse",BASE+":frontend")==git("rev-parse",head+":frontend")
        and git("rev-parse",BASE+":backend")==git("rev-parse",head+":backend"),"unchanged runtime")
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="cancelled" and run["run_attempt"]==1 and run["event"]=="push","prior cancelled run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==22,"complete previous jobs")
    approved={144548967154,144549165527,144549165655,144549165884}
    require(all(jobs[i]["conclusion"]=="success" for i in approved)
        and jobs[144549165676]["conclusion"]=="failure" and jobs[144552327762]["conclusion"]=="failure"
        and jobs[144549165738]["conclusion"]=="cancelled","preserved and failed gates")
    front={s["name"]:s["conclusion"] for s in jobs[144549165738]["steps"]}
    require(all(front.get(n)=="success" for n in ("Run npm run lint","Regresión de listados comerciales de venta",
        "Compilación de producción con evidencia de tamaño","Verificar presupuestos y diagnóstico de contribuciones",
        "Run node scripts/validate-environment-routing.mjs","Instalar Chromium para regresión dirigida de Storefront"))
        and front.get("Regresión QA visual de storefront y módulos institucionales")=="cancelled","only cancelled visual step")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior JUnit provenance")
    blob=subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90)
    require(hashlib.sha256(blob).hexdigest()==DIGEST,"exact prior JUnit digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist()==["qa-sales-lists-results.xml"],"JUnit member")
        root=ET.fromstring(archive.read(archive.namelist()[0]))
    cases={c.get("name"):c for c in root.iter("testcase")}
    require(root.get("tests")=="3" and root.get("failures")=="1" and root.get("errors")=="1"
        and root.get("skipped")=="0" and set(cases)=={"sales-list cotizaciones","sales-list pedidos","sales-list devoluciones"},"exact original cases")
    c=cases["sales-list cotizaciones"]
    require(all(c.find(k) is None for k in ("failure","error","skipped"))
        and "QA_SALES_LIST_COTIZACIONES=PASS recovery=PASS filter=PASS rbac=PASS isolation=PASS widths=16 paging=PASS" in (c.findtext("system-out") or "").splitlines(),"quotation certified")
    require(cases["sales-list pedidos"].find("error").get("type")=="TimeoutError"
        and cases["sales-list devoluciones"].find("failure").get("type")=="expect.toBeGreaterThan","exact failing causes")
    # Capture this one authenticated historical log as bytes; never forward
    # terminal escape sequences or raw logs to the Actions console.
    raw=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/solqaryn/Solqaryn/actions/jobs/144549165738/logs"],timeout=90)
    validate_visual_log(raw)
    print("QA_SALES_LIST_RETRY_CAUSAL=PASS preserved_sales=1 preserved_visual=88 selected_sales=2 selected_visual=17",flush=True)

if __name__=="__main__":
    if sys.argv[1:]==["--self-test"]:
        self_test()
    elif not sys.argv[1:]:
        main()
    else:
        raise SystemExit("unexpected arguments")
