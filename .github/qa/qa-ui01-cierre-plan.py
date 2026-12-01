"""QA-only single-run routing, preserving existing push path coverage."""
import fnmatch
import os
import subprocess
from pathlib import Path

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
if one and os.environ["GITHUB_RUN_ATTEMPT"] != "1":
    raise SystemExit("One-shot V10 cannot be rerun; reconcile source state first")
with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
    for gate, paths in patterns.items():
        required = one or any(fnmatch.fnmatchcase(p, pattern) for p in changed for pattern in paths)
        out.write(gate + "=" + ("true" if required else "false") + "\n")
    out.write("one_shot=" + ("true" if one else "false") + "\n")
print("QA_COORDINATED_PLAN=PASS changes=" + str(len(changed)) + " one_shot=" + str(one))
