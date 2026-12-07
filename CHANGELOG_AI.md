# CHANGELOG_AI — SOLQARYN

## 2026-12-06 Honduras — Recuperación del contrato de validación de períodos

Intervención `QA_MANUAL_OWNER` exclusivamente en `solqaryn/Solqaryn`, rama `qa`, producto `1.0.0`, `PROJECT_SCOPE_LOCK=STRICT`. Padre exacto `ec41c0b4bcbfcce07e05271ab07661d98288bcf7`.

### Causa y corrección

El [cierre coordinado 47741383443](https://github.com/solqaryn/Solqaryn/actions/runs/47741383443) aprobó la compilación backend, pero su [job 146373209216](https://github.com/solqaryn/Solqaryn/actions/runs/47741383443/job/146373209216) registró 2721 pruebas aprobadas y una fallida, sin omitidas. `PeriodoContableIdempotencyTests.CrearPeriodo_ExigeZonaHorariaExplicita` exige el mensaje histórico completo. La nueva normalización de UTC había añadido el sufijo de `ArgumentException` con el nombre de parámetro. Se corrige el código para conservar el mensaje exacto y se mantiene intacta la prueba y su aserción. No se cambia ninguna condición de aceptación: fechas sin zona horaria, rangos invertidos y estados inconsistentes siguen rechazándose.

Este changeset modifica únicamente esa compatibilidad de excepción y su registro documental. Las ocho correcciones aplicativas agrupadas en `ec41c0b4` permanecen: jerarquía contable sin duplicados, validación de propuestas antes de mutación, períodos sin selección arbitraria de solapamientos, UTC, orden estable de paginación, sesión y contexto empresarial vigentes, permisos ligados a su verificación y protección frente a respuestas/401 obsoletos.

### Resultados conservados y límites

En la consulta del run anterior, Scope Lock, higiene, auditorías de dependencias, compilaciones y suites unitarias frontend ya habían aprobado. El frontend seguía en ejecución después de la compilación de producción; no se declara aprobada por anticipado su regresión visual ni el barrido todavía activo. No se cancela esa evidencia independiente. Las suites causales nuevas de sesión y contabilidad permanecen sin recortar. La reparación requiere ejecutar el código corregido, no relanzar el SHA anterior como si contuviera cambios posteriores.

La revisión local verifica el delta y conserva las reglas funcionales; no hay SDK .NET ni checkout ejecutable completo local y no se atribuye una compilación local. El nuevo resultado causal queda pendiente de GitHub Actions. Los workflows existentes y sus controles no se modifican ni se crean reemplazos. No se aplica migración ni se modifica esquema, datos LIVE, IAM, secretos, dependencias o versiones. Rollback: revert del changeset. MAPA_ARQUITECTURA: SIN_CAMBIO.

**QA-UI-01 integral: NO CERTIFICADO.** Se conservan los pendientes de propiedad empresarial contable, estados poblados desplegados, operaciones externas del bloque de facturación, reconciliación de consumidores y cierre integral de las 150 rutas. Ninguna aprobación aislada incrementa los contadores 0/54 o 0/150. No se inicia QA-UI-02. La autorización ordinaria y el acceso de escritura GitHub están acreditados; no se presentan como bloqueo.

### Historial íntegro

La bitácora anterior se conserva byte por byte en [CHANGELOG_AI_HISTORICO_ec41c0b4.md](CHANGELOG_AI_HISTORICO_ec41c0b4.md), reutilizando su blob Git `f0788c93042815576ea767f99e83e0a83192e273`. Incluye la intervención agrupada, los resultados previos de verificador físico/restauración y la referencia al historial anterior. Es historia de evidencias, no otra versión del producto ni una autoridad operativa adicional. Este archivo sigue siendo la entrada vigente. La matriz principal permanece en [QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md](docs/evidencias/QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md).
