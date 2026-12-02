# QA-UI-01 — Certificado causal del formulario de Productos

Fecha: 2026-12-02 Honduras. SOLQARYN / solqaryn/Solqaryn / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance funcional aislado de los cuatro formularios corregidos**, no la ruta integral ni el entorno LIVE. El resultado original de 20/24 fue reconciliado con 4/4 nuevos, sin omisiones de los controles seleccionados. El runtime posterior incorpora otros consumidores que requieren su propia regresión.

[Run 46884670298](https://github.com/solqaryn/Solqaryn/actions/runs/46884670298), SHA `afa65622659d402390e8086e3a58e1ceb79ce6d7`, intento 1 SUCCESS. Plan 143472545312: Scope Lock y QA_PRODUCT_RETRY_CAUSAL=PASS, con 20 pruebas anteriores y consulta contable conservadas. Job 143472738646: cuatro formularios 320/412/768/1920 PASS, QA_PRODUCT_FORM_RETRY=PASS cases=4 preserved=20. Compilación Angular y API local aprobadas; [JUnit 15605197647](https://github.com/solqaryn/Solqaryn/actions/runs/46884670298/artifacts/15605197647), SHA256 1d2ee3bc751f79fc6fbaf151d70a1700d4bf44db2fb7c8cb8fd6620aa61b8b63. Gate 143474905230 QA_REQUIRED_CLOSURE=PASS. Total 24/24 de la tanda (20+4), sin repetir V10 ni preflight contable. Render personal QA dep-dc818njrjlhs73c31ld0 LIVE y Vercel QA 8HBryxjrfPdSodQThtrDxRsoiDhb SUCCESS sobre el SHA anterior acreditado; validación HTTP y autenticada de los consumidores modificados pendiente.

| Ancho | Caso | Resultado |
|---:|---|---|
| 320 | Modelo condicionado a Marca, propagación y exclusión de inactivos/ajenos | PASS |
| 412 | Mismo escenario | PASS |
| 768 | Mismo escenario | PASS |
| 1920 | Mismo escenario | PASS |

Acredita también diálogo, teclado/foco, cancelación sin escrituras, cambio de marca sin reescribir combinación existente, cambio de marca de fila, selección color/talla y comprobación de datos ajenos. El entorno MySQL local es descartable. [Prueba original intacta](../../.github/qa/qa-ui01-residual/qa-residual.qa.ts). [Cierre de la tanda original](./QA_UI_01_RESIDUAL_CATALOGOS_PLAN_2026-12-01.md). La consulta física de Plan de cuentas sigue acreditada sólo como diagnóstico de lectura, sin certificar titularidad. No sumar rutas certificadas.
