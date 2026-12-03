# QA-UI-01 — Equivalencia LIVE administrativa, compras y catálogos

## 2026-12-02 Honduras — Equivalencia desplegada y recuperación conjunta de nueve interfaces

La evidencia local administrativa 46993713325 está aprobada y publicada en da39f483382cf6031598e33d836bfa9325649991; se preservan además 46963857094 y 46960065484. Vercel, cuenta personal y espacio SOLQARYN, proyecto QA prj_BIjoIFQz2oSHCosjj7lcc5blck9E, despliegue dpl_5ZzisXVeieeEMvrogCawjb9TmuSC READY, repo solqaryn/Solqaryn, ref qa y SHA da39f483382cf6031598e33d836bfa9325649991; alias canónico confirmado. Se incorpora una sola ejecución coordinada con verificación de Scope Lock y artefactos causales, identidad SHA por capa y equivalencia de árbol, readiness directo/proxy, 21 endpoints protegidos (42 respuestas 401 directas y por proxy), nueve rutas protegidas en Chromium, y nueve escenarios nuevos de recuperación de listados y reportes con MySQL descartable: transporte 503, envoltorio rechazado, lectura auténtica al reintentar, filtros, intervalo inválido, vacío filtrado y 16 resoluciones según caso. No se repiten las unitarias ni los casos locales anteriores. Prueba autenticada LIVE usa exclusivamente una cuenta de pruebas QA existente y designada, a través del login normal y las referencias de configuración SOLQARYN_QA_LIVE_TEST_USERNAME, SOLQARYN_QA_LIVE_TEST_PASSWORD y SOLQARYN_QA_LIVE_TEST_TENANT_ID del environment QA; no se ha comprobado que esas referencias estén configuradas. Si faltan, se registra NOT_RUN explícito, no PASS ni certificación funcional autenticada; las pruebas públicas y locales son independientes. No se crea usuario, rol, permiso, empresa ni sesión artificial, ni se modifica IAM, esquema, backend, frontend, dependencias o infraestructura. No hay mutaciones comerciales LIVE ni exportaciones de datos administrativos LIVE; las nueve exportaciones locales se conservan. La ejecución usa únicamente GitHub y los endpoints canónicos de QA. Sin checkout completo ni compilación local; revisión de sintaxis y contratos en CI. Certificación integral y contador de rutas permanecen sujetos a evidencias reales y restantes escenarios. Exclusivamente QA; rollback por revert de los nuevos arneses. [Documento de la tanda](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md).

## Alcance

| Ruta | Nuevo control |
| --- | --- |
| /auditoria | Recuperación de listado, filtro inexistente y geometría |
| /periodos-contables | Recuperación, intervalo inválido sin GET, filtro de fecha y limpieza |
| /solicitudes-compra y /ordenes-compra | Recuperación de listado, filtro inexistente, limpieza |
| /colores, /tallas, /marcas y /modelos | Recuperación de catálogo, filtro inexistente y limpieza |
| /centro-reportes/administrativos | 503, recuperación, rechazo de rango invertido sin GET, restauración |

Resultado pendiente. No confundir un resultado verde de alcance ejecutado con el cierre de controles autenticados no ejecutados. El contrato de propiedad de períodos y los permisos granulares pendientes no se modifican.
