#!/usr/bin/env bash
set -euo pipefail
if [[ ${RENDER:-} != true || ${ASPNETCORE_ENVIRONMENT:-} != Staging ]]; then
  exec dotnet /app/Solqaryn.API.dll "$@"
fi

if [[ ${Database__ApplyMigrationsOnStartup:-} != false || -z ${SOLQARYN_QA_TUNNEL_SSH_KEY_B64:-} ]]; then
  echo 'QA: falta la clave del túnel o las migraciones automáticas no están desactivadas.' >&2
  exit 1
fi

umask 077
work=$(mktemp -d /tmp/solqaryn-qa-ssh.XXXXXX)
tunnel=
app=
cleanup() {
  local rc=$?
  trap - EXIT
  if [[ -n $app ]]; then kill "$app" 2>/dev/null || true; fi
  if [[ -n $tunnel ]]; then kill "$tunnel" 2>/dev/null || true; fi
  if [[ -n $app ]]; then wait "$app" 2>/dev/null || true; fi
  if [[ -n $tunnel ]]; then wait "$tunnel" 2>/dev/null || true; fi
  rm -f -- "$work/key" "$work/known_hosts"
  rmdir -- "$work"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

printf '%s' "$SOLQARYN_QA_TUNNEL_SSH_KEY_B64" | base64 -d > "$work/key"
unset SOLQARYN_QA_TUNNEL_SSH_KEY_B64
printf '%s\n' 'srv2124141.hstgr.cloud ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIH1rdd2z81LRa7GZMXGEs3fUkJZe5EM2mqi2Rp8ap4A1' > "$work/known_hosts"
env -i PATH=/usr/bin:/bin /usr/bin/ssh \
  -F /dev/null -N -T -p 22 -i "$work/key" \
  -o "UserKnownHostsFile=$work/known_hosts" -o GlobalKnownHostsFile=/dev/null \
  -o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 \
  -o BatchMode=yes -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes \
  -o ConnectTimeout=8 -o ServerAliveInterval=10 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:13306:127.0.0.1:3306 \
  solqaryn-render-qa@srv2124141.hstgr.cloud &
tunnel=$!

# The API checks the live DB schema before serving traffic.
ready=false
for ((i=0;i<80;i++)); do
  kill -0 "$tunnel" 2>/dev/null || break
  if (exec 7<>/dev/tcp/127.0.0.1/13306) 2>/dev/null; then ready=true; break; fi
  sleep 0.25
done
if [[ $ready != true ]]; then
  echo 'QA: no se pudo abrir el túnel local.' >&2
  exit 1
fi
dotnet /app/Solqaryn.API.dll "$@" &
app=$!
set +e
wait -n "$app" "$tunnel"
status=$?
if ! kill -0 "$tunnel" 2>/dev/null; then
  echo 'QA: se perdió el túnel SSH; reiniciando el servicio.' >&2
  exit 1
fi
exit "$status"
