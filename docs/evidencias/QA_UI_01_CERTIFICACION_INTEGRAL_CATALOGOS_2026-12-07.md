# QA-UI-01 — Certificación integral de cuatro rutas administrativas de catálogo

**Fecha:** 2026-12-07 (Honduras). **Ámbito:** `solqaryn/Solqaryn`, `qa`, `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`, versión de producto `1.0.0`.

## Actualización vigente — 2026-12-07: quinto catálogo cerrado

Esta acta certificó primero las cuatro rutas administrativas de producto, con contador histórico **4/150** en ese momento. El expediente posterior [QA_UI_01_CERTIFICACION_INTEGRAL_CINCO_RUTAS_2026-12-07.md](QA_UI_01_CERTIFICACION_INTEGRAL_CINCO_RUTAS_2026-12-07.md) acredita asimismo `/metodos-pago` mediante [QA 47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468) y [QA LIVE 47860855262](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262), con operaciones/RBAC y cinco filas reales desplegadas, 16 tamaños, reintentos, cero mutaciones LIVE, tres jobs verdes y cierre obligatorio. **Estado vigente: 5/150 rutas certificadas; QA-UI-01 global permanece abierto.** Las referencias a 4/150 y a la quinta como pendiente en el texto original de esta acta son cronológicas y no el dictamen más reciente.

## Decisión de certificación

**CERTIFICADAS INTEGRALMENTE en su ámbito funcional de ruta administrativa**: `/colores`, `/tallas`, `/marcas` y `/modelos`.

La certificación reconcilia las evidencias independientes ya aprobadas de carga, error, vacío, recuperación, tablas pobladas, filtros, búsqueda, CRUD y mutaciones, modales, enfoque y teclado, RBAC granular, aislamiento empresarial, uso persistido en Productos/Compras/Ventas, dependencia Modelo→Marca, consumidores directos, equivalencia desplegada de lectura autenticada y 16 tamaños responsive. No se ejecutan otra vez los casos aprobados ni se usan nombres de archivo o resultados de compilación aislados como sustitutos de funcionalidad. El alcance es la ruta de mantenimiento y sus contratos consumidores directos; **no certifica por transferencia otras rutas de ERP ni operaciones contables, fiscales o externas de esos consumidores**.

| Control | Evidencia y condición |
| --- | --- |
| CRUD, estados internos y persistencia real | [QA 46724093407](https://github.com/solqaryn/Solqaryn/actions/runs/46724093407) SUCCESS y [QA 46714425906](https://github.com/solqaryn/Solqaryn/actions/runs/46714425906) SUCCESS; lectura, vacío sin filtros, transporte 503, altas/reintentos, edición, activar/desactivar, borrado lógico, persistencia, marca inactiva, modelo dependiente e identidad propia/ajena |
| Cinco permisos de mutación y denegaciones | [QA 46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627) SUCCESS y [QA 46730660824](https://github.com/solqaryn/Solqaryn/actions/runs/46730660824) SUCCESS; 24 casos RBAC granulares (6 por catálogo), 401/403, perfiles individuales y persistencia |
| Diálogos, foco y consumidores comerciales | [QA 46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) SUCCESS, 20/20: 16 escenarios de modales a través de 16 resoluciones y cuatro de Compras/Ventas sobre variantes propias/ajenas |
| Consumidores de Productos y equivalencia LIVE | [QA 46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830) SUCCESS y [QA 47129802842](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842) SUCCESS; formulario, variantes, guard, cuatro catálogos en lectura y recuperación LIVE autenticada |
| Pantallas de Solicitudes y Órdenes consumidoras de variantes | [QA 46960065484](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484) SUCCESS; preservación de respuestas tardías y selección por línea según su contrato de variantes, sin crear una nueva integración directa de catálogo |
| Cuatro filtros de Productos con variante persistida | [QA 47847822787](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787), caso `QA5-FINAL /productos filtros Marca Modelo Color Talla con variante propia y aislamiento` PASS, aunque el **run completo terminó FAILURE por otros casos**. JUnit [16073166880](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787/artifacts/16073166880), digest publicado `4c3f7357c99db3c6283f5c85da966f3c1933efd9b9ed6d7ad096742955e449b8`; recuperado y comprobado causalmente por el plan posterior. No se atribuye a ese run una aprobación global |
| Cobertura responsive y CI actual | [QA 47824061818](https://github.com/solqaryn/Solqaryn/actions/runs/47824061818) SUCCESS: 150 rutas, 16 anchos, 2.400 comprobaciones, compilación, backend, frontend y smoke; las rutas de catálogos conservaron la lógica certificada por equivalencia de código |
| Lote de cinco rutas dirigido | [QA 47829021855](https://github.com/solqaryn/Solqaryn/actions/runs/47829021855) SUCCESS, primera tanda 5/5, sin convertir los cuatro casos en una certificación independiente por sí solos |

## Inventario técnico, sin inflación de cobertura

El mapa anterior con **334 archivos** incluye backend, entidades, contratos, DTO, adaptadores, migraciones y pruebas; no representa 334 consumidores funcionales directos ni 334 rutas. El gate `QA_UI01_FIVE_INTEGRAL_PLAN=PASS source_consumer_equivalence=YES direct=4 preserved_certificates=6` del [run 47847822787](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787) identificó exactamente cuatro archivos de features Angular que consumen directamente `CatalogoProductoService`:

1. `catalogos-producto/catalogo-producto-list.component.ts`
2. `productos/productos-list.component.ts`
3. `productos/producto-form.component.ts`
4. `productos/producto-variantes.component.ts`

Los cuatro componentes conservan hashes de las fuentes certificadas; el generador de combinaciones recibe opciones por `@Input`, Compras/Ventas consumen variantes persistidas y Solicitudes/Órdenes consumen su selector de variantes. El mapa de origen, los servicios y controladores de catálogo y sus permisos no registran cambios de código de catálogo desde las certificaciones de referencia; la comparación de Git respecto de `6ead81aa` no detectó cambios en controladores/API de catálogo. La certificación de cada consumidor *como ruta ERP* permanece bajo su propio expediente y no se traslada artificialmente a este certificado.

## Clasificación binaria

| Ruta | Estado |
| --- | --- |
| `/colores` | CERTIFICADA |
| `/tallas` | CERTIFICADA |
| `/marcas` | CERTIFICADA |
| `/modelos` | CERTIFICADA |
| `/metodos-pago` | **NO CERTIFICADA integralmente en esta acta**: su expediente RBAC/LIVE permanece independiente |

**Progreso de QA-UI-01 tras esta reconciliación documental: 4/150 rutas integralmente certificadas.** Permanecen otras 146 sin certificado integral, incluida Métodos de pago hasta acreditar su último control y equivalencia LIVE aplicable. Esto no constituye certificación global QA-UI-01, que permanece abierta. Ningún escenario `NOT_RUN` es contabilizado como PASS.

Certificación documental de fuente y equivalencia, sin modificación de Angular/API/BD, sin migraciones, sin ejecución nueva, sin intervención de DEV/MAIN/PROD/R1 ni seis automatizaciones. El cambio documental es reversible por `git revert`. `MAPA_ARQUITECTURA: SIN_CAMBIO`.
