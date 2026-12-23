# SOLQARYN QA — Vitrina visual, P1 portada de marca

Estado: validación funcional P1 aprobada en QA, incluido navegador desplegado y conciliación. El barrido integral automático adicional sigue pendiente al registrar el acta. Exclusivamente rama QA. El cierre P1–P7 de conexión pública/ERP se conserva; este es un cambio visual independiente.

## Contrato

- El encabezado certificado se reutiliza: marca, buscador, carrito y acceso a cuenta/ERP según dirección resuelta. Sin depender del nombre de una empresa de ejemplo.
- El primer producto activo, marcado como destacado y con slug público en el bootstrap es el único destacado que muestra la portada. El reintento consulta 1, sin descargar catálogo completo. Foto, nombre y precio efectivo se derivan del producto y modelo real; se omite ilustración genérica cuando falta foto. CTA «Ver producto» navega a la URL del ámbito actual.
- Si no existe un destacado publicado, no se reserva sección hero, ilustra caja, ni se fabrican productos. Categorías se renderizan inmediatamente tras encabezado. Estado vacío accesible sin bloque de relleno; error muestra reintento. Contacto sólo muestra canales publicados.
- Se retiran texto genérico, beneficios repetidos, pasos de compra y cuadrícula duplicada de destacados. No se alteran catálogo, filtros, carrito, checkout, login, RBAC, resolución de empresa, API, datos, DNS ni producción.
- P2 círculos, P3 carruseles, P4 tarjetas y P5 diagnóstico visual completo NO se ejecutan como parte de P1. Las imágenes mantienen el contrato actual de resumen y el detalle conserva galerías.
- Diseño por tokens de empresa; no colores fijos. 16 anchos institucionales, con logo, nombre largo y precio; caso sin foto honesto.

## Evidencia exigida

Scope Lock exacto; lint y auditoría npm; compilación y auditoría de paquete público; prueba Chromium con dos marcas en tres modalidades, 96 combinaciones de ancho, 6 sin destacados, foto ausente y navegación directa de búsqueda, carrito y producto; regresión del recorrido público y login; regresiones del header y viewport. El fixture obsoleto de WhatsApp se actualiza para usar bootstrap verificado y preservar el rechazo del fallback legacy. No se altera seguridad ni se eliminan aserciones funcionales.
Después, desplegar sólo el proyecto público de QA, verificar versión y recorrido real con datos de prueba reversibles; entregar acta Word y evidencia GitHub. Revert del changeset más redeploy de la versión anterior si falla. No certificar por compilación.
