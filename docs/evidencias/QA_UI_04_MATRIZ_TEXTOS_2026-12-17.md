# QA-UI-04 — Matriz de textos de SOLQARYN en QA

**Estado: en revisión.** Rama `qa`, inicio 17 de diciembre de 2026 (Honduras). La base de alcance son las 150 rutas únicas de la [matriz de QA-UI-02](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). No se reabre QA-UI-01 ni QA-UI-02. La existencia de una ruta en esa matriz no acredita calidad lingüística.

| Área | Evidencia que se exige | Inicio |
| --- | --- | --- |
| UTF-8, tildes, ñ y caracteres especiales | Decodificación estricta y detección de cadenas dañadas; comprobar ejemplos reales en navegador | Línea base de fuente aprobada; comprobación visible por lotes |
| Redacción contextual, traducciones, acciones y terminología | Revisar texto visible por ruta en español QA; conservar identificadores y términos operativos válidos | Pendiente |
| Mensajes dinámicos, éxito, error, advertencia y validación | Verificar condiciones, mensajes y datos con escenarios permitidos; no guardar ni llamar integraciones para medir texto | Pendiente |
| Cobertura de las 150 rutas | Conciliar ruta, estado, fuente y evidencia; distinguir estado no aplicable, simulación y comportamiento real | 150 identificadas; ninguna se acredita por este inventario |

La corrida inicial lee código versionado, no datos de clientes, y reporta sólo ubicaciones por revisar. Un candidato no es un defecto confirmado. La codificación tampoco acredita redacción, traducciones, terminología ni mensajes de ejecución. Primer bloque de navegador: acceso y navegación, Compras/Ventas y documentos contables, por orden de evidencia disponible; luego ampliación por grupos sin repetir controles sin cambios.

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
