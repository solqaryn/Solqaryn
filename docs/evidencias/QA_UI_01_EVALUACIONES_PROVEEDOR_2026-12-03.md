# QA-UI-01 — Evaluaciones de proveedores

Estado: **CERTIFICADO el alcance local ejecutado; ruta integral NO CERTIFICADA.** Fecha: 3 de diciembre de 2026 (Honduras).

## 2026-12-03 Honduras — CERTIFICADO alcance local de evaluaciones de proveedor; validación LIVE dirigida

[Run 47178087348](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348), SHA `3e59cb6c9348c24ed197f3ce6c6d8ae8ac5456b1`, intento 1 SUCCESS. Scope Lock del plan 144509412327, backend 144509716382, higiene 144509716407, frontend 144509716430, navegador 144509716471, smoke 144509716915 y cierres 144511778601/144518326941 aprobados. [JUnit 15762366345](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348/artifacts/15762366345), SHA256 `8f2bfd6a6a0a8fa8e08d312793c4b619542ae99e051c466c9a454abdf2eeb50a`, descargado y verificado: tests=1, failures=0, errors=0, skipped=0; marcador `QA_EVALUATION_POPULATED=PASS seeded=21 generated=1 paging=PASS recovery=PASS stale_detail=REJECTED rbac=PASS isolation=PASS widths=16`. CERTIFICADOS los escenarios ejecutados en MySQL descartable: 21 evaluaciones persistidas, filtros inválidos y vacíos, página inconsistente, recuperación, detalle concurrente, generación real y relectura, idempotencia, RBAC, aislamiento y 16 resoluciones. No equivale a certificación LIVE ni a ruta integral.

Nueva tanda exclusiva LIVE de `/evaluaciones-proveedor`: verificación causal de los ocho gates y JUnit anterior por digest; protección anónima, autenticación en la cuenta/tenant QA existente, 503 y metadatos inconsistentes, reintento, filtros inválidos sin GET, filtro real y limpieza, estado poblado/vacío, 16 resoluciones, paginación real si disponible, detalle con 503/identidad alterada/reintento y filtros combinados si existen registros; validación de entrada de generación sólo si existe permiso, sin POST de negocio. Se registran explícitamente los estados no ejercitados. Scope Lock, identidad estable de ambas capas y cierre obligatorio; no se repite CI general ni escenarios certificados. Preflight: sintaxis del cuerpo JavaScript validada en V8 y diff exacto revisado; workflow basado en el arnés LIVE de recepciones aprobado, sintaxis YAML/Python y self-test de 18 casos se verifican en el nuevo runner. No se ejecutó Chromium local. Sin cambios aplicativos, API, esquema, permisos, Skills, infraestructura ni datos LIVE. Referencia Humanizer consultada en su pin autorizado. Rollback mediante revert del changeset. QA-UI-01 integral continúa NO CERTIFICADO 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## Brechas abiertas

- Equivalencia LIVE de lectura, filtros, detalle y paginación según disponibilidad real.
- Generación y permisos de escritura LIVE no ejercitados; no se crearán fixtures en el entorno desplegado.
- Concurrencia de detalle LIVE y perfiles adicionales no demostrados por esta nueva tanda; se conserva la evidencia local.
- El contador integral permanece 0/150. Recepciones conserva sus resultados previos; QA-UI-02 no se inicia.
