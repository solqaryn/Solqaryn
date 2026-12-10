"""Lote 12: recuperación causal de los controles aprobados y cierre LIVE de topología."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import zipfile

REPO = "solqaryn/Solqaryn"
SOURCE = "6d63d00303643d09eb7d4620423c13526a221ae9"
RUN = 48537210527
FAILED = "a3cbe877bb7812e9ea47ba332268db942e6a68f3"
FAILED_RUN = 48544838891
RECOVERY_FILES = set(["frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.html","frontend/src/app/features/almacenes/topologia-form-contexto.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts",".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote12-topologia.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-responsive-audit.yml",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
RECOVERY_FRONTEND = set(["frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.ts","frontend/src/app/features/ubicaciones-almacen/ubicacion-almacen-form.component.html","frontend/src/app/features/almacenes/topologia-form-contexto.spec.ts","frontend/e2e/qa-functional-interactions.qa.ts"])
WAREHOUSE_ROUTES = {"/almacenes/nuevo","/almacenes/1/editar"}
LOCATION_ROUTES = {"/ubicaciones-almacen/nueva","/ubicaciones-almacen/1/editar"}
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml",".github/workflows/qa-ci.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",".github/qa/qa-ui01-lote12-topologia.py"])
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
TARGETS = {"/almacenes/nuevo": "AUTH_BASE", "/almacenes/1/editar": "AUTH_FIXTURE",
           "/ubicaciones-almacen/nueva": "AUTH_BASE", "/ubicaciones-almacen/1/editar": "AUTH_FIXTURE"}
WIDTHS = {320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560}
JOBS = {
    149119592468: "plan",
    149119723455: "smoke / QA disponibilidad, aislamiento y smoke",
    149119723939: "sweep / Rutas y tema - 412,414,430,480",
    149119723954: "sweep / Rutas y tema - 320,360,375,390",
    149119723972: "sweep / Rutas y tema - 1920,2048,2400,2560",
    149119723993: "sweep / Rutas y tema - 768,1024,1280,1440",
    149119724089: "ci / Higiene y scope",
    149119724287: "ci / Backend Release y pruebas",
    149119724357: "ci / Frontend producción y routing",
    149130972768: "verify-required-closure",
}
ARCHIVES = {
    16403379144: ("qa-route-audit-2",14942,"770689609d403003a96276d9c9e766064484d2e995da9d378296ef5da8a7654a"),
    16403363598: ("qa-route-audit-1",14914,"3be8a6cbe6e2ece9bbd00c6fb6dd3e2db05c032c0638d4bdbd896805a19b0f4c"),
    16402774585: ("qa-route-audit-0",14913,"6dc1eccf1860023a484946bbfed2ca4610d3cdc0ac9f7bf88c18295c820ae3bd"),
    16401933365: ("qa-route-audit-3",14953,"3bfff9d6c3301167c74019af807d69eae4160dadb6ef2c2e6a189663c77d4017"),
    16402880732: ("qa-nuget-vulnerabilities",445,"b05174b4f502ee905d914f813df8be7d325dd417619bb502d9aa69133e43be71"),
}
def need(ok,label):
    if not ok:
        raise SystemExit("QA_LOTE12_NO_GO: "+label)
def git(*args):
    return subprocess.check_output(["git",*args],text=True).strip()
def api(path):
    return json.loads(subprocess.check_output(["gh","api","repos/"+REPO+"/"+path],text=True,timeout=90))
def log(jid):
    s=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/jobs/"+str(jid)+"/logs"],text=True,encoding="utf-8",timeout=90)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]","",s)
def scope():
    head=os.environ["GITHUB_SHA"]
    need(os.environ.get("CI")=="true" and os.environ.get("GITHUB_REPOSITORY")==REPO and
         os.environ.get("GITHUB_REF")=="refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME")=="push" and
         os.environ.get("GITHUB_RUN_ATTEMPT")=="1","strict QA scope")
    need(re.fullmatch(r"[a-f0-9]{40}",head) and git("rev-parse","HEAD")==head and
         git("rev-parse","HEAD^") in (SOURCE,FAILED),"causal head")
    return head
def causal_run(runid):
    run=api("actions/runs/"+str(runid))
    need(run["head_sha"]==SOURCE and run["head_branch"]=="qa" and run["status"]=="completed" and
         run["conclusion"]=="success" and run["run_attempt"]==1,"approved run "+str(runid))
    return run
def matrix_rows(sha):
    return {r.split(" | ")[0]:r for r in git("show",sha+":"+MATRIX).splitlines()
            if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|",r)}
def plan():
    head=scope()
    need(api("branches/qa")["commit"]["sha"]==head,"current QA head")
    recovery=git("rev-parse","HEAD^")==FAILED
    if recovery:
        need(git("rev-parse",FAILED+"^")==SOURCE and set(git("diff","--name-only",SOURCE,FAILED).splitlines())==FILES,
             "exact approved local ancestry")
        need(set(git("diff","--name-only",FAILED,head).splitlines())==RECOVERY_FILES,"exact recovery changeset")
        need(set(git("diff","--name-only",SOURCE,head,"--","frontend").splitlines())==RECOVERY_FRONTEND,
             "only affected location code and regression tests")
        failed=api("actions/runs/"+str(FAILED_RUN))
        need(failed["head_sha"]==FAILED and failed["head_branch"]=="qa" and failed["status"]=="completed" and
             failed["conclusion"]=="failure" and failed["run_attempt"]==1 and
             failed["path"]==".github/workflows/qa-ui01-cierre-unico.yml","failed causal run")
        jobs=api("actions/runs/"+str(FAILED_RUN)+"/jobs?per_page=100")
        need(jobs["total_count"]==len(jobs["jobs"]) and
             {j["id"]:j["conclusion"] for j in jobs["jobs"] if j["conclusion"]!="skipped"}==
             {149146114162:"success",149146502961:"failure",149148494869:"failure"} and
             all(j["status"]=="completed" for j in jobs["jobs"]),"exact prior job results")
        need("QA_LOTE12_LOCAL_EQUIVALENCE=PASS prior=48537210527 cases=612 widths=16" in log(149146114162),
             "approved local evidence")
        prior=log(149146502961)
        need(all(x in prior for x in ("QA_LOTE12_UNIT=PASS","QA_LOTE10_LIVE_IDENTITY=PASS","QA_LOTE10_LIVE_CONTEXT=PASS",
             "QA_LOTE10_LIVE=FAIL stage=/ubicaciones-almacen/nueva direct form")),"isolated location failure")
        for route in WAREHOUSE_ROUTES:
            widths={int(x) for x in re.findall(r"QA_LOTE10_LIVE_WIDTH=PASS scope="+re.escape(route)+r" width=(\d+)",prior)}
            need(widths==WIDTHS and "QA_LOTE12_LIVE_ROUTE=PASS route="+route+" widths=16 writes=0" in prior,
                 "preserved warehouse route "+route)
        print("QA_LOTE12_WAREHOUSES_EQUIVALENT=PASS routes=2 widths=16 prior=48544838891")
    else:
        need(set(git("diff","--name-only",SOURCE,head).splitlines())==FILES,"exact changeset")
        need(git("rev-parse",SOURCE+":frontend")==git("rev-parse",head+":frontend"),"unchanged frontend")
    subprocess.check_call(["git","diff","--check",SOURCE,head])
    for path in ("backend","Dockerfile","render.yaml","scripts",".agents","AGENTS.md"):
        need(git("rev-parse",SOURCE+":"+path)==git("rev-parse",head+":"+path),"unchanged "+path)
    ci=".github/workflows/qa-ci.yml"
    previous=git("show",SOURCE+":"+ci)
    old="        run: npm run test:unit -- --include=src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts"
    new="        run: npm run test:unit -- --include=src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts --include=src/app/features/almacenes/topologia-form-contexto.spec.ts"
    need(previous.count(old+"\n")==1,"original targeted step")
    expected_ci=previous.replace(old+"\n",new+"\n")
    if recovery:
        normal="--include=src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts --include=src/app/features/asientos-contables/asientos-contables.component.spec.ts"
        expanded="--include=src/app/features/ubicaciones-almacen/ubicaciones-almacen-list.component.spec.ts --include=src/app/features/almacenes/topologia-form-contexto.spec.ts --include=src/app/features/asientos-contables/asientos-contables.component.spec.ts"
        need(expected_ci.count(normal)==1,"standard regression step")
        expected_ci=expected_ci.replace(normal,expanded)
    need(git("show",head+":"+ci)==expected_ci,"only added targeted test to future CI")
    need(causal_run(RUN)["path"]==".github/workflows/qa-ui01-cierre-unico.yml","coordinated evidence")
    causal_run(48537210384)
    causal_run(48537210740)
    jobs=api("actions/runs/"+str(RUN)+"/jobs?per_page=100")
    need(jobs["total_count"]==len(jobs["jobs"]) and
         {j["id"]:j["name"] for j in jobs["jobs"] if j["conclusion"]=="success"}==JOBS and
         all(j["status"]=="completed" and j["conclusion"] in ("success","skipped") for j in jobs["jobs"]),
         "ten successful causal jobs")
    need("QA_REQUIRED_CLOSURE=PASS" in log(149130972768),"required closure")
    need("SOLQARYN PROJECT SCOPE GATE OK" in log(149119724089),"scope proof")
    need("105 passed (" in log(149119724357),"approved browser regression")
    need("Passed:  2740, Skipped:     0, Total:  2740" in log(149119724287),"backend regression")
    for jid,name in JOBS.items():
        if name.startswith("sweep /"):
            content=log(jid)
            need("QA_LOTE12_TOPOLOGIA_PERSISTIDA=PASS" in content and "153 passed (" in content,
                 "causal topology persist "+str(jid))
    listing=api("actions/runs/"+str(RUN)+"/artifacts?per_page=100")
    need(listing["total_count"]==len(listing["artifacts"]),"complete artifact list")
    actual={a["id"]:(a["name"],a["size_in_bytes"],a["digest"].removeprefix("sha256:"))
            for a in listing["artifacts"] if a["id"] in ARCHIVES and not a["expired"] and
            a["workflow_run"]["id"]==RUN and a["workflow_run"]["head_sha"]==SOURCE and a["workflow_run"]["head_branch"]=="qa"}
    need(actual==ARCHIVES,"pinned audit archives")
    seen=set()
    def vulnerabilities(value):
        if isinstance(value,dict):
            return bool(value.get("vulnerabilities")) or any(vulnerabilities(v) for v in value.values())
        return isinstance(value,list) and any(vulnerabilities(v) for v in value)
    for aid,(name,size,digest) in ARCHIVES.items():
        blob=subprocess.check_output(["gh","api","--allow-escape-sequences","repos/"+REPO+"/actions/artifacts/"+str(aid)+"/zip"],timeout=90)
        need(len(blob)==size and hashlib.sha256(blob).hexdigest()==digest,"verified archive "+name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            if name=="qa-nuget-vulnerabilities":
                need(z.namelist()==["qa-nuget-vulnerabilities.json"],"NuGet artifact")
                data=json.loads(z.read(z.namelist()[0]))
                need(isinstance(data.get("projects"),list) and bool(data["projects"]) and not vulnerabilities(data),"NuGet clean report")
                continue
            reports=[p for p in z.namelist() if p.rsplit("/",1)[-1]=="qa-route-audit.json"]
            need(len(reports)==4,"four widths "+name)
            for path in reports:
                data=json.loads(z.read(path))
                width=data["width"]
                need(data["sha"]==SOURCE and width in WIDTHS and width not in seen,"causal width")
                seen.add(width)
                rows=data["resultados"]
                targets=[r for r in rows if r["ruta"] in TARGETS]
                need(len(targets)==4 and {r["ruta"]:r["modo"] for r in targets}==TARGETS and
                     all(r["estado"]=="PASS" for r in rows) and all(bool(r["interfaz"]) for r in targets),"authenticated route states")
        print("QA_LOTE12_ARCHIVE=PASS "+name,flush=True)
    need(seen==WIDTHS,"sixteen widths")
    old_rows,new_rows=matrix_rows(SOURCE),matrix_rows(head)
    if recovery:
        warehouse_keys={"| `"+path+"`" for path in WAREHOUSE_ROUTES}
        need(len(old_rows)==len(new_rows)==150 and old_rows.keys()==new_rows.keys() and
             {k for k in old_rows if old_rows[k]!=new_rows[k]}==warehouse_keys and
             all(old_rows[k].endswith("| NO CERTIFICADA |") and new_rows[k].endswith("| CERTIFICADA |") for k in warehouse_keys) and
             sum(r.endswith("| CERTIFICADA |") for r in new_rows.values())==40 and
             all(new_rows["| `"+path+"`"].endswith("| NO CERTIFICADA |") for path in LOCATION_ROUTES),
             "only two independently accredited warehouses certified")
    else:
        need(len(old_rows)==150 and old_rows==new_rows and sum(r.endswith("| CERTIFICADA |") for r in new_rows.values())==38 and
             all(new_rows["| `"+path+"`"].endswith("| NO CERTIFICADA |") for path in TARGETS),"matrix unchanged")
    print("QA_LOTE12_LOCAL_EQUIVALENCE=PASS prior=48537210527 cases=612 widths=16")
def result(filename):
    head=scope()
    with open(filename,encoding="utf-8") as f:
        report=json.load(f)
    need(report["repository"]==REPO and report["branch"]=="qa" and report["head"]==head and
         report["authenticated"] is True and report["anonymousGuard"] is True and report["tenantVerified"] is True and
         report["businessWrites"]==0 and report["skipped"]==0,"authenticated report scope")
    for identity in (report["start"],report["end"]):
        for key,path in (("front","frontend"),("back","backend")):
            sha=identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}",sha) and git("rev-parse",sha+":"+path)==git("rev-parse",head+":"+path),"deployed identity "+path)
    routes=report["routes"]
    expected=LOCATION_ROUTES if git("rev-parse","HEAD^")==FAILED else set(TARGETS)
    need(len(routes)==len(expected) and {r["path"] for r in routes}==expected,"exact residual direct routes")
    for r in routes:
        path=r["path"]
        need(r["responsive"]==16 and r["businessWrites"]==0 and all(r[k] is True for k in
             ("readValidated","permissionControls","catalogsValidated","validationChecked","discarded")),"direct route "+path)
        locations=path.startswith("/ubicaciones-almacen/")
        if TARGETS[path]=="AUTH_BASE":
            need(type(r["ownerAvailable"]) is bool and r["confirmationCancelled"]==r["ownerAvailable"] and
                 r["parentsValidated"]==(locations and r["ownerAvailable"]),"real creation state "+path)
        else:
            need(all(r[k] is True for k in ("populated","gallery","confirmationCancelled","readback","invalidIdRejected","recovered")) and
                 r["ownerImmutable"]==locations and r["parentsValidated"]==locations,"real edit state "+path)
    print("QA_LOTE12_LIVE_RESULT=PASS routes="+str(len(expected))+" widths=16 writes=0")
if __name__=="__main__":
    if sys.argv[1:]==["plan"]:
        plan()
    elif len(sys.argv)==3 and sys.argv[1]=="result":
        result(sys.argv[2])
    else:
        raise SystemExit("Modo desconocido")
