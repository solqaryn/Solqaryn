#!/usr/bin/env bash
set -euo pipefail

# Run from frontend after npm ci. Use the installed, lockfile-pinned CLI.
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --mysql-client ) ]]; then
  echo 'Usage: install-chromium.sh [--mysql-client]' >&2
  exit 2
fi
test -s package-lock.json
test -x ./node_modules/.bin/playwright

apt_conf=/etc/apt/apt.conf.d/80-solqaryn-qa-browser-retries
# APT retains the official sources, signature checks and transport settings.
test ! -e "$apt_conf"
trap 'sudo rm -f "$apt_conf"' EXIT
printf '%s\n' 'Acquire::Retries "3";' 'Acquire::http::Timeout "45";' 'Acquire::https::Timeout "45";' 'APT::Update::Error-Mode "any";' | sudo tee "$apt_conf" >/dev/null

retry_setup() {
  local attempt
  for attempt in 1 2 3; do
    if "$@"; then return 0; fi
    if [ "$attempt" -lt 3 ]; then
      echo "Preparacion transitoria fallo; reintento $((attempt + 1))/3." >&2
      sleep "$((attempt * 5))"
    fi
  done
  return 1
}

if [[ $# -eq 1 ]]; then
  retry_setup sudo apt-get update -qq
  retry_setup sudo apt-get install -y default-mysql-client
fi
retry_setup ./node_modules/.bin/playwright install-deps chromium
retry_setup ./node_modules/.bin/playwright install chromium
