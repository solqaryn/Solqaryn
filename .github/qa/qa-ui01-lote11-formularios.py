"""Lote 11: formularios de Productos, equivalencia local y evidencia LIVE."""
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile

REPO = "solqaryn/Solqaryn"
SOURCE = "c7a12c3727a80b9a1a00b3e5983c8a1351f1781a"
RUN = 48243440898
LIVE_FAILED = "e205d13c2a74025c34e8467b76d17363843d3e4c"
LIVE_FAILED_RUN = 48299267644
LIVE_REPAIR_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
MATRIX = "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"
FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",".github/qa/qa-ui01-lote11-formularios.py"])
TITLE = "QA-UI-01 lote 11: alta y edición de producto con existencia persistida"
PINNED = {
    16254958713: ("qa-lote11-form-retry-0", 461, "aed70f3272f63c6fc1ea06ca9455f482a9bedac47e4776f70ca446eb843b3d83"),
    16256410210: ("qa-lote11-form-retry-1", 464, "3911fa0edee12a391b91387c77400ee472e6c2c15863a7856762628d2d6c956d"),
    16256282212: ("qa-lote11-form-retry-2", 461, "68d8c71ab15c96973a2dac086e2e4d325ccdcd118e83d25d4cf4f3bc3f8a9545"),
    16256006544: ("qa-lote11-form-retry-3", 463, "50dd61a75149b954084e175ceb6827adac3f9250f26f842f7b3272b623d1e601"),
}
JOBS = {
    148095926946: "plan",
    148096069466: "sweep / Rutas y tema - 320,360,375,390",
    148096069478: "sweep / Rutas y tema - 412,414,430,480",
    148096069639: "sweep / Rutas y tema - 768,1024,1280,1440",
    148096069449: "sweep / Rutas y tema - 1920,2048,2400,2560",
    148100861713: "verify-required-closure",
}

def need(ok, label):
    if not ok:
        raise SystemExit("QA_LOTE11_FORM_NO_GO: " + label)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", "repos/" + REPO + "/" + path], text=True))

def scope():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "scope")
    need(re.fullmatch(r"[a-f0-9]{40}", head) is not None and git("rev-parse", "HEAD") == head and
         git("rev-parse", "HEAD^") in (SOURCE, LIVE_FAILED), "head and parent")
    return head

def plan():
    head = scope()
    need(api("branches/qa")["commit"]["sha"] == head, "live head")
    need(set(git("diff", "--name-only", SOURCE, head).splitlines()) == FILES, "exact cumulative changeset")
    if git("rev-parse", "HEAD^") == LIVE_FAILED:
        need(git("rev-parse", LIVE_FAILED + "^") == SOURCE and
             set(git("diff", "--name-only", LIVE_FAILED, head).splitlines()) == LIVE_REPAIR_FILES,
             "exact live recovery ancestry and changeset")
        failed = api("actions/runs/" + str(LIVE_FAILED_RUN))
        need(failed["head_sha"] == LIVE_FAILED and failed["head_branch"] == "qa" and
             failed["status"] == "completed" and failed["conclusion"] == "failure" and
             failed["run_attempt"] == 1 and failed["path"] == ".github/workflows/qa-ui01-cierre-unico.yml",
             "causal live failure")
        jobs = api("actions/runs/" + str(LIVE_FAILED_RUN) + "/jobs?per_page=100")
        expected = {148286883509: ("plan", "success"),
                    148287078376: ("lote11-live", "failure"),
                    148288252193: ("verify-required-closure", "failure")}
        need(jobs["total_count"] == len(jobs["jobs"]) and
             {j["id"]: (j["name"], j["conclusion"]) for j in jobs["jobs"] if j["conclusion"] != "skipped"} == expected and
             all(j["status"] == "completed" for j in jobs["jobs"]), "causal live jobs")
        log = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                      "repos/" + REPO + "/actions/jobs/148287078376/logs"],
                                      text=True, encoding="utf-8", timeout=90)
        log = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", log)
        widths = {int(w) for w in re.findall(r"QA_LOTE10_LIVE_WIDTH=PASS scope=/productos/nuevo width=(\d+)", log)}
        need("QA_LOTE10_LIVE_IDENTITY=PASS" in log and "QA_LOTE10_LIVE_CONTEXT=PASS" in log and
             widths == {320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560} and
             "QA_LOTE10_LIVE_NO_GO:at least one real active variant dimension" in log,
             "confirmed empty dimension precondition")
        print("QA_LOTE11_FORM_LIVE_RECOVERY=PASS prior=48299267644")
    subprocess.check_call(["git", "diff", "--check", SOURCE, head])
    for path in ("frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md"):
        need(git("rev-parse", SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "unchanged " + path)
    run = api("actions/runs/" + str(RUN))
    need(run["head_sha"] == SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and
         run["conclusion"] == "success" and run["run_attempt"] == 1 and
         run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "local causal run")
    jobs = api("actions/runs/" + str(RUN) + "/jobs?per_page=100")
    need(jobs["total_count"] == len(jobs["jobs"]) and
         {j["id"]: j["name"] for j in jobs["jobs"] if j["conclusion"] == "success"} == JOBS and
         all(j["status"] == "completed" and j["conclusion"] in ("success", "skipped") for j in jobs["jobs"]),
         "six successful causal jobs")
    listing = api("actions/runs/" + str(RUN) + "/artifacts?per_page=100")
    need(listing["total_count"] == len(listing["artifacts"]) == len(PINNED), "four local reports")
    actual = {a["id"]: (a["name"], a["size_in_bytes"], a["digest"].removeprefix("sha256:"))
              for a in listing["artifacts"] if not a["expired"] and a["workflow_run"]["id"] == RUN and
              a["workflow_run"]["head_sha"] == SOURCE and a["workflow_run"]["head_branch"] == "qa"}
    need(actual == PINNED, "pinned metadata")
    for aid, (name, size, digest) in PINNED.items():
        blob = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                        "repos/" + REPO + "/actions/artifacts/" + str(aid) + "/zip"], timeout=90)
        need(len(blob) == size and hashlib.sha256(blob).hexdigest() == digest, "verified archive " + name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            need(z.namelist() == ["qa-lote11-form-retry.xml"], "single report " + name)
            root = ET.fromstring(z.read("qa-lote11-form-retry.xml"))
            cases = list(root.iter("testcase"))
            need(len(cases) == 1 and cases[0].get("name") == TITLE and
                 all(n.tag not in {"failure", "error", "skipped"} for n in root.iter()), "approved case " + name)
        print("QA_LOTE11_FORM_LOCAL_ARTIFACT=PASS " + name, flush=True)
    old = [x for x in git("show", SOURCE + ":" + MATRIX).splitlines() if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|", x)]
    new = [x for x in git("show", head + ":" + MATRIX).splitlines() if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|", x)]
    need(len(old) == len(new) == 150 and sum(x.endswith("| CERTIFICADA |") for x in new) == 34 and
         {x for x in old if x.endswith("| CERTIFICADA |")} == {x for x in new if x.endswith("| CERTIFICADA |")}, "certifications unchanged")
    print("QA_LOTE11_FORM_LOCAL_EQUIVALENCE=PASS cases=4 widths=16 prior=48243440898")

def result(filename):
    head = scope()
    with open(filename, encoding="utf-8") as stream:
        report = json.load(stream)
    validate_report(report, head)

def validate_report(report, head):
    need(report["repository"] == REPO and report["branch"] == "qa" and report["head"] == head and
         report["authenticated"] is True and report["anonymousGuard"] is True and report["tenantVerified"] is True and
         report["businessWrites"] == 0 and report["skipped"] == 0, "authenticated safe evidence")
    for identity in (report["start"], report["end"]):
        for key, path in (("front", "frontend"), ("back", "backend")):
            sha = identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}", sha) is not None and
                 git("rev-parse", sha + ":" + path) == git("rev-parse", head + ":" + path), "served " + path)
    routes = report["routes"]
    need(len(routes) == 2 and {r["path"] for r in routes} == {"/productos/nuevo", "/productos/1/editar"}, "two independent routes")
    for route in routes:
        need(route["responsive"] == 16 and route["businessWrites"] == 0 and route["readValidated"] is True and
             route["formAccess"] == "opened-cancelled" and route["catalogsValidated"] is True and
             route["validationChecked"] is True, "verified " + route["path"])
        if route["path"] == "/productos/nuevo":
            state = route["dimensionState"]
            need(state in ("available", "empty"), "real dimension state")
            if state == "available":
                need(route["confirmationCancelled"] is True and route["emptyOptionsValidated"] is False and
                     route["dimensionRejected"] is False, "creation confirmation discarded")
            else:
                need(route["confirmationCancelled"] is False and route["emptyOptionsValidated"] is True and
                     route["dimensionRejected"] is True, "real empty selects and rejection before confirmation")
        else:
            need(all(route[k] is True for k in ("populated", "detailValidated", "variantFieldsLocked", "discardVerified")), "edit identity and locks")
    print("QA_LOTE11_FORM_RESULT=PASS routes=2 widths=16 writes=0")


def certify_forms():
    source = "add6073fc8f787de36af302f86d012563eab74d6"
    head = os.environ["GITHUB_SHA"]
    expected_files = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ci.yml","frontend/src/app/features/productos/producto-detail.component.ts","frontend/src/app/features/productos/producto-detail.component.html","frontend/e2e/qa-functional-interactions.qa.ts","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md","frontend/src/app/features/productos/producto-detail.component.spec.ts"])
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "certification scope")
    need(git("rev-parse", "HEAD") == head and git("rev-parse", "HEAD^") == source and
         api("branches/qa")["commit"]["sha"] == head, "certification ancestry")
    need(set(git("diff", "--name-only", source, head).splitlines()) == expected_files, "exact certification and detail changeset")
    subprocess.check_call(["git", "diff", "--check", source, head])
    # Only the independent detail component, its tests and CI registration change.
    # Both certified form routes, their services, templates and API remain identical.
    for path in ("frontend/src/app/features/productos/producto-form.component.ts",
                 "frontend/src/app/features/productos/producto-form.component.html",
                 "frontend/src/app/features/productos/producto-form.component.spec.ts",
                 "frontend/src/app/services", "frontend/src/app/core", "backend",
                 "frontend/package-lock.json", "frontend/package.json"):
        need(git("rev-parse", source + ":" + path) == git("rev-parse", head + ":" + path),
             "certified form equivalence " + path)
    run_id = 48301752273
    run = api("actions/runs/" + str(run_id))
    need(run["head_sha"] == source and run["head_branch"] == "qa" and run["status"] == "completed" and
         run["conclusion"] == "success" and run["run_attempt"] == 1 and
         run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "source live run")
    jobs = api("actions/runs/" + str(run_id) + "/jobs?per_page=100")
    need(jobs["total_count"] == len(jobs["jobs"]) and
         {j["id"]: j["name"] for j in jobs["jobs"] if j["conclusion"] == "success"} ==
         {148295587577: "plan", 148295807370: "lote11-live", 148296460661: "verify-required-closure"} and
         all(j["status"] == "completed" and j["conclusion"] in ("success", "skipped") for j in jobs["jobs"]),
         "three required source jobs")
    listing = api("actions/runs/" + str(run_id) + "/artifacts?per_page=100")
    need(listing["total_count"] == len(listing["artifacts"]) == 1, "one live report")
    artifact = listing["artifacts"][0]
    digest = "8b16e9c81414522dfd87da70b72e2f07682ed6d23d00259dc738d50f70bae226"
    need(artifact["id"] == 16283417049 and artifact["name"] == "qa-ui01-lote11-live-48301752273" and
         artifact["size_in_bytes"] == 625 and artifact["digest"] == "sha256:" + digest and
         not artifact["expired"] and artifact["workflow_run"]["id"] == run_id and
         artifact["workflow_run"]["head_sha"] == source and artifact["workflow_run"]["head_branch"] == "qa", "pinned live report")
    blob = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                    "repos/" + REPO + "/actions/artifacts/16283417049/zip"], timeout=90)
    need(len(blob) == 625 and hashlib.sha256(blob).hexdigest() == digest, "live archive digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        need(z.namelist() == ["qa-ui01-lote11-form-live.json"], "single live report")
        validate_report(json.loads(z.read("qa-ui01-lote11-form-live.json")), source)
    def rows(sha):
        return {x.split(" | ")[0]: x for x in git("show", sha + ":" + MATRIX).splitlines()
                if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|", x)}
    old, new = rows(source), rows(head)
    need(len(old) == len(new) == 150 and set(old) == set(new), "matrix complete")
    before = {k for k, v in old.items() if v.endswith("| CERTIFICADA |")}
    after = {k for k, v in new.items() if v.endswith("| CERTIFICADA |")}
    need(len(before) == 34 and len(after) == 36 and after - before ==
         {"| `/productos/nuevo`", "| `/productos/1/editar`"} and
         before <= after and all(old[k] == new[k] for k in before), "exact two certifications")
    need(all("48301752273" in new[k] for k in after - before), "causal matrix rows")
    need({k for k in old if old[k] != new[k]} == (after - before) | {"| `/productos/1`"}, "only target rows changed")
    print("QA_LOTE11_FORM_CERTIFICATION=PASS 36/150; prior=48301752273; writes=0")


DETAIL_SOURCE = "231fa3e87c605301ea2114c40023adea20598289"
DETAIL_RUN = 48305839755
DETAIL_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
DETAIL_WIDTHS = {320,360,375,390,412,414,430,480,768,1024,1280,1440,1920,2048,2400,2560}
DETAIL_JOBS = {
    148309901972: "plan",
    148310065792: "ci / Higiene y scope",
    148310065980: "ci / Frontend producción y routing",
    148310066079: "sweep / Rutas y tema - 768,1024,1280,1440",
    148310066086: "sweep / Rutas y tema - 412,414,430,480",
    148310066122: "sweep / Rutas y tema - 1920,2048,2400,2560",
    148310066139: "sweep / Rutas y tema - 320,360,375,390",
    148310066148: "smoke / QA disponibilidad, aislamiento y smoke",
    148310066160: "ci / Backend Release y pruebas",
    148322227823: "verify-required-closure",
}
DETAIL_ARTIFACTS = {
    16288300522: ("qa-route-audit-3", 14924, "f46d1b7491cecde7e7d5639c0f3eddda1ab5c37635a71a5787e4fc495b567a35"),
    16288290458: ("qa-route-audit-2", 14913, "9564126d154488172d13e993aad3cfd8677ccd9c98abf203fb42a974f7f22b65"),
    16286562486: ("qa-route-audit-1", 14885, "18428f50de919a4eab76843381d83ebcba0a8faf2cb09c451421d1ad13f4c8c1"),
    16285948199: ("qa-route-audit-0", 14890, "9d98c31ade957cc9b9f18c1813d51728d8f0770a7c29b60215c42f172d172eda"),
}

def detail_scope():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "detail scope")
    need(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head and
         git("rev-parse", "HEAD^") == DETAIL_SOURCE, "detail causal head")
    return head

def detail_log(job_id):
    value = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                    "repos/" + REPO + "/actions/jobs/" + str(job_id) + "/logs"],
                                    text=True, encoding="utf-8", timeout=90)
    return re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", value)

def detail_plan():
    head = detail_scope()
    need(api("branches/qa")["commit"]["sha"] == head, "detail current head")
    need(set(git("diff", "--name-only", DETAIL_SOURCE, head).splitlines()) == DETAIL_FILES, "detail exact changeset")
    subprocess.check_call(["git", "diff", "--check", DETAIL_SOURCE, head])
    for path in ("frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md"):
        need(git("rev-parse", DETAIL_SOURCE + ":" + path) == git("rev-parse", head + ":" + path),
             "detail unchanged " + path)
    run = api("actions/runs/" + str(DETAIL_RUN))
    need(run["head_sha"] == DETAIL_SOURCE and run["head_branch"] == "qa" and run["status"] == "completed" and
         run["conclusion"] == "success" and run["run_attempt"] == 1 and
         run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "detail source run")
    jobs = api("actions/runs/" + str(DETAIL_RUN) + "/jobs?per_page=100")
    need(jobs["total_count"] == len(jobs["jobs"]) and
         {j["id"]: j["name"] for j in jobs["jobs"] if j["conclusion"] == "success"} == DETAIL_JOBS and
         all(j["status"] == "completed" and j["conclusion"] in ("success", "skipped") for j in jobs["jobs"]),
         "detail eleven source jobs")
    need("QA_LOTE11_FORM_CERTIFICATION=PASS 36/150" in detail_log(148309901972), "ratified forms")
    frontend_log = detail_log(148310065980)
    need("producto-detail.component.spec.ts (5 tests)" in frontend_log and "105 passed (" in frontend_log,
         "detail unit and visual regression")
    need("Passed:  2731, Skipped:     0, Total:  2731" in detail_log(148310066160), "backend regression")
    for job_id, name in DETAIL_JOBS.items():
        if name.startswith("sweep /"):
            log = detail_log(job_id)
            need("QA_LOTE11_DETALLE_IDENTIDAD=PASS" in log and "150 passed (" in log and
                 "QA_LOTE11_FORMULARIOS_PERSISTIDOS=PASS" in log, "detail functional group " + str(job_id))
    listing = api("actions/runs/" + str(DETAIL_RUN) + "/artifacts?per_page=100")
    need(listing["total_count"] == len(listing["artifacts"]), "detail artifact list")
    actual = {a["id"]: (a["name"], a["size_in_bytes"], a["digest"].removeprefix("sha256:"))
              for a in listing["artifacts"] if a["id"] in DETAIL_ARTIFACTS and not a["expired"] and
              a["workflow_run"]["id"] == DETAIL_RUN and a["workflow_run"]["head_sha"] == DETAIL_SOURCE and
              a["workflow_run"]["head_branch"] == "qa"}
    need(actual == DETAIL_ARTIFACTS, "detail pinned audits")
    seen = set()
    for aid, (name, size, digest) in DETAIL_ARTIFACTS.items():
        blob = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                        "repos/" + REPO + "/actions/artifacts/" + str(aid) + "/zip"], timeout=90)
        need(len(blob) == size and hashlib.sha256(blob).hexdigest() == digest, "detail audit archive " + name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            reports = [p for p in z.namelist() if p.rsplit("/", 1)[-1] == "qa-route-audit.json"]
            need(len(reports) == 4, "four widths in " + name)
            for path in reports:
                report = json.loads(z.read(path))
                width = report["width"]
                need(report["sha"] == DETAIL_SOURCE and width in DETAIL_WIDTHS and width not in seen, "audit identity")
                seen.add(width)
                target = [r for r in report["resultados"] if r["ruta"] == "/productos/1"]
                need(len(target) == 1 and target[0]["estado"] == "PASS" and
                     target[0]["modo"] == "AUTH_FIXTURE" and bool(target[0]["interfaz"]) and
                     all(r["estado"] == "PASS" for r in report["resultados"]), "detail loaded route audit")
        print("QA_LOTE11_DETAIL_AUDIT=PASS " + name)
    need(seen == DETAIL_WIDTHS, "sixteen detail widths")
    def rows(sha):
        return {x.split(" | ")[0]: x for x in git("show", sha + ":" + MATRIX).splitlines()
                if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|", x)}
    old, new = rows(DETAIL_SOURCE), rows(head)
    need(len(old) == len(new) == 150 and set(old) == set(new) and
         sum(x.endswith("| CERTIFICADA |") for x in new.values()) == 36 and
         {k for k in old if old[k] != new[k]} == {"| `/productos/1`"} and
         new["| `/productos/1`"].endswith("| NO CERTIFICADA |"), "detail matrix unchanged certifications")
    print("QA_LOTE11_DETAIL_LOCAL_EQUIVALENCE=PASS cases=600 widths=16 prior=48305839755")

def detail_result(filename):
    head = detail_scope()
    with open(filename, encoding="utf-8") as stream:
        report = json.load(stream)
    need(report["repository"] == REPO and report["branch"] == "qa" and report["head"] == head and
         report["authenticated"] is True and report["anonymousGuard"] is True and report["tenantVerified"] is True and
         report["businessWrites"] == 0 and report["skipped"] == 0, "detail safe live evidence")
    for identity in (report["start"], report["end"]):
        for key, path in (("front", "frontend"), ("back", "backend")):
            sha = identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}", sha) and
                 git("rev-parse", sha + ":" + path) == git("rev-parse", head + ":" + path), "detail served " + path)
    routes = report["routes"]
    need(len(routes) == 1 and routes[0]["path"] == "/productos/1", "independent detail")
    route = routes[0]
    need(route["responsive"] == 16 and route["businessWrites"] == 0 and
         all(route[k] is True for k in ("readValidated", "populated", "detailValidated", "galleryValidated",
                                       "permissionControls", "invalidIdRejected", "recovered", "retainedInstance", "returnedToList")),
         "complete detail live read")
    need(all(type(route[k]) is bool for k in ("galleryPopulated", "canEdit", "canExport", "editCancelled",
                                             "variantsClosed", "stockCancelled", "simpleProduct", "secondRecordAvailable")),
         "explicit real conditional states")
    need(route["editCancelled"] == route["canEdit"] == route["variantsClosed"] and
         route["stockCancelled"] == (route["canEdit"] and route["simpleProduct"]), "detail authorized actions")
    print("QA_LOTE11_DETAIL_RESULT=PASS widths=16 writes=0")


RESIDUAL_SOURCE = "bf2885fd8b48db58fcd2be7c3879cb467407bc0e"
RESIDUAL_RUN = 48441056963
RESIDUAL_FAILED = "4e10dbda1153a80a207f0080e0f09be009e8abe7"
RESIDUAL_FAILED_RUN = 48450938982
RESIDUAL_RECOVERY_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
RESIDUAL_FILES = set([".github/qa/qa-ui01-cierre-plan.py",".github/qa/qa-ui01-lote10-live.mjs",".github/qa/qa-ui01-lote11-formularios.py",".github/workflows/qa-ui01-cierre-unico.yml","CHANGELOG_AI.md","docs/QA_UI_CONTINUIDAD_2026-11-25.md","docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md"])
RESIDUAL_JOBS = {
    148792545908: "plan",
    148792702064: "smoke / QA disponibilidad, aislamiento y smoke",
    148792702252: "sweep / Rutas y tema - 768,1024,1280,1440",
    148792702335: "sweep / Rutas y tema - 412,414,430,480",
    148792702346: "ci / Backend Release y pruebas",
    148792702358: "sweep / Rutas y tema - 320,360,375,390",
    148792702395: "sweep / Rutas y tema - 1920,2048,2400,2560",
    148792702417: "ci / Higiene y scope",
    148792702542: "ci / Frontend producción y routing",
    148802286183: "verify-required-closure",
}
RESIDUAL_ARTIFACTS = {
    16353121644: ("qa-route-audit-0", 14917, "081a451f172aa38f7ead48ff2dfea2556d937740a27caa02733ad0f295751f3c"),
    16353282533: ("qa-route-audit-1", 14918, "68f053c0f9b714c3b86c61ffa338d0a4af55cdf263efda73fa7442ee607f8deb"),
    16353845730: ("qa-route-audit-2", 14935, "a35320a99b84f6da6f1172b3d219ebd3a08a979b63a7cdf2d64af26a2d4cfb14"),
    16351573616: ("qa-route-audit-3", 14958, "241483916adba5b4fea06f6555018d6aa154f1bcf3978b776a295a6863c676f8"),
}

def residual_scope():
    head = os.environ["GITHUB_SHA"]
    need(os.environ.get("CI") == "true" and os.environ.get("GITHUB_REPOSITORY") == REPO and
         os.environ.get("GITHUB_REF") == "refs/heads/qa" and os.environ.get("GITHUB_EVENT_NAME") == "push" and
         os.environ.get("GITHUB_RUN_ATTEMPT") == "1", "residual scope")
    need(re.fullmatch(r"[a-f0-9]{40}", head) and git("rev-parse", "HEAD") == head and
         git("rev-parse", "HEAD^") in (RESIDUAL_SOURCE, RESIDUAL_FAILED), "residual causal head")
    return head

def residual_plan():
    head = residual_scope()
    need(api("branches/qa")["commit"]["sha"] == head, "residual current head")
    if git("rev-parse", "HEAD^") == RESIDUAL_FAILED:
        need(git("rev-parse", RESIDUAL_FAILED + "^") == RESIDUAL_SOURCE, "residual failed ancestry")
        need(set(git("diff", "--name-only", RESIDUAL_FAILED, head).splitlines()) == RESIDUAL_RECOVERY_FILES, "residual recovery exact changeset")
        failed = api("actions/runs/" + str(RESIDUAL_FAILED_RUN))
        need(failed["head_sha"] == RESIDUAL_FAILED and failed["head_branch"] == "qa" and
             failed["status"] == "completed" and failed["conclusion"] == "failure" and
             failed["run_attempt"] == 1 and failed["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "residual failed run")
        prior = api("actions/runs/" + str(RESIDUAL_FAILED_RUN) + "/jobs?per_page=100")
        need(prior["total_count"] == len(prior["jobs"]) and
             {j["id"]: j["conclusion"] for j in prior["jobs"] if j["conclusion"] != "skipped"} ==
             {148826680039: "success", 148826861389: "failure", 148829510476: "failure"}, "residual exact prior failure")
        need("QA_LOTE11_RESIDUAL_LOCAL_EQUIVALENCE=PASS cases=608 widths=16 prior=48441056963" in detail_log(148826680039) and
             "stage=initial deployed identity QA_LOTE10_LIVE_NO_GO:deployed source equivalence not established" in detail_log(148826861389), "residual failure limited to deployed identity")
        print("QA_LOTE11_RESIDUAL_DEPLOY_RECOVERY=PASS prior=48450938982", flush=True)
    need(set(git("diff", "--name-only", RESIDUAL_SOURCE, head).splitlines()) == RESIDUAL_FILES, "residual exact changeset")
    subprocess.check_call(["git", "diff", "--check", RESIDUAL_SOURCE, head])
    for path in ("frontend", "backend", "scripts", "render.yaml", ".agents", "AGENTS.md"):
        need(git("rev-parse", RESIDUAL_SOURCE + ":" + path) == git("rev-parse", head + ":" + path), "residual unchanged " + path)
    run = api("actions/runs/" + str(RESIDUAL_RUN))
    need(run["head_sha"] == RESIDUAL_SOURCE and run["head_branch"] == "qa" and
         run["status"] == "completed" and run["conclusion"] == "success" and run["run_attempt"] == 1 and
         run["path"] == ".github/workflows/qa-ui01-cierre-unico.yml", "residual causal run")
    jobs = api("actions/runs/" + str(RESIDUAL_RUN) + "/jobs?per_page=100")
    need(jobs["total_count"] == len(jobs["jobs"]) and
         {j["id"]: j["name"] for j in jobs["jobs"] if j["conclusion"] == "success"} == RESIDUAL_JOBS and
         all(j["status"] == "completed" and j["conclusion"] in ("success", "skipped") for j in jobs["jobs"]),
         "residual ten causal jobs")
    need("QA_REQUIRED_CLOSURE=PASS" in detail_log(148802286183), "residual required closure")
    need("SOLQARYN PROJECT SCOPE GATE OK" in detail_log(148792702417), "residual scope proof")
    front = detail_log(148792702542)
    need("producto-detail.component.spec.ts (10 tests)" in front and "producto-variantes.component.spec.ts (13 tests)" in front and
         "105 passed (" in front, "residual frontend regressions")
    need("Passed:  2740, Skipped:     0, Total:  2740" in detail_log(148792702346), "residual backend regressions")
    for jid, name in RESIDUAL_JOBS.items():
        if name.startswith("sweep /"):
            log = detail_log(jid)
            need("152 passed (" in log and all(marker in log for marker in (
                "QA_LOTE11_FORMULARIOS_PERSISTIDOS=PASS", "QA_LOTE11_DETALLE_IDENTIDAD=PASS",
                "QA_LOTE11_VARIANTES_IDENTIDAD_PERSISTIDA=PASS", "QA_LOTE11_AJUSTE_FORMAL_DESDE_PRODUCTO=PASS")),
                "residual four functional cases " + str(jid))
    listing = api("actions/runs/" + str(RESIDUAL_RUN) + "/artifacts?per_page=100")
    need(listing["total_count"] == len(listing["artifacts"]), "residual artifact list")
    actual = {a["id"]: (a["name"], a["size_in_bytes"], a["digest"].removeprefix("sha256:"))
              for a in listing["artifacts"] if a["id"] in RESIDUAL_ARTIFACTS and not a["expired"] and
              a["workflow_run"]["id"] == RESIDUAL_RUN and a["workflow_run"]["head_sha"] == RESIDUAL_SOURCE and
              a["workflow_run"]["head_branch"] == "qa"}
    need(actual == RESIDUAL_ARTIFACTS, "residual pinned archives")
    seen = set()
    targets = {"/productos/1", "/productos/1/variantes"}
    for aid, (name, size, digest) in RESIDUAL_ARTIFACTS.items():
        blob = subprocess.check_output(["gh", "api", "--allow-escape-sequences",
                                        "repos/" + REPO + "/actions/artifacts/" + str(aid) + "/zip"], timeout=90)
        need(len(blob) == size and hashlib.sha256(blob).hexdigest() == digest, "residual archive " + name)
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            reports = [p for p in z.namelist() if p.rsplit("/", 1)[-1] == "qa-route-audit.json"]
            need(len(reports) == 4, "residual four widths")
            for path in reports:
                report = json.loads(z.read(path))
                width = report["width"]
                need(report["sha"] == RESIDUAL_SOURCE and width in DETAIL_WIDTHS and width not in seen, "residual audit identity")
                seen.add(width)
                selected = [r for r in report["resultados"] if r["ruta"] in targets]
                need(len(selected) == 2 and {r["ruta"] for r in selected} == targets and
                     all(r["estado"] == "PASS" and r["modo"] == "AUTH_FIXTURE" and bool(r["interfaz"]) for r in selected) and
                     all(r["estado"] == "PASS" for r in report["resultados"]), "residual authenticated visual targets")
        print("QA_LOTE11_RESIDUAL_AUDIT=PASS " + name, flush=True)
    need(seen == DETAIL_WIDTHS, "residual sixteen widths")
    def rows(sha):
        return {x.split(" | ")[0]: x for x in git("show", sha + ":" + MATRIX).splitlines()
                if re.fullmatch(r"\| `/[^`]*` \|.*\| (?:NO )?CERTIFICADA \|", x)}
    old, new = rows(RESIDUAL_SOURCE), rows(head)
    need(len(old) == len(new) == 150 and old == new and
         sum(x.endswith("| CERTIFICADA |") for x in new.values()) == 36 and
         all(new["| `" + path + "`"].endswith("| NO CERTIFICADA |") for path in targets),
         "residual preserve exact matrix certification")
    print("QA_LOTE11_RESIDUAL_LOCAL_EQUIVALENCE=PASS cases=608 widths=16 prior=48441056963", flush=True)

def residual_result(filename):
    head = residual_scope()
    with open(filename, encoding="utf-8") as stream:
        report = json.load(stream)
    need(report["repository"] == REPO and report["branch"] == "qa" and report["head"] == head and
         report["authenticated"] is True and report["anonymousGuard"] is True and report["tenantVerified"] is True and
         report["businessWrites"] == 0 and report["skipped"] == 0, "residual safe live evidence")
    for identity in (report["start"], report["end"]):
        for key, path in (("front", "frontend"), ("back", "backend")):
            sha = identity[key]
            need(re.fullmatch(r"[a-f0-9]{40}", sha) and
                 git("rev-parse", sha + ":" + path) == git("rev-parse", head + ":" + path), "residual served " + path)
    routes = report["routes"]
    need(len(routes) == 2 and {r["path"] for r in routes} == {"/productos/1", "/productos/1/variantes"}, "two residual routes")
    detail = next(r for r in routes if r["path"] == "/productos/1")
    variants = next(r for r in routes if r["path"] == "/productos/1/variantes")
    for route in routes:
        need(route["responsive"] == 16 and route["businessWrites"] == 0 and
             all(route[k] is True for k in ("readValidated", "permissionControls", "invalidIdRejected", "recovered", "retainedInstance")) and
             type(route["secondRecordAvailable"]) is bool, "residual route " + route["path"])
    need(all(detail[k] is True for k in ("populated", "detailValidated", "galleryValidated", "returnedToList")) and
         all(type(detail[k]) is bool for k in ("galleryPopulated", "canEdit", "canExport", "canAdjust", "simpleProduct",
                                              "editCancelled", "variantsClosed", "stockCancelled")), "detail real states")
    need(detail["editCancelled"] == detail["variantsClosed"] == detail["canEdit"] and
         detail["stockCancelled"] == detail["canAdjust"] and
         (not detail["canAdjust"] or (detail["canEdit"] and detail["simpleProduct"])) and
         detail["downloadsVerified"] == (2 if detail["canExport"] and detail["galleryPopulated"] else 0), "detail actions")
    need(variants["returnedToDetail"] is True and type(variants["variantCount"]) is int and variants["variantCount"] >= 0 and
         variants["populated"] == (variants["variantCount"] > 0), "variants populated state")
    need(all(type(variants[k]) is bool for k in ("canCreate", "canDelete", "canExport", "canAdjust", "commercialAvailable",
        "removableAvailable", "activeAvailable", "editCancelled", "stateCancelled", "deleteCancelled", "adjustmentCancelled")), "variant permissions and real states")
    need(variants["editCancelled"] == variants["stateCancelled"] == variants["commercialAvailable"] and
         variants["deleteCancelled"] == (variants["canDelete"] and variants["removableAvailable"]) and
         variants["adjustmentCancelled"] == (variants["canAdjust"] and variants["activeAvailable"]), "variant authorized actions")
    need(variants["galleriesChecked"] == min(2, variants["variantCount"]) and
         0 <= variants["ownGalleries"] <= variants["galleriesChecked"] and
         0 <= variants["downloadableGalleries"] <= variants["galleriesChecked"] and
         variants["downloadsVerified"] == variants["downloadableGalleries"] and
         (variants["canExport"] or variants["downloadsVerified"] == 0), "variant real galleries")
    print("QA_LOTE11_RESIDUAL_RESULT=PASS routes=2 widths=16 writes=0")

if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        plan()
    elif sys.argv[1:] == ["certify-forms"]:
        certify_forms()
    elif sys.argv[1:] == ["detail-plan"]:
        detail_plan()
    elif sys.argv[1:] == ["residual-plan"]:
        residual_plan()
    elif len(sys.argv) == 3 and sys.argv[1] == "residual-result":
        residual_result(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "detail-result":
        detail_result(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "result":
        result(sys.argv[2])
    else:
        raise SystemExit("Modo desconocido")
