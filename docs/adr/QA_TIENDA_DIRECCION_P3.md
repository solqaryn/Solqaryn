# QA P3 — Recorrido público sin /tienda

Estado: APROBADO en QA. Ver [acta de cierre y límites](../evidencias/QA_TIENDA_DIRECCION_P3_CIERRE_2026-12-23.md). Sólo rama qa y servicios QA; sin cambios a Main, Dev, dominios ajenos, proveedores o pagos reales.

## Contrato
- Las tres modalidades resuelven el registro activo del tenant; slug conserva su prefijo, subdominio/dominio propio usan el origen y rutas limpias. Páginas: portada, productos, ofertas, categorías, categoría, producto, carrito, checkout, cuenta y pedido. Recarga directa; título dinámico de P2. La ruta antigua se redirige sólo si la empresa y el destino se acreditan, sin redirecciones externas.
- El paquete Angular independiente no incorpora ERP. El BFF expone una lista cerrada de método/operación, resuelve autoridad por dirección efectiva, rechaza headers falsificados y exige Origin en escrituras. Cache privada no-store. Ninguna autoridad proviene de un identificador elegido por el cliente.
- Render QA rechaza la API legacy directa sin dirección explícita (no hay fallback global). API revalida publicación y vincula todas las operaciones al tenant exacto; cuenta, token, recibos, favoritos y carrito quedan aislados. Retorno tras login valida ruta del mismo tenant. No reutilizar claves legacy sin autoridad.
- Migración EF 20261223133000_QaStorefrontCuentaTenant: asigna dueño desde Cliente persistido, aborta frente a huérfano, conserva cuentas, añade FK compuesta física y unicidad de correo por empresa antes de quitar índice global. Reversión sin pérdida: primero restablecer unicidad global; si ya existen duplicados entre empresas, detener y usar recuperación autorizada, nunca borrar cuentas.
- Ensayo en copia aislada de QA: 148 tablas, 129 marcadores, 35 triggers, dos cuentas conservadas; mismo correo A/B permitido, duplicado interno y vínculo cruzado rechazados; copia retirada, respaldo cifrado retenido. SQL exacto aplicado a QA después de CI dirigido y respaldo fresco, ensayado en copia.

## Cierre
Compilación, pruebas dirigidas, migración, despliegue, las tres rutas y rechazo cruzado LIVE, retorno de login y pedido borrador sin cobros aprobados. Datos temporales y publicación restaurados. Evidencia y salvedades descritas en el acta vinculada.
