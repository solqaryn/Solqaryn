# QA-UI-01 — Lote 03: formularios de Clientes y Sucursales

## 2026-12-07 Honduras — Lote 03: corrección integral de catálogos dependientes en Clientes y Sucursales

Inicio autorizado del siguiente lote de QA-UI-01, base `b3d63089b8075b3b73a62be198fea4be747be2fa`, 10/150 certificadas, 44/54 prioritarias pendientes. Se seleccionan cuatro rutas de formularios dependientes de los listados ya certificados: /clientes/nuevo, /clientes/1/editar, /sucursales/nueva, /sucursales/1/editar. Selección por dependencias comunes y brechas de recuperación de catálogos; no se amplía la cohorte. [Expediente del lote 03](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_LOTE_03_FORMULARIOS_2026-12-07.md).

Defectos comprobados por lectura del código: ClienteForm asignaba res.data sin comprobar success, estructura, identidad ni transporte de /tipo-clientes/activos; carecía de estado de error y recuperación y podía permitir guardar con el valor predeterminado. SucursalForm aceptaba res.data sin success, forma ni propiedad autorizada de /empresas, y su mensaje indicaba reintentar sin ofrecer esa acción. El PUT de Clientes conserva clasificación cuando TipoClienteId es nulo; el texto anterior prometía una selección predeterminada también al editar. Se implementan estados explícitos de carga/error, rechazo de envelopes negativos e inconsistentes, reintento in situ y conservación de borrador, selector y guardado bloqueados hasta catálogo real válido; identidad activa de empresa autorizada, opción de clasificación vigente y conservación explícita del tipo original inactivo sin reasignarlo. Crédito sólo se presenta al acreditar detalle real y se excluye guardado principal concurrente. Botones y avisos accesibles con contención móvil. No se cambian API, permisos, persistencia, esquema ni servicios. Ambos catálogos se corrigen en los editores, sin alterar los listados certificados.

Una sola ejecución coordinada selecciona CI, smoke, barrido dirigido (11 casos por grupo, cuatro grupos, 44 casos) y readback LIVE de las cuatro rutas, condicionado a la aprobación previa. Cinco casos nuevos: cuatro recorridos de catálogos dependientes (HTTP 200 negativo, datos inconsistentes, duplicados o empresa inactiva/vacía, 503, recuperación, conservación de borrador, escritura real y relectura MySQL), más conservación y reasignación de clasificación inactiva; seis regresiones existentes de alta, edición, crédito, galería, RBAC y aislamiento. Se comprueban las 16 resoluciones en los estados nuevos. LIVE: identidad causal de árboles servidos, cuenta y empresa existentes, protección anónima, formularios de alta y edición de registros reales, 503 aislado en navegador, catálogo real recuperado, borrador conservado y descartado, 16 resoluciones por ruta, cero escrituras. No se crea ni modifica registro LIVE. El cierre obligatorio exige todos los controles seleccionados; no se repiten los barridos de los diez listados certificados. El CI general se conserva por gobernanza de cambio de aplicación. No se ejecutaron las pruebas en un checkout local durante esta intervención; resultado pendiente de GitHub. Las cuatro rutas quedan NO CERTIFICADAS hasta resultado causal y reconciliación de todas las dependencias aplicables. Sin cambios backend, datos LIVE, infraestructura, DEV, MAIN, PROD, R1 ni automatizaciones. Rollback por revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## Dictamen vigente

| Ruta | Estado |
|---|---|
| /clientes/nuevo | NO CERTIFICADA |
| /clientes/1/editar | NO CERTIFICADA |
| /sucursales/nueva | NO CERTIFICADA |
| /sucursales/1/editar | NO CERTIFICADA |

Contador integral: 10/150. Objetivo de este bloque: 14/150 al completar todos los controles aplicables. Las otras 40 rutas de la cohorte prioritaria pendientes quedan fuera de esta tanda.
