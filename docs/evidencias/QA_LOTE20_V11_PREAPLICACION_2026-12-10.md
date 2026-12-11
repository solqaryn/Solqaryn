# QA — Lote 20: procedimiento de transición V11

Alcance: SOLQARYN, rama qa, base solqaryn_qa. PROJECT_SCOPE_LOCK=STRICT.

## Evidencia causal

- Candidato integrado: 6f968c341e710a680632f35f01baabbaebc13dc2.
- Run 48697580956, job 149688649038: 2782/2782 regresiones backend y 73/73 dirigidas; SQL SHA-256 5d11f5650ad4698cdabeccf8b9e537d0ce65ea18b59399e00e3cad3fe482c808.
- Run 48695394270: restauración anterior, conservación de 142 tablas, 119 a 120 migraciones y cero históricos contables en esa copia. No se aplicó DDL de origen.
- El código candidato sigue fuera de la rama desplegable. Render QA despliega automáticamente cuando pasan checks; no incorporar el candidato hasta validar el esquema real.

## Preaplicación de solo lectura

El workflow qa-accounting-v11-preapply.yml conserva el mecanismo de respaldo cifrado y restauración local aprobado, exige el candidato integrado exacto, compara SHA-256 del SQL contra la integración, exige cero filas en las cinco tablas contables en la fuente antes y después del respaldo y en la copia restaurada. Conserva la verificación de IAM y de datos/esquema históricos. No aplica DDL a la fuente; los resultados describen sólo el momento del ensayo.

## Aplicación real: control obligatorio antes de cualquier cambio

1. Autorización explícita del propietario para la migración V11 en solqaryn_qa. Confirmar rama, identidad de servicio QA y candidato exacto, estado V10 y ausencia de escrituras concurrentes; coordinar una ventana de mantenimiento que impida escrituras de API, clientes directos y otros procesos autorizados. Si no se puede acreditar el bloqueo de escritores, no aplicar.
2. Durante la ventana repetir el respaldo cifrado, verificación de integridad, restauración y ensayo con el SQL fijado; comprobar que la fuente no ha cambiado y que las cinco tablas no contienen históricos sin titularidad. No reasignar históricos.
3. Aplicar sólo V11 una vez con el mecanismo de migración autorizado, sin migración automática al arranque. La DDL MySQL tiene commits implícitos; si hay fallo parcial, detener y evaluar esquema antes de cualquier reintento. No ejecutar Down ni restaurar automáticamente.
4. Comprobar las 142 tablas, historia 120 y marcador V11 único, claves de titularidad, integridad de datos históricos y grants intactos, usando comparación con la captura previa y lecturas sin exposición de datos.
5. Integrar exclusivamente el delta causal aprobado preservando el HEAD vigente; validar CI y SHA servido en Render y Vercel, readiness, pruebas autenticadas reales, aislamiento y responsive de las rutas del lote. Reabrir escrituras sólo con validación y plan de recuperación. Actualizar la matriz sólo con evidencia suficiente.
6. Recuperación: mantener la ventana cerrada si falla la migración. Conservar el respaldo cifrado de la ventana y su restauración ensayada. No usar Down: preservar información posterior y confirmar con el propietario el mecanismo de restauración antes de cualquier operación destructiva. Revert del código por commit sin reescritura de historia. No tocar otros entornos.

Estado: integración técnica aprobada; preaplicación nueva pendiente de ejecución; DDL real y certificación funcional LIVE no acreditadas.

## 2026-12-11 — Candidato vigente y activacion controlada

## 2026-12-11 Honduras — V11 candidata aprobada; aplicacion unica preparada

Run 48861857145 SUCCESS intento 1, job 150254608497, SHA 3d7733a5aebec645f4996cc07f78f9aaac79ac01, candidato 4e2df05b46c8d3faa832e14b9519ed28c38cbfc5: 2813/2813 regresiones, 2/2 pruebas dirigidas, paridad Oracle, hash SQL identico al ensayo 48859094275, operaciones HTTP A/B y compilacion Angular PASS. Artefactos 16564066119 y 16564026019 contrastados por metadatos; no se afirma descarga independiente. Se prepara aplicacion unica con identidad, autorizacion del propietario, ventana sin escritores, mantenimiento QA existente, respaldo fresco cifrado y restaurado, verificacion del ZIP publicado, comparacion fuente/copia restaurada, DDL exclusivo V11 y verificacion posterior de datos, esquema e IAM. El nuevo workflow se activa exclusivamente con el archivo .github/qa/qa-accounting-v11-window.json, que todavia no existe y requiere confirmacion de ausencia de escritores externos. No se activa mantenimiento ni se escribe en la base en esta preparacion. El candidato sigue fuera del HEAD desplegable hasta comprobar V11 fisica. No se crea V12, no se altera V10, no se cambian credenciales, permisos, runtime ni otros entornos. MAPA_ARQUITECTURA: NO_APLICA; rollback del arnes por revert, recuperacion DDL solo mediante procedimiento autorizado.

