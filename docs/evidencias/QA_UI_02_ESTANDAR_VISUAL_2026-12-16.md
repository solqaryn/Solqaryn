# QA-UI-02 — Certificación del estándar visual transversal

- **Estado:** CERTIFICADO EN QA para el alcance institucional descrito abajo, el 2026-12-16 (Honduras).
- **Revisión verificada en el entorno QA:** `234889a0efb5a4acc866a14be82c3a4da1f400d2`. La identidad y la equivalencia causal del backend se verificaron al inicio y al final de la corrida. La aplicación no cambió en este cierre.
- **Evidencia:** [GitHub Actions](https://github.com/solqaryn/Solqaryn/actions/runs/49902734063), [job de verificación](https://github.com/solqaryn/Solqaryn/actions/runs/49902734063/job/153794013165) y [artefacto JSON](https://github.com/solqaryn/Solqaryn/actions/runs/49902734063/artifacts/17047573763), `sha256:626169475b46fee41a4093f8c7934149cc1d2296baf2309d514222aed0a54572`.
- **Cierre explícito:** `QAUI02_TRANSVERSAL_SAMPLE=PASS palettes=3 routes=3 widths=2 cases=18 writes=0`.

## Alcance y comprobaciones

| Área | Evidencia verificada |
| --- | --- |
| Tema vigente | Lectura autenticada del tema real de QA, encabezado presente y token tipográfico presente en Órdenes de compra. |
| Variación de temas y pantallas | 18 combinaciones: tres paletas sintéticas (clara, oscura y mixta), Órdenes de compra, Períodos contables y Cuentas por cobrar; 390 y 1280 px. Las paletas se aplicaron solo en el navegador y no se guardaron. |
| Contraste, tipografía, superficie y alineación | Trece pares de color semánticos con mínimo 4,5:1, color de foco frente a superficie con mínimo 3:1; encabezado visible con tamaño mínimo de 16 px, token de fuente, superficie de tarjeta donde existe y desbordamiento horizontal de documento de hasta 2 px por redondeo. |
| Iconos institucionales | Iconos SVG y componentes Material de la cabecera en controles visibles: nombre verificable y sin recorte dentro del control. No se reemplazaron iconos. |
| Filtros, estados y recuperación | Filtro de Órdenes de compra con nombre accesible, apertura y salida por teclado con retorno de foco. Carga anunciada, error 503 simulado solo en el navegador, botón Reintentar por teclado y recuperación con GET 200 real. |
| Modal institucional | Consulta de un pago sintético de QA: título accesible, foco contenido al tabular, cierre con Tab y Enter desde Cerrar y devolución al botón original. Escape no descarta el modal, por diseño institucional. |
| Menú móvil y movimiento reducido | Apertura y cierre con teclado, foco devuelto al disparador; reducción efectiva medida en las duraciones computadas del menú y el contenido principal, con desplazamiento no animado. |
| Seguridad del ensayo | Identidad QA exacta, anonimato rechazado, sesión autorizada y empresa vigente, cierre de sesión, cero escrituras de negocio. Sin cambios en configuración ni otras ramas. |

El [CI coordinado previo](https://github.com/solqaryn/Solqaryn/actions/runs/49870107536) conserva evidencia de geometría y barridos en 16 anchos y cierre requerido. Se reutilizó esa evidencia porque los cambios de esta certificación se limitan a pruebas y documentación. No se reabre ni se modifica QA-UI-01 (150/150).

**Límite:** esta es una certificación interna del estándar transversal con pantallas, componentes y estados representativos. No equivale a una auditoría integral WCAG, ni garantiza todas las combinaciones de colores empresariales posibles, componentes no muestreados, fuentes o lectores de pantalla. Debe revalidarse el alcance afectado si cambia un tema, estilo compartido o comportamiento del componente institucional.
