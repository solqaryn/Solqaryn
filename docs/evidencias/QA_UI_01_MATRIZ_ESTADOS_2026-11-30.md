# QA-UI-01 — Matriz de cobertura dirigida de estados internos

Origen: catálogo de rutas QA de 04a82a15; 150 rutas. Alcance exclusivo QA manual. Esta matriz no reemplaza el registro activo ni el certificado histórico. El barrido responsive previo acredita navegación y geometría, no todas las transiciones internas. Cada ruta tiene que acreditar sus estados aplicables o documentar expresamente por qué no aplican. No se declara un estado no aplicable por ausencia de prueba.

- Acreditadas: 17 rutas con escenarios específicos de consulta exitosos sobre 593fd5be, runs 46520167986/46520167983/46520167942 (68 escenarios de estados en cuatro grupos; 32 de la cuarta tanda).
- En validación: 7 rutas de la quinta tanda (Ventas, Compras, Roles, Transferencias, Conteos, Ajustes, Existencias; 28 escenarios previstos).
- Por reconciliar: 126 rutas; revisar pruebas existentes, dependencias y estados particulares antes de certificar. No implica que todas sean defectuosas o que carezcan de pruebas previas.
- Las rutas acreditadas prueban los estados de listado ejercitados; los catálogos dependientes y las operaciones específicas se acreditan sólo con su propia evidencia. El punto 1 permanece PARCIAL.

| Ruta canónica | Evidencia dirigida de carga/error/recuperación | Cobertura residual |
| --- | --- | --- |
| `/` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/login` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/productos` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/ofertas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/categorias` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/carrito` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/checkout` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/cuenta` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/producto/demo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/categoria/demo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tienda/pedido/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/dashboard` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/productos` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/productos/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/productos/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/productos/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/productos/1/variantes` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/categorias` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/categorias/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/categorias/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/sucursales` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/sucursales/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/sucursales/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/almacenes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/almacenes/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/almacenes/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ubicaciones-almacen` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/ubicaciones-almacen/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ubicaciones-almacen/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/colores` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/tallas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/marcas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/modelos` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/metodos-pago` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/proveedores` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/proveedores/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/proveedores/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/clientes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/clientes/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/clientes/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tipo-clientes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/tipo-clientes/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/tipo-clientes/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/usuarios` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/usuarios/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/usuarios/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/roles` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/roles/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/roles/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/permisos` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/descuentos` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/descuentos/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/descuentos/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/impuestos` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/impuestos/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/impuestos/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/costos-envio` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cargas-masivas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/auditoria` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/configuracion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/periodos-contables` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/perfil` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/solicitudes-compra` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ordenes-compra` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ordenes-compra/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ordenes-compra/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/compras/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas-proveedor` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas-proveedor/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas-proveedor/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas-proveedor/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras/1/three-way-match` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-proveedor` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-proveedor/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-proveedor/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-proveedor/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-proveedor` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-proveedor/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-proveedor/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-proveedor/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/evaluaciones-proveedor` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/recepciones-compra` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/recepciones-compra/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/recepciones-compra/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ventas` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/ventas/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ventas/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/ventas/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cotizaciones` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cotizaciones/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cotizaciones/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cotizaciones/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/pedidos-venta` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/pedidos-venta/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/pedidos-venta/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/pedidos-venta/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/pedidos-venta/1/preparacion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/preparaciones-pedido-venta` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-clientes` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-clientes/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-clientes/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-cliente` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-cliente/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-cliente/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cuentas-por-cobrar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cuentas-por-pagar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas/1/pagos` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/finanzas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/plan-cuentas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cuentas-bancarias` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/asientos-contables` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/estados-financieros` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centros-costo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/financieros` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/administrativos` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/inventario/valorizacion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/inventario/kardex` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/inventario/stock-health` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/inventario/reconciliacion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/ventas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/compras` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centro-reportes/rentabilidad` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/movimientos` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/costeo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/inventario/transferencias/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/inventario/conteos/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/reservas/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/inventario/ajustes/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/existencias` | Prueba incorporada; CI pendiente | Resultado causal y estados dependientes |
| `/inventario/existencias/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/existencias/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/trazabilidad/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |

Cierre: reconciliar cada ruta, conservar las evidencias vigentes, registrar casos de carga, vacío real/filtrado, rechazo, error de transporte y recuperación según corresponda, validar respuestas tardías y estados dependientes. No cerrar el punto 1 por un build verde ni por la cobertura de sólo un grupo de listados. Las operaciones de tablas pobladas pertenecen al punto 2; su inicio autorizado no certifica ni transfiere los pendientes de esta matriz.
