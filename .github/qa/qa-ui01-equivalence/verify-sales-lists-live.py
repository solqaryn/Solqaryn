"""Validate the exact local evidence, then exercise the three LIVE lists read-only."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from qa_catalog_recovery import GUARDS, api, equivalent, identity, stable
from qa_ui01_live_identity import REPOSITORY, git, require

BASE = "a1c2663b032abcbc35b14b7a252f5345f7f20c39"
SOURCE = "b0fab09712aa75b60776b5f755e0cd8083c3d3ae"
FILES = frozenset([".github/qa/qa-ui01-equivalence/sales-lists-live.mjs",".github/qa/qa-ui01-equivalence/verify-sales-lists-live.py",".github/workflows/qa-ui01-sales-lists-live.yml","docs/evidencias/QA_UI_01_LISTADOS_VENTAS_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md","CHANGELOG_AI.md"])
RUN = 47198532032
APPROVED = {144583339688, 144583572400, 144583572673, 144586082643}
ARTIFACTS = (
    (15769379582, "58721d74e338f8d26cf93a7981645b801c017613d6e80a6c9dea7064d69cca66", "qa-sales-lists-results.xml"),
    (15771076950, "99adc83ba3a23226a1a9901b1212d1ce7eb6c2b816fff83363c09eacc2f44412", "phase7-e2e.xml"),
)
VISUAL = ({"QA visual: tarjetas de compras y contabilidad "+w for w in ("2400","2560")}
    | {"QA visual: costeo comercial, tabla y paginación "+w for w in
       ("320","360","390","414","480","768","1024","1280","1440","1920","2048","2400","2560")}
    | {"QA visual: tema de empresa en tarjetas y barra superior "+w for w in ("390","1440")})
MARKERS = {
    "sales-list pedidos": "QA_SALES_LIST_PEDIDOS=PASS recovery=PASS filter=PASS rbac=PASS isolation=PASS widths=16 paging=PASS",
    "sales-list devoluciones": "QA_SALES_LIST_DEVOLUCIONES=PASS recovery=PASS filter=PASS rbac=PASS isolation=PASS widths=16 paging=NOT_RUN_SINGLE_PAGE",
}

def scope():
    require(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPOSITORY
        and os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push"
        and os.environ.get("GITHUB_RUN_ATTEMPT") == "1"
        and os.environ.get("GITHUB_WORKFLOW") == "QA - Validacion LIVE de listados comerciales", "QA-only authenticated reads")
    head = os.environ["GITHUB_SHA"]
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse","HEAD") == head
        and git("rev-parse","HEAD^") == BASE, "exact QA parent and HEAD")
    require(set(git("diff","--name-only",BASE,head).splitlines()) == FILES, "exact read-only changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    equivalent(BASE, head, ("frontend","backend",*GUARDS,
        ".github/qa/qa-ui01-sales-lists",".github/workflows/qa-ui01-sales-lists-retry.yml",
        ".github/qa/qa-ui01-equivalence/browser.mjs",".github/qa/qa_catalog_recovery.py",
        ".github/qa/qa_ui01_live_identity.py",".github/qa/qa_v9_transport.py"))
    equivalent(SOURCE, head, ("frontend","backend",*GUARDS))
    require(api("branches/qa")["commit"]["sha"] == head, "QA HEAD changed")
    return head

def parse_junit(blob,digest,member,expected,markers):
    require(hashlib.sha256(blob).hexdigest() == digest,"artifact digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        require(archive.namelist().count(member)==1,"exact JUnit member")
        root=ET.fromstring(archive.read(member))
    cases=list(root.iter("testcase"))
    require(root.get("tests")==str(len(expected)) and all(root.get(k)=="0" for k in ("failures","errors","skipped"))
        and len(cases)==len(expected) and {c.get("name") for c in cases}==expected
        and all(c.find(k) is None for c in cases for k in ("failure","error","skipped","flakyFailure","flakyError")), "exact approved JUnit cases")
    for case in cases:
        name=case.get("name")
        if name in markers:
            require(markers[name] in (case.findtext("system-out") or "").splitlines(),"commercial execution marker")

def plan():
    scope()
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed"
        and run["conclusion"]=="success" and run["run_attempt"]==1 and run["event"]=="push","previous successful retry")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==4 and set(jobs)==APPROVED
        and all(j["status"]=="completed" and j["conclusion"]=="success" for j in jobs.values()),"all four previous gates")
    for job_id,names in (
        (144583339688,("Scope Lock y recuperacion causal de resultados aprobados",)),
        (144583572400,("Scope y credenciales desechables","Ejecutar exclusivamente los dos casos fallidos","Publicar evidencia individual de cierre")),
        (144583572673,("Regresión QA visual de storefront y módulos institucionales",)),
        (144586082643,("Cierre obligatorio sin repetir aprobados",))):
        steps={s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"previous mandatory step")
    for artifact_id,digest,member in ARTIFACTS:
        artifact=api(f"actions/artifacts/{artifact_id}")
        require(not artifact["expired"] and artifact["digest"]=="sha256:"+digest
            and artifact["workflow_run"]["id"]==RUN and artifact["workflow_run"]["head_sha"]==BASE
            and artifact["workflow_run"]["head_branch"]=="qa","artifact provenance")
        blob=subprocess.check_output(["gh","api",f"repos/{REPOSITORY}/actions/artifacts/{artifact_id}/zip"],timeout=90)
        parse_junit(blob,digest,member,set(MARKERS) if artifact_id==ARTIFACTS[0][0] else VISUAL,
            MARKERS if artifact_id==ARTIFACTS[0][0] else {})
    print("QA_SALES_LISTS_LIVE_CAUSAL=PASS prior_sales=3 prior_visual=105 verified_new_junit=19",flush=True)

def snapshot():
    head=scope()
    pair=stable(head)
    require(pair[1]==head,"exact QA frontend")
    (Path(os.environ["RUNNER_TEMP"])/"qa-sales-lists-live-pair.json").write_text(
        json.dumps({"head":head,"pair":list(pair)}),encoding="utf-8")
    print("QA_SALES_LISTS_LIVE_IDENTITY=PASS backend="+pair[0]+" frontend="+pair[1],flush=True)

ROUTES={"cotizaciones":5,"pedidos":3,"devoluciones":3}
ROW_KEYS={"recovery","inconsistentPage","duplicate","population","paging","filters","populatedFilters","emptyFilters",
    "clearFilters","invalidSale","saleFilter","salePopulation","viewports"}

def validate_report(report,head):
    require(set(report)=={"sha","environment","anonymousRoutes","viewports","businessWrites","routes"}
        and report["sha"]==head and report["environment"]=="QA" and report["anonymousRoutes"]==3
        and report["viewports"]==16 and report["businessWrites"]==0
        and isinstance(report["routes"],dict) and set(report["routes"])==set(ROUTES),"exact safe LIVE report")
    for slug,count in ROUTES.items():
        row=report["routes"][slug]
        require(isinstance(row,dict) and set(row)==ROW_KEYS and row["viewports"]==16
            and all(row[k]=="PASS" for k in ("recovery","inconsistentPage","filters","clearFilters")),"mandatory route controls")
        require(row["population"] in {"EMPTY","POPULATED"} and row["duplicate"] in {"PASS","NOT_RUN_NO_RECORDS"},"observed population")
        require(row["paging"] in ({"NOT_RUN_NO_RECORDS"} if row["population"]=="EMPTY" else {"PASS","NOT_RUN_SINGLE_PAGE"}),"real pagination coverage")
        require(type(row["populatedFilters"]) is int and type(row["emptyFilters"]) is int
            and 0<=row["populatedFilters"]<=count and 0<=row["emptyFilters"]<=count
            and row["populatedFilters"]+row["emptyFilters"]==count,"all status filters exercised")
        if slug=="devoluciones":
            require(row["invalidSale"]==row["saleFilter"]=="PASS"
                and row["salePopulation"] in {"EMPTY","POPULATED"},"sale identifier filter")
        else:
            require(row["invalidSale"]==row["saleFilter"]==row["salePopulation"]=="NOT_APPLICABLE","sale filter only for returns")

def self_test():
    good={"sha":BASE,"environment":"QA","anonymousRoutes":3,"viewports":16,"businessWrites":0,"routes":{}}
    for slug,count in ROUTES.items():
        good["routes"][slug]={"recovery":"PASS","inconsistentPage":"PASS","duplicate":"NOT_RUN_NO_RECORDS",
            "population":"EMPTY","paging":"NOT_RUN_NO_RECORDS","filters":"PASS","populatedFilters":0,"emptyFilters":count,
            "clearFilters":"PASS","invalidSale":"PASS" if slug=="devoluciones" else "NOT_APPLICABLE",
            "saleFilter":"PASS" if slug=="devoluciones" else "NOT_APPLICABLE",
            "salePopulation":"EMPTY" if slug=="devoluciones" else "NOT_APPLICABLE","viewports":16}
    validate_report(good,BASE)
    populated=json.loads(json.dumps(good))
    for slug,count in ROUTES.items():
        populated["routes"][slug].update(population="POPULATED",duplicate="PASS",paging="PASS",
            populatedFilters=1,emptyFilters=count-1)
    populated["routes"]["devoluciones"]["salePopulation"]="POPULATED"
    validate_report(populated,BASE)
    negatives=[{"sha":"other"},{"environment":"DEV"},{"anonymousRoutes":2},{"viewports":15},{"businessWrites":1},{"routes":{}}]
    route_negatives=[{"recovery":"FAIL"},{"paging":"PASS"},{"duplicate":"SKIPPED"},{"populatedFilters":1},
        {"emptyFilters":True},{"saleFilter":"PASS"},{"viewports":15},{"extra":True}]
    failures=0
    for change in negatives:
        try: validate_report({**good,**change},BASE)
        except (RuntimeError,TypeError,KeyError): failures+=1
        else: raise RuntimeError("invalid report accepted")
    for change in route_negatives:
        bad=json.loads(json.dumps(good))
        bad["routes"]["cotizaciones"].update(change)
        try: validate_report(bad,BASE)
        except (RuntimeError,TypeError,KeyError): failures+=1
        else: raise RuntimeError("invalid route report accepted")
    print("QA_SALES_LISTS_LIVE_SELF_TEST=PASS cases="+str(2+failures),flush=True)

def finish():
    head=scope()
    saved=json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-sales-lists-live-pair.json").read_text(encoding="utf-8"))
    require(saved["head"]==head and saved["pair"][1]==head and tuple(saved["pair"])==identity(head),"QA served identity changed")
    report=json.loads((Path(os.environ["RUNNER_TEMP"])/"qa-sales-lists-live-results.json").read_text(encoding="utf-8"))
    validate_report(report,head)
    for slug,row in report["routes"].items():
        print("QA_SALES_LISTS_LIVE_RESULT "+slug+" "+" ".join(k+"="+str(row[k]) for k in
            ("population","paging","duplicate","populatedFilters","emptyFilters","salePopulation")),flush=True)
    print("QA_SALES_LISTS_LIVE_IDENTITY_STABLE=PASS",flush=True)

if __name__=="__main__":
    commands={"plan":plan,"snapshot":snapshot,"finish":finish,"self-test":self_test}
    require(len(sys.argv)==2 and sys.argv[1] in commands,"unknown operation")
    commands[sys.argv[1]]()
