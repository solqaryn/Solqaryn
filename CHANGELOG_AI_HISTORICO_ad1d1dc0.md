# CHANGELOG_AI — SOLQARYN

## 2026-12-06 Honduras — QA-UI-01: verificación empresarial concurrente en navegación protegida

Base exacta `73518199e315077cbb787945c37b80e046f76b57`, rama `qa`, `QA_MANUAL_OWNER`, producto `1.0.0`, `PROJECT_SCOPE_LOCK=STRICT`. Se recuperó el canal GitHub de lectura y escritura con la conexión SOLQARYN autorizada; no se requiere repetir la autorización del propietario. La Skill instalable independiente QA no modifica la Skill canónica del repositorio ni la instalada de DEV.

### Corrección agrupada y causa en código

`app.routes.ts` ejecuta `authGuard` y `permisoGuard` en la misma navegación protegida. Ambos pueden suscribirse a `seleccionarEmpresa` antes de recibir el contexto. El incremento incondicional de generación por suscripción introducido en `ec41c0b4` convertía la primera comprobación legítima en obsoleta: su respuesta quedaba filtrada sin decisión de acceso. La corrección comparte exclusivamente la petición todavía en curso para la misma empresa, sesión y selección vigentes. No reutiliza una comprobación terminada ni una petición de otra sesión, y conserva el rechazo de respuestas de selecciones A-B-A anteriores. El último suscriptor cancela el transporte; completar, fallar o cancelar libera la petición, sin que el finalizador de una anterior pueda borrar una selección nueva.

Se añade `tenant-context.concurrency.spec.ts` con once casos de concurrencia y seguridad: ambos guards reales, permiso denegado después de verificar membresía, errores de transporte y contexto ajeno, cancelación individual/total, revalidación posterior a éxito, recuperación tras error, A-B-A, limpieza explícita y cambio de sesión. Se conservan las pruebas anteriores y los controles de autorización. La selección existente `src/app/core/auth/*.spec.ts` de `qa-ci.yml` ya incluye la suite; no se modifica ni se crea ningún workflow. Ninguna respuesta simulada se presenta como autenticación o persistencia LIVE.

### Evidencia comprobada y límites

El [cierre 47742581443](https://github.com/solqaryn/Solqaryn/actions/runs/47742581443), SHA `73518199`, acredita Scope Lock en `146397897872`, higiene en `146398006755` y backend completo aprobado en `146398006804`. Queda resuelto el fallo de contrato de excepción del backend anterior. El nombre real de aquel caso es `PeriodoContableIdempotencyTests.PeriodoContable_FechasSinZonaHoraria_NoPermitidas`; la denominación de la entrada histórica siguiente era inexacta. La [auditoría física 47742581399](https://github.com/solqaryn/Solqaryn/actions/runs/47742581399) sigue aprobada y no se modifica su alcance. El frontend y barridos del cierre permanecían en ejecución en la consulta previa a este changeset; no se declaran aprobados ni se atribuye al defecto corregido todo fallo sin comprobar su evidencia.

Preflight local: archivo aplicativo reconstruido y comprobado contra blob Git `b494fe0ec44914c7cba63a332209851804c7203a`; delta revisado; ambos archivos TypeScript sin errores sintácticos ni espacios finales. No fue posible instalar dependencias locales por resolución DNS; esto no impide publicar mediante el conector autenticado. No se afirma compilación Angular ni ejecución local de la suite. La regresión causal y la verificación de recuperación en navegador quedan pendientes del nuevo SHA en el cierre coordinado existente.

Impacto: servicio frontend de contexto empresarial y navegación protegida de sus consumidores. API, DTO, backend, permisos, validación del contexto, modelos, migraciones, datos LIVE, versiones, dependencias, infraestructura y arquitectura permanecen sin cambio. Se conserva la autoridad backend y el control generacional. Rollback por revert. No se modifica DEV, MAIN, PROD, R1, las seis automatizaciones ni sus Skills. MAPA_ARQUITECTURA: SIN_CAMBIO.

**QA-UI-01 integral: NO CERTIFICADO.** Continúan las brechas reales de propiedad empresarial contable, registros desplegados, facturación externa, reconciliación de consumidores y cierre de las 150 rutas. Esta reparación no incrementa los contadores integrales ni inicia QA-UI-02.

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
