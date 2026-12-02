"""QA-only single-run routing, preserving existing push path coverage."""
import fnmatch
import json
import os
import subprocess
from pathlib import Path
from qa_ui01_live_identity import POST_V10_BASE, POST_V10_FILES, verify_post_v10_tree

if os.environ.get("GITHUB_REPOSITORY") != "solqaryn/Solqaryn" or os.environ.get("GITHUB_REF") != "refs/heads/qa":
    raise SystemExit("QA-only orchestration")
before = os.environ["QA_BEFORE"]
head = os.environ["GITHUB_SHA"]
if not before or before == "0"*40:
    raise SystemExit("Unverified QA predecessor")
if subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip() != head:
    raise SystemExit("QA SHA mismatch")
changed = subprocess.check_output(["git","diff","--name-only",before,head],text=True).splitlines()
if not changed:
    raise SystemExit("Empty QA batch")
patterns = {
  "ci": [
    ".github/qa/qa-commercial-schema.py",
    ".github/qa/qa-centros-costo-v10-verify.py",
    ".github/workflows/qa-centros-costo-v10-ef-rehearsal.yml",
    ".github/workflows/qa-responsive-audit.yml",
    ".github/qa/install-chromium.sh",
    "backend/**",
    "frontend/**",
    "scripts/**",
    "render.yaml",
    ".github/workflows/qa-ci.yml",
    ".github/workflows/qa-live-certification.yml",
    ".github/workflows/promotion-source-guard.yml"
  ],
  "sweep": [
    ".github/qa/qa-commercial-schema.py",
    ".github/qa/qa-centros-costo-v10-verify.py",
    ".github/workflows/qa-centros-costo-v10-ef-rehearsal.yml",
    ".github/workflows/qa-responsive-audit.yml",
    ".github/qa/install-chromium.sh",
    "frontend/e2e/responsive-global.spec.ts",
    "frontend/e2e/qa-functional-interactions.qa.ts",
    "frontend/e2e/qa-responsive-setup.ts",
    "frontend/playwright.qa-responsive.config.ts",
    "frontend/scripts/serve-qa-audit.mjs",
    "frontend/e2e/qa-route-fixtures.ts",
    "frontend/src/**",
    "frontend/angular.json",
    "frontend/package.json",
    "frontend/package-lock.json",
    "backend/src/**",
    "backend/tools/Solqaryn.DatabaseBootstrap/**"
  ],
  "priority": [
    ".github/qa/qa-ui01-priority54/**",
    ".github/workflows/qa-ui01-priority54.yml"
  ],
  "smoke": [
    ".github/qa/qa-commercial-schema.py",
    "backend/**",
    "frontend/**",
    "render.yaml",
    ".github/workflows/qa-live-certification.yml"
  ]
}
one = before == "fbffcb0f859898d7ef253fa1176959a2b0740ec5"
recovery_base = "2b1c88730ab1a0dceb1b7d04be0b3c1a7995b7f2"
recovery_files = {
    ".github/qa/qa-ui01-cierre-plan.py",
    ".github/workflows/qa-ui01-cierre-unico.yml",
    ".github/workflows/qa-ui01-v10-apply-once.yml",
    "docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md",
    "docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md",
    "docs/QA_UI_CONTINUIDAD_2026-11-25.md",
    "CHANGELOG_AI.md",
}
# Exact recovery after the pre-DDL failure; no generic rerun or application change.
recovery = before == recovery_base and set(changed) == recovery_files
post_v10 = before == POST_V10_BASE and set(changed) == POST_V10_FILES
if before == POST_V10_BASE and ".github/qa/qa_ui01_live_identity.py" in changed and not post_v10:
    raise SystemExit("Unexpected post-V10 changeset")
if (one or recovery or post_v10) and os.environ["GITHUB_RUN_ATTEMPT"] != "1":
    raise SystemExit("One-shot V10 cannot be rerun; reconcile source state first")
if recovery:
    def require(ok, label):
        if not ok:
            raise SystemExit("QA_RECOVERY_BLOCKED: " + label)
    def api(suffix):
        return json.loads(subprocess.check_output(
            ["gh", "api", "repos/solqaryn/Solqaryn/" + suffix], text=True))
    require(subprocess.check_output(["git","rev-parse","HEAD^"],text=True).strip()==recovery_base,"parent")
    subprocess.check_call(["git","diff","--check",recovery_base,head])
    require(api("branches/qa")["commit"]["sha"]==head,"current QA SHA")
    def run(run_id, conclusion):
        r=api(f"actions/runs/{run_id}")
        require(r["head_branch"]=="qa" and r["head_sha"]==recovery_base and
                r["status"]=="completed" and r["conclusion"]==conclusion and
                r["run_attempt"]==1,"prior run "+str(run_id))
    run(46755359497,"failure")
    for run_id in (46755358864,46755359100,46755358649):
        run(run_id,"success")
    j=api("actions/runs/46755359497/jobs?per_page=100")
    require(j["total_count"]==len(j["jobs"]),"incomplete previous jobs")
    jobs={item["id"]:item for item in j["jobs"]}
    approved={143029300351,143029460315,143029460333,143029460400,
              143029460443,143029460506,143029460510,143029460517,
              143029460524,143029460529,143029460574,143029460665}
    require(all(jobs.get(i,{}).get("conclusion")=="success" for i in approved),"causal CI, sweep or priority missing")
    require({i for i,v in jobs.items() if v["conclusion"]=="failure"}=={143041493700},"unexpected previous failure")
    previous={s["name"]:s["conclusion"] for s in jobs[143041493700]["steps"]}
    require(previous.get("Guard QA solo Aiven 8.4.11 y secretos")=="success" and
            previous.get("Verificar SHA y mantenimiento QA antes del respaldo")=="failure","previous failure not maintenance")
    for name in ("Backup transaccional de QA y cifrado AES-256 (sin dump en artefacto)",
                 "Restore real del respaldo cifrado en MySQL local efímero",
                 "Exact V10 EF migration only on restored loopback database",
                 "Aplicar V10 exacta una sola vez, con fuente y respaldo acreditados"):
        require(previous.get(name)=="skipped","previous source or backup step executed")
    require(all(jobs.get(i,{}).get("conclusion")=="skipped" for i in
                (143029462338,143060806998,143060808903,143060808945)),"unexpected downstream execution")
    print("QA_RECOVERY_CAUSAL_EQUIVALENCE=PASS prior=46755359497 no_source_ddl=YES")
if post_v10:
    verify_post_v10_tree(head)
    def require(ok,label):
        if not ok:
            raise SystemExit("QA_POST_V10_BLOCKED: "+label)
    def api(suffix):
        return json.loads(subprocess.check_output(["gh","api","repos/solqaryn/Solqaryn/"+suffix],text=True))
    require(api("branches/qa")["commit"]["sha"]==head,"current HEAD")
    previous=api("actions/runs/46812364050")
    require(previous["head_sha"]==POST_V10_BASE and previous["head_branch"]=="qa" and
            previous["status"]=="completed" and previous["conclusion"]=="success" and
            previous["run_attempt"]==1,"prior V10 run")
    j=api("actions/runs/46812364050/jobs?per_page=100")
    require(j["total_count"]==len(j["jobs"]),"incomplete prior jobs")
    jobs={item["id"]:item for item in j["jobs"]}
    require(jobs.get(143225507047,{}).get("conclusion")=="success" and
            jobs.get(143225643490,{}).get("conclusion")=="success","prior scope or V10")
    steps={s["name"]:s["conclusion"] for s in jobs[143225643490]["steps"]}
    for name in ("Verificar SHA y mantenimiento QA antes del respaldo",
                 "Backup transaccional de QA y cifrado AES-256 (sin dump en artefacto)",
                 "Restore real del respaldo cifrado en MySQL local efímero",
                 "Exact V10 EF migration only on restored loopback database",
                 "Descargar y verificar respaldo publicado antes del DDL",
                 "Aplicar V10 exacta una sola vez, con fuente y respaldo acreditados"):
        require(steps.get(name)=="success","prior V10 step "+name)
    require(all(jobs.get(i,{}).get("conclusion")=="skipped" for i in
                (143225643766,143225644017,143225644116,143225644175,
                 143230110565,143230111699,143230111805)),"unexpected earlier execution")
    artifact=api("actions/artifacts/15570414893")
    require(not artifact["expired"] and artifact["size_in_bytes"]==1306827 and
            artifact["digest"]=="sha256:ec80dfaa980fcfc0635dec32087fec45ba505ef8c4ec8ce0f64564d4fb34499d" and
            artifact["workflow_run"]["id"]==46812364050 and
            artifact["workflow_run"]["head_sha"]==POST_V10_BASE and
            artifact["workflow_run"]["head_branch"]=="qa","recovery artifact mismatch")
    print("QA_POST_V10_CAUSAL_EQUIVALENCE=PASS prior=46812364050 no_repeat_ddl=YES")
with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
    for gate, paths in patterns.items():
        required = not (recovery or post_v10) and (one or any(fnmatch.fnmatchcase(p, pattern) for p in changed for pattern in paths))
        out.write(gate + "=" + ("true" if required else "false") + "\n")
    out.write("one_shot=" + ("true" if one or recovery else "false") + "\n")
    out.write("recovery=" + ("true" if recovery else "false") + "\n")
    out.write("post_v10=" + ("true" if post_v10 else "false") + "\n")
    out.write("equivalent_sha=" + (POST_V10_BASE if post_v10 else "") + "\n")
print("QA_COORDINATED_PLAN=PASS changes=" + str(len(changed)) + " one_shot=" + str(one or recovery))
