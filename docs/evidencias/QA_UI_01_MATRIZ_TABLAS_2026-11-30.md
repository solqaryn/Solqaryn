# QA-UI-01 — Subpunto 2: tablas pobladas y operaciones adicionales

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
