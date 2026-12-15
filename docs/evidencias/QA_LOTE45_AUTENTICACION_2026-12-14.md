# QA-UI-01 — Lote 45: autenticación ERP

## 2026-12-14 Honduras — Lote 45: autenticación ERP (candidato en preparación)

- Alcance `/login`: validar sobre, identidad, token no vacío y expiración futura antes de aplicar o renovar sesión; rechazar expiración persistida ausente o inválida. Respuestas obsoletas no resucitan sesión ni dejan el formulario bloqueado; recuperación segura del flujo y de permisos sin emisiones. Pruebas dirigidas de sobres, campos inválidos, renovación, logout concurrente y reintento. Se conserva autenticación y RBAC backend; sin cambio de contrato, datos, IAM, esquema, dependencias ni arquitectura. CI existente incluye `core/auth/*.spec.ts`; pendiente compilación, CI y LIVE. No certificar esta ruta ni reabrir `/perfil` por inferencia. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

- Base QA: `9d24eec726c41f3ae95fc687013f8438fd7b0196`. No publicar cambios mientras LIVE 44 esté activo. Se conserva evidencia anterior y matriz vigente; no atribuir el resultado de CI previo al candidato.
- Verificación LIVE pendiente: login inválido y válido con identidad QA designada, contexto servidor, permisos, recuperación, salida segura, responsive y cierre/revocación sin operaciones comerciales.

- Regresión adicional: cuatro expiraciones persistidas inválidas y control positivo con expiración futura. La autoridad de empresa sigue condicionada a validación del backend.

- Rebase técnico sin cambios a los cuatro blobs de código/pruebas del candidato 46086ea: base de recuperación lote 44 `59350a6320f5f216a03cd745cc2c422fc53214d0`; se conserva el CI y la validación LIVE de 44 sin publicar este candidato en qa. El correctivo 44 no modificó los cuatro archivos de autenticación. CI y LIVE de 45 aún no ejecutados.

- Reconciliación sobre `2fddc54ff2d733ce0e77cb7e02687e31bb1cc236`: cuatro archivos de autenticación sin divergencias del lote 44. Se añade revalidación de expiración justo antes de navegación; si vence mientras llegan permisos, se revocan contexto y permisos, se cierra la sesión mediante el servicio existente y se libera el formulario. Regresión temporal con reloj simulado; CI y LIVE pendientes. No modifica el arnés activo ni su despliegue.


## 2026-12-14 Honduras — Lote 45: autenticación ERP (publicado para validación)

- Alcance `/login`. Se integra el candidato revisado `11430d2c6181d1a6837c2b921663821d1244e543` sobre el cierre documental del lote 44 `528aec2f7cff6e6e5b74f451b71d45fff01ed8fb`, sin divergencias en los cuatro blobs de código y pruebas. Validación de respuesta y expiración, recuperación del formulario, protección frente a respuestas obsoletas, revalidación de expiración antes de navegar tras cargar permisos, revocación del contexto empresarial mediante mecanismos existentes. No modifica backend, API, esquema, autorización efectiva, dependencias, workflows ni infraestructura. Matriz 115/150, 35 pendientes; no certificar lote 45 hasta CI y LIVE. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

## 2026-12-15 Honduras — Lote 45: CI acreditado y validación LIVE dirigida

- CI causal [49465592668](https://github.com/solqaryn/Solqaryn/actions/runs/49465592668) SUCCESS, intento 1, SHA `6ccee4c93046c40b6b4a64e3ca1b3509618e1034`, nueve jobs activos aprobados, incluido Scope Lock. Se incorpora arnés LIVE de ejecución única en QA: identidad exacta del despliegue y equivalencia de backend antes/después, usuario QA designado, guard anónimo, 16 anchos, rechazo de credenciales sintéticas inválidas, fallo de red controlado y recuperación, autenticación real, membresía y permisos, expiración local controlada, cierre de sesión y evidencia JSON sin credenciales. Bloqueo de escrituras no-auth; no modifica aplicación, esquema, IAM, datos comerciales, infraestructura ni automatizaciones existentes. No repite CI causal ni certifica LIVE por anticipado. Se conservan 115/150 rutas y 44 lotes certificados. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

## 2026-12-15 Honduras — Lote 45: recuperación de higiene documental

- Run [49536130806](https://github.com/solqaryn/Solqaryn/actions/runs/49536130806), job 152512767065: Scope Lock aprobado; `git diff --check` rechazó una línea vacía al final de la evidencia. El navegador, la autenticación y la preparación Chromium no se ejecutaron. Se elimina la línea vacía y se rearma el único intento QA con padre exacto, preservando equivalencia de runtime respecto de `6ccee4c93046c40b6b4a64e3ca1b3509618e1034`, CI 49465592668 aprobado y arnés original intacto. Se exige diff limpio del changeset acumulado; sin modificación de aplicación, seguridad, base de datos ni automatizaciones. Matriz 115/150, sin certificación nueva hasta evidencia LIVE.
