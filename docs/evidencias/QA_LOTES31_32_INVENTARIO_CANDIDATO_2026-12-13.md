# QA — Candidato LIVE lotes 31 y 32

## 2026-12-13 Honduras — Lotes 31–32: recuperación del gate previo a LIVE

- CI causal 49215073816 / 0077c848c60e50aa4d19c4c2c5188113fb75ffc6: SUCCESS, incluidos los cuatro grupos responsive, 2,836 pruebas backend, 34 unitarias dirigidas de inventario, 105 regresiones visuales y verify-required-closure 151410318071.
- Run LIVE 49216420190 / 2f624233728426fde0cb3d752ac9b790c9b005bb: causal SUCCESS; job 151410445940 detenido en Scope Lock antes de ejecutar Python, Chromium o acceso a MySQL QA. El propio ejecutor contenía un término inglés de identidad retirada. Se corrigen las tres expresiones a la nomenclatura de inventario y se preserva intacto scripts/verify-project-scope.mjs. Cero artefactos del intento; ninguna operación LIVE ejecutada.
- Se conserva toda la equivalencia causal, se exige acreditar el intento fallido y su falta de ejecución, se precisa el selector de estado y se identifican las etapas de creación de fixtures sin registrar datos sensibles. Se repite exclusivamente el gate LIVE pendiente, no CI. Sin cambios de aplicación, esquema, proveedores, datos preexistentes o ramas. No se declara cierre antes de resultado positivo.

## 2026-12-13 Honduras — Lotes 31–32: validación LIVE consolidada

Se incorpora un gate independiente y causal de las cinco rutas de alta, edición y detalle de ajustes/existencias. Exige éxito de la ejecución 49215073816, identidad de capas equivalentes al SHA 0077c848c60e50aa4d19c4c2c5188113fb75ffc6, esquema V12 preservado y revocación de dos empresas/usuarios sintéticos con permisos mínimos. Alta y edición reales desde UI, relectura independiente, ajuste confirmado/anulado y stock original restaurado, conciliación MySQL y rechazo A/B/lectura/anonimato. Se bloquean escrituras no autorizadas y tráfico de proveedores; se cubren 16 anchos por ruta. El gate espera CI causal en GitHub sin ambiente QA ni credenciales de datos hasta aprobar; el changeset de pruebas conserva exactamente frontend/backend y no vuelve a disparar el cierre coordinado. No se modifican rutas, empresas existentes, IAM preexistente, schema, migraciones, proveedores o despliegues; no se cambia la certificación hasta PASS. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

**Estado:** ejecución autorizada de pruebas, sin declaración de certificación. Gate causal de CI y lectura de SHA servido; los datos empresariales generados permanecen aislados y las identidades se revocan incluso ante fallo. No se ejecuta si no se acredita la conservación de la identidad pública.
