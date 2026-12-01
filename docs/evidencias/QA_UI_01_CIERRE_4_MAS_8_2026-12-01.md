# QA-UI-01: cierre coordinado de cuatro y ocho rutas

**Estado vigente: correcciones V8/V10 y cierre 4+8 certificados en el alcance probado de CI descartable; certificación integral y V10 servida pendientes.** Rama `qa` exclusivamente. Las verificaciones previas de recuperación de listados no sustituyen las operaciones ni el aislamiento.
- Lote de cuatro: [46561647571](https://github.com/solqaryn/Solqaryn/actions/runs/46561647571), 16/16 escenarios dirigidos en `32ef51e2`.
- Lote de ocho: [46563642986](https://github.com/solqaryn/Solqaryn/actions/runs/46563642986), 32/32 escenarios dirigidos en `9f731587`.
- Cotizaciones/Pedidos: [46565710644](https://github.com/solqaryn/Solqaryn/actions/runs/46565710644), ensayo MySQL A/B del repositorio de lectura paginada en `a66e58d`. No demuestra por sí solo todas las acciones ni el estado desplegado.

| Ruta | Evidencia necesaria además del listado verde |
| --- | --- |
| Cuentas por cobrar | Factura ficticia con saldo exacto, estado vacío real, exclusión de estados no cobrables, lectura autorizada y alcance empresarial. El listado en sí no escribe. |
| Solicitudes de compra | Alta, edición, envío, aprobación y rechazo con persistencia, catálogo de productos/proveedores y respectivos permisos. |
| Centros de costo | Alta y edición, catálogo de sucursales, activación/desactivación, eliminación lógica, unicidad por empresa y A/B para los cuatro tipos. No cerrar sin solución de propiedad. |
| Cotizaciones | Datos y vacío, alta/edición, envío, resolución y conversión o duplicación según permiso; datos y acciones separados por empresa. |
| Facturas de proveedor | Edición de borrador, registro/anulación, validación de orden, proveedor, recepción y totales; aislamiento A/B. |
| Notas de crédito de proveedor | Alta/edición, registro/anulación, saldo e integridad con factura y devolución; aislamiento A/B. |
| Devoluciones a proveedor | Alta/edición, confirmación/anulación con inventario y referencias a recepción/factura; aislamiento A/B. |
| Pedidos de venta | Alta desde cotización, detalle/edición, reserva, facturación y anulación según estado; aislamiento por empresa y roles. |
| Evaluaciones de proveedor | Generación desde recepción materializada, reejecución idempotente, detalle y filtros; permisos y alcance empresarial. |
| Devoluciones de clientes | Alta, confirmación/anulación, cantidades, saldo o inventario según resolución; aislamiento A/B. |
| Movimientos de inventario | Kardex persistido con filtros, detalle y vacío real, sin escribir desde esta vista; aislamiento de movimientos y catálogos. |
| Cuentas por pagar | Generación desde factura registrada, aplicación/reversión de asiento ficticio, saldos e idempotencia, anulación según estado; aislamiento A/B. |

La prueba en preparación usa Playwright, el servidor real del runner y MySQL descartable. Habilita empresas A y B y una identidad lectora sin permiso de escritura en ese entorno. Verifica una fila conocida, empresa vacía separada, permiso de lectura y rechazo sin autenticación, sin imprimir filas. Las operaciones de referencia, la cobertura de cada permiso y los datos de ambas empresas deben revisarse antes de publicar la corrida de cierre. No simula éxitos ni permite cambiar el contexto de una instalación en servicio.

## Propiedad de Centros de costo

El modelo actual no acredita propiedad explícita para Departamento, Proyecto o Unidad de negocio, que no tienen sucursal. El control de sucursal debe respetarse, pero no puede asignar empresa a los otros tipos. El diseño requiere un propietario empresarial aplicado desde el contexto autenticado, consistencia con la sucursal cuando aplique y unicidad de código activo por empresa. El inventario y mapeo de registros históricos deben hacerse por separado con evidencia verificable; nunca asignar al azar ni exponer registros sin propietario válido. Una prueba sobre datos sintéticos no autoriza cambios de esquema o datos en un entorno servido.

## Reconciliación de evidencia — 2026-12-01

En `b0104b60d2c786a5e990e1e942506792b73774bb`, [Chromium 46641192018](https://github.com/solqaryn/Solqaryn/actions/runs/46641192018) registró 78/79 en cada uno de los cuatro grupos (312/316). Jobs: 142620470532, 142620471016, 142620471067 y 142620471147. El único escenario fallido en cada grupo fue el cierre real 4+8, exclusivamente en el conteo de Centros de costo para la empresa B, que debía estar vacía. Los 48/48 escenarios dirigidos de listados (12 rutas x 4 grupos) pasaron; las otras 11 rutas del cierre completaron las comprobaciones ejercidas (44/48 comprobaciones por ruta/grupo). [CI 46641191869](https://github.com/solqaryn/Solqaryn/actions/runs/46641191869), [certificación viva 46641191897](https://github.com/solqaryn/Solqaryn/actions/runs/46641191897), [MySQL 46641192066](https://github.com/solqaryn/Solqaryn/actions/runs/46641192066) y [Oracle 46641191833](https://github.com/solqaryn/Solqaryn/actions/runs/46641191833) concluyeron SUCCESS sobre ese SHA.

**Lote 4:** tres rutas acreditadas en el alcance efectivamente ejercitado; Centros de costo bloquea el cierre. **Lote 8:** ocho listados y las comprobaciones reales ejercitadas acreditados sobre ese SHA, sin extender el resultado a todas las transiciones, permisos o catálogos de la tabla anterior. No se declara certificación integral.

## Corrección V10 (código; validación pendiente)

Se incorpora EmpresaId nullable para preservar históricos sin propietario probado, filtro de lectura por autoridad empresarial privada, propietario inmutable desde el contexto autenticado, escritura fail-closed y verificación de sucursal. Se conserva el borrado lógico y se cambia la unicidad normalizada de código a empresa. La FK física compuesta exige coincidencia de empresa y sucursal; la migración sólo deriva propietario de una relación estructural de sucursal existente. Departamento, Proyecto y Unidad de negocio históricos sin evidencia quedan en cuarentena, sin reasignación arbitraria. Snapshot y bootstrap nuevo se actualizan. Se añaden pruebas InMemory, MySQL y Playwright para los cuatro tipos. Esta evidencia requiere CI del nuevo SHA; no se ha aplicado V10 a una base servida.

Antes de cualquier aplicación: identificar y preservar registros legacy, verificar backup, ensayar exactamente V10 sobre copia restaurada, comprobar integridad, permisos y conteos antes/después y obtener autorización explícita sobre el SHA. No desplegar backend incompatible con el esquema V9; no se altera DEV ni MAIN.

## Revisión de la corrida correctiva 72bca517

- [Barrido 46651161847](https://github.com/solqaryn/Solqaryn/actions/runs/46651161847): grupos 320–390, 768–1440 y 1920–2560 con 79/79 cada uno, incluido cierre 4+8 (3/3 ejecutados); grupo 412–480 no ejecutó pruebas por descarga APT de Chromium, job 142655413756. Se relanzó únicamente ese job sobre el mismo SHA. No se atribuye el fallo a la aplicación.
- [MySQL A/B 46651162022](https://github.com/solqaryn/Solqaryn/actions/runs/46651162022), [CI 46651161808](https://github.com/solqaryn/Solqaryn/actions/runs/46651161808), [Oracle 46651161794](https://github.com/solqaryn/Solqaryn/actions/runs/46651161794) y [certificación viva 46651161834](https://github.com/solqaryn/Solqaryn/actions/runs/46651161834): SUCCESS. La prueba V8 de galería [46651161795](https://github.com/solqaryn/Solqaryn/actions/runs/46651161795) registró 41/42; su fixture pre-V8 no desmontaba la FK V10 dependiente del índice de sucursales. Corrección exclusivamente en el fixture descartable, restauración y verificación V8/V10 y prueba de rechazo físico cruzado. Pendiente CI causal del ajuste; no hay cambios en archivos de aplicación o migraciones respecto a 72bca517. Los pendientes de alcance integral, ensayo de respaldo y aplicación autorizada de V10 se conservan.

## Certificación de la intervención correctiva — 2026-12-01

**CERTIFICADA la corrección y el alcance funcional efectivamente ejercitado en CI descartable.** No equivale a cierre integral de QA-UI-01 ni a certificación de V10 desplegada.

- SHA funcional: `72bca51744d3d124424a8660faf5c0c01fce15b0`. [Barrido 46651161847, intento 2](https://github.com/solqaryn/Solqaryn/actions/runs/46651161847/attempts/2): SUCCESS, 316/316 (79 por grupo). Los logs originales de jobs 142655413674, 142655413698 y 142655413181 acreditan 237/237; el nuevo job 142694438187 acredita 79/79 para 412–480 px. El fallo APT queda cerrado, sin reejecutar los otros grupos.
- Cierre real 4+8: 4/4 ejecuciones aprobadas (una por grupo), incluye lectura propia, empresa B inicialmente vacía, lectura restringida y rechazo anónimo en los 12 listados. Centros de costo: además alta, lectura, edición, eliminación lógica y rechazo de escrituras cruzadas/lector para sus cuatro tipos según aserciones ejecutadas. [MySQL A/B 46651162022](https://github.com/solqaryn/Solqaryn/actions/runs/46651162022), job 142655413340: 8/8, QA_COMMERCIAL_OWNERSHIP_MYSQL=PASS y QA_COMMERCIAL_EF_MODEL=PASS. No extender estos resultados a transiciones no ejercitadas.
- SHA correctivo `d7be96c4c4c29873760bd425b74c2a7830890c51`: diff respecto a 72bca517 revisado, exactamente tres archivos (fixture QaSucursalGaleriaMySqlTests.cs, CHANGELOG_AI.md y este documento). Sin modificaciones en aplicación, migraciones, dependencias, configuración ni pruebas del barrido, por lo que se conserva su evidencia causal.
- [Galería V8 46662370217](https://github.com/solqaryn/Solqaryn/actions/runs/46662370217), job 142695112052: 42/42, 0 fallos, 0 omitidas; cerrada la regresión del fixture V8/V10. Verificación de ambos esquemas y rechazo físico 1452 con FK de Centros de costo repuesta.
- [CI 46662370237](https://github.com/solqaryn/Solqaryn/actions/runs/46662370237): SUCCESS; Scope Lock aprobado job 142695113709, backend 2686/2686 job 142695113908, frontend SUCCESS job 142695113207. Skill canónica QA cotejada con la instalada, coincidencia del cuerpo; stack Angular 22.2.1, .NET 10, EF Core 10.0.12, Oracle MySQL 10.0.9.
- [Oracle EF10 46662370252](https://github.com/solqaryn/Solqaryn/actions/runs/46662370252), job 142695113816: SUCCESS para su contrato de lectura existente, incluidos V8/V9; no demuestra aplicación V10 a Aiven. [Certificación viva 46662370293](https://github.com/solqaryn/Solqaryn/actions/runs/46662370293), job 142695112796: disponibilidad, aislamiento y binding QA aprobados; no acredita SHA V10 desplegado.
- Bloques 4 y 8: certificados los escenarios de listado y cierre real ejecutados (12/12 rutas, cuatro grupos). Bloque 10: certificados estados dirigidos y altas/ediciones reales en CI (40/40 escenarios dirigidos y 20/20 pruebas de las cinco familias). Se mantienen explícitamente las transiciones y operaciones dependientes no acreditadas de la matriz. Esta certificación no cambia el denominador de rutas integralmente certificadas.
- **Pendiente operativo independiente:** inventario histórico de propietarios, respaldo verificable Aiven QA, restauración y ensayo exacto V10, autorización específica, aplicación controlada, despliegue compatible y comprobación SHA LIVE/funcional. No se ejecuta ni autoriza ninguna de estas acciones en este cierre documental. QA-UI-01 integral permanece parcial. No se modifica DEV, MAIN, datos servidos, servicios ni automatizaciones.

## Ampliación de cierre de los tres bloques — 2026-12-01

La certificación anterior de los 22 componentes se limita a los escenarios efectivamente ejecutados. Esta intervención amplía la evidencia sin declarar aprobados los nuevos escenarios antes de CI causal.

- Cuentas por cobrar: saldo exacto y exclusión de registros no cobrables; recorrido de factura de pedido y liquidación ficticia local.
- Solicitudes: modificación de borrador, referencias a catálogos, rechazo y autorización de decisiones.
- Centros de costo: cuatro tipos en A y B, código idéntico permitido entre empresas y rechazado dentro de una, vínculo de sucursal, filtros, activación/desactivación y borrado lógico; rechazos de escritura por lector y cruce de empresa.
- Cotizaciones/pedidos: edición, duplicación, rechazo, conversión, reserva, facturación y anulación de pedido no facturado; pruebas de permisos y de persistencia.
- Compras: cadena independiente de orden/recepción/factura, edición/registro/anulación de factura y nota de crédito; devolución de proveedor, cantidad, referencia de origen y total de crédito; rechazo de operaciones ajenas.
- Evaluaciones y CxP: reejecución idempotente, anulación de cuenta después de reversión y ausencia de escritura ajena; Kardex: producto, origen, correlación y consulta vacía; devolución cliente: alta idempotente, confirmación/anulación y referencia de venta/factura.
- Advertencia funcional: las implementaciones vigentes de DevolucionClienteService y DevolucionProveedorService acreditan transiciones documentales, pero no realizan por sí solas un reembolso, movimiento de stock o nota de crédito al confirmar. No se inventan efectos financieros ni se certifican efectos no ejercitados. La integración de esos efectos exige reconciliar el contrato de dominio y evidencia transaccional aplicable.
- V10: nuevo ensayo específico sobre respaldo cifrado de Aiven QA, topología de origen exacta 142 tablas/118 marcadores V9, restauración local 8.4.11, migración EF exacta V9->V10, huellas de las filas y metadatos históricos, comprobación de propietario determinista y conteos agregados de registros sin propietario. No aplica DDL a Aiven; conserva el respaldo cifrado sólo si el ensayo aprueba. Pendiente resultado y autorización explícita de aplicación y despliegue.

Sin cambios en el código funcional, migraciones, infraestructura servida o permisos. Las nuevas aserciones y el ensayo deben superar sus ejecuciones de QA; los escenarios previamente certificados conservan su evidencia.

## Corrección de ejecución — Scope Lock (2026-12-01)

El SHA `c9c4cc599d45d49475284510bcc52b0dbcb7162a` fue rechazado antes de las pruebas por un término inglés que colisionaba con una identidad retirada del proyecto. Causa confirmada en [ensayo V10 46669516874](https://github.com/solqaryn/Solqaryn/actions/runs/46669516874/job/142720573860), [higiene 46669516590](https://github.com/solqaryn/Solqaryn/actions/runs/46669516590/job/142720573821) y los cuatro jobs de [barrido 46669516505](https://github.com/solqaryn/Solqaryn/actions/runs/46669516505). Se corrigen exclusivamente los textos de conteo y se incorpora la dependencia de disparo del barrido. No se modifica el Scope Lock, el código funcional, las aserciones, el SQL del ensayo, ni las credenciales y destinos permitidos. La nueva ejecución debe acreditar el alcance y las pruebas completas; los bloques no se certifican anticipadamente.


## Corrección causal del barrido 46670138655 — 2026-12-01

- Los jobs 142722783735 (412–480) y 142722790427 (768–1440) fallaron **antes de Chromium**, por descargas APT de fuentes y cliente MySQL. Los jobs 142722783561 (320–390) y 142722783701 (1920–2560) finalizaron cada uno con 78 aprobadas y cuatro fallos iguales. Se conservan sus resultados; los cuatro grupos requieren nueva evidencia por dos grupos no ejecutados y dos cambios de backend.
- Solicitudes de compra: PUT de empresa ajena retornaba HTTP 500 porque la lectura bloqueada correctamente no encontró el objeto y la excepción KeyNotFoundException no estaba mapeada al contrato HTTP. Se utiliza ResourceNotFoundException (404), con prueba de las cuatro mutaciones sin guardado ni auditoría.
- Crédito cliente: GET directo de B sobre política A retornaba HTTP 200. Se deriva propiedad privada del cliente persistido, se filtran lecturas y bloqueo SQL por empresa verificada, se rechaza escritura ajena/reasignación y se mantiene fail-closed para autoridad pública o sólo de lectura. No se añade tabla, columna, permiso ni migración. Regresión InMemory, MySQL A/B y los endpoints de crédito del formulario.
- Compras: la creación de orden carecía de Idempotency-Key obligatorio; se corrigen claves estables por orden y recepción. Ventas: facturación carecía de TotalEsperado, obligatorio y comparado con el total persistido. No se relajan los contratos comerciales ni los controles de concurrencia. Los escenarios previamente aprobados no se modifican.
- Ensayo exacto V10 [46670138639](https://github.com/solqaryn/Solqaryn/actions/runs/46670138639), job 142722782426, SUCCESS: QA_BACKUP_RESTORE=PASS (142 tablas, 118 marcadores, conteos exactos), QA_V10_EXACT_REHEARSAL=PASS (142 tablas, 119 marcadores, datos históricos y propiedad determinista preservados), QA_ORIGINAL_DB_WRITES=0. Compilación [46670351513](https://github.com/solqaryn/Solqaryn/actions/runs/46670351513), SHA 9cfd32af, SUCCESS. Se mantiene el ensayo aprobado; no se repite ni se aplica V10 a Aiven.
- Cambio limitado a las causas demostradas; no cambia arquitectura, esquema, dependencias ni infraestructura servida. CI nueva necesaria por cambios de backend. APT y Playwright usan repositorios originales, controles intactos y reintentos acotados, sin saltar instalación ni aserciones. El cierre de los tres bloques sigue sujeto a los resultados completos.
