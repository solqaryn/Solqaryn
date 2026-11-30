# QA — Punto 14: historial comercial integral por registro

Estado: IMPLEMENTADO; pendiente evidencia causal de CI, SQL MySQL, despliegue y validación autenticada real. No es un certificado.

## Alcance
- Sucursales, almacenes y ubicaciones: existencias actuales, movimientos, transferencias, reservas, conteos, ajustes, consumos, compras, recepciones, devoluciones a proveedor, preparaciones, ventas, facturas y devoluciones de clientes. Sucursal por almacenes propios; ubicación exacta, sin expansión implícita a descendientes.
- Proveedores: compras, solicitudes, órdenes, recepciones, facturas de proveedor, devoluciones, notas de crédito, cuentas por pagar, aplicaciones y evaluaciones.
- Clientes: reservas, cotizaciones, pedidos, preparaciones, ventas, facturas, pagos, devoluciones, notas de crédito y política de crédito vigente.
- Productos, variantes y categorías: inventario y documentos de compra/venta vinculados por líneas y claves persistidas, sin sumar el total del documento a cada producto. Categoría significa asociación actual, no reconstrucción de clasificaciones históricas. No se atribuyen operaciones por coincidencias de nombres. Los registros sin vínculo acreditado quedan fuera.

## Contrato
GET historial-comercial/{tipo}/{registroId}/empresas/{empresaId} devuelve catálogo autorizado; GET de la misma ruta/{fuente} devuelve página. Desde/hasta inclusivos por fecha de origen, orden descendente fecha/ID, página de 1–100 elementos, indicador hayMas. Proyecciones de solo lectura, sin datos personales adicionales. No se infieren relaciones legacy por coincidencias ni se deshabilitan filtros de propietario; documentos sin EmpresaId se verifican mediante la cadena de claves autorizadas. Permiso Ver del maestro más Ver de la fuente, tenant verificado en servidor y empresa de ruta, respuesta privada no-store. Cabeceras documentales únicas mediante EXISTS. No se calcula un saldo histórico a partir del stock actual ni un saldo global sumando documentos de etapas distintas.

Frontend: acceso desde detalles de los ocho tipos, modal institucional adaptativo, selector de fuentes, fechas, resultados y paginación, navegación al origen sólo para rutas acreditadas; cancela consultas al cerrar/cambiar contexto. Las fuentes sin ruta de detalle estable muestran referencia/ID.

## Cambios y validación
Sin tablas, DDL, migraciones, nuevas credenciales, almacenamiento Cloudinary ni mutaciones de negocio. Conserva puntos 9–13. QA exclusiva. Pruebas de servicio y contrato HTTP, escenarios visuales simulados y suite MySQL descartable dedicada a traducción SQL de las 26 fuentes, aislamiento A/B, relaciones inconsistentes, fechas y duplicados. Quality gates y resultado vivo pendientes de evidencia exacta. Render sólo tras gates y verificación de paridad del SHA; comprobar Vercel personal QA y pruebas autenticadas antes de certificar. Rollback mediante revert del changeset QA y restauración de versión QA aprobada; no requiere rollback de esquema. No acceder ni modificar MAIN/DEV.

## Corrección de compilación

SHA inicial 0c491c20: Scope Lock PASS; jobs 141633299660 y 141633299884 detectaron CS1061 por referencia sombreada de ProductoVarianteId en devolución de cliente. Corrección de la variable interna, sin cambiar el vínculo ni permisos. Validación causal del SHA corregido pendiente.

## Corrección del fixture MySQL

Run 46354067247: 11/12 pruebas aprobadas; la prueba relacional falló durante creación de la segunda empresa por UX_Almacenes_Codigo_Activo (HC duplicado). Se asigna código HC-{owner} al almacén de cada fixture, preservando el índice y todas las verificaciones de aislamiento. Pendiente resultado causal de la nueva ejecución.
