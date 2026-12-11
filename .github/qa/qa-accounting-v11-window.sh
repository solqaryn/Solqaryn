#!/usr/bin/env bash
# Existing QA maintenance gate; no external writer is authorized during the window.
set -euo pipefail
test "${CI:-}" = true
test "${GITHUB_REPOSITORY:-}" = solqaryn/Solqaryn
test "${GITHUB_REF:-}" = refs/heads/qa
test "${GITHUB_WORKFLOW:-}" = 'QA - V11 aplicacion coordinada unica'
test "${GITHUB_RUN_ATTEMPT:-}" = 1
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
test "$(gh api repos/solqaryn/Solqaryn/branches/qa --jq '.commit.sha')" = "$GITHUB_SHA"
code="$(curl --connect-timeout 10 --max-time 20 -sS -o "$RUNNER_TEMP/qa-v11-maintenance.json" -w '%{http_code}' https://solqaryn.onrender.com/metodos-pago/activos || true)"
test "$code" = 503
jq -e '.status==503 and .title=="Servicio temporalmente en mantenimiento"' "$RUNNER_TEMP/qa-v11-maintenance.json" >/dev/null
curl --fail --silent --show-error --max-time 20 -H 'Cache-Control: no-cache' -D "$RUNNER_TEMP/qa-v11-health.headers" -o /dev/null https://solqaryn.onrender.com/health
served="$(tr -d '\r' < "$RUNNER_TEMP/qa-v11-health.headers" | awk 'tolower($1)=="x-solqaryn-backend-commit:" {print $2}')"
[[ "$served" =~ ^[0-9a-f]{40}$ ]]
case "$served" in
  '3d7733a5aebec645f4996cc07f78f9aaac79ac01'|'f391beda4d5ef92185fdfc2cad3752631c690d07'|"$(git rev-parse HEAD^)"|"$GITHUB_SHA") ;;
  *) echo 'QA_V11_UNEXPECTED_BACKEND_SHA' >&2; exit 1 ;;
esac
git diff --quiet '3d7733a5aebec645f4996cc07f78f9aaac79ac01' "$served" -- backend frontend render.yaml
test "$(gh api repos/solqaryn/Solqaryn/branches/qa --jq '.commit.sha')" = "$GITHUB_SHA"
echo QA_V11_MAINTENANCE=PASS
