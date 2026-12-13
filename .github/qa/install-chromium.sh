#!/usr/bin/env bash
set -euo pipefail

# Run from frontend after npm ci. Use the installed, lockfile-pinned CLI.
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --mysql-client ) ]]; then
  echo 'Usage: install-chromium.sh [--mysql-client]' >&2
  exit 2
fi
test -s package-lock.json
test -x ./node_modules/.bin/playwright

# Prefer the runner's working tools. Do not contact unrelated APT repositories
# when the lockfile-pinned browser and requested SQL client already work.
apt_conf=/etc/apt/apt.conf.d/80-solqaryn-qa-browser-retries
apt_sources=/etc/apt/sources.list.d/ubuntu.sources
apt_work=''
apt_configured=false

cleanup() {
  local rc=$?
  if [[ "$apt_configured" == true ]]; then
    sudo rm -f -- "$apt_conf"
  fi
  if [[ -n "$apt_work" ]]; then
    rm -rf -- "$apt_work"
  fi
  return "$rc"
}
trap cleanup EXIT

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

prepare_ubuntu_apt() {
  if [[ "$apt_configured" == true ]]; then return 0; fi
  # Only needed for OS dependencies on the hosted Ubuntu runner. Keep the
  # original signed Ubuntu source; do not edit source files, trust keys or
  # disable signature checks. Third-party SDK repos are irrelevant here.
  grep -qx 'ID=ubuntu' /etc/os-release
  test -s "$apt_sources"
  grep -Eq '^Signed-By:[[:space:]]+/usr/share/keyrings/ubuntu-archive-keyring\.gpg[[:space:]]*$' "$apt_sources"
  test -s /usr/share/keyrings/ubuntu-archive-keyring.gpg
  test ! -e "$apt_conf"
  apt_work="$(mktemp -d)"
  mkdir "$apt_work/empty-sources"
  chmod 755 "$apt_work" "$apt_work/empty-sources"
  # The subprocess spawned by Playwright install-deps also reads this config.
  # Restore the runner's original APT configuration on exit.
  printf '%s\n' \
    'Acquire::Retries "3";' \
    'Acquire::http::Timeout "45";' \
    'Acquire::https::Timeout "45";' \
    'APT::Update::Error-Mode "any";' \
    "Dir::Etc::sourcelist \"$apt_sources\";" \
    "Dir::Etc::sourceparts \"$apt_work/empty-sources\";" \
    | sudo tee "$apt_conf" >/dev/null
  apt_configured=true
  echo 'QA_APT_SCOPE=SIGNED_UBUNTU_ONLY'
}

browser_probe() {
  node --input-type=module <<'NODE'
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ headless: true, timeout: 30000 });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 480 } });
  await page.setContent('<main>QA Chromium readiness</main>');
  if (await page.locator('main').textContent() !== 'QA Chromium readiness')
    throw new Error('Chromium DOM probe failed');
  const png = await page.screenshot({ type: 'png', timeout: 10000 });
  if (png.length < 100 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    throw new Error('Chromium screenshot probe failed');
} finally {
  await browser.close();
}
NODE
}

if [[ $# -eq 1 ]]; then
  if ! command -v mysql >/dev/null || ! mysql --version; then
    prepare_ubuntu_apt
    retry_setup sudo apt-get update -qq
    retry_setup sudo apt-get install -y default-mysql-client
    mysql --version
  fi
  echo 'QA_MYSQL_CLIENT=PASS'
fi

retry_setup ./node_modules/.bin/playwright install chromium
if ! browser_probe; then
  prepare_ubuntu_apt
  retry_setup ./node_modules/.bin/playwright install-deps chromium
  browser_probe
fi
echo 'QA_CHROMIUM_READY=PASS'
