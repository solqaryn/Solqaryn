# QA 9.5 — Certificación de aplicación segura de V8

Fecha: 2026-11-29. Repositorio solqaryn/Solqaryn, rama qa, modo QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. Skill instalada/canónica QA idénticas. Autorización del propietario para migración, activación y servicios personales QA.

## Evidencia causal de aplicación
- Ensayo exacto: run 46283583728 SUCCESS; artefacto 15319525640. Aplicación única: run 46285289924/job 141416436226 SUCCESS sobre 8db9b8a9e6c30828ec7d7a51ac27b306e302aaa5, 20 pasos SUCCESS; Scope Lock QA aprobado.
- MySQL Aiven QA 8.4.11. Respaldo fresco restaurado 138 tablas/116 migraciones, cifrado AES-256, hash, manifiesto exacto, descarga real autenticada y comparación. Artefacto 15319193705 no expirado; digest SHA256 208042d22888c4e94fc07355c0720b0f240348aa235e50f5602540aa15313da9.
- SQL ensayado SHA256 c802b47d24f0381979c343d3cd884c7119bbd4bbad9c72c4df9b43faceccf2e5, migración 20261129152000_QaSucursalGaleriaV8. QA_V8_RECOVERY_DOWNLOAD_VERIFIED=PASS, QA_SUCURSAL_V8_SOURCE_BEFORE=PASS, QA_V8_SOURCE_DDL_STARTED, QA_SUCURSAL_V8_SOURCE_AFTER=PASS, QA_V8_LIVE_MIGRATION=PASS. Historial 116→117, tablas 138→139; preservación de datos históricos, esquema ajeno, huella de grants de la cuenta QA, índice propietario, PK/FK/CHECK y tabla inicialmente vacía verificados.
- 9.5.1 ensayo y 9.5.2 aplicación segura: CERTIFICADOS. No repetir DDL. Conservación del respaldo previo; recuperación ante incidente mediante restauración autorizada y reconciliación de objetos; no Down destructivo.

## Activación y sincronización (pendientes de verificación efectiva)
- Render personal QA, servicio srv-dc3390c0916s73fi7q30, repo/branch qa, Auto-Deploy Off: actualización aceptada sólo de SucursalGaleria__Enabled=true y Maintenance__Enabled=false. Deploy dep-dc65fbvf3r2c7390of6g, SHA 8db9b8a9e6c30828ec7d7a51ac27b306e302aaa5, build_in_progress al registrar. No se modifica el contrato de las 28 claves administradas ni se exponen valores sensibles.
- Vercel personal solqaryn_qa: dpl_DmPKvcijaKrohTuQ1wpLJmeZAPmK READY sobre el mismo SHA, cuenta personal y Git ref qa verificados.
- Workflow de smoke exclusivamente lectura de disponibilidad y rechazo anónimo de la ruta galería, readiness, proxy QA, storefront y noindex. No acredita por sí solo GET autenticado, privacidad real del proveedor, carga/orden/retirada o aislamiento funcional A/B; estos controles siguen pendientes en 9.6. No declarar 9.5 completo hasta evidencia LIVE/READY y comprobación de activación. Si se detecta un problema, deshabilitar sólo la galería y conservar V8 y los datos; no degradar auth.
- No se alteran otros servicios, datos, Cloudinary, IAM, DEV, MAIN, skills ni automatizaciones.

## Actualización de sincronización

Run 46286281157 SUCCESS; cierre de 9.5 en [certificado de despliegue](./QA_GALERIAS_SUCURSALES_DESPLIEGUE_CERTIFICACION_2026-11-29.md). Controles funcionales autenticados y privacidad real permanecen en 9.6.
