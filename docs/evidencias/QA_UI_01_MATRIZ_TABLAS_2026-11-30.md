# QA-UI-01 — Subpunto 2: tablas pobladas y operaciones adicionales

## 2026-12-04 Honduras — CERTIFICADO alcance local ejercitado de cuentas por pagar; validación LIVE dirigida

[Run 47383795748](https://github.com/solqaryn/Solqaryn/actions/runs/47383795748), SHA `9aa3e73b1ea240bc3c315a8db8dff7682f1c2c23`, intento 1 SUCCESS. Plan 145218622196, navegador 145218821700, cierre CxP 145221225652 y cierre coordinado 145221304265 SUCCESS; los otros 17 jobs fueron omitidos conforme al plan causal aprobado. El job verificó el JUnit, caso `cxp real paging detail recovery and operation identity`, 1/1 aprobado, sin fallos. [Artefacto 15867450541](https://github.com/solqaryn/Solqaryn/actions/runs/47383795748/artifacts/15867450541), digest publicado `sha256:644310898e516e694cdd5fecf64696c26438f1957e45b227254ed59c4c315998`. Logs comprobados directamente: `QA_CXP_PAGINATOR_HIT_AREA=PASS widths=16 pointer=PASS keyboard=PASS navigation=44px` y `QA_CXP_INTEGRAL=PASS seeded=11 paging=PASS draft_filter=ISOLATED list_recovery=PASS detail_identity=PASS retry_key=PASS lost_response=RECONCILED rbac=PASS isolation=PASS widths=16 reversal=PASS annul=PASS generation=PASS`. Quedan acreditados los escenarios locales ejercitados con persistencia MySQL descartable; las 13 unitarias, los 105 visuales, la compilación de producción y los gates previos conservan su evidencia causal. No se acredita por extrapolación la ruta integral ni operaciones LIVE.

Nueva tanda: navegador QA autenticado de solo lectura, rechazo 503, metadatos incompatibles, duplicados cuando existan filas, recuperación, paginador real de 10/20, cuatro controles de navegación de 44 px y apertura/cierre en las 16 resoluciones, separación de filtros borrador/aplicados cuando haya segunda página, cuatro estados y dos condiciones, moneda normalizada, combinación y limpieza, filtro inválido sin GET, recuperación e identidad del detalle cuando existan filas, guard anónimo, estabilidad de SHA por capa, bloqueo de mutaciones de negocio y artefacto sin datos de negocio. La prueba declara NOT_RUN si no existe población o segunda página; no confunde esos casos con aprobación funcional. El plan exige identidad de QA, conjunto exacto de archivos, árboles aplicativos intactos, cuatro jobs aprobados, 17 skips previstos y descarga/verificación del digest y contenido del JUnit anterior. Revisión estática del arnés; ejecución nueva pendiente. No se modifica aplicación, API, DTO, esquema, IAM, Skills ni infraestructura. No se realizan escrituras de negocio LIVE. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

Alcance: rama qa, modo QA_MANUAL_OWNER. Inicio autorizado por el propietario el 2026-11-30 tras aprobación de la cuarta tanda de estados internos. No declara cerrado el subpunto 1; su cobertura residual vigente permanece en la matriz de estados.

## Evidencia anterior y nueva

- Las pruebas previas de almacenes, ubicaciones y reservas acreditan las operaciones concretas ejercitadas, no todas las tablas o sus tamaños de página.
- El barrido integral de rutas acredita geometría y navegación; no sustituye la validación de identidad, contenido, orden, operaciones ni persistencia sobre tablas pobladas.
- Primera intervención del subpunto 2: dos casos con 12 filas persistidas por caso y cuatro grupos de anchos, 8/8 escenarios aprobados sobre e3d2621d, run 46545749562; no se extiende la cobertura a otras tablas. La API real autentica y aplica el tenant 1 de la base MySQL desechable del runner. No se simula éxito ni se modifica el entorno desplegado. Los prefijos exclusivos separan registros de cada caso.

| Superficie | Operaciones a acreditar | Estado |
| --- | --- | --- |
| Clientes | 12 filas reales, identidad y valores, página siguiente/anterior, orden descendente, 25 filas por página, CSV de los 12 resultados desde primera página, scroll | Acreditada en alcance probado (e3d2621d) |
| Productos | 12 filas reales, identidad y valores, dos páginas reales, orden ascendente/descendente, 25 filas por página, scroll | Acreditada en alcance probado (e3d2621d) |
| Almacenes, ubicaciones y reservas | Reconciliar evidencia anterior y completar operaciones pobladas restantes, paginación múltiple donde corresponda | Parcial; revisar evidencia |
| Sucursales, categorías, proveedores y clasificaciones | Filas reales, campos y operaciones aplicables | Por reconciliar |
| Colores, tallas, marcas, modelos, métodos de pago, descuentos, impuestos, costos de envío | Filas reales, orden y operaciones aplicables | Por reconciliar |
| Usuarios, roles, permisos, auditoría, configuración y cargas masivas | Tablas internas aplicables, valores y operaciones | Por reconciliar |
| Compras y documentos relacionados | Tablas de solicitudes, órdenes, compras, recepciones, facturas, devoluciones, notas de crédito y evaluaciones | Por reconciliar |
| Ventas y documentos relacionados | Tablas de ventas, cotizaciones, pedidos, preparaciones, devoluciones, notas de crédito y facturas | Por reconciliar |
| Inventario | Movimientos, costeo, transferencias, conteos, ajustes, existencias y trazabilidad | Por reconciliar |
| Finanzas y reportes | Cuentas, asientos, períodos, centros de costo, estados financieros, bancos y reportes | Por reconciliar |
| Otras superficies y tablas anidadas | Inventariar según catálogo efectivo de 150 rutas, distinguir no aplica con evidencia | Por reconciliar |

## Criterio de cierre

Para cada tabla aplicable, identificar registros reales, verificar correspondencia API/UI, resultados filtrados, paginación y orden cuando existan, contenido visible y scroll, operaciones permitidas y persistencia cuando aplique. Registrar evidencia causal por SHA y distinguir cobertura de operaciones específicas de RBAC y modales reservadas a sus subpuntos. Las tablas sin filas reales no se certifican como pobladas. No se considera cerrado el subpunto 2 mientras haya una brecha sin resolver.

## Reconciliación complementaria de la cohorte prioritaria — 2026-12-01

Ejecución [46739630665](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665), SHA `bd41f1aa12dedaff0ae9cd24d303d081b8481ef8`, SUCCESS: cuatro grupos con 54/54 casos, 216/216, sin fallos ni omisiones; jobs [142972893272](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893272) (320–390), [142972892828](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972892828) (412–480), [142972893441](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893441) (768–1440), [142972893565](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893565) (1920–2560). Cada log contiene las 54 rutas únicas, Scope Lock PASS, preflight de origen HTTP y titularidad PASS. Los casos de interacción de esta suite se ejecutan en 320, 412, 768 y 1920 px; la navegación/tema de los 16 anchos procede del barrido anterior, no atribuir 16 anchos a cada interacción.

Las rutas con colecciones comprueban una identidad visible de respuesta real o el vacío previsto; las que tienen fixture/semilla exigen colección poblada. No convertir la muestra de hasta diez valores por caso en certificación de todas las filas, paginación, filtros combinados o exportaciones. Se conserva la cobertura de clientes y productos de dos páginas, orden y CSV donde aplica, más las operaciones específicas acreditadas de catálogos. La matriz de estados enlaza la evidencia causal por ruta. Los controles restantes de tablas se mantienen hasta su acreditación específica.
