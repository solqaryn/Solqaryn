# QA COM-06 — Navegación derivada y carrusel público

## Decisión

La única autoridad de visibilidad y orden de campañas es la proyección pública del backend (publicada, vigencia UTC, selección y existencias elegibles, prioridad/ID). El frontend filtra secciones no válidas/vacías y deriva de la misma señal los enlaces del menú. La interfaz no mantiene una segunda lista, un índice de campañas o contadores independientes. El menú de otras rutas no presenta enlaces caducados a bloques inexistentes; Ofertas conserva acceso fijo aunque esté vacío.

El encabezado y cada sección comparten el identificador numérico de campaña; el fragmento conserva el pathname, query y tenant verificado, enfoca el encabezado, cierra la navegación móvil y no genera nuevas rutas. La galería institucional utiliza identidad compuesta campaña-producto y las fotos ya autorizadas por el portal. La imagen abre el detalle de la misma empresa sólo desde la tienda real; vista previa no navega. Las restricciones de gateway, canonical y noindex no cambian. No hay nueva API, esquema ni proveedor.

## Validación y reversión

Prueba aislada en Chromium de los tres hosts con gateway real y datos sintéticos; verificación en vivo Render/Vercel por slug A/B, sin escribir imágenes R2 ni probar DNS real de otra aplicación. En el corte definitivo VPS revalidar host propio y subdominio, conservando misma base, dominio, seguridad y noindex. Reversión por revert de los siete archivos aprobados, ningún cambio de datos/schema de producto. Las actividades temporales se revocan antes del cierre.
