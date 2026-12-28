# Acta QA VIS-03 — 28/12/2026 HN

**Certificación:** plataforma y empresa en QA Render/Vercel, con la revisión exacta servida. La validación de persistencia estacional se reserva a VIS-06; aquí se acredita la herencia por campo y la protección de escritura.

- Candidato [52244327002](https://github.com/solqaryn/Solqaryn/actions/runs/52244327002), job 161560763729: 127 unitarias, lint, paquete inicial 649,32 kB/650, cinco casos ×16 anchos (80 controles) y sexto caso de concurrencia: 409 para versión obsoleta, 400 para HEX inválido, 403 para cruce; valor inicial guardado íntegro.
- Equivalencia [52245122200](https://github.com/solqaryn/Solqaryn/actions/runs/52245122200) job 161563300197; regresiones de identidad 52245121795 y correo/automatización 52245121760 verdes.
- Vercel administrativo QA `dpl_EfmYHupXYErdd11nF7zb4atEEUmz` revisión `9c682dbd92667fa6ea10b7f7a92897af0927adf3`. API Render `e64f7073f998acf30e5835622384b8b172b2631e`.
- LIVE [52246337562](https://github.com/solqaryn/Solqaryn/actions/runs/52246337562) intento 2, job 161568239685: ambos ámbitos PASS, 15 campos, HEX inválido, restauración selectiva, empresa hereda el valor global real, secundario preservado, descarte, 360/375/1280, cero escrituras de preview. Revisión antes y después idéntica. El intento 1 se detuvo antes del login por desfase de cabecera de despliegue; la comprobación posterior HTTP 200 confirmó la revisión correcta y sólo se relanzó ese job.
- Artefacto 18030876328, SHA-256 a1b0d2d45d3db5780bf277ed601c9a29fc6f02be66311d5d0ddebc75d075b447; ZIP verificado localmente y JSON sin datos personales. Marcador QA_VIS03_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS.

## Seguridad, aislamiento y limpieza

Se verificó restauración temporal del plan sintético 202 a 4, revocación de dos actores y roles/sesiones mediante limpieza, temporizadores detenidos, secreto SOLQARYN_QA_VIS03_EPHEMERAL eliminado y ausencia confirmada después de recarga en GitHub. Otros secretos intactos. No cambios en datos reales, catálogo de planes, backend Render/VPS, portal público, R2, DNS, producción ni compra alguna. La escritura de prueba de concurrencia se limitó al MySQL descartable de CI.

## Continuidad

37/83 certificados, 3 diferidos autorizados, 43 pendientes; se habilita VIS-04. Este cierre es exclusivamente documental y no inicia un nuevo despliegue.
