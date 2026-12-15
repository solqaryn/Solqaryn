#!/usr/bin/env bash
# C04-02.M05.02: existing isolated API + MySQL CI only. No SaaS 429 claim.
set -euo pipefail
[[ "$CI" == true && "$ASPNETCORE_ENVIRONMENT" == Development ]]
[[ "$C0402_API_URL" == http://127.0.0.1:5005 && -n "$C0402_TEST_PASSWORD" ]]
base="$C0402_API_URL"
body="$(mktemp)"
headers="$(mktemp)"
renamed=0
sql() { docker exec "$mysql_container" mysql -uroot -proot solqaryn_c0402_real_ci -Nse "$1"; }
tables() { sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='solqaryn_c0402_real_ci' AND table_name='$1';"; }
cleanup() {
  local result=$?
  if [[ "$renamed" == 1 ]]; then
    if [[ "$(tables Suscripciones)" == 0 && "$(tables Suscripciones_C0402_M0502_CI_FAULT)" == 1 ]]; then
      sql 'RENAME TABLE Suscripciones_C0402_M0502_CI_FAULT TO Suscripciones;' || result=1
    fi
    [[ "$(tables Suscripciones)" == 1 && "$(tables Suscripciones_C0402_M0502_CI_FAULT)" == 0 ]] || result=1
  fi
  rm -f "$body" "$headers"
  exit "$result"
}
trap cleanup EXIT
mapfile -t mysql_ids < <(docker ps --filter 'ancestor=mysql:8.4' --format '{{.ID}}')
[[ "${#mysql_ids[@]}" == 1 ]]
mysql_container="${mysql_ids[0]}"
docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$mysql_container" | grep -qx 'MYSQL_DATABASE=solqaryn_c0402_real_ci'
[[ "$(sql 'SELECT DATABASE();')" == solqaryn_c0402_real_ci ]]
[[ "$(sql 'SELECT VERSION();')" == 8.4.* ]]
login() {
  curl --fail --silent --show-error --max-time 15 "$base/auth/login" \
    -H 'Content-Type: application/json' \
    --data "$(jq -nc --arg u "$1" --arg p "$C0402_TEST_PASSWORD" '{nombreUsuario:$u,password:$p}')" \
    | jq -er '.data.token | select(type=="string" and length>0)'
}
request() {
  local token="$1" tenant="$2" path="$3"
  shift 3
  curl --silent --show-error --max-time 20 -o "$body" -D "$headers" -w '%{http_code}' \
    -H "Authorization: Bearer $token" -H "X-Empresa-Id: $tenant" "$base$path" "$@"
}
absent() {
  if grep "$@"; then
    echo 'C0402_M0502_UNSAFE_RESPONSE' >&2
    return 1
  else
    local result=$?
    [[ "$result" == 1 ]]
  fi
}
safe_error() {
  jq -e 'type=="object" and (.data == null) and ((.success == false) or (.status | type == "number"))' "$body" >/dev/null
  absent -Eiq 'C0402A|C0402B|c0402_admin_[ab]|MySqlException|stackTrace|SQLSTATE|PasswordHash|connectionString|eyJ[A-Za-z0-9_-]+\.' "$body"
  absent -Fq -- "$C0402_TEST_PASSWORD" "$body"
}
subscription_rows() {
  sql "SELECT CONCAT(s.EmpresaId,':',p.Codigo) FROM Suscripciones s JOIN Planes p ON p.Id=s.PlanId WHERE s.EmpresaId IN (1,2) ORDER BY s.EmpresaId;"
}
if [[ "$1" == contract ]]; then
  before="$(subscription_rows)"
  [[ "$before" == "$(printf '1:C0402A\n2:C0402B')" ]]
  ledger_before="$(sql 'SELECT COUNT(*) FROM SuscripcionSaaSIdempotencia;')"
  token_a="$(login c0402_admin_a)"
  token_b="$(login c0402_admin_b)"
  echo "::add-mask::$token_a"
  echo "::add-mask::$token_b"
  for tenant in 1 2; do
    if [[ "$tenant" == 1 ]]; then token="$token_a"; code=C0402A; other=2; else token="$token_b"; code=C0402B; other=1; fi
    path="/saas/tenants/$tenant"
    [[ "$(request "$token" "$tenant" "$path/suscripcion")" == 200 ]]
    jq -e --arg code "$code" '.success==true and (.data|keys|sort)==["estado","finUtc","id","inicioUtc","planCodigo","planNombre"] and .data.planCodigo==$code and (.data.id|type=="number") and (.data.inicioUtc|type=="string")' "$body" >/dev/null
    [[ "$(request "$token" "$tenant" "$path/limites?pagina=1&tamanoPagina=1")" == 200 ]]
    jq -e '.success==true and (.data|keys|sort)==["items","pagina","tamanoPagina","total"] and .data.pagina==1 and .data.tamanoPagina==1 and (.data.items|length)<=1 and all(.data.items[]; (keys|sort)==["clave","valorMaximo"])' "$body" >/dev/null
    [[ "$(request "$token" "$tenant" "$path/modulos/C0402_NO_EXISTE/entitlement")" == 200 ]]
    jq -e --arg code "$code" '.success==true and (.data|keys|sort)==["habilitado","moduloClave","motivo","planCodigo","planId"] and .data.planCodigo==$code and .data.habilitado==false' "$body" >/dev/null
    [[ "$(request "$token" "$tenant" "$path/limites?pagina=0")" == 400 ]]
    safe_error
    [[ "$(request "$token" "$tenant" "$path/onboarding" -X POST -H 'Content-Type: application/json' --data "{\"planCodigo\":\"$code\",\"inicioUtc\":\"2026-01-01T00:00:00Z\"}")" == 400 ]]
    jq -e '.status==400 and .code=="SAAS_IDEMPOTENCY_KEY_REQUERIDA"' "$body" >/dev/null
    safe_error
    for suffix in suscripcion limites modulos/C0402_NO_EXISTE/entitlement; do
      for selector in "$tenant" "$other"; do
        [[ "$(request "$token" "$selector" "/saas/tenants/$other/$suffix")" == 403 ]]
        safe_error
        absent -Fq -- "$token_a" "$body"
        absent -Fq -- "$token_b" "$body"
      done
    done
  done
  # Actual query failure in disposable CI schema. Restore even on assertion failure.
  [[ "$(tables Suscripciones)" == 1 && "$(tables Suscripciones_C0402_M0502_CI_FAULT)" == 0 ]]
  renamed=1
  sql 'RENAME TABLE Suscripciones TO Suscripciones_C0402_M0502_CI_FAULT;'
  [[ "$(request "$token_a" 1 '/saas/tenants/1/suscripcion')" == 500 ]]
  safe_error
  jq -e '.success==false and (.message|test("^Ocurrió un error interno\\. Intenta nuevamente más tarde\\. Referencia: [a-f0-9]{32}\\.$"))' "$body" >/dev/null
  absent -Fq -- "$token_a" "$body"
  absent -Fq -- "$token_b" "$body"
  sql 'RENAME TABLE Suscripciones_C0402_M0502_CI_FAULT TO Suscripciones;'
  renamed=0
  [[ "$(request "$token_a" 1 '/saas/tenants/1/suscripcion')" == 200 ]]
  jq -e '.data.planCodigo=="C0402A"' "$body" >/dev/null
  [[ "$(subscription_rows)" == "$before" ]]
  [[ "$(sql 'SELECT COUNT(*) FROM SuscripcionSaaSIdempotencia;')" == "$ledger_before" ]]
  echo 'C0402_M0502_API_DTO_AB_400_403_500_SQL_RECOVERY_PASS'
elif [[ "$1" == rate-limit ]]; then
  # Actual shared AuthLogin policy, limit 5 only on restarted disposable API.
  for n in 1 2 3 4 5 6; do
    status="$(curl --silent --show-error --max-time 15 -o "$body" -D "$headers" -w '%{http_code}' \
      "$base/auth/login" -H 'Content-Type: application/json' \
      --data '{"nombreUsuario":"C0402_M0502_TEST_ONLY_NONEXISTENT","password":"C0402_M0502_TEST_INVALID"}')"
    if [[ "$n" -lt 6 ]]; then
      [[ "$status" == 401 ]]
    else
      [[ "$status" == 429 ]]
      safe_error
      jq -e '.success==false and .message=="Demasiados intentos de acceso. Espera un minuto e intenta nuevamente."' "$body" >/dev/null
      absent -Fq 'C0402_M0502_TEST_' "$body"
    fi
  done
  echo 'C0402_M0502_SHARED_AUTHLOGIN_REAL_429_PASS'
else
  exit 2
fi
