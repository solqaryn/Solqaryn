# CHANGELOG_AI — SOLQARYN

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
