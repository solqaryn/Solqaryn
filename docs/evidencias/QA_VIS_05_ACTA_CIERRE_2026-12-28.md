# Acta QA VIS-05 — 28/12/2026 HN

**Certificación:** contraste semántico y estados del editor de identidad visual, plataforma y empresa, QA Render/Vercel. Seis pares explícitos texto/fondo con mínimo 4,5:1 y un control de foco con mínimo 3:1; diez pares derivados adicionales, para 17 mediciones. La UI bloquea guardado inseguro y el servidor rechaza el PUT directo incompatible (HTTP 400 sin mutación); las sugerencias se aplican sólo cuando el usuario las elige. No se certifica accesibilidad universal WCAG.

## Evidencia técnica

- Cuatro corridas causales [52252441816](https://github.com/solqaryn/Solqaryn/actions/runs/52252441816), [52252793547](https://github.com/solqaryn/Solqaryn/actions/runs/52252793547), [52253451706](https://github.com/solqaryn/Solqaryn/actions/runs/52253451706), [52254570193](https://github.com/solqaryn/Solqaryn/actions/runs/52254570193): 132 unitarias Angular distintas, lint, 649,34 kB/650, 19 pruebas .NET dirigidas (incl. migración histórica en MySQL aislado); 2 casos API reales y 5 casos Chromium ×16 anchos=80 controles, incluidos roles lectores y empresas A/B. Recuperaciones de fixtures y selector sin cambio del producto. JUnit 18033611044 y 18033047948, equivalencia [52256879621](https://github.com/solqaryn/Solqaryn/actions/runs/52256879621) job161601044142 PASS.
- Regresión de identidad/logo [52256879130](https://github.com/solqaryn/Solqaryn/actions/runs/52256879130) y Lote 30 [52256879173](https://github.com/solqaryn/Solqaryn/actions/runs/52256879173) aprobaron. Auditor histórico [52256879192](https://github.com/solqaryn/Solqaryn/actions/runs/52256879192) rojo antes de SSH por secreto histórico ausente; conserva conteos antiguos y no alcanzó MySQL. No se presenta como aprobado ni se rehabilita la credencial. No aplica nueva migración VIS-05. Consulta operativa de metadatos en transacción READ ONLY con ROLLBACK: UUID QA esperado, MySQL 8.4.13, TLS obligatorio, 192 tablas, 149 migraciones, 111 triggers. Antes de un cambio de esquema, realizar auditoría vigente y restauración aislada del esquema real, sin reactivar el acceso histórico.
- Render QA `dep-dcp1tb2vcj2c73a63mh0`, Vercel administrativo QA `dpl_BCJcQjcV6T4Uy6mNHCFKJQMyfkii`, ambos revisión `fa8eb28f4f2335b7fe13fbcf108a07dd018c659b`, comprobados mediante cabeceras reales; readiness 200 DB connected, portal 200 y API privada desde portal 404. Sin deploy del portal/VPS.
- LIVE [52258685034](https://github.com/solqaryn/Solqaryn/actions/runs/52258685034), job161606947769, ambas identidades aprobadas: 17 pares, guardado inseguro bloqueado sin sustitución, sugerencia explícita por teclado, estados ilustrativos carga/vacío/éxito/advertencia/error/información, foco, movimiento reducido, vista pública y ERP en sandbox, raíz intacta, descarte, 360/375/1280, cero escrituras no auth. Revisiones exactas antes y después.
- Artefacto 18033858661 SHA-256 `a8547cf7fbc47f0f7a2e338010bd28fb159fb9f71a9c8525ff845babe9776dec`, ZIP y JSON descargados y validados. Marcador `QA_VIS05_LIVE=PASS scopes=2 no_preview_writes=PASS exact_revisions=PASS`.

## Aislamiento y limpieza

Plan de empresa sintética 202 restaurado a 4, dos actores temporales y sus roles/sesiones revocados, temporizadores cancelados, secreto SOLQARYN_QA_VIS05_EPHEMERAL eliminado y ausencia confirmada tras recarga. No se guarda tema en datos reales ni se cambia esquema, catálogo de planes, R2, portal público, DNS, VPS o producción; sin compras. Pruebas de guardado únicamente en MySQL aislado.

## Continuidad

39/83 certificados (46,99%), 3 diferidos autorizados, 41 pendientes. VIS-06: programación por temporada y persistencia. VIS-07: validación integral de guardado y propagación en ambos ámbitos. No se certifican anticipadamente.
