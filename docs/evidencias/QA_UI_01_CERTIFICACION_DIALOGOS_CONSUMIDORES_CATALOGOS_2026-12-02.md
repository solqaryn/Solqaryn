# QA-UI-01 — Certificado de diálogos residuales y consumidores comerciales de catálogos

Fecha: 2026-12-02 (Honduras). SOLQARYN / solqaryn/Solqaryn / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance exacto de los 20 escenarios locales de la tanda.** No equivale a la certificación integral de las cuatro rutas ni de Compras y Ventas.

## Evidencia causal

- SHA: `6ead81aa1090d13b8f5540623266655b4bf445a9`, [run 46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397), intento 1, SUCCESS.
- [Plan 143598560867](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397/job/143598560867): Scope Lock, recuperación causal del run 46917784464, conservación de 46914406830 e inventario PASS.
- [Navegador 143598789983](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397/job/143598789983): compilación API y Angular, MySQL 8.4 descartable, autenticación real, 20 casos PASS; gate de conjunto exacto de nombres y ausencia de errores, fallos y omisiones.
- [Cierre 143605320537](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397/job/143605320537): QA_CATALOG_FINAL_CLOSURE=PASS.
- [JUnit 15629390479](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397/artifacts/15629390479), SHA256 `fa3726be2e15304d62044fd1edaaa011ca10c85a59058606185414161bb5913a`. ZIP descargado y hash comprobado; XML leído: 20 nombres únicos, 0 failure, 0 error, 0 skipped.
- [Mapa 15626097272](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397/artifacts/15626097272), SHA256 `59f1c12fffece2fdd090001a42ef315efcf7e93c42022780df060fd0dae50ba8`. ZIP descargado y hash comprobado; 334 rutas de archivo únicas.

## Resultado individual

| Escenario | 320–390 | 412–480 | 768–1440 | 1920–2560 |
| --- | --- | --- | --- | --- |
| /colores: detalle inactivo, alta y activación | PASS | PASS | PASS | PASS |
| /tallas: detalle inactivo, alta y activación | PASS | PASS | PASS | PASS |
| /marcas: detalle inactivo, alta y activación | PASS | PASS | PASS | PASS |
| /modelos: detalle inactivo, alta y activación | PASS | PASS | PASS | PASS |
| Compras y Ventas: cuatro dimensiones | PASS | PASS | PASS | PASS |

Los primeros 16 casos ejercitan cada diálogo en los cuatro anchos oficiales de su grupo (16 resoluciones por catálogo); verifican detalle de registro persistido inactivo, valores de los campos, apertura, nombre accesible, contención de foco y geometría, cancelación explícita, confirmaciones de alta y activación, retorno de foco, no mutación y lectura propia/ajena. Los cuatro últimos casos se ejecutan en 320, 412, 768 y 1920 px: búsqueda real por marca/modelo/color/talla, variantes con stock y sin stock, selección y consolidación por SKU, costo/precio, eliminación de fila y stock sin cambios; contexto ajeno vacío y anónimo HTTP 401. No se crean compras ni ventas. Los fixtures son exclusivamente locales. No atribuir los 16 anchos a los casos comerciales.

## Reconciliación inicial del mapa

| Capa | Archivos |
| --- | ---: |
| Frontend | 82 |
| API | 15 |
| Application | 94 |
| Domain | 32 |
| Infrastructure | 108 |
| Infrastructure.Migrations | 3 |
| Total | 334 |

El mapa de referencias no es un inventario de 334 rutas de usuario: incluye modelos, DTO, contratos, persistencia, migraciones, pruebas y consumidores. En frontend hay 55 archivos de features y 27 de modelos/servicios. Grupos de features: catálogos (2), Productos (10), Compras (2), Ventas (2), cotizaciones (2), facturas (2), inventario (13), órdenes de compra (1), solicitudes de compra (2), pedidos de venta (2), preparaciones (2), reportes de compras (2), inventario (3) y ventas (2), tienda pública (8). Conservar evidencia de Productos local y LIVE y los recorridos nuevos de Compras/Ventas. La revisión de código identifica que OrdenCompraFormComponent usa el índice de línea en las respuestas asíncronas y SolicitudesCompraShellComponent no descarta respuestas antiguas al cambiar producto. Deben acreditarse/corregirse esos selectores y los demás consumidores aplicables; el mapa no prueba su funcionamiento. Revisar también detalle de Productos y selectores de existencias, movimientos, reservas, conteos, transferencias, trazabilidad, documentos comerciales, reportes y tienda según sus contratos y las evidencias ya existentes.

## Límites y continuidad

Se conserva el Scope Lock de este SHA, la equivalencia del árbol funcional respecto de 2cb185b8 acreditada por el plan, 12/12 E2E y 4/4 unitarias de Productos y la recuperación LIVE de 46914406830. Esta tanda no contiene cambios de aplicación ni pruebas autenticadas nuevas sobre el entorno servido. No se certifican nuevos recorridos LIVE por inferencia; no se ejecuta V10 ni se cambia infraestructura. La titularidad de Plan de cuentas continúa sin acreditarse, no se reasignan cuentas. Contador integral: 0/54 y 0/150 hasta reconciliar todos los escenarios y dependencias. No iniciar QA-UI-02.

Publicación exclusivamente documental, preservando el árbol funcional y los controles aprobados; rollback mediante revert. DEV, MAIN y PROD intactos.
