# QA-UI-04 — Matriz de textos de SOLQARYN en QA

**Estado: cerrado en QA para el alcance documentado.** Rama `qa`, inicio 17 de diciembre de 2026 (Honduras). La base de alcance son las 150 rutas únicas de la [matriz de QA-UI-02](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). No se reabre QA-UI-01 ni QA-UI-02. La cobertura dirigida no acredita todos los mensajes posibles de una ruta. Consultá el [acta de cierre](./QA_UI_04_ACTA_CIERRE_2026-12-17.md).

| Área | Evidencia que se exige | Inicio |
| --- | --- | --- |
| UTF-8, tildes, ñ y caracteres especiales | Decodificación estricta y detección de cadenas dañadas; comprobar ejemplos reales en navegador | Línea base de fuente aprobada; comprobación visible por lotes |
| Redacción contextual, traducciones, acciones y terminología | Revisar texto visible por ruta en español QA; conservar identificadores y términos operativos válidos | Pendiente |
| Mensajes dinámicos, éxito, error, advertencia y validación | Verificar condiciones, mensajes y datos con escenarios permitidos; no guardar ni llamar integraciones para medir texto | Pendiente |
| Cobertura de las 150 rutas | Conciliar ruta, estado, fuente y evidencia; distinguir estado no aplicable, simulación y comportamiento real | 150 identificadas; ninguna se acredita por este inventario |

La corrida inicial lee código versionado, no datos de clientes, y reporta sólo ubicaciones por revisar. Un candidato no es un defecto confirmado. La codificación tampoco acredita redacción, traducciones, terminología ni mensajes de ejecución. Primer bloque de navegador: acceso y navegación, Compras/Ventas y documentos contables, por orden de evidencia disponible; luego ampliación por grupos sin repetir controles sin cambios.

## Último corte de conciliación

Recepciones: [4/4 en QA](https://github.com/solqaryn/Solqaryn/actions/runs/50187141053/job/154774712016), diálogos abiertos y cancelados sin escrituras. Lote Correo, Productos e Inventario: [8 comprobaciones aprobadas de Correo y Productos](https://github.com/solqaryn/Solqaryn/actions/runs/50198845106/job/154814736986) y [2 de Antigüedad](https://github.com/solqaryn/Solqaryn/actions/runs/50199469793/job/154816860033), cero escrituras. Las 10 comprobaciones acreditan sólo los casos medidos.

Se rastrearon las 39 señales restantes en el [glosario](./QA_UI_04_GLOSARIO_2026-12-17.md): 22 con cambios de presentación y 17 sin cambio de aplicación en los flujos revisados. La [verificación final](https://github.com/solqaryn/Solqaryn/actions/runs/50210590793/job/154853825583) pasó 6/6 en navegador sin escrituras y 21/21 pruebas aisladas. El [acta](./QA_UI_04_ACTA_CIERRE_2026-12-17.md) separa estas evidencias y fija el alcance del cierre. Los apartados cronológicos conservan el estado informado en cada corte.

## Evidencia anterior que se conserva

- [Productos: carga, error y recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/50103076357/job/154479566394) y [Cargas masivas: estado vacío](https://github.com/solqaryn/Solqaryn/actions/runs/50104993259/job/154486377033) confirmaron mensajes y acciones concretas en un alcance dirigido de QA-UI-02; éxito/advertencia se midieron allí sólo como estilos, no como flujos de mensajes.
- [Edición de nota de crédito de proveedor](https://github.com/solqaryn/Solqaryn/actions/runs/50085430777/job/154417102172) y [Edición de devolución](https://github.com/solqaryn/Solqaryn/actions/runs/50082984230/job/154408458199) ejercitaron encabezados, campos y datos ficticios. Conservar esos casos sin extrapolarlos a traducciones ni a toda la familia de estados.

## Línea base de codificación

[Corrida aprobada](https://github.com/solqaryn/Solqaryn/actions/runs/50108686292/job/154499483754), revisión `5a5bfcd7849ed17c2aca18b671604e1151ac93f4`: **987 archivos**, 0 con UTF-8 inválido y 0 coincidencias de corrupción textual en el detector. 243 ubicaciones candidatas para revisión editorial (no son defectos confirmados). El manifiesto contiene 150 rutas canónicas únicas. Estos resultados no verifican texto que sólo aparece en ejecución o datos de entrada.

El primer bloque de navegador revisa título, etiquetas, botones y mensajes de campos obligatorios en Inicio de sesión, y títulos y acciones en Tienda pública, a 390 y 1280 px. No envía formularios ni llama integraciones.

## Bloque 1 de navegador: acceso y Tienda

[4/4 aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/50108827523/job/154499981242) a 390/1280 y cero escrituras. `/login`: títulos, etiquetas, botón de acceso y dos mensajes obligatorios mediante validación local. `/tienda`: títulos y controles públicos seleccionados, tildes y texto visible observado. Ambas páginas declaran español. Esto no acredita mensajes de autenticación del servidor ni cada estado posible de Tienda.

Siguiente bloque publicado: cuatro formularios de Compras y Ventas, ocho combinaciones, comprobaciones dirigidas de nombres, acciones y caracteres sin guardar documentos.

## Bloque 2 de navegador: Compras y Ventas

[8/8 aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/50109369445/job/154501886221) a 390/1280, cero escrituras. Se contrastaron títulos, acentos y etiquetas en `/ordenes-compra/nueva`, `/compras/nueva`, `/recepciones-compra/nueva` y `/ventas/nueva`. No se certifican todas las validaciones o estados dinámicos de esos formularios por esta muestra.

Siguiente bloque publicado: términos financieros en Cuentas por cobrar y pagar, más mensajes de error y reintento en Asientos y Períodos contables con errores de lectura controlados en el navegador.

## Bloque 3 de navegador: Finanzas y Contabilidad (parcial)

[6/8 casos válidos](https://github.com/solqaryn/Solqaryn/actions/runs/50110117984/job/154504539595), identidad y cero escrituras acreditados. A 390/1280 pasaron los términos y acciones de `/cuentas-por-cobrar` y `/cuentas-por-pagar`, y la alerta de error contextual y «Reintentar» de `/asientos-contables`. Los dos casos de `/periodos-contables` no se midieron: el arnés esperaba una ruta de red distinta a la que el servicio de este módulo utiliza a través del proxy QA. El reintento se limita a los dos tamaños de Períodos, sin modificar el servicio ni descartar las seis pruebas válidas.

**Períodos contables, reintento aprobado:** [2/2 a 390/1280](https://github.com/solqaryn/Solqaryn/actions/runs/50111298749/job/154508678511). Se verificaron alerta contextual y «Reintentar» con error de GET simulado, identidad y cero escrituras. Con los seis casos válidos anteriores, el bloque financiero suma ocho comprobaciones en cuatro rutas. Acumulado dirigido: 20 comprobaciones en diez rutas.

## Bloque 4 de navegador: documentos comerciales (aprobado)

Ocho rutas y dieciséis comprobaciones de encabezados, etiquetas, acciones y una validación local de venta requerida. No se envían formularios ni se registran documentos.

[16/16 comprobaciones válidas](https://github.com/solqaryn/Solqaryn/actions/runs/50111958665/job/154511033287), móvil y escritorio, cero escrituras. Rutas: facturas y notas de crédito de proveedor, cotizaciones, pedidos, devoluciones de proveedor y de cliente, notas de crédito de cliente y alta de devolución de cliente. Se verificaron títulos, etiquetas y acciones; en esta última, el mensaje local «Venta requerida.» sin enviar el formulario. Acumulado dirigido: **36 comprobaciones en 18 rutas**.

Bloque 5 publicado: diez listados de catálogos/administración con filtros de búsqueda y texto de lista vacía o sin coincidencias. No cambia registros.

## Bloque 5 de navegador: búsqueda de catálogos y administración

[20/20 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50112693840/job/154513590380) a 390/1280 y cero escrituras: Categorías, Clientes, Proveedores, Clasificaciones, Sucursales, Almacenes, Ubicaciones, Descuentos, Impuestos y Roles. Se verificaron las etiquetas de búsqueda y el texto visible de lista vacía o sin coincidencias. Acumulado dirigido: **56 comprobaciones en 28 rutas**.

Bloque 6 publicado: nueve formularios, dieciocho comprobaciones de validación local de campos obligatorios y formatos inválidos. No se envían formularios.

## Bloque 6 de navegador: validaciones de formularios (aprobado)

[18/18 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50113599041/job/154516786513) a 390/1280, cero escrituras. Nueve formularios: Sucursales, Almacenes, Ubicaciones, Proveedores, Clientes, Roles, Descuentos, Impuestos y Productos. Se confirmaron los mensajes de campos requeridos, espacios, correo inválido e IDs separados por comas según el control, sin envío de formulario. Acumulado dirigido: **74 comprobaciones en 37 rutas**.

Bloque 7 publicado: once listados de Inventario y Administración. Se verifica terminología como «En tránsito» y «Bajo mínimo» en opciones visibles, sin seleccionar ni guardar.

## Bloque 7: Inventario y Administración (parcial)

[20/22 comprobaciones válidas](https://github.com/solqaryn/Solqaryn/actions/runs/50114341999/job/154519410090) en diez rutas con identidad QA acreditada antes y después y cero escrituras. Se conservan los resultados de Transferencias, Conteos físicos, Reservas, Ajustes, Existencias, Solicitudes de compra, Usuarios, Centros de costo, Métodos de pago y Costos de envío. Los dos casos de Permisos quedaron inconclusos en título/etiqueta: se relanza sólo Permisos, esperando por separado las respuestas de catálogo y roles antes de verificar los textos y el estado sin coincidencias. No se cambia la aplicación ni se toca Vercel. Acumulado dirigido: **94 comprobaciones en 47 rutas**.

## Conciliación editorial de la línea base (parcial)

Se descartaron 30 señales de posible inglés, no defectos de texto visible: corresponden a expresiones Angular para el estado de carga o al tipo interno del componente de retroalimentación. La revisión se limita a las señales de las líneas citadas, no certifica todo el texto de esos archivos. Quedan **213 de 243 señales por clasificar**. No se excluye texto visible como `Loading…` de futuras revisiones.

<details>
<summary>Referencias verificadas en el SHA de la línea base</summary>

- `frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts`: [83](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/compras/evaluaciones-proveedor/evaluaciones-proveedor.component.ts#L83)
- `frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts`: [33](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/compras/facturas-proveedor/facturas-proveedor.components.ts#L33)
- `frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts`: [59](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/compras/notas-credito-proveedor/notas-credito-proveedor.components.ts#L59)
- `frontend/src/app/features/configuracion/email-empresarial-card.component.ts`: [72](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/email-empresarial-card.component.ts#L72), [203](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/email-empresarial-card.component.ts#L203), [205](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/email-empresarial-card.component.ts#L205)
- `frontend/src/app/features/configuracion/empresa-administracion-card.component.ts`: [52](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/empresa-administracion-card.component.ts#L52), [68](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/empresa-administracion-card.component.ts#L68)
- `frontend/src/app/features/configuracion/empresa-configuracion-plantillas-tenant-card.component.ts`: [39](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/empresa-configuracion-plantillas-tenant-card.component.ts#L39)
- `frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts`: [28](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/empresa-configuracion-tenant-card.component.ts#L28)
- `frontend/src/app/features/configuracion/secuencia-documento-card.component.ts`: [63](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/secuencia-documento-card.component.ts#L63), [85](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/secuencia-documento-card.component.ts#L85)
- `frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts`: [53](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/suscripcion-saas-card.component.ts#L53)
- `frontend/src/app/features/configuracion/whatsapp-business-card.component.ts`: [96](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/configuracion/whatsapp-business-card.component.ts#L96)
- `frontend/src/app/features/cotizaciones/cotizaciones.components.ts`: [30](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/cotizaciones/cotizaciones.components.ts#L30), [281](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/cotizaciones/cotizaciones.components.ts#L281)
- `frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts`: [25](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/cuentas-por-cobrar/cuentas-por-cobrar.component.ts#L25)
- `frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts`: [55](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts#L55), [82](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts#L82), [118](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts#L118), [121](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts#L121), [203](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/finanzas/cuentas-por-pagar/cuentas-por-pagar.component.ts#L203)
- `frontend/src/app/features/inventario/costeo-inventario.component.ts`: [54](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/inventario/costeo-inventario.component.ts#L54)
- `frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts`: [27](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts#L27), [234](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/pedidos-venta/pedidos-venta.components.ts#L234)
- `frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts`: [47](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts#L47), [118](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts#L118)
- `frontend/src/app/features/preparaciones-pedido-venta/preparaciones-pedido-venta.component.ts`: [42](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/preparaciones-pedido-venta/preparaciones-pedido-venta.component.ts#L42)
- `frontend/src/app/features/productos/trazabilidad-variante-panel.component.ts`: [45](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/productos/trazabilidad-variante-panel.component.ts#L45)
- `frontend/src/app/features/reportes-inventario/kardex/kardex.component.ts`: [5](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/reportes-inventario/kardex/kardex.component.ts#L5)

</details>

**Permisos, reintento aprobado:** [2/2 a 390/1280](https://github.com/solqaryn/Solqaryn/actions/runs/50115272128/job/154522642810). Catálogo y roles respondieron correctamente; pasaron el título, la etiqueta «Buscar permiso», el texto de ayuda y el mensaje sin coincidencias. Identidad QA acreditada, cero escrituras. El bloque conserva 22 comprobaciones válidas en once rutas. Acumulado dirigido: **96 comprobaciones en 48 rutas**.

## Bloque 8: textos visibles de reportes (en verificación)

Once rutas a 390 y 1280 px: centro, estados financieros, administración, inventario, ventas, compras y rentabilidad. Se verifican encabezados y descripciones; no se consultan manualmente, no se exporta y no se cambian datos. Se marcan para revisión editorial las descripciones técnicas de Valorización, Kardex, Salud de inventario, Reconciliación y Compras. Que una descripción se vea no acredita que su redacción sea adecuada.

[22/22 comprobaciones aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50115969895/job/154525095878) en once rutas a 390/1280 y cero escrituras. Los encabezados y descripciones aparecieron sin corrupción de caracteres en el alcance medido. **Cinco descripciones técnicas quedan por corregir**: Valorización, Kardex, Salud de inventario, Reconciliación y Reporte de compras. Las pruebas verdes no las avalan editorialmente. Acumulado dirigido: **118 comprobaciones en 59 rutas**.

## Bloque 9: detalles operativos (en verificación)

Siete rutas canónicas de devoluciones, notas de crédito, recepciones, transferencias y conteos, en móvil y escritorio. Se contrastan títulos, textos condicionados por los datos y estados visibles de ejemplos sintéticos. Sólo se simula la lectura del registro ficticio; no se crean ni confirman documentos.

[14/14 comprobaciones aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50116751155/job/154527899610) a 390/1280 y cero escrituras. Pasaron los detalles dirigidos de devoluciones a proveedor y de cliente, notas de crédito de proveedor y cliente, recepciones, conteos y transferencias. Se comprobó texto visible de los registros simulados; no equivale a revisar todos los estados. Acumulado dirigido: **132 comprobaciones en 66 rutas**.

## Bloque 10: Cotizaciones, Pedidos y Ventas (en verificación)

Siete rutas y catorce comprobaciones. Se prueban títulos y etiquetas de edición, el texto que aparece para cotización rechazada y pedido anulado, y el aviso de preparación cancelada sin motivo registrado. Son estados de lecturas simuladas: no se rechaza, anula, cancela ni guarda nada. Las dos etiquetas con preposición faltante se registrarán como hallazgos editoriales si aparecen en el navegador.

[10/14 comprobaciones válidas](https://github.com/solqaryn/Solqaryn/actions/runs/50117449329/job/154530361349), con identidad QA acreditada y cero escrituras. Pasaron las ediciones de Cotización y Pedido, la preparación cancelada y el detalle y edición de Venta. Los cuatro casos del detalle de Cotización/Pedido cargaron el título pero no completaron la aserción del motivo. El primer selector buscaba el componente entero dentro del párrafo, que no corresponde al DOM. El reintento distingue la etiqueta del valor y comprueba que ambos aparezcan en el mismo párrafo. No se repiten los diez casos válidos ni cambia la aplicación. Acumulado dirigido: **142 comprobaciones en 71 rutas**.

**Reintento de motivos: [4/4 comprobaciones válidas](https://github.com/solqaryn/Solqaryn/actions/runs/50118353423/job/154533532078)** a 390 y 1280 px, con identidad QA y cero escrituras. Se confirmó en pantalla que ambos estados sí muestran el motivo simulado y que sus etiquetas dicen «Motivo rechazo» y «Motivo anulación». Son dos hallazgos de redacción. El bloque conserva 14 comprobaciones en siete rutas. Acumulado dirigido: **146 comprobaciones en 73 rutas**.

## Corrección editorial 1 (pendiente de CI y de navegador en QA)

Se actualizan los dos motivos a «Motivo de rechazo» y «Motivo de anulación» y se sustituyen las descripciones técnicas de cinco reportes por lenguaje operativo: Valorización, Kardex, Salud de inventario, Reconciliación y Compras. Sólo cambian siete literales visibles de Angular. Se preservan condiciones de muestra, rutas, navegación, datos, permisos, servicios, transacciones y aislamiento. La corrección no se certifica hasta verificar el cierre coordinado para el commit, la prevalidación y la lectura en navegador sobre QA desplegado; no se modifica producción.

**CI y prevalidación aprobados para `c8965a9ce029111d07699c957bee0bc28c8555fc`:** [cierre coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/50118966885) con cuatro barridos y cierre obligatorio; [prevalidación sin repetir CI](https://github.com/solqaryn/Solqaryn/actions/runs/50125139973). Vercel construyó una vez el commit en el proyecto personal de QA ([despliegue](https://vercel.com/solqaryn-platform/solqaryn_qa/6gGnR1w7VSvPtbRh1W2idmY1HWEu)); se verificó la reasignación del dominio habitual de QA. Faltan las catorce comprobaciones de navegador de las siete correcciones a 390 y 1280 px. Sin cambios de producción.

**Siete correcciones verificadas en QA desplegado:** [14/14 comprobaciones](https://github.com/solqaryn/Solqaryn/actions/runs/50127261357/job/154564788064) a 390 y 1280 px, con el commit aprobado, identidad y cero escrituras. Se confirman «Motivo de rechazo», «Motivo de anulación» y las cinco descripciones de Reportes. Son catorce revalidaciones de rutas ya medidas, no rutas nuevas. Base dirigida: **146 pares únicos en 73 rutas**.

## Bloque 11: textos de Tienda pública (en verificación)

Nueve rutas en dos tamaños: Productos, Ofertas, Categorías, Carrito, Finalizar compra, Cuenta, Producto, Categoría y Recibo. Incluye estados de carrito vacío, acceso/registro sin envío, y recibo presente y ausente; los detalles usan datos simulados en el navegador. Ningún formulario se envía, no salen peticiones de escritura ni se activan integraciones. No se despliega nuevamente. La ruta raíz `/` se registra aparte como [redirección a Inicio de sesión](https://github.com/solqaryn/Solqaryn/actions/runs/49937138156/job/153915459971); no aporta una segunda superficie de texto.

[18/18 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50128453564/job/154568975908) en nueve rutas a 390 y 1280 px, identidad QA acreditada y cero escrituras. Pasaron estados de carrito vacío y compra sin artículos, ambos formularios de Cuenta sin enviar, descripciones de ejemplo y estados de Recibo con y sin confirmación en la sesión. Esto no acredita el envío de formularios ni cobros. Acumulado dirigido: **164 pares únicos en 82 rutas**. Quedan 67 pantallas sin pares dirigidos y la ruta raíz, ya conciliada como redirección. Las catorce revalidaciones del parche se cuentan por separado.

## Bloque 12: Catálogos, perfil y administración (en verificación)

Diez rutas a 390 y 1280 px: Dashboard, Productos, Colores, Tallas, Marcas, Modelos, Cargas masivas, Auditoría, Configuración y Perfil. Se verifican títulos, etiquetas y texto al filtrar sin coincidencias en los cuatro catálogos. No se importan archivos, guardan ajustes, modifican cuentas ni tocan integraciones.

[20/20 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50129959203/job/154574291602), diez rutas a 390/1280, identidad QA y cero escrituras. Incluye títulos y etiquetas y, para Colores, Tallas, Marcas y Modelos, mensajes sin coincidencias. No se prueban persistencia ni integraciones. Acumulado dirigido: **184 pares únicos en 92 rutas**; faltan 57 pantallas sin pruebas dirigidas. La raíz ya está conciliada como redirección.

## Bloque 13: Operación y Finanzas (en verificación)

Once rutas y 22 pruebas a 390/1280. Se contrastan títulos, etiquetas y descripciones en Compras, Ventas, Recepciones, Preparación, Evaluación de proveedores, Finanzas, Plan de cuentas, Cuentas bancarias, Kardex y Costeo. Se dejan marcados términos operativos de Evaluación y Preparación para revisión, separados del resultado de que el texto aparece. No se guarda ni se despliega.

[22/22 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50131100829/job/154578335536) en once rutas a 390/1280, con identidad QA y cero escrituras. Quedan por revisar dos descripciones que se vieron en pantalla: «scoring ni ranking» en Evaluación de proveedores y «Picking, packing» en Preparación y despacho. Se registran como redacción pendiente, no como errores funcionales. Acumulado dirigido: **206 pares únicos en 103 rutas**. Quedan 46 pantallas sin pruebas dirigidas; la raíz ya está conciliada como redirección.

## Bloque 14: formularios y detalles de inventario (en verificación)

Catorce rutas, veintiocho comprobaciones. Incluye altas, ediciones y detalles pendientes de transferencias, conteos, reservas, ajustes, existencias y trazabilidad, más la edición de producto. Se contrastan títulos y etiquetas, valores mostrados de registros simulados y el aviso local de motivo obligatorio. No se guarda nada ni hay nuevo despliegue.

[28/28 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50131861609/job/154581043251) en catorce rutas a 390/1280, con identidad QA verificada y cero escrituras. Pasaron títulos y controles, datos simulados de formularios y detalles y el mensaje local «El motivo es obligatorio.» en alta de ajuste. Inventario ya no tiene rutas pendientes de este primer barrido dirigido. Acumulado: **234 pares únicos en 117 rutas**; faltan 32 pantallas sin pruebas dirigidas, con la raíz conciliada como redirección.

## Bloque 15: edición de catálogos y administración (en verificación)

Dieciséis rutas a 390/1280. Incluye detalle y variantes de Producto; alta/edición de Categoría y Tipo de cliente; edición de Sucursal, Almacén y Ubicación; Proveedores, Clientes, Usuarios y Roles; edición de Descuentos e Impuestos. Se contrastan títulos, etiquetas, textos y valores de registros simulados, y una validación local sin envío. No se cambian cuentas, permisos ni registros; no se despliega.

[32/32 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50133838459/job/154587970247) en dieciséis pantallas a 390/1280, con identidad QA y cero escrituras. Incluye títulos, controles, valores simulados y la validación local del nombre de clasificación. Acumulado dirigido: **266 pares únicos en 133 rutas**; quedan 16 pantallas sin esta primera medición y la raíz ya se concilió como redirección.

## Bloque 16: últimas pantallas del primer barrido dirigido (en verificación)

Dieciséis pantallas y 32 comprobaciones: altas y ediciones de documentos, detalle de Compra y Factura de proveedor, conciliación de orden, Factura y Pagos. En Factura y Pagos sólo se lee el documento sintético de la empresa QA autorizada, sin exponer datos en el registro; los demás detalles y el cálculo de edición de compra son simulados en navegador. No se envía, guarda, emite ni cobra nada. Completar estas rutas no sustituye el cierre editorial ni la verificación de mensajes dinámicos no cubiertos.

[32/32 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50135642832/job/154594330970), dieciséis pantallas, cero escrituras. Las pruebas incluyeron discrepancias de conciliación, edición de compras con cálculo simulado, apertura de factura y saldo pendiente sin registrar pagos. Se cotejaron los resultados individuales de todos los bloques con el manifiesto: **149 pantallas con 298 pares únicos, y una redirección**, sin duplicar las catorce revalidaciones de la corrección anterior. [Matriz por ruta](QA_UI_04_CONCILIACION_150_RUTAS_2026-12-17.md).

## Conciliación editorial y mensajes dinámicos (abierto)

Se publica en QA un clasificador de la cola original: conserva las 30 señales internas verificadas, y separa las 213 restantes en terminología, posible inglés visible y diagnósticos técnicos para decidir cada caso. La clasificación no da los textos por aprobados. Siguen pendientes los textos de Evaluación de proveedores y Preparación y despacho, y la evidencia de mensajes reales de éxito, advertencia, error y validación no cubiertos por el primer barrido.

[Conciliación editorial aprobada](https://github.com/solqaryn/Solqaryn/actions/runs/50136699170/job/154598059488): de las 213 señales restantes, 210 son de terminología y tres de posible inglés; no hubo coincidencias de diagnósticos según ese detector. Las tres se inspeccionaron en su fuente fijada y en el equivalente vigente. No se quita la detección de texto visible «Loading…». Quedan 210 señales de glosario, no 210 errores confirmados.

- [`frontend/src/app/features/reportes-inventario/reconciliacion/reconciliacion.component.ts:5`](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/reportes-inventario/reconciliacion/reconciliacion.component.ts#L5): estado interno `loading`, no inglés visible.
- [`frontend/src/app/features/reportes-inventario/stock-health/stock-health.component.ts:5`](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/features/reportes-inventario/stock-health/stock-health.component.ts#L5): estado interno `loading`, no inglés visible.
- [`frontend/src/app/shared/metodo-pago-select/metodo-pago-select.component.ts:26`](https://github.com/solqaryn/Solqaryn/blob/5a5bfcd7849ed17c2aca18b671604e1151ac93f4/frontend/src/app/shared/metodo-pago-select/metodo-pago-select.component.ts#L26): estado interno `loading`, no inglés visible.

## Bloque 17: mensajes de lectura y validación local (en verificación)

Seis comprobaciones a 390/1280: Productos carga, muestra error sin el detalle técnico del GET simulado y recupera la lista con «Reintentar»; Cargas masivas muestra el mensaje de historial vacío; Perfil muestra y retira el aviso de contraseñas distintas sin enviar el formulario. Son pruebas adicionales de estados en rutas ya medidas, no nuevos pares de cobertura. Éxito y advertencia en flujos reales siguen por conciliar.

[Primer intento interrumpido](https://github.com/solqaryn/Solqaryn/actions/runs/50137041123/job/154599256684). En Productos a 390 px no quedó acreditada la primera comprobación de carga; a continuación el simulador intentó responder a una solicitud ya cerrada y detuvo la corrida. El segundo error no prueba por qué falló la primera aserción. No llegaron a ejecutarse los demás casos ni el control final. Se publican de nuevo sólo esas seis pruebas: primero Cargas y Perfil, que son independientes; en Productos se espera el tema de la empresa y se separan petición, título, rol, error y recuperación. Los manejadores pendientes se completan o se marcan abandonados antes de retirar sus rutas. Sin modificar la aplicación, reenviar formularios ni desplegar.

[6/6 aprobadas en el reintento](https://github.com/solqaryn/Solqaryn/actions/runs/50140470759/job/154611260402), en móvil y escritorio, con identidad QA y cero escrituras. Productos mostró la carga y el error contextual, ocultó el detalle técnico y se recuperó con «Reintentar»; Cargas masivas mostró el historial vacío y Perfil presentó y retiró el aviso local sin enviar contraseñas. Son comprobaciones de estados de rutas ya conciliadas.

## Bloque 18: advertencia y éxito en Cargas masivas (en verificación)

Se usa una carga ficticia de dos filas, exclusivamente en memoria del navegador. Se verifica el aviso que la aplicación genera, el texto y la acción de cancelar. En un segundo caso se devuelve un acuse simulado desde el navegador para comprobar el mensaje de éxito y el estado de historial. El interceptor responde localmente a una única confirmación del registro ficticio; ninguna confirmación llega al servidor, no se suben archivos ni se importan datos. Las escrituras de negocio siguen bloqueadas.

[4/4 aprobadas](https://github.com/solqaryn/Solqaryn/actions/runs/50141889815/job/154616163260), móvil y escritorio, identidad QA y cero escrituras de negocio. La advertencia informó las dos filas; cancelar no emitió confirmaciones. La confirmación simulada produjo el aviso de éxito y el estado «Confirmada» con provecho exclusivamente local. No acredita una importación real.

## Disposición de terminología y segundo parche

[Registro por señal](QA_UI_04_GLOSARIO_2026-12-17.md): 34 referencias internas, 76 términos admitidos en su contexto, 22 señales abordadas en el parche y 78 que aún requieren rastrear al consumidor o ajustar redacción. El parche también aborda las dos descripciones ya observadas de Evaluación de proveedores y Preparación y despacho. Sólo cambia redacción de interfaz. No cambian rutas, integraciones, estados, permisos ni persistencia. El parche queda pendiente de CI coordinado, prevalidación y navegador en QA. El primer barrido de 298 comprobaciones, 149 pantallas y una redirección se conserva sin duplicarlo.

[CI del primer candidato](https://github.com/solqaryn/Solqaryn/actions/runs/50142715234/job/154619376194): TypeScript pasó y el lint llegó al validador de Fase 6 de Tienda, que exigía el texto anterior «Continuar al checkout». El enlace sigue usando `enlaceCheckout()` y conserva la ruta pública. Se sincronizan sólo las expectativas del texto aprobado en Fase 6, MVP y los tres casos de recompra de Fase 12. No se quitan aserciones ni se cambian controles, rutas o aplicación. El nuevo commit requiere CI coordinado exacto antes de Vercel.

[Segundo CI](https://github.com/solqaryn/Solqaryn/actions/runs/50143943580/job/154624673756): pasaron Fase 6 y MVP, pero el validador estático de Fase 12 todavía exigía la etiqueta antigua de recompra. Se corrige esa expectativa a «Volver a comprar con existencias y precios actuales». Se conservan la acción, las aserciones de precio vigente y todos los controles. Se precomprobaron Fase 12, reglas transversales de Tienda y contrato HTTP sobre las fuentes del candidato. Todavía se exige el CI coordinado para el SHA nuevo antes de Vercel.

[CI del tercer candidato](https://github.com/solqaryn/Solqaryn/actions/runs/50146572991/job/154632901439): lint, compilación y 71 de 72 regresiones de navegador pasaron. La prueba de recibo no vigente encontró su título correcto, pero buscaba el párrafo anterior. Se actualiza la aserción al párrafo nuevo exacto, manteniendo la comprobación de que no se presenta el recibo como confirmado. La revisión de 151 archivos de pruebas y validadores también encontró una expectativa antigua del aviso de correo empresarial, que se sincroniza en el mismo ajuste. La mención a stock cero identificada es el nombre de una prueba de comportamiento y se conserva. No se cambia la aplicación ni se omite el cierre coordinado para el SHA nuevo.
