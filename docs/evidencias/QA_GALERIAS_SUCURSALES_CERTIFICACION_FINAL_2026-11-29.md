# QA — Certificación definitiva del punto 9: galerías de sucursales

**Fecha:** 2026-11-29. **Estado: CERTIFICADO (9.1–9.6).** Repositorio solqaryn/Solqaryn, rama qa, QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. Skill QA canónica e instalada coincidentes. Stack acreditado: Angular 22.2.1, .NET 10, EF Core 10.0.12, Oracle MySQL EF 10.0.9.

## Evidencia técnica y despliegues

- 9.1–9.4: análisis/contrato, reglas y pruebas dirigidas, persistencia privada y UI/API. [Implementación](./QA_GALERIAS_SUCURSALES_IMPLEMENTACION_2026-11-29.md), [persistencia](./QA_GALERIAS_SUCURSALES_PERSISTENCIA_V8_CERTIFICACION_2026-11-29.md), [UI/API](./QA_GALERIAS_SUCURSALES_UI_API_CERTIFICACION_2026-11-29.md).
- 9.5: ensayo V8 46283583728 SUCCESS, aplicación única 46285289924 SUCCESS (139 tablas, 117 migraciones; datos históricos y grants preservados), respaldo cifrado 15319193705, sincronización 46286281157 SUCCESS. [Aplicación](./QA_GALERIAS_SUCURSALES_APLICACION_V8_CERTIFICACION_2026-11-29.md), [despliegue](./QA_GALERIAS_SUCURSALES_DESPLIEGUE_CERTIFICACION_2026-11-29.md). No repetir V8.
- Corrección de HTTP 400 multipart: c62e5ef35aca84eb1c45c119799bc5a92ec37eec, límite acotado a 11 secciones, cinco fotos máximas, sanitización/RBAC/tenancy conservados. Compilación y pruebas 46287322290 intento 2 SUCCESS (2597/2597 backend), pruebas dirigidas 46287322305 (42/42), barrido 46287322358 y certificación viva 46287322301 SUCCESS. Oracle read-only 46291543085 SUCCESS sobre 8208d88d251b497b5135e3266dc41a4d080d8dc0, historial 117. Equivalencia de código frente al SHA correctivo acreditada.
- Render personal QA srv-dc3390c0916s73fi7q30, dep-dc6ang4ipgvc73cbg21g LIVE sobre 8208d88d251b497b5135e3266dc41a4d080d8dc0; Vercel personal solqaryn_qa dpl_279AviAt71T4VAjKEJkbr68Q7uef READY sobre el mismo SHA y dpl_78J3mpBpGoSNschk4eQAY5KUDguc READY sobre 48e60b0f23e6b40fd4047a6f45d373c11a5b7271. Comparación entre esos SHA limitada a workflow, verificador funcional y documentación; backend/frontend iguales. Readiness y proxy QA PASS. No confundir Vercel production target del proyecto QA con MAIN/PROD.

## 9.6 — Certificación funcional real

Run [46320195901](https://github.com/solqaryn/Solqaryn/actions/runs/46320195901), job 141526277420, SHA 48e60b0f23e6b40fd4047a6f45d373c11a5b7271, SUCCESS, 11/11 pasos aprobados. Scope Lock/paridad y gates causales PASS. Logs revisados directamente; evidencia visual publicada, artefacto [15333757134](https://github.com/solqaryn/Solqaryn/actions/runs/46320195901/artifacts/15333757134), digest sha256:8187e4a80221aefbabfc542642c1521b28e15efbddcb8498be931aabe7508f9e, no expirado al cierre.

| Control | Evidencia PASS |
| --- | --- |
| Disponibilidad y autenticación de tres identidades sintéticas | QA96_RENDER_READY, QA96_PROXY_READY, QA96_LOGIN_A/B/OPERATOR |
| Creación y lectura de dos sucursales, permisos de lectura sin edición, rechazo anónimo y extranjero | QA96_CREATE_A/B, QA96_EMPTY_A/B, QA96_READONLY_ALLOWED, QA96_READONLY_WRITE_DENIED, QA96_READONLY_FOREIGN_DENIED, QA96_ANONYMOUS, QA96_FOREIGN_SELECTOR, QA96_FOREIGN_READ/WRITE_A/B, QA96_FOREIGN_BRANCH_OWN_SELECTOR/WRITE_A/B |
| Cinco fotografías reales por sucursal y rechazo de seis o archivo falso | QA96_UPLOAD_FIVE_A/B, QA96_SIX_IMAGES_DENIED_A/B, QA96_FAKE_IMAGE_DENIED_A/B, QA96_STILL_EMPTY_A/B |
| Persistencia, orden, portada, versión y rechazo de duplicados | QA96_PERSISTENCE, QA96_READBACK_A/B, QA96_REORDER_A/B, QA96_STALE_VERSION_A/B, QA96_DUPLICATE_REFERENCE_A/B, QA96_REJECTED_WRITES_INTACT_A/B |
| Bytes privados, MIME, no-store/nosniff, rechazo anónimo y origen CDN sin firma en los locators ensayados | QA96_PRIVATE_BYTES_A/B, QA96_DIRECT_API_BYTES_A/B, QA96_ANONYMOUS_IMAGE_A/B, QA96_UNSIGNED_CDN_DENIED |
| Aislamiento de imágenes A/B, referencias ajenas y conservación del estado | QA96_CROSS_TENANT_IMAGE_A/B, QA96_FOREIGN_IMAGE_OWN_ROUTE_A/B, QA96_FOREIGN_IMAGE_DENIED_A/B, QA96_CROSS_INTACT_A/B |
| Navegador real: modal escritorio y edición móvil, blobs privados, guardado y rehidratación, sin escritura del CRUD ajeno | QA96_UI_LOGIN_A/B, QA96_UI_PRIVATE_BLOBS_LAYOUT_A/B, QA96_UI_SAVE_REAL_A/B, QA96_UI_RELOAD_LAYOUT_A/B, QA96_UI_CERTIFICATE_A/B, QA96_UI_READBACK_A/B |
| Retirada confirmada por adaptador, persistencia y rechazo de descarga retirada, auditoría de la galería verificada por el script | QA96_UI_REMOVED_IMAGE_A/B, QA96_REMOVE_ONE_A/B, QA96_REMOVED_IMAGE_A/B, QA96_OPERATIONS_AB |
| Limpieza de fotos de fixtures, baja lógica de sucursales y revocación de identidades, membresías y permisos | QA96_CLEANUP_READ, QA96_CLEANUP_EMPTY, QA96_PERSISTENCE, QA96_CATEGORY_DELETE (etiqueta histórica; operación real sobre sucursales), QA96_FIXTURES_REVOKED |
| Resultado definitivo | QA96_LIVE_CERTIFICATE=PASS |

El script ensayó dos empresas/sucursales sintéticas con prefijo qas09189c777e; al finalizar se acreditaron galerías vacías y cero retiros pendientes, baja lógica y revocación. Se preserva auditoría histórica; no se afirma eliminación física de filas ni inspección administrativa independiente de Cloudinary. La descarga directa sin firma se rechazó para las fotos/rutas ensayadas; la retirada se confirmó mediante la API/adaptador y ausencia de pendientes. Evidencia visual producida por Chromium, sin afirmar revisión manual independiente de las capturas.

## Cierre oficial

9.1 análisis y diseño, 9.2 pruebas unitarias, 9.3 persistencia/almacenamiento privado, 9.4 interfaz/API, 9.5 migración/despliegues y 9.6 funcional/documental: CERTIFICADAS. Se cierra el requisito funcional de galerías de sucursales en QA. QA-FN-05 no se reabre. Se conserva como mejora separada solicitada por el propietario la estandarización estética de galerías y vistas de lectura conforme al patrón de Productos; no está implementada ni certificada aquí. No se modifica ningún otro módulo, ni se autoriza inferir ejecución en otros entornos. Changeset sólo documental, sin DDL, nuevos fixtures, cambios de código, configuración, datos, skills, automatizaciones, DEV o MAIN. Recuperación ante una incidencia: conservar V8 y su respaldo; si procede deshabilitar exclusivamente el flag QA con autorización, reconciliar objetos y verificar disponibilidad. No Down destructivo.
