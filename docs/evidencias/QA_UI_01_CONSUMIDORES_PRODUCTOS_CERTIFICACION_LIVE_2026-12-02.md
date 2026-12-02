# QA-UI-01 — Certificado LIVE de consumidores de Productos

Fecha: 2 de diciembre de 2026. SOLQARYN / solqaryn/Solqaryn / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance de recuperación LIVE, equivalencia del despliegue y consumidores de Productos descritos en este documento.** No certifica integralmente la ruta ni QA-UI-01. [Certificado local previo](./QA_UI_01_CONSUMIDORES_PRODUCTOS_CERTIFICACION_LOCAL_2026-12-02.md).

[Run 46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830), SHA `2cb185b8ee5714d594b17cf9f6a6f9b463518de6`, intento 1 SUCCESS. Los tres trabajos obligatorios aprobados: [plan 143578282982](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578282982), [LIVE 143578533608](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578533608), [cierre 143580900294](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143580900294). Scope Lock, pruebas negativas de identidad, cadena causal, recuperación previa y artefacto JUnit por SHA256 PASS. Se conservan 12/12 E2E y 4/4 unitarias de 46898073948, sin repetir V10 ni pruebas independientes.

QA_PRODUCT_LAYER_IDENTITY=PASS antes y después de la navegación, backend afa65622 y frontend 2cb185b8 (árbol backend equivalente demostrado); readiness Render/proxy y esquema MySQL 142 tablas/119 migraciones, creación de dos identidades temporales A/B, autenticación y contexto propio, vacío real por empresa, contexto ajeno HTTP 403 en ambos sentidos y anónimo HTTP 401 PASS. Cuatro formularios Chromium (320, 412, 768, 1920) PASS: cinco catálogos dependientes vacíos reales, nombre accesible, foco, geometría, cancelación, modelo deshabilitado en cabecera/fila/generador sin marca, cero mutaciones de negocio. Perfil lector B sin acción de creación PASS. QA_UI01_REVOKE=PASS dos veces, incluida comprobación independiente. QA_PRODUCT_CONSUMERS_LIVE=PASS y QA_PRODUCT_LIVE_RECOVERY_CLOSURE=PASS. Posteriormente [Render QA LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc83ijjbc2fs738m63b0) y [Vercel QA SUCCESS](https://vercel.com/solqaryn-platform/solqaryn_qa/GEBpHgdr1L851AGtKEsznVTZwAkj) confirmados sobre 2cb185b8. Se certifica el alcance exacto local y desplegado de consumidores corregidos, no se atribuye escritura LIVE ni cobertura integral a toda ruta. El registro de los dos fallos anteriores se conserva como histórico resuelto.

| Trabajo | Resultado | Evidencia |
|---|---|---|
| Cadena causal, Scope Lock y casos negativos | PASS | [143578282982](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578282982) |
| Autenticación, identidad, readiness y recorrido | PASS | [143578533608](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578533608) |
| Formulario 320, 412, 768 y 1920 px | 4/4 PASS | mismo job LIVE |
| Lector sin creación, A/B, anónimo y revocación independiente | PASS | mismo job LIVE |
| Cierre obligatorio sin omisiones | PASS | [143580900294](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143580900294) |

La aplicación no se modificó en la recuperación. Se acredita el árbol funcional ca80ef86, la evidencia local causal y la equivalencia hasta 2cb185b8. No se ejecutó DDL ni escritura de negocio LIVE. Los roles temporales se revocaron. Las brechas restantes por ruta se conservan en la [matriz](./QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md).
