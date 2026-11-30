# QA — Punto 14: historial comercial integral por registro

Estado: CI y despliegue acreditados; pendiente resultado de validación autenticada real. No es todavía un certificado integral.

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

## CI causal y despliegue acreditados; validación viva preparada

SHA `a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e`: runs 46354725484 (12/12), 46354725468, 46354725566 y 46354725477 SUCCESS; barrido 46354067260 SUCCESS, mismo árbol runtime salvo fixture de test/documentos. Render personal QA dep-dc6g4a4ipgvc73crr1u0 LIVE y Vercel personal QA dpl_ZuF7bmVQKY3fm26LNdv9DicMDNFC READY con el SHA exacto, verificados por conector. La prueba viva dedicada crea dos empresas sintéticas, tres identidades no administradoras, 8 maestros por empresa, stock y borradores de compra/venta con relaciones conocidas; nunca confirma documentos ni toca registros ajenos. Consulta todas las fuentes por ambos tenants, RBAC negativo, filtros, paginación, equivalencia Render/proxy, 16 interfaces reales, y verifica que las operaciones de historial no cambian los datos sintéticos. Revocación y cierre exactos, preservando filas históricas sintéticas inactivas; no borrar auditoría. Comprobación independiente de limpieza. Certificación integral pendiente de resultado vivo y nueva atestación de despliegues. Sin DDL ni cambios de runtime/skills/otros entornos. Rollback de prueba por revert QA; no repetir fixtures inciertos.

## Validación autenticada parcial y corrección visual dirigida

Run [46357282025](https://github.com/solqaryn/Solqaryn/actions/runs/46357282025), job 141644212672, SHA 5de0f4c4e4b68f46912b58dae040b7138c4d6db5: 238 consultas de fuente PASS (26 fuentes, ocho tipos en A/B), 16 catálogos y aislamiento PASS, paginación/fechas/paridad Render-proxy A/B PASS, RBAC PASS. Navegador 13/16 PASS; fallaron únicamente A sucursales, A almacenes y B almacenes, antes de abrir el historial (FAIL_RECORD). Revocación y cierre de fixtures PASS tanto en finally como en paso independiente. El readback de invariancia final no se alcanzó por el fallo visual y se exige en el correctivo. Se verificó que ambos listados son paginados, con búsqueda real `buscar` y debounce; la prueba anterior buscaba un botón directamente sin sincronizar la respuesta ni usar búsqueda, con timeout por defecto de las aserciones. Se corrige el procedimiento con búsqueda exacta, espera explícita, validación de HTTP/tenant/ID, fila y apertura, conservando todas las aserciones del historial. Se vuelven a ejecutar sólo los tres escenarios pendientes, con seed atómico ya probado, dos identidades sintéticas de permisos mínimos, y cierre independiente. No se repiten las 238 consultas aprobadas ni se modifica el runtime. Render dep-dc6g4a4ipgvc73crr1u0 LIVE en a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e; Vercel dpl_AL4qwKu7567KqBokFjJKoSKPGAcV READY en 5de0f4c4e4b68f46912b58dae040b7138c4d6db5, con árbol frontend equivalente. Certificación integral aún pendiente de prueba correctiva causal y readback final.
