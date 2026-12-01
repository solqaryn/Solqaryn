# QA-UI-01 — Matriz de cobertura dirigida de estados internos

Origen: catálogo de rutas QA de 04a82a15; 150 rutas. Alcance exclusivo QA manual. Esta matriz no reemplaza el registro activo ni el certificado histórico. El barrido responsive previo acredita navegación y geometría, no todas las transiciones internas. Cada ruta tiene que acreditar sus estados aplicables o documentar expresamente por qué no aplican. No se declara un estado no aplicable por ausencia de prueba.

- Acreditadas: 29 rutas en el alcance probado (120 escenarios dirigidos acumulados). En `e62b8f03`, los runs QA 46557288413, 46557288426 y 46557288484 concluyeron SUCCESS. Los jobs 142335455269/142335455010/142335456027/142335455460 registraron 51/51 cada uno (204/204 total) y verificaron Órdenes, Recepciones y el catálogo de proveedores (12/12 escenarios dirigidos). Evidencia anterior: 27 rutas con escenarios específicos de consulta exitosos sobre 3f69eb14 (108 escenarios de estados en cuatro grupos). Sexta tanda acreditada en alcance probado sobre 3f69eb14: 46553888151, 46553888058 y 46553888107 SUCCESS; Scope Lock y Vercel SUCCESS. Los cuatro jobs 142323940971/142323941157/142323941235/142323941246 registran 48/48 cada uno (192/192 total), incluidas Auditoría, Plan de cuentas y Períodos (12/12). La recuperación móvil de Auditoría cumple la tolerancia geométrica original y el control de scroll horizontal. No individualizar una causa no probada; queda acreditado el resultado correctivo. 27 rutas y 108 escenarios dirigidos acumulados.
- Órdenes y Recepciones de compra: acreditados los listados y el catálogo de proveedores ejercitado en Órdenes; formularios, detalles y demás estados dependientes conservan su alcance residual. En Plan de cuentas, no inferir vacío real si la API siempre entrega el árbol inicial; en Auditoría, los reportes administrativos integrados conservan evidencia independiente pendiente de reconciliar.
- Evidencia intermedia de 1f9765e9: Evidencia de 1f9765e9: Scope Lock, backend, certificación viva y Vercel aprobados; 46548583074 registra 90/105 pruebas visuales (15 fallos de estado vacío de Períodos: fixture interceptaba `/periodos-contables` en vez de `/api/periodos-contables`); 46548583081 registra 191/192 pruebas (11/12 escenarios de la sexta tanda: Plan de cuentas 4/4, Períodos 4/4 y Auditoría 3/4; a 320px la recuperación de bitácora desborda 28px frente a tolerancia 2px). Reparación dirigida: corregir URL de fixture y acreditar respuesta 200 vacía, contener tarjetas, etiquetas y paginador de Auditoría y reportes integrados a 480px o menos sin ocultar datos; añadir comprobación de controles visibles y diagnóstico geométrico sin datos de usuario. Elemento causal del desbordamiento aún no individualizado en los logs; validar el ajuste sobre el SHA nuevo. No rebajar aserciones ni repetir manualmente ejecuciones aprobadas.
- Segunda evidencia intermedia: Evidencia de 274ab557: 46551272699 y 46551272591 SUCCESS, Scope Lock y Vercel SUCCESS. 46551272574 registra 191/192, único fallo en bitácora del grupo 320–390 (job 142314973195); los 15 fallos previos de Períodos están resueltos. Los controles visibles del paginador cumplen contención; al recuperar datos el documento mide 348px para viewport 320px y el host de Auditoría aparece en x=-16. El diagnóstico anterior no individualiza la causa por usar coordenadas del viewport desplazado y truncar los primeros resultados. Hipótesis verificable: etiqueta flotante extensa y sufijo en filtro activo, más área táctil auxiliar del paginador. Separar botón y campo mediante grid minmax, abreviar etiqueta y conservar criterios en mat-hint, contener infix/subscript, ocultar sólo wrapper de tabla de escritorio ya invisible en móvil y ajustar área táctil auxiliar sin reducir el control nativo. Acreditar ancho y scroll horizontal inicial, filtro rellenado, datos recuperados y vacío real; diagnóstico ordenado por extremo absoluto del documento, sin registrar datos de usuario. Mantener tolerancia 2px y pruebas de API real. No lanzar manualmente otros trabajos ni reejecutar el SHA anterior; los gates existentes pueden iniciarse automáticamente con el nuevo commit.
- En `32ef51e2`, el barrido 46561647571 registró 55/55 por grupo (220/220) y aprobó los 16 escenarios dirigidos de Cuentas por cobrar, Solicitudes de compra, Centros de costo y Cotizaciones; compilación/pruebas 46561647615 y certificación viva 46561647551 también aprobaron en ese SHA. Evidencia limitada a los estados que corrieron: no cierra integralmente las rutas ni el punto 1.
- Las 121 rutas de la tanda de reconciliación conservan sus brechas de certificación integral hasta que se demuestre cada estado aplicable. No implica que todas sean defectuosas o que carezcan de pruebas previas.
- Aislamiento A/B: los barridos de recuperación con una empresa no acreditan aislamiento. Cotizaciones y Pedidos de venta incorporan pruebas de conteos y paginación con datos sintéticos de dos empresas en MySQL descartable. Centros de costo conserva un bloqueo de certificación hasta verificar y resolver el contrato de propiedad empresarial; la autorización de Finanzas no demuestra aislamiento de datos.
- Las rutas acreditadas prueban los estados de listado ejercitados; los catálogos dependientes y las operaciones específicas se acreditan sólo con su propia evidencia. El punto 1 permanece PARCIAL.

- Reconciliación 2026-12-01, SHA b0104b60: 312/316 en Chromium 46641192018, 48/48 dirigidos de 12 listados; 11 listados completan el cierre real ejercitado y Centros de costo falla aislamiento A/B. Diez formularios: 40/40 dirigidos y 20/20 pruebas por familia de alta/edición. Se actualizan las 22 filas afectadas, sin incrementar el contador de certificación integral ni cerrar estados residuales. V10 requiere CI, backup, ensayo exacto y autorización previa a aplicación servida. Evidencias: [4+8](QA_UI_01_CIERRE_4_MAS_8_2026-12-01.md) y [formularios](QA_UI_01_CIERRE_FORMULARIOS_2026-12-01.md).

- **Certificación correctiva vigente (2026-12-01):** barrido 46651161847 intento 2 SUCCESS, 316/316, cierre 4+8 aprobado 4/4, aislamiento MySQL 8/8 sobre 72bca517; fixture V8 42/42 y CI 2686/2686 sobre d7be96c4, equivalencia funcional comprobada. Se certifican 22 rutas exclusivamente en el alcance ejercitado; no se declara certificación integral de rutas ni se suman conteos históricos sin reconciliación. Pendientes operativos V10 y estados dependientes se conservan. Evidencia detallada: [4+8](QA_UI_01_CIERRE_4_MAS_8_2026-12-01.md) y [formularios](QA_UI_01_CIERRE_FORMULARIOS_2026-12-01.md).

- Ampliación de cierre 4+8+10 (2026-12-01): nuevas pruebas reales de operaciones, permisos y dependencias de los 22 componentes, y ensayo separado V10 sobre respaldo cifrado restaurado. Se preserva certificación anterior en su alcance probado. No se modifican las filas a certificación integral hasta contar con CI aprobada y evidencia de los efectos aplicables; V10 continúa sin aplicación servida. Ver [cierre 4+8](QA_UI_01_CIERRE_4_MAS_8_2026-12-01.md) y [formularios](QA_UI_01_CIERRE_FORMULARIOS_2026-12-01.md).

- **Cierre causal de ampliación 4+8+10 (2026-12-01):** [barrido 46689240918](https://github.com/solqaryn/Solqaryn/actions/runs/46689240918) SUCCESS sobre `ae2437e5376a65118043f43c154a72fb6a39b564`: 82/82 en cada grupo, 328/328 totales; jobs 142791938902 (320–390), 142791938575 (412–480), 142791938030 (768–1440), 142791938595 (1920–2560). Los tres escenarios de cierre residual de compras, ventas y devolución de cliente aprobaron 12/12; cierre 4+8 4/4, altas/ediciones por familia 20/20, estados de los diez formularios 40/40. CI [46689241061](https://github.com/solqaryn/Solqaryn/actions/runs/46689241061) SUCCESS, backend 2688/2688 sin omitidas (job 142791718550), frontend SUCCESS, Scope Lock PASS (job 142791719226). [Certificación viva 46689241301](https://github.com/solqaryn/Solqaryn/actions/runs/46689241301) SUCCESS en disponibilidad, aislamiento y smoke; no acredita despliegue del nuevo runtime. Run anterior [46685392997](https://github.com/solqaryn/Solqaryn/actions/runs/46685392997) CANCELLED. Se certifican las operaciones ejercitadas, no todos los estados de las rutas. Las 22 filas ya certificadas en alcance limitado incorporan la ampliación. Se añaden evidencias API específicas en 24 subrutas antes sin esa reconciliación; se mantienen como pendientes de reconciliar sus estados de interfaz. Conteo actual por fila: 150 únicas, 22 certificadas en alcance probado, 29 acreditadas en alcance probado, 99 con estados UI por reconciliar (24 de estas ya tienen evidencia API individualizada). Las 150 conservan cobertura residual; cero certificaciones integrales por ruta. [Certificado de cierre](QA_UI_01_CIERRE_4_MAS_8_2026-12-01.md) y [dependencias de formularios](QA_UI_01_CIERRE_FORMULARIOS_2026-12-01.md). El respaldo y ensayo exacto V10 están aprobados; no se ha aplicado V10 al servicio. No sumar pruebas API a los estados UI dirigidos ni considerar que todos los efectos transaccionales de devoluciones están acreditados.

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
| `/categorias/nueva` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/categorias/1/editar` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/sucursales` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/sucursales/nueva` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/sucursales/1/editar` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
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
| `/proveedores/nuevo` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/proveedores/1/editar` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/clientes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/clientes/nuevo` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/clientes/1/editar` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/tipo-clientes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/tipo-clientes/nuevo` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/tipo-clientes/1/editar` | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 | Operaciones dependientes no ejercitadas conservan alcance residual; ver cierre de formularios |
| `/usuarios` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/usuarios/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/usuarios/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/roles` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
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
| `/auditoria` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/configuracion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/periodos-contables` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/perfil` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/solicitudes-compra` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/ordenes-compra` | Acreditada en alcance probado | Conservar estados dependientes y recorridos no ejercitados |
| `/ordenes-compra/nueva` | Por reconciliar con pruebas existentes | API: alta idempotente de orden con detalle y envío/aprobación. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/ordenes-compra/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/compras/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/compras/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/facturas-proveedor` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/facturas-proveedor/nueva` | Por reconciliar con pruebas existentes | API: alta vinculada a orden de compra. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/facturas-proveedor/1` | Por reconciliar con pruebas existentes | API: lectura, registro y anulación; total y estado persistidos; rechazo de acceso ajeno. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/facturas-proveedor/1/editar` | Por reconciliar con pruebas existentes | API: edición de borrador, lectura de observaciones y rechazo de escritura ajena/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/compras/1/three-way-match` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-proveedor` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/devoluciones-proveedor/nueva` | Por reconciliar con pruebas existentes | API: alta idempotente vinculada a recepción y factura. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/devoluciones-proveedor/1` | Por reconciliar con pruebas existentes | API: confirmación/anulación, vínculo, cantidad y total de crédito persistidos; rechazo ajeno. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/devoluciones-proveedor/1/editar` | Por reconciliar con pruebas existentes | API: edición de cantidad y motivo; rechazo ajeno/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/notas-credito-proveedor` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/notas-credito-proveedor/nueva` | Por reconciliar con pruebas existentes | API: alta con vínculos de factura/devolución. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/notas-credito-proveedor/1` | Por reconciliar con pruebas existentes | API: registro/anulación, importe y referencias persistidos; rechazo ajeno. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/notas-credito-proveedor/1/editar` | Por reconciliar con pruebas existentes | API: actualización de borrador y rechazo de escritura ajena/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/evaluaciones-proveedor` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/recepciones-compra` | Acreditada en alcance probado | Conservar estados dependientes y recorridos no ejercitados |
| `/recepciones-compra/nueva` | Por reconciliar con pruebas existentes | API: alta idempotente de recepción vinculada a orden aprobada. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/recepciones-compra/1` | Por reconciliar con pruebas existentes | API: confirmación y lectura persistida de recepción y detalle. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/ventas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/ventas/nueva` | Por reconciliar con pruebas existentes | API: alta de venta pendiente en recorrido de devolución de cliente. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/ventas/1` | Por reconciliar con pruebas existentes | API: confirmación, lectura de detalle y factura asociada. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/ventas/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cotizaciones` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/cotizaciones/nueva` | Por reconciliar con pruebas existentes | API: alta y duplicación de cotización con producto y cliente. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/cotizaciones/1` | Por reconciliar con pruebas existentes | API: envío, rechazo, aceptación, conversión y lecturas de estado; controles negativos ejercitados. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/cotizaciones/1/editar` | Por reconciliar con pruebas existentes | API: edición persistida de observaciones; rechazo de escritura ajena/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/pedidos-venta` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/pedidos-venta/nuevo` | Por reconciliar con pruebas existentes | API: creación desde cotización aceptada con clave de idempotencia. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/pedidos-venta/1` | Por reconciliar con pruebas existentes | API: confirmación con asignación, facturación con vínculo a venta/factura y anulación de pedido no facturado. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/pedidos-venta/1/editar` | Por reconciliar con pruebas existentes | API: edición persistida de observaciones; rechazo ajeno/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/pedidos-venta/1/preparacion` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/preparaciones-pedido-venta` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/devoluciones-clientes` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/devoluciones-clientes/nueva` | Por reconciliar con pruebas existentes | API: alta idempotente desde venta y factura; rechazo ajeno/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/devoluciones-clientes/1` | Por reconciliar con pruebas existentes | API: confirmación y anulación, vínculos, cantidad e importe de referencia; rechazo ajeno/lector. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/notas-credito-cliente` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-cliente/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/notas-credito-cliente/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/cuentas-por-cobrar` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/cuentas-por-pagar` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/facturas/1` | Por reconciliar con pruebas existentes | API: lectura vinculada a pedido y venta; saldo y total persistidos. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/facturas/1/pagos` | Por reconciliar con pruebas existentes | API: cobro local total, UUID inválido rechazado, permisos y empresa ajena, repetición y recuperación sin duplicación; lectura persistida. CI ae2437e5; faltan reconciliar los estados internos de la interfaz y los escenarios no ejercitados |
| `/finanzas` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/plan-cuentas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/cuentas-bancarias` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/asientos-contables` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/estados-financieros` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/centros-costo` | Certificado en CI descartable: dirigido 4/4 y cierre real A/B de los cuatro tipos aprobado en 72bca517; regresión V8 cerrada en d7be96c4; ampliación aprobada en ae2437e5 | Ensayo exacto V10 y restauración certificados en 46670138639; verificar vigencia de respaldo y propietarios históricos antes de autorización específica, aplicación y despliegue QA. Persisten operaciones dependientes no ejercitadas. |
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
| `/inventario/movimientos` | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 | Operaciones, permisos y dependencias no ejercitados conservan alcance residual; ver cierre 4+8 |
| `/inventario/costeo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/transferencias/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/transferencias/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/conteos/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/conteos/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/reservas/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/reservas/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/ajustes/nuevo` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/ajustes/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/existencias` | Acreditada en alcance probado | Revisar estados dependientes y vacío real si no se ejercitó |
| `/inventario/existencias/nueva` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/existencias/1/editar` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |
| `/inventario/trazabilidad/1` | Por reconciliar con pruebas existentes | Inventariar estados aplicables y cubrir brechas |

Cierre: reconciliar cada ruta, conservar las evidencias vigentes, registrar casos de carga, vacío real/filtrado, rechazo, error de transporte y recuperación según corresponda, validar respuestas tardías y estados dependientes. No cerrar el punto 1 por un build verde ni por la cobertura de sólo un grupo de listados. Las operaciones de tablas pobladas pertenecen al punto 2; su inicio autorizado no certifica ni transfiere los pendientes de esta matriz.
