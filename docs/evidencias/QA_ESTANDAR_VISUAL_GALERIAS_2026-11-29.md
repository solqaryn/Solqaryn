# QA — Estandarización visual de galerías de registros

Fecha: 2026-11-29. Rama qa, modo QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT.

## Alcance de esta primera entrega

Referencia visual: formulario de Productos (tarjetas cuadradas, portada, contador y carga integrada) y detalle de Producto (foto principal al lado de información). No es un cambio de arquitectura ni de contratos API. Se extraen los estilos de edición de Productos en `frontend/src/styles/_gallery-standard.scss` sin cambiar sus reglas ni su lógica. Sucursales y Categorías los consumen. Se conserva la imagen completa en las miniaturas de sucursales/categorías para no recortar fachadas ni logotipos; las acciones de orden de sucursal son visibles y tienen objetivos táctiles de 44 px. Componente de presentación `GaleriaLecturaComponent`: imagen principal, miniaturas seleccionables, estado sin fotos/error, sin resolver locators ni solicitar imágenes. La consulta institucional acepta una plantilla de galería del consumidor; los detalles sin galería conservan ancho y campos. Categorías conserva su fuente existente; Sucursales reutiliza GET/stream, blobs y revocación del componente certificado, con modo soloLectura que bloquea toda mutación incluso si el usuario tiene Editar. La galería de edición se ubica al inicio del formulario; altas sin ID conservan el requisito de guardar primero.

## Impacto y límites

Cambios frontend Angular 22.2.1/SCSS/Material existentes y tests. Sin dependencias nuevas, sin backend, migraciones, DB, servicios HTTP, contratos DTO, permisos, secretos, configuración Cloudinary o cambios de servicios. Referencia autorizada SKREF-03 en pin 2149fcce39a90bb409df5f16515f316a76dc6199: archivo principal consultado; referencias adicionales no recuperables, no se ejecuta launcher ni se importa dependencia. Código institucional vigente y capturas del propietario son autoridad visual. No existen PRODUCT.md/DESIGN.md en el árbol inspeccionado. No se añade un flujo de carga donde no existe. La mejora no invalida la certificación funcional anterior de V8, pero no se certifica la nueva revisión hasta pruebas causales.

## Validaciones exigidas

QA CI existente: compilación/lint, unitarias Sucursales y consulta institucional (incluye solo lectura con Editar, descarga blobs, revocación, tarjeta de carga y modal ancho), categorías y regresión navegador Sucursales 1280/390 (miniatura única acotada, interacción edición y guardado, detalle con foto principal, selección, ausencia de escrituras, proxy y contexto, sin desbordamiento). Capturas sintéticas. Acreditar Vercel personal READY y prueba desplegada antes de cierre. Revisar también Categorías en escritorio/móvil y Producto como referencia, sin afirmar cobertura de módulos no inspeccionados. Si falla, corregir la causa causal. Reversión por revert ordinario en qa. No tocar DEV, MAIN, skills ni automatizaciones.

Estado: implementación de la primera entrega preparada; publicación y pruebas pendientes.
