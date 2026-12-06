# CHANGELOG_AI — SOLQARYN

## 2026-12-06 Honduras — Cierre del verificador y restauración; regresión fiscal aprobada

Estado vigente de esta intervención: código publicado en `e37b4d9830a14e5711cd2e5a29b0ae986a656e97` y recuperación de su consumidor en `b125e8f634e83d70b692fb06fc6486ec6cb24581`. Se mantiene el producto `1.0.0`, la rama `qa` y el punto QA-UI-01. Esta entrada actualiza los resultados pendientes de las entradas anteriores; no altera su evidencia histórica ni certifica rutas completas por extrapolación.

### Resultados cerrados y alcance exacto

- **Verificador físico de esquema: CERTIFICADO en su alcance de sólo lectura.** [Run 47709107140](https://github.com/solqaryn/Solqaryn/actions/runs/47709107140), [job 146270376701](https://github.com/solqaryn/Solqaryn/actions/runs/47709107140/job/146270376701), SHA `e37b4d98`, SUCCESS. Identidad, Scope Lock, 40 comprobaciones del verificador, columnas, índices, relaciones, expresión generada, integridad de propietarios y huellas históricas aprobados. Historial 119, baseline preservada y `QA_DATABASE_WRITES=0`. Resuelto el fallo `Unexpected migration history` de 47700697470; no se repite la migración.
- **Consumidor de respaldo y restauración: CERTIFICADO en la copia descartable.** [Run 47709809507](https://github.com/solqaryn/Solqaryn/actions/runs/47709809507), [job 146272599917](https://github.com/solqaryn/Solqaryn/actions/runs/47709809507/job/146272599917), SHA `b125e8f6`, SUCCESS. Scope Lock, 24 comprobaciones de topología, dump real, cifrado, comprobación de integridad del archivo, restauración y comparación de conteos de las 142 tablas aprobados; historial 119. El verificador físico completo volvió a aprobar sobre la copia restaurada; `QA_V4_APPLIED_REGRESSION=PASS migration_reapplied=NO` y `QA_ORIGINAL_DB_WRITES=0`. Queda resuelto el fallo de topología de 47709107215. El respaldo de este ensayo se eliminó al terminar conforme al workflow existente: no se presenta como un nuevo respaldo duradero descargable.
- **Corrección del componente de emisión fiscal: regresión aprobada, no certificación del proveedor externo.** [Frontend 146270482523](https://github.com/solqaryn/Solqaryn/actions/runs/47709107239/job/146270482523), SHA `e37b4d98`, SUCCESS. El log acredita los 11 casos de `factura-fiscal-emision.component.spec.ts` y 49 casos del grupo financiero en ocho archivos. Se comprueban las regresiones de usuario cambiado dentro de la misma empresa, permiso revocado, cambio de factura, resultados de snapshot anteriores, clave de reintento, emisión confirmada e identificadores inválidos. Compilación Angular de producción, auditorías, routing y presupuestos aprobados. La regresión visual seleccionada terminó con 105 casos aprobados. No se declara envío fiscal real, entrega SMTP, impresión física ni equivalencia funcional LIVE de estos cambios.

La comparación `e37b4d98...b125e8f6` contiene únicamente el workflow del consumidor de respaldo y esta bitácora: aplicación, verificador físico, dependencias y controles de seguridad son idénticos. Este changeset final es sólo documental; conserva también esos árboles y el Scope Lock acreditado. No provoca una repetición manual de pruebas ni modifica workflows. El [cierre coordinado 47709107239](https://github.com/solqaryn/Solqaryn/actions/runs/47709107239) continuaba en ejecución en la última consulta de esta entrada; no se atribuye aprobación al barrido completo ni a los controles LIVE omitidos. Los resultados del job frontend ya concluido se conservan independientemente.

### Estado de los siete pendientes solicitados

| Área | Estado al cierre de esta intervención |
| --- | --- |
| Verificador de esquema | Corrección física y recuperación de respaldo/restauración certificadas en los alcances anteriores. |
| Último bloque de facturación | Nueva corrección de aislamiento de emisión publicada y regresión aprobada; el bloque funcional completo y sus integraciones externas no están certificados. |
| Rutas con cierre desplegado pendiente | No se completaron los escenarios poblados LIVE ni operaciones faltantes en esta intervención. |
| Catálogos y componentes compartidos | No se completó la reconciliación de todos sus consumidores. |
| Contabilidad | No se resolvió ni se modificó el contrato de propiedad de Plan de cuentas y períodos contables. No se atribuyeron propietarios por inferencia. |
| Resto de las 150 rutas | No se cerró el inventario integral ni se incrementaron los contadores de rutas certificadas. |
| Documentación de cierre | Actualizada esta bitácora con resultados y evidencias exactas; la reconciliación fila por fila de la matriz y el certificado integral siguen pendientes. |

**QA-UI-01 integral: NO CERTIFICADO.** No se modifican los contadores 0/54 y 0/150 ni se inicia QA-UI-02. Queda prohibido interpretar estas certificaciones de defectos y controles como cierre de rutas completas. DEV, MAIN, PROD, IAM, contratos API, arquitectura y datos LIVE no se modificaron. Impacto de este registro: documentación y trazabilidad únicamente; rollback documental mediante revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-06 Honduras — Verificador físico certificado; recuperación del consumidor de respaldo

[Oracle EF10 47709107140](https://github.com/solqaryn/Solqaryn/actions/runs/47709107140), SHA `e37b4d9830a14e5711cd2e5a29b0ae986a656e97`, job `146270376701`, SUCCESS. Logs comprobados: Scope Lock y binding QA PASS; `QA_COST_CENTER_SCHEMA_SELF_TEST=PASS cases=40`, `QA_COST_CENTER_SCHEMA=PASS`, galerías, pagos, checkout y cotizaciones PASS; `QA_COMMERCIAL_V4_SCHEMA_EXACT=PASS ... history=119 baseline_preserved=YES`; `QA_DATABASE_WRITES=0`. Se certifica la reparación del verificador en su alcance físico de sólo lectura. El fallo histórico `Unexpected migration history` de 47700697470 queda resuelto sin repetir la migración ni alterar datos.

El cierre coordinado [47709107239](https://github.com/solqaryn/Solqaryn/actions/runs/47709107239) aprobó higiene/Scope Lock, backend, disponibilidad, el grupo financiero que ahora incluye la suite fiscal y la compilación frontend. El barrido y la regresión visual siguen en ejecución al corte de esta entrada: no se declaran aprobados por anticipado ni se repiten. No hay acreditación de proveedor fiscal externo, entrega SMTP ni impresión física.

El consumidor automático [47709107215](https://github.com/solqaryn/Solqaryn/actions/runs/47709107215), job `146270376973`, falló antes del dump con `Unsupported V4 snapshot topology`: su metadato de respaldo sólo distinguía hasta el estado anterior. Setup, Scope Lock, manifiesto real de mysqldump, restauración de fixture y referencia CHECK aprobaron; respaldo, restauración de QA y auditoría posterior no quedaron acreditados.

Se corrige únicamente su workflow existente: el metadato incluye ahora el marcador exacto de propiedad de Centros de costo, tanto en fuente como en copia restaurada. Se admiten las topologías históricas sólo con ese marcador ausente y la combinación actual exacta de 142 tablas, 119 entradas y predecesores presentes con el marcador aplicado. La igualdad fuente/respaldo/restauración mantiene los seis campos reales. No se sustituye la comprobación física: el verificador ya aprobado debe comprobar otra vez todas las columnas, claves, expresión generada y huellas sobre la copia descartable. El parser histórico compartido no cambia ni se amplía para otros consumidores. La autoprueba del metadato cubre 24 casos; YAML, Bash y Python embebido verificados localmente. El nuevo resultado de restauración queda pendiente de ejecución.

Impacto: workflow de respaldo/restauración descartable y esta bitácora; código aplicativo, suite fiscal, esquema, migraciones, verificador físico, permisos, datos LIVE, configuración de entornos, gobernanza y arquitectura idénticos a `e37b4d98`. Los únicos comandos DDL conservados se dirigen al MySQL loopback descartable; ninguna reaplicación sobre Aiven. La publicación activa sólo el consumidor afectado por sus filtros existentes, no el cierre coordinado ni la auditoría física ya aprobada. Rollback por revert, nunca Down. No se crean workflows, ramas, versiones ni certificados integrales de rutas. Producto `1.0.0`; QA-UI-01 sigue NO CERTIFICADO integralmente. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-06 Honduras — QA-UI-01: esquema existente y aislamiento de emisión fiscal

Intervención manual autorizada: `solqaryn/Solqaryn`, `qa`, `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`. Base exacta `091ba48f029459b6da929254e8d80a1d0f666562`. Se conserva la versión del producto `1.0.0`; no se crea versión, rama, migración ni implementación paralela.

### Correcciones de código

El verificador `.github/qa/qa-commercial-schema-v4.py` reconoce la migración de propiedad de Centros de costo ya aplicada, exige su predecesora y comprueba columnas, índices completos/visibles, unicidad, claves foráneas y pertenencia empresarial. Canonicaliza la expresión generada contra el contrato inmutable de la migración usando exclusivamente el MySQL descartable del runner en `127.0.0.1:3306`, con credenciales de fixture independientes. Las consultas a la base QA conservan TLS y transacción de sólo lectura. Sólo después de verificar físicamente el delta lo excluye de las huellas históricas, que permanecen intactas. No repite DDL ni reasigna datos LIVE. Corrige la causa de `Unexpected migration history` observada en el run 47700697470; el resultado físico de la nueva ejecución todavía está pendiente al publicar este registro.

En `FacturaFiscalEmisionComponent`, la identidad vigente incluye usuario, empresa, permiso, factura y generación de la solicitud. Las respuestas y errores anteriores no pueden reemplazar el resultado ni detener el indicador de una solicitud nueva. El cambio de factura cancela la suscripción y limpia el estado; la revocación de contexto invalida también resultados ya visibles. Se preservan las claves opacas de reintento porque cancelar la petición del navegador no revierte trabajo del servidor. Una emisión confirmada no se reinicia mediante un cambio de configuración; los identificadores se restringen al contrato Int32 positivo. No cambia API, DTO, backend, permisos, proveedor fiscal ni esquema.

La suite fiscal existente conserva sus cuatro casos y añade siete regresiones de concurrencia, revocación, cancelación, confirmación e identificadores. Se incluye explícitamente en el grupo financiero del workflow QA existente: antes no estaba seleccionada por `qa-ci.yml`. No se crean workflows ni se desactivan controles.

### Evidencia y límites

Preflight local: originales reconstruidos y comprobados mediante sus hashes Git; 40 comprobaciones del verificador, sintaxis Python, análisis sintáctico TypeScript de componente/spec, YAML y cuerpos Bash aprobados. No equivale a compilación Angular, ejecución del proveedor fiscal ni auditoría física MySQL. Compilación y regresiones nuevas quedan sujetas a los workflows QA existentes del commit publicado.

Reconciliación del bloque anterior: el run 47700697447 aprobó compilación y regresiones seleccionadas sobre `091ba48f`, con diez jobs aprobados y dieciséis omitidos. Por tanto, la compilación de ese bloque ya no está pendiente; su certificación integral, identidad desplegada y operaciones no ejercitadas no se infieren del verde. Se conserva la evidencia causal anterior sin atribuirle cobertura nueva.

QA-UI-01 sigue NO CERTIFICADO integralmente. No se incrementan los contadores 0/54 y 0/150 de la matriz por estos cambios. Continúan pendientes las brechas de consumidores, contabilidad, estados poblados del entorno servido, integraciones externas y restantes rutas documentadas; no se trasladan al punto 2. DEV, MAIN, PROD, IAM y datos LIVE quedan fuera de esta intervención. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback: revert del changeset, sin Down ni restauración automática de datos.

### Historial conservado

El historial completo anterior se conserva sin cambiar un byte en [CHANGELOG_AI_HISTORICO_091ba48f.md](CHANGELOG_AI_HISTORICO_091ba48f.md), con el mismo blob Git `a1f0c708a55cc14ea2cd7ff553e0cec482416f83`. La rotación evita seguir duplicando un registro de 936531 bytes en cada actualización; no elimina evidencia ni crea una autoridad operativa adicional. Este archivo permanece como entrada vigente de la bitácora. La matriz de cobertura continúa en [QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md](docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md).
