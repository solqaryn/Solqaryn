#!/bin/sh
set -eu
# Secrets supplied by private mounts, not source code or command arguments.
case "${SOLQARYN_ENV:-}" in QA) ;; *) echo 'Binding VPS QA no autorizado' >&2; exit 1;; esac
case "${TiendaPublicacion__ProveedorHosting:-}" in hostinger-vps) ;; *) exit 1;; esac
case "${Database__ApplyMigrationsOnStartup:-false}" in false) ;; *) exit 1;; esac
# Separately profiled recovery worker: no HTTP process, no API/backup credentials.
if [ "${SOLQARYN_RECOVERY_SMS_WORKER:-false}" = true ]; then
  test "${SOLQARYN_RECOVERY_MAIL_WORKER:-false}" = false
  test "${SOLQARYN_RECOVERY_WHATSAPP_WORKER:-false}" = false
  test -r /run/secrets/recovery_sms_db
  export ConnectionStrings__RecuperacionSms="$(cat /run/secrets/recovery_sms_db)"
  export DOTNET_ENVIRONMENT=Staging
  exec dotnet Solqaryn.API.dll --qa-recuperacion-sms-worker
fi
if [ "${SOLQARYN_RECOVERY_WHATSAPP_WORKER:-false}" = true ]; then
  test "${SOLQARYN_RECOVERY_MAIL_WORKER:-false}" = false
  test -r /run/secrets/recovery_whatsapp_db
  export ConnectionStrings__RecuperacionWhatsApp="$(cat /run/secrets/recovery_whatsapp_db)"
  export DOTNET_ENVIRONMENT=Staging
  exec dotnet Solqaryn.API.dll --qa-recuperacion-whatsapp-worker
fi
if [ "${SOLQARYN_RECOVERY_MAIL_WORKER:-false}" = true ]; then
  test -r /run/secrets/recovery_mail_db
  export ConnectionStrings__RecuperacionCorreo="$(cat /run/secrets/recovery_mail_db)"
  export DOTNET_ENVIRONMENT=Staging
  exec dotnet Solqaryn.API.dll --qa-recuperacion-correo-worker
fi
test -r /run/secrets/connection_db
export ConnectionStrings__DefaultConnection="$(cat /run/secrets/connection_db)"
if [ "${RespaldoEmpresa__TrabajadorActivo:-false}" = true ]; then
  test -r /run/secrets/backup_reader_db
  export RespaldoEmpresa__ConexionSoloLectura="$(cat /run/secrets/backup_reader_db)"
fi
# Both API and worker need the current key when downloads/work are enabled.
if [ "${RespaldoEmpresa__Operativo:-false}" = true ]; then
  version="${RespaldoEmpresa__ClaveVersion:-}"
  case "$version" in ''|*[!a-zA-Z0-9-]*) exit 1;; esac
  [ "${#version}" -le 40 ] || exit 1
  test -r /run/secrets/backup_key
  export "RespaldoEmpresa__Claves__${version}=$(cat /run/secrets/backup_key)"
fi
exec dotnet Solqaryn.API.dll
