# QA — Estandarización visual de galerías de registros

Fecha: 2026-11-29. Rama qa, modo QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT.

## Alcance de esta primera entrega

Referencia visual: formulario de Productos (tarjetas cuadradas, portada, contador y carga integrada) y detalle de Producto (foto principal al lado de información). No es un cambio de arquitectura ni de contratos API. Se extraen los estilos de edición de Productos en `frontend/src/styles/_gallery-standard.scss` sin cambiar sus reglas ni su lógica. Sucursales y Categorías los consumen. Se conserva la imagen completa en las miniaturas de sucursales/categorías para no recortar fachadas ni logotipos; las acciones de orden de sucursal son visibles y tienen objetivos táctiles de 44 px. Componente de presentación `GaleriaLecturaComponent`: imagen principal, miniaturas seleccionables, estado sin fotos/error, sin resolver locators ni solicitar imágenes. La consulta institucional acepta una plantilla de galería del consumidor; los detalles sin galería conservan ancho y campos. Categorías conserva su fuente existente; Sucursales reutiliza GET/stream, blobs y revocación del componente certificado, con modo soloLectura que bloquea toda mutación incluso si el usuario tiene Editar. La galería de edición se ubica al inicio del formulario; altas sin ID conservan el requisito de guardar primero.

## Impacto y límites

Cambios frontend Angular 22.2.1/SCSS/Material existentes y tests. Sin dependencias nuevas, sin backend, migraciones, DB, servicios HTTP, contratos DTO, permisos, secretos, configuración Cloudinary o cambios de servicios. Referencia autorizada SKREF-03 en pin 2149fcce39a90bb409df5f16515f316a76dc6199: archivo principal consultado; referencias adicionales no recuperables, no se ejecuta launcher ni se importa dependencia. Código institucional vigente y capturas del propietario son autoridad visual. No existen PRODUCT.md/DESIGN.md en el árbol inspeccionado. No se añade un flujo de carga donde no existe. La mejora no invalida la certificación funcional anterior de V8, pero no se certifica la nueva revisión hasta pruebas causales.

## Validaciones exigidas

QA CI existente: compilación/lint, unitarias Sucursales y consulta institucional (incluye solo lectura con Editar, descarga blobs, revocación, tarjeta de carga y modal ancho), categorías y regresión navegador Sucursales 1280/390 (miniatura única acotada, interacción edición y guardado, detalle con foto principal, selección, ausencia de escrituras, proxy y contexto, sin desbordamiento). Capturas sintéticas. Acreditar Vercel personal READY y prueba desplegada antes de cierre. Revisar también Categorías en escritorio/móvil y Producto como referencia, sin afirmar cobertura de módulos no inspeccionados. Si falla, corregir la causa causal. Reversión por revert ordinario en qa. No tocar DEV, MAIN, skills ni automatizaciones.

## Avance causal 2026-11-29

- CI 46324909208 SUCCESS sobre `ca4f6f5ca08dd6bf3b98666d662e4527b10b3c14`: 79 pruebas de navegador, 1280/390 aprobadas al primer intento, sin flaky; Scope Lock, lint, unitarias y build aprobados. Certificación viva 46324909239 SUCCESS, readiness/proxy/noindex/DB PASS.
- Vercel personal `solqaryn_qa`, dpl_3CsFFvQLRPmZZZwqNRuTK41M48DP READY con SHA exacto `ca4f6f5ca08dd6bf3b98666d662e4527b10b3c14`, alias QA activo. Render personal `srv-dc3390c0916s73fi7q30`, dep-dc6ang4ipgvc73cbg21g LIVE `8208d88d251b497b5135e3266dc41a4d080d8dc0`; comparación de backend y render.yaml sin cambios. No redeploy ni DDL necesarios.
- Revalidación única de navegador autenticado A/B sobre interfaz vigente, con verificador de fixtures ya certificado: orden observado, tarjeta de carga, persistencia, visor/selección en detalle sin edición, ausencia de escrituras del CRUD y del detalle, capturas sintéticas y revocación. Reanclada al SHA causal; comprobar readback de despliegues tras ejecución. Sin cambios de aplicación ni contratos.

Estado final (actualizado al cierre): CERTIFICADO — alcance de estandarización visual de galerías y consumidores inspeccionados, exclusivamente QA. Ver matriz y límites de certificación al final.


## Corrección de inicialización

Run [46325783142](https://github.com/solqaryn/Solqaryn/actions/runs/46325783142), job 141544115777, FAILURE exclusivamente en Set up job por pin truncado de actions/setup-node. No se ejecutaron pruebas ni mutaciones. Pin completo restaurado desde qa-ci.yml; anclaje de ejecución única actualizado al padre inmediato, sin cambiar el verificador ni los gates causales. Pendiente de nueva ejecución y Scope Lock causal.

## Cierre de validación desplegada de Sucursales (punto 5)

- Run [46326077732](https://github.com/solqaryn/Solqaryn/actions/runs/46326077732) sobre `9dc319b4171f264e5229c53928137eadea510a68`, job 141545064449, SUCCESS en intento 1; Scope Lock, paridad, prueba real A/B y limpieza PASS. `QA96_UI_STANDARD_EDIT_ORDER_A/B`, `QA96_UI_SAVE_REAL_A/B`, `QA96_UI_RELOAD_LAYOUT_A/B`, `QA96_UI_READONLY_DETAIL_A/B`, `QA96_UI_CERTIFICATE_A/B`, `QA96_OPERATIONS_AB`, `QA96_FIXTURES_REVOKED` y `QA96_LIVE_CERTIFICATE` PASS. Artefacto 15335868233, sha256:aab0bfbbc1f5821fd38bd652682c8152d4fa5d966d23a2b3a1ec86ffd4f118ef, no expirado al verificar.
- Readback personal Vercel dpl_37JAsLxjrYafv6h1iaW7MuadXf3h READY sobre ese SHA con alias QA; Render dep-dc6ang4ipgvc73cbg21g LIVE sobre 8208d88d. Diff frontend/vercel.json respecto a ca4f6f5c vacío; diff backend/render.yaml respecto a 8208d88d vacío. No repetir migraciones ni deploy backend. Certificación restringida a Sucursales y locators ensayados, no al borrado independiente de objetos del proveedor.

## Punto 6: revisión de galerías restantes

- Categorías: editor y consulta con patrón compartido; Productos: galería general, visor y componente de imagen; variantes: galería específica/fallback de solo lectura para imágenes generales, estilos independientes. Se detecta diferencia visual en variantes (carga separada y grilla propia); aún no se afirma conformidad del diseño. Compras, ventas, inventario y tienda son consumidores de imágenes de productos, no galerías propias. Perfil y logo de tenant son imágenes individuales. Formularios y modelos de Almacenes, Ubicaciones, Proveedores y Clientes inspeccionados no contienen contratos de galerías; no crear funcionalidad por inferencia.
- Añadir seis regresiones Playwright dirigidas a 1280/390 sobre Categorías, Productos y variantes con fixtures locales y sin backend real. Categorías: identidad/orden, retiro, límite, carga, payload de guardado simulado, selección/consulta y error. Productos: identidad de principal, retiro, carga sin guardar, visor. Variantes: distinguir respaldo de propias y ausencia de acciones de mutación sobre respaldo. Capturas sintéticas, no desbordamiento local, sin escrituras no previstas; se mantiene `--fail-on-flaky-tests`. CI pendiente; revisión de consumidores y decisión sobre unificación de variantes pendientes. No se confunde prueba simulada con certificación viva.

## Avance del punto 6 — 29 de noviembre

- GitHub Actions [46326960801](https://github.com/solqaryn/Solqaryn/actions/runs/46326960801) SUCCESS: 85/85 y seis casos Categorías/Productos/variantes al primer intento, Scope Lock y compilaciones aprobadas. [46326960788](https://github.com/solqaryn/Solqaryn/actions/runs/46326960788) SUCCESS. Evidencia causal `8b4f4cda8f1f4bbe308c40b3e2cd758ba1b15ea0`.
- Revisados consumidores de miniaturas: Compra/Venta listado, detalle y formulario, Kardex de movimientos usan `ProductoImagenComponent`; no cambiar sus contratos. Homologación de variantes con mixins institucionales, acciones visibles de 44 px, contador y carga integrada, preservando respaldo no editable y permiso de descarga. Añadir aserciones geométricas y seis pruebas de consumidores con API/medios simulados, sin persistencia ni secretos. Pendientes resultado CI, inspección visual y paridad del despliegue. No equivale a certificar operaciones autenticadas reales de cada consumidor.


## Certificación definitiva — puntos 6 y 7

Fecha local de cierre: 2026-11-29 (Honduras; registros CI UTC 2026-11-30). Modo QA_MANUAL_OWNER. Repositorio solqaryn/Solqaryn, rama qa, PROJECT_SCOPE_LOCK=STRICT. SHA causal: `2ef5ef3625192efd8ec66958f3f4ef4b64f520e9`.

### Evidencia causal de CI y seguridad

| Control | Ejecución | Resultado |
|---|---|---|
| Compilación, lint, unitarias, regresiones institucionales, auditorías y Scope Lock | [46328213248](https://github.com/solqaryn/Solqaryn/actions/runs/46328213248) | SUCCESS, intento 1 |
| Browser Chromium 1280 y 390; 91/91 incluyendo 12/12 de galerías restantes y consumidores, con fail-on-flaky-tests | [job 141551788965](https://github.com/solqaryn/Solqaryn/actions/runs/46328213248/job/141551788965) | PASS |
| Scope Lock propio QA | [job 141551788949](https://github.com/solqaryn/Solqaryn/actions/runs/46328213248/job/141551788949) | PASS |
| Backend Release y pruebas | [job 141551788676](https://github.com/solqaryn/Solqaryn/actions/runs/46328213248/job/141551788676) | PASS |
| Barrido integral 16 resoluciones de 320 a 2560 px | [46328213272](https://github.com/solqaryn/Solqaryn/actions/runs/46328213272) | SUCCESS, cuatro jobs, intento 1 |
| Disponibilidad, proxy, noindex, storefront, binding DB y aislamiento de entorno | [46328213206](https://github.com/solqaryn/Solqaryn/actions/runs/46328213206) | SUCCESS, intento 1; QA_AVAILABILITY_AND_DB_PROBE=PASS |

Los 12 casos dirigidos son 6 de Categorías, Productos y variantes y 6 de Compras, Ventas y Kardex. El verificador comprueba geometría, contador, tarjeta de carga, portada/orden y consulta donde corresponde, separación de fotos generales de respaldo frente a propias, objetivos táctiles, imagen válida/ausente/error, carga diferida y ausencia de escrituras no previstas. Las 91 pruebas son de navegador; no se suman los 12 casos otra vez.

### Revisión de capturas

Artefacto [qa-storefront-browser-regression, 15337370464](https://github.com/solqaryn/Solqaryn/actions/runs/46328213248/artifacts/15337370464), no expirado al verificar; ZIP descargado (12252085 bytes), SHA-256 calculado y coincidente con GitHub: `7fa1d87a593727034da66c87e291103324c52d2ab75ab018238de7f67ae8696b`. Se inspeccionaron las 26 capturas PNG de galerias-restantes (13 por resolución): Categorías editor/consulta, Productos editor/visor, variantes propias/respaldo, Compras y Ventas listado/detalle/editor, Kardex. Se comprueba composición cuadrada, contador, carga y controles de variantes, coherencia de miniaturas y sustitutos de medios no disponibles. Las tablas móviles conservan su scroll interno; los formularios con scroll vertical se capturan parcialmente en su posición actual. Los fixtures contienen una imagen sintética de un píxel negro; el color negro de las fotos en las capturas no implica ausencia de imagen. No se certifica fidelidad cromática ni recorte de fotografías reales a partir de ese fixture.

### Correspondencia desplegada y revisión

- Readback desde cuenta personal autorizada Vercel: proyecto solqaryn_qa, deployment [dpl_4rHdfouKWkFEXE5hK4D4Lzt4WRuC](https://vercel.com/solqaryn-platform/solqaryn_qa/4rHdfouKWkFEXE5hK4D4Lzt4WRuC), READY, alias solqarynqa-nu.vercel.app, rama qa, SHA exacto `2ef5ef3625192efd8ec66958f3f4ef4b64f520e9`. El target production es el alias estable del proyecto QA, no el entorno PROD.
- Readback desde cuenta personal autorizada Render: servicio srv-dc3390c0916s73fi7q30, rama qa, deployment [dep-dc6ang4ipgvc73cbg21g](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc6ang4ipgvc73cbg21g), LIVE sobre `8208d88d251b497b5135e3266dc41a4d080d8dc0`. Comparación hasta SHA causal: 8 commits, 27 archivos, ninguno de backend, render.yaml ni vercel.json. No se requiere redeploy backend ni migración.
- Revisión de cambios: el último changeset de aplicación modifica sólo HTML y SCSS de variantes; conserva callbacks y servicios, límite de cinco, permiso de descarga, protección de respaldo y control de escrituras. No cambia API/DTO, RBAC, transacciones, datos, esquema, almacenamiento, dependencias ni infraestructura. No se ha identificado un P0/P1 en el alcance inspeccionado; no es una declaración global sobre el ERP. Reversión por revert ordinario en qa. Equivalencia causal del cierre documental: sólo este registro, PROJECT_INDEX.md y CHANGELOG_AI.md; no se altera código, configuración ni pruebas.

### Matriz final

| N.º | Control | Estado |
|---|---|---|
| 1 | Sincronización de gobernanza (skill instalada coincide con canónica QA; stack y Scope Lock acreditados) | CERTIFICADO |
| 2 | Identificación de causa raíz de regresión móvil | CERTIFICADO |
| 3 | Corrección de galería móvil | CERTIFICADO |
| 4 | Regresión visual | CERTIFICADO |
| 5 | Validación desplegada autenticada de Sucursales A/B (run 46326077732) | CERTIFICADO |
| 6 | Revisión de restantes módulos: Categorías, Productos, variantes, miniaturas Compras/Ventas/Kardex, capturas y paridad | CERTIFICADO EN ALCANCE VISUAL |
| 7 | Consolidación documental y trazabilidad | CERTIFICADO |

**Cierre: 7/7 (100 %) de este trabajo de estandarización visual.** Perfil y logo empresarial son imágenes individuales. Almacenes, ubicaciones, proveedores y clientes no tienen galerías propias en los contratos inspeccionados. No se añaden nuevas galerías por inferencia. La prueba autenticada A/B de Sucursales acredita la persistencia y el aislamiento de ese módulo; las pruebas de restantes módulos utilizan API y medios simulados, y la certificación viva general acredita disponibilidad/entorno, no operaciones autenticadas reales de cada galería ni cobros/operaciones comerciales. Este cierre no amplía ni sustituye la certificación funcional integral QA-FN-05 o la de otros controles independientes. Sin cambios DEV, MAIN, Skills, automatizaciones DEV, Render, Aiven, Cloudinary ni configuración Vercel.
