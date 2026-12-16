# QA-UI-02 — Conciliación de accesibilidad e iconografía por ruta

**Estado: abierto. Corte 2026-12-16 15:39 Honduras.** 150 rutas canónicas, 65 medidas en ambos anchos: 63 sin hallazgos en el barrido inicial y dos con hallazgos en ambos anchos. Las 85 restantes aún no tienen esta medición. No hay certificación integral por esta matriz. QA-UI-01 conserva por separado 150/150 funcionales.

El barrido inicial de sólo lectura observa el árbol de accesibilidad para nombres de controles, idioma/estructura, navegación básica por Tab y medidas de iconos visibles. No demuestra por sí solo contraste efectivo en cada estado, lector de pantalla, foco dentro del contenido o todos los componentes y variantes. El foco en un campo del formulario, no completamente obstruido, se anota aparte cuando el caso lo exigió. Las corridas con hallazgos preservan la evidencia individual válida, pero no se tratan como aprobadas globalmente.

**Hallazgos abiertos:** las altas de Categorías y Tipos de cliente presentan un control sin nombre accesible en 390 y 1280. El alta de Producto quedó medida en ambos anchos al autorizar en el arnés exactamente los GET de catálogos que usa; no se hicieron escrituras. El cierre coordinado y la suite de base desechable tienen bloqueos independientes por contenedores y dependencias; no se omitieron.

| Ruta oficial | 390 px | 1280 px | Foco de campo |
| --- | --- | --- | --- |
| `/` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/login` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/tienda` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/productos` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/ofertas` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/categorias` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/carrito` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/checkout` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/cuenta` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/producto/demo` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/categoria/demo` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tienda/pedido/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/dashboard` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907198626/job/153810163950) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/productos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/productos/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | Verificado en campo del formulario |
| `/productos/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/productos/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/productos/1/variantes` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/categorias` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/categorias/nueva` | [HALLAZGO](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | [HALLAZGO](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | Verificado en campo del formulario |
| `/categorias/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/sucursales` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/sucursales/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/sucursales/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/almacenes` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/almacenes/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/almacenes/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/ubicaciones-almacen` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/ubicaciones-almacen/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/ubicaciones-almacen/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/colores` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tallas` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/marcas` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/modelos` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/metodos-pago` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | Pendiente de verificación específica o no aplica a formulario |
| `/proveedores` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/proveedores/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/proveedores/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/clientes` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/clientes/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/clientes/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/tipo-clientes` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/tipo-clientes/nuevo` | [HALLAZGO](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | [HALLAZGO](https://github.com/solqaryn/Solqaryn/actions/runs/49911103555/job/153824246513) | Verificado en campo del formulario |
| `/tipo-clientes/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/usuarios` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/usuarios/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/usuarios/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/roles` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/roles/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/roles/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/permisos` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/descuentos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/descuentos/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/descuentos/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/impuestos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/impuestos/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/impuestos/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/costos-envio` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | Pendiente de verificación específica o no aplica a formulario |
| `/cargas-masivas` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/auditoria` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/configuracion` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/periodos-contables` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/perfil` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/solicitudes-compra` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/ordenes-compra` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/ordenes-compra/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/ordenes-compra/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/compras` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/compras/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/compras/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/compras/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/facturas-proveedor` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/facturas-proveedor/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/facturas-proveedor/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/facturas-proveedor/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/ordenes-compra/1/three-way-match` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-proveedor` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-proveedor/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-proveedor/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-proveedor/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-proveedor` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-proveedor/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-proveedor/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-proveedor/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/evaluaciones-proveedor` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/recepciones-compra` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/recepciones-compra/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/recepciones-compra/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/ventas` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/ventas/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/ventas/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/ventas/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/cotizaciones` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/cotizaciones/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/cotizaciones/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/cotizaciones/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/pedidos-venta` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/pedidos-venta/nuevo` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/pedidos-venta/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/pedidos-venta/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/pedidos-venta/1/preparacion` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/preparaciones-pedido-venta` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-clientes` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-clientes/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/devoluciones-clientes/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-cliente` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-cliente/nueva` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/notas-credito-cliente/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/cuentas-por-cobrar` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/cuentas-por-pagar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/facturas/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/facturas/1/pagos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49906301737/job/153806977888) | Pendiente de verificación específica o no aplica a formulario |
| `/finanzas` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/plan-cuentas` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/cuentas-bancarias` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49907699109/job/153811967401) | Pendiente de verificación específica o no aplica a formulario |
| `/asientos-contables` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/estados-financieros` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centros-costo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49908304516/job/153814154736) | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/financieros` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/administrativos` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/inventario/valorizacion` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/inventario/kardex` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/inventario/stock-health` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/inventario/reconciliacion` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/ventas` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/compras` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/centro-reportes/rentabilidad` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/movimientos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/costeo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/transferencias` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/transferencias/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/transferencias/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/transferencias/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/conteos` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/conteos/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/conteos/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/conteos/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/reservas` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/reservas/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/reservas/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/reservas/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/ajustes` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/ajustes/nuevo` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/ajustes/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/ajustes/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/existencias` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49909184923/job/153817357740) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/existencias/nueva` | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | [SIN HALLAZGOS](https://github.com/solqaryn/Solqaryn/actions/runs/49910011619/job/153820343487) | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/existencias/1/editar` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
| `/inventario/trazabilidad/1` | PENDIENTE | PENDIENTE | Pendiente de verificación específica o no aplica a formulario |
