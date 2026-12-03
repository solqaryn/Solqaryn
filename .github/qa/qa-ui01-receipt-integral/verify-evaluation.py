"""QA-only causal selection for supplier evaluations; preserve the exact receipt LIVE certificate."""
import hashlib
import io
import itertools
import json
import os
import re
import subprocess
import zipfile

BASE = "a971b395f9bfadb138d3b48532769d5d06dd765a"
RETRY_BASE = "8f1b8ed9e3096f22d5a318f61c6dcd610f5265e6"
RETRY_FILES = set([".github/workflows/qa-ui01-receipt-integral.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-evaluation.py","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
RUN = 47172745743
ARTIFACT = 15758178443
DIGEST = "c5024eb21eb629ef8bf16ec109104ced30d69c92e8868c5ca5a974ec12003e33"
FILES = set(["frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts","frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.spec.ts",".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts",".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh",".github/workflows/qa-ui01-receipt-integral.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-receipt-integral/verify-evaluation.py","docs/evidencias/QA_UI_01_RECEPCIONES_COMPRA_2026-12-03.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md","CHANGELOG_AI.md"])
GUARD = ".github/qa/qa-ui01-receipt-integral/select-receipt-case.sh"
SUITE = ".github/qa/qa-ui01-receipt-integral/qa-receipt-integral.qa.ts"
CASE = "evaluation populated list detail and generation"
EXPECTED = {
    "sha": BASE, "environment": "QA", "anonymousRoutes": 1, "viewports": 16,
    "businessWrites": 0, "catalogRecovery": "PASS", "inconsistentPage": "PASS",
    "catalog": "EMPTY", "warehouses": "POPULATED",
    "laterPage": "NOT_RUN_NO_APPROVED_ORDER", "orderBalance": "NOT_RUN_NO_APPROVED_ORDER",
    "balanceRecovery": "NOT_RUN_NO_APPROVED_ORDER", "cancel": "PASS",
}

def require(ok, label):
    if not ok:
        raise RuntimeError("QA_EVALUATION_BLOCKED: " + label)

def validate_artifact(blob):
    require(hashlib.sha256(blob).hexdigest() == DIGEST, "prior report digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        require(z.namelist() == ["qa-receipt-form-live-results.json"], "exact report member")
        report = json.loads(z.read(z.namelist()[0]))
    require(report == EXPECTED, "exact proven and unavailable scopes")
    return report

def guard_self_test():
    env = {"CI":"true","GITHUB_REPOSITORY":"solqaryn/Solqaryn","GITHUB_REF":"refs/heads/qa",
           "GITHUB_EVENT_NAME":"push","GITHUB_RUN_ATTEMPT":"1"}
    keys = ("RECEIPT_LIST_ONLY","RECEIPT_FORM_ONLY","RECEIPT_ORDERS_RETRY_ONLY","RECEIPT_EVALUATION_ONLY")
    callers = ("QA - Cierre coordinado integral","QA - Recuperacion causal del catalogo de ordenes","Unknown")
    modes = {
        (callers[0],"true","false","false","false"): "receipt-list ",
        (callers[0],"false","true","false","false"): "receipt-form |receipt-integral Crear$",
        (callers[0],"false","false","false","false"): "receipt-integral ",
        (callers[1],"false","false","true","false"): "receipt-form catalogo completo de ordenes aprobadas$",
        (callers[0],"false","false","false","true"): CASE+"$",
    }
    count = 0
    for caller, *flags in itertools.product(callers, ("true","false",""), ("true","false",""), ("true","false",""), ("true","false","")):
        r = subprocess.run(["bash",GUARD],env={**env,"GITHUB_WORKFLOW":caller,**dict(zip(keys,flags))},capture_output=True,text=True,timeout=5)
        want = modes.get((caller,*flags))
        require((r.returncode==0)==(want is not None) and r.stdout==("" if want is None else want+"\n"), "scenario selection")
        count += 1
    for key,value in (("CI","false"),("GITHUB_REPOSITORY","other/repo"),("GITHUB_REF","refs/heads/dev"),("GITHUB_EVENT_NAME","workflow_dispatch"),("GITHUB_RUN_ATTEMPT","2")):
        r = subprocess.run(["bash",GUARD],env={**env,"GITHUB_WORKFLOW":callers[0],**dict(zip(keys,("false","false","false","true"))),key:value},capture_output=True,timeout=5)
        require(r.returncode!=0,"invalid identity "+key)
        count += 1
    print("QA_EVALUATION_SELECTOR_SELF_TEST=PASS cases="+str(count),flush=True)

def git(*args):
    return subprocess.check_output(["git",*args],text=True,timeout=60)

def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+path],text=True,timeout=60))

def verify_blocked_submission(head):
    require(git("rev-parse","HEAD^^").strip()==BASE,"original approved parent")
    require(set(git("diff","--name-only",BASE,RETRY_BASE).splitlines())==FILES,"original evaluation changeset")
    require(set(git("diff","--name-only",RETRY_BASE,head).splitlines())==RETRY_FILES,"syntax-only recovery changeset")
    path = ".github/workflows/qa-ui01-receipt-integral.yml"
    old = git("show",RETRY_BASE+":"+path)
    new = git("show",head+":"+path)
    require(old.count("Evaluaciones de proveedor: lista, detalle, generacion y permisos")==1
        and new==old.replace("Evaluaciones de proveedor: lista, detalle, generacion y permisos","Evaluaciones de proveedor - lista, detalle, generacion y permisos"),"workflow label only")
    for run_id, workflow_id, workflow_path in ((47177403563,437580407,".github/workflows/qa-ui01-cierre-unico.yml"),
            (47177399951,440003104,path)):
        r=api(f"actions/runs/{run_id}")
        require(r["head_sha"]==RETRY_BASE and r["head_branch"]=="qa" and r["status"]=="completed"
            and r["conclusion"]=="failure" and r["event"]=="push" and r["run_attempt"]==1
            and r["workflow_id"]==workflow_id and r["path"]==workflow_path,"exact rejected submission")
        j=api(f"actions/runs/{run_id}/jobs?per_page=100")
        a=api(f"actions/runs/{run_id}/artifacts")
        require(j["total_count"]==0 and not j["jobs"] and a["total_count"]==0 and not a["artifacts"],"no job or evidence was created")
    print("QA_EVALUATION_WORKFLOW_RECOVERY=PASS previous_jobs=0",flush=True)

def main():
    head = os.environ["GITHUB_SHA"]
    require(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")=="solqaryn/Solqaryn"
        and os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push"
        and os.environ.get("GITHUB_RUN_ATTEMPT")=="1" and os.environ.get("GITHUB_WORKFLOW")=="QA - Cierre coordinado integral","QA identity")
    parent=git("rev-parse","HEAD^").strip()
    require(re.fullmatch(r"[0-9a-f]{40}",head) is not None and git("rev-parse","HEAD").strip()==head
        and parent in (BASE,RETRY_BASE) and api("branches/qa")["commit"]["sha"]==head,"exact parent and HEAD")
    if parent==RETRY_BASE:
        verify_blocked_submission(head)
    require(set(git("diff","--name-only",BASE,head).splitlines())==FILES,"exact cumulative changeset")
    subprocess.check_call(["git","diff","--check",BASE,head])
    old=git("show",BASE+":"+SUITE)
    new=git("show",head+":"+SUITE)
    require(new.startswith(old) and new.count("test('"+CASE+"'")==1,"preserved eleven preceding scenarios")
    guard_self_test()
    run=api(f"actions/runs/{RUN}")
    require(run["head_sha"]==BASE and run["head_branch"]=="qa" and run["status"]=="completed" and run["conclusion"]=="success"
        and run["run_attempt"]==1 and run["event"]=="push","prior green LIVE run")
    result=api(f"actions/runs/{RUN}/jobs?per_page=100")
    jobs={j["id"]:j for j in result["jobs"]}
    require(result["total_count"]==len(result["jobs"])==len(jobs)==3 and set(jobs)=={144490252682,144490423369,144492392394}
        and all(j["status"]=="completed" and j["conclusion"]=="success" for j in jobs.values()),"prior exact jobs")
    for job_id,names in ((144490252682,("Scope Lock y recuperación causal",)),
        (144490423369,("Fijar identidad exacta antes del navegador","Recuperación autenticada del formulario sin escrituras","Comprobar estabilidad causal final","Publicar únicamente resultados sin datos de negocio")),
        (144492392394,("Cierre obligatorio del alcance LIVE",))):
        steps={s["name"]:s["conclusion"] for s in jobs[job_id]["steps"]}
        require(all(steps.get(n)=="success" for n in names),"prior exact execution")
    a=api(f"actions/artifacts/{ARTIFACT}")
    require(not a["expired"] and a["digest"]=="sha256:"+DIGEST and a["workflow_run"]["id"]==RUN
        and a["workflow_run"]["head_sha"]==BASE and a["workflow_run"]["head_branch"]=="qa","prior artifact identity")
    validate_artifact(subprocess.check_output(["gh","api",f"repos/solqaryn/Solqaryn/actions/artifacts/{ARTIFACT}/zip"],timeout=90))
    print("QA_EVALUATION_CAUSAL=PASS receipt_live_preserved=YES selected_cases=1",flush=True)

if __name__=="__main__":
    main()
