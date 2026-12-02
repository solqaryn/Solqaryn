# QA-UI-01 — Cierre coordinado de las 54 rutas prioritarias

## 2026-12-02 Honduras — CERTIFICADO el alcance local de diálogos y consumidores comerciales

[Run 46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397), SHA `6ead81aa1090d13b8f5540623266655b4bf445a9`, intento 1 SUCCESS. Jobs 143598560867, 143598789983 y 143605320537 SUCCESS; Scope Lock, QA_CATALOG_FINAL_CAUSAL, QA_CATALOG_CONSUMER_MAP, QA_CATALOG_FINAL_BROWSER y QA_CATALOG_FINAL_CLOSURE PASS. 20/20 sin errores, fallos ni omisiones: 16 escenarios de cuatro catálogos en los 16 anchos oficiales y 4 escenarios comerciales Compras/Ventas en 320/412/768/1920. JUnit 15629390479 y mapa 15626097272 descargados y SHA256 verificados; 334 archivos únicos de referencia, no rutas certificadas. Certificado: [QA_UI_01_CERTIFICACION_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CERTIFICACION_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md). Fallo 46917784464 resuelto, Skill QA verificada, sin repetición de pruebas aprobadas. Se conservan las evidencias LIVE de Productos; quedan por reconciliar los demás consumidores y equivalencia del alcance que corresponda. Revisión inicial detecta respuestas asíncronas potencialmente obsoletas en selectores de variantes de Solicitudes y Órdenes de compra (código localizado; falta prueba causal y corrección). Plan de cuentas: titularidad no acreditada. Recuento integral 0/54 y 0/150; no iniciar QA-UI-02. Changeset documental, sin modificaciones de aplicación, migraciones ni despliegue manual.

## 2026-12-02 Honduras — Certificación de recuperación LIVE de consumidores de Productos

[Run 46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830), SHA `2cb185b8ee5714d594b17cf9f6a6f9b463518de6`, intento 1 SUCCESS. Los tres trabajos obligatorios aprobados: [plan 143578282982](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578282982), [LIVE 143578533608](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578533608), [cierre 143580900294](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143580900294). Scope Lock, pruebas negativas de identidad, cadena causal, recuperación previa y artefacto JUnit por SHA256 PASS. Se conservan 12/12 E2E y 4/4 unitarias de 46898073948, sin repetir V10 ni pruebas independientes.

QA_PRODUCT_LAYER_IDENTITY=PASS antes y después de la navegación, backend afa65622 y frontend 2cb185b8 (árbol backend equivalente demostrado); readiness Render/proxy y esquema MySQL 142 tablas/119 migraciones, creación de dos identidades temporales A/B, autenticación y contexto propio, vacío real por empresa, contexto ajeno HTTP 403 en ambos sentidos y anónimo HTTP 401 PASS. Cuatro formularios Chromium (320, 412, 768, 1920) PASS: cinco catálogos dependientes vacíos reales, nombre accesible, foco, geometría, cancelación, modelo deshabilitado en cabecera/fila/generador sin marca, cero mutaciones de negocio. Perfil lector B sin acción de creación PASS. QA_UI01_REVOKE=PASS dos veces, incluida comprobación independiente. QA_PRODUCT_CONSUMERS_LIVE=PASS y QA_PRODUCT_LIVE_RECOVERY_CLOSURE=PASS. Posteriormente [Render QA LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc83ijjbc2fs738m63b0) y [Vercel QA SUCCESS](https://vercel.com/solqaryn-platform/solqaryn_qa/GEBpHgdr1L851AGtKEsznVTZwAkj) confirmados sobre 2cb185b8. Se certifica el alcance exacto local y desplegado de consumidores corregidos, no se atribuye escritura LIVE ni cobertura integral a toda ruta. El registro de los dos fallos anteriores se conserva como histórico resuelto.

Nueva tanda dentro de los cuatro catálogos prioritarios: 16 casos de diálogos (cuatro catálogos por cuatro grupos, cada uno ejercita los cuatro tamaños oficiales del grupo, 16 resoluciones por catálogo), detalle exacto de registro inactivo, alta y confirmación de creación, activación y cancelación por teclado, contención de foco y dimensiones, retorno de foco, verificación de datos propios/ajenos y ausencia de mutaciones. Cuatro casos de consumidores comerciales de las cuatro dimensiones en Compras/Ventas: búsqueda remota real por Marca/Modelo/Color/Talla, SKU exacto, dos variantes persistidas con y sin existencias, disponibilidad diferenciada para compra/venta, contexto ajeno/anónimo, selección y consolidación del mismo SKU, retiro de fila, costo/precio y readback de stock sin crear documentos. Los fixtures y mutaciones preparatorias se limitan a MySQL/API descartables. Se añade inventario de referencias de consumidores en el árbol actual para reconciliar las dependencias; el inventario no constituye prueba funcional por sí solo. No cambiar runtime, DTO, API, permisos, dependencias, esquema ni infraestructura; sólo arnés/documentos. Nueva corrida selecciona exactamente 20 casos, gate final contra omisiones. Las pruebas aprobadas se preservan, no hay despliegue manual ni migración. Validación de la nueva tanda pendiente. Revisión de contratos reales, diff y controles de alcance; sin checkout ejecutable local completo.

Plan de cuentas mantiene su bloqueo de titularidad; no se reasignan cuentas ni se aplica una migración adicional. El recuento integral de rutas sigue 0/54 y 0/150 hasta reconciliar el inventario completo y las evidencias nuevas. Exclusivamente QA; no se inicia QA-UI-02.


## 2026-12-01 Honduras — Nueva tanda residual dirigida de catálogos y Plan de cuentas

Se preserva el cierre LIVE post-V10 de 46815114387 y su certificado en 50eb5335; no se repite DDL, respaldo, suites verdes ni barrido general. Se incorporan exclusivamente controles nuevos, en una ejecución QA con plan causal y gate final contra omisiones: 24 casos (320/412/768/1920) de teclado, foco, nombre accesible, contención y cancelación de edición/confirmaciones de cambio de estado/eliminación de Colores, Tallas, Marcas y Modelos; filtros dependientes de Productos con respuesta HTTP 503 y recuperación auténtica, combinación de cuatro selectores con registro persistido, cambio de marca sin modelo obsoleto, aislamiento y restablecimiento; formulario modal de Productos con marcas/modelos dependientes, propagación de predeterminados y exclusión de inactivos/ajenos. Los fixtures y mutaciones de prueba se limitan al runner local MySQL. La navegación transversal anterior de 16 resoluciones se conserva y no se atribuyen 16 anchos a los nuevos casos.

Plan de cuentas: CuentaContable, CuentaContableRepository y su índice de código son globales en el código actual; Finanzas.Ver/Crear/Editar no demuestra titularidad empresarial. AsientoDetalles, ConfiguracionesContables y jerarquía consumen estas cuentas; AsientoContableWriter consulta directamente el conjunto global. Se añade un preflight QA de sólo lectura (identidad exacta, historial V10 119, 142 tablas, transacciones READ ONLY, metadatos y agregados de relaciones, candidatos de membresía de creador y referencias). No se publican filas ni identificadores de negocio; una membresía actual no demuestra dueño histórico. No se reasignan cuentas, no se modifica DDL ni se acredita titularidad por esta consulta. Corrección de propiedad, migración compatible, asientos y consumidores requiere evidencia física y contrato explícito; se mantiene bloqueo de certificación de Plan de cuentas.

Alcance del changeset: arnés QA nuevo y documentos, sin cambios de runtime, contratos, permisos, datos fuente, dependencias ni infraestructura; sin despliegues manuales. Revisión estática de contratos y selectores; sin checkout ejecutable local de toda la aplicación, validación causal en GitHub Actions. Resultados nuevos pendientes: no marcar ruta integral CERTIFICADA antes de acreditar todas sus operaciones y dependencias. Recuento permanece 0/54 y 0/150. No iniciar otra cohorte ni QA-UI-02. DEV, MAIN y PROD intactos.


## 2026-12-01 Honduras — Cierre CERTIFICADO de recuperación LIVE post-V10

[Run 46815114387](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387), SHA causal `325578a194b966b8bd0b21ecdd52b03913190422`, intento 1 SUCCESS. Cinco trabajos obligatorios SUCCESS: plan 143234708158, identidad 143234816642, smoke-after 143235258689, live-auth 143235501804 y cierre obligatorio 143236516099. CI, sweep, priority, smoke previo y V10 omitidos intencionalmente por equivalencia causal acreditada (QA_POST_V10_CAUSAL_EQUIVALENCE=PASS); ninguna prueba seleccionada quedó omitida. QA_REQUIRED_CLOSURE=PASS. No repetir DDL ni gates ya acreditados.

Identidad HTTP y equivalencia: QA_DEPLOYED_BOTH_SHA=PASS (backend/frontend b5ec1209, HEAD 325578a1 equivalente); durante LIVE backend b5ec1209 y frontend 325578a1, ambos árboles funcionales equivalentes y proxy QA verificado. Readiness directo/proxy y binding MySQL PASS. Posteriormente Render dep-dc7qih9srm7s73ai4b80 LIVE y Vercel QA 2ijLS7i8tbwj9ccXMoibZLdHPEkr SUCCESS sobre 325578a1, confirmados por sus conectores personales. No es necesaria otra ejecución ni despliegue manual para publicar esta evidencia documental.

LIVE: 15 endpoints de consulta × 4 contextos (propio permitido, permiso insuficiente 403, empresa ajena 403, anónimo 401), 60 controles PASS; dos sesiones temporales A/B y contextos verificados; 6 recorridos Chromium en almacenes, ubicaciones y reservas (390 y 1280 px), login, vacío real, filtros, limpieza, geometría y restricciones de escritura ejercitados. Validación de rango invertido en reservas. Revocación y readback independiente PASS. V10 sigue CERTIFICADA, 142 tablas y 119 migraciones. La recuperación operativa pendiente tras V10 queda cerrada.

Alcance: sólo los escenarios efectivamente ejercitados y la equivalencia del despliegue causal. No se añaden certificaciones integrales de rutas: 0/54 prioritarias y 0/150 totales, según aceptación binaria. Las brechas restantes son operaciones/modales/estados y consumidores específicos de cada fila, parámetros de detalles, perfiles/acciones no cubiertos y clasificación de propiedad de CuentaContable. Los requisitos de escritura y dependencias no se sustituyen por lecturas LIVE. No abrir QA-UI-02 ni ampliar la cohorte. Este changeset es exclusivamente documental: sin modificación de aplicación, CI, pruebas, permisos, base de datos, infraestructura o gobierno. Equivalencia por diff restringido a documentación; revisión de contenido y readback de commit. No ejecutar nuevamente pruebas por este registro; rollback documental mediante revert. DEV, MAIN y PROD sin intervención operativa.

[Certificado de recuperación LIVE y cobertura exacta](./QA_UI_01_LIVE_POST_V10_CERTIFICACION_2026-12-01.md).


## 2026-12-01 Honduras — V10 física certificada; recuperación exclusiva de controles LIVE

V10 CERTIFICADA en alcance físico sobre `b5ec1209c823cf085bb68b4c3101a3a2c441476e`: [run 46812364050](https://github.com/solqaryn/Solqaryn/actions/runs/46812364050), [job 143225643490](https://github.com/solqaryn/Solqaryn/actions/runs/46812364050/job/143225643490), intento 1, SUCCESS. Respaldo cifrado, restauración exacta, ensayo EF, descarga verificada, pre/post huellas de fuente y grants: PASS. 142 tablas preservadas, historial 118 -> 119, propietarios derivados determinísticamente de relaciones existentes, otros datos/esquema e IAM preservados. DDL iniciado una sola vez; prohibido repetirlo. [Certificado físico y recuperación](QA_UI_01_V10_APLICACION_CERTIFICACION_2026-12-01.md). Render QA dep-dc7qd8s9v7es73f8er30 LIVE tras retirar mantenimiento, Vercel QA status SUCCESS sobre el mismo SHA. Disponibilidad, identidad HTTP y flujos autenticados posteriores aún requieren prueba.

El run quedó SUCCESS global con deploy-identity, smoke-after y live-auth SKIPPED por propagación de dependencias omitidas. Corrección: condiciones explícitas always() y !cancelled() con resultados directos obligatorios, gate final que falla si un control seleccionado no concluye SUCCESS. Recuperación post-V10 de un solo uso con padre y allowlist exactos, resultado causal V10 y artefacto vigente verificados por API; V10 y suites aprobadas no se repiten. Identidad HTTP admite sólo el HEAD y el padre causal exacto cuya equivalencia íntegra del árbol funcional acredita el diff de orquestación/documentación; proxy/backend deben coincidir y Vercel QA debe tener status SUCCESS para el SHA efectivamente servido. Se conserva la verificación de historial 119, aislamiento, permisos, navegador real y revocación de fixtures. Sin cambios de código funcional, esquema, contratos, permisos, dependencias ni otros entornos. No iniciar migración ni reactivar mantenimiento. Revisión estática y self-test de identidad en el nuevo plan; resultado LIVE pendiente. Se mantienen 0/54 y 0/150 rutas certificadas integralmente: restantes operaciones/dependencias, Plan de cuentas y demás brechas no se declaran cerradas.


## Reconciliación causal y recuperación coordinada — 2026-12-01

[Run 46755359497](https://github.com/solqaryn/Solqaryn/actions/runs/46755359497), SHA `2b1c88730ab1a0dceb1b7d04be0b3c1a7995b7f2`: Scope Lock y planificación SUCCESS; backend 2691/2691, 0 omitidas (143029460333), frontend y 105/105 regresiones visuales (143029460400), cuatro grupos de barrido 108/108, 432/432 (143029460510, 143029460524, 143029460574, 143029460665), cuatro grupos de la cohorte 54/54, 216/216 (143029460443, 143029460506, 143029460517, 143029460529). Persistencia de galerías 46755358864, historial comercial A/B 46755359100 y Oracle EF10 solo lectura 46755358649: SUCCESS sobre el mismo SHA. Vercel status SUCCESS no demuestra equivalencia desplegada. Render LIVE sigue en fbffcb0f al inspeccionar su servicio QA personal.

Único fallo: job 143041493700, paso «Verificar SHA y mantenimiento QA antes del respaldo»: QA_V10_BLOCKED, mantenimiento institucional no establecido. Respaldo, restore, ensayo y DDL quedaron SKIPPED; no hubo aplicación V10 en esa corrida. Reapertura, equivalencia y pruebas LIVE posteriores omitidas. No relanzar la corrida antigua: contiene protección de un solo uso.

Recuperación exclusiva QA: padre causal exacto, intento 1, diff limitado a los tres archivos de orquestación y los cuatro documentos de reconciliación, readback GitHub de todos los gates aprobados, identificación del fallo previo y de pasos de respaldo/DDL omitidos. Se preservan los gates ordinarios y no se repiten suites idénticas. Antes de solicitar mantenimiento se valida cliente local, preflight de historial y ausencia de V10; después se exige HTTP 503 institucional y SHA del backend del nuevo run. Se conservan respaldo fresco cifrado, restauración, ensayo EF exacto, artefacto recuperable y verificado, huellas, aislamiento, IAM, ausencia de sesiones, HEAD fijo y prohibición de reintentar DDL o ejecutar Down. Reapertura y despliegue de Render por conector autorizado tras evidencia de migración; equivalencia exacta de ambas capas, readiness, smoke y LIVE autenticado obligatorios. No se introducen credenciales ni se cambia el contrato de entornos.

Alcance: orquestación QA y documentación; ninguna modificación de frontend, backend, esquema, contratos, roles, fixtures o aserciones de pruebas aprobadas. Estado de la nueva corrida, V10 y despliegue: pendientes de resultados; ninguna ruta integral certificada por esta reconciliación. La cobertura residual por operación/dependencia, propiedad de Plan de cuentas y escenarios LIVE no acreditados se conserva en la matriz. 0/54 y 0/150 rutas certificadas integralmente. Sin ampliación de cohorte ni cambios en DEV, MAIN o PROD. Revisión estática del diff y de la lógica; sin checkout ejecutable local de la aplicación. Recuperación ante fallo: no repetir DDL; mantener respaldo y mantenimiento si el DDL comenzó, reconciliar estado físico antes de reabrir; si no comenzó, recuperar el runtime compatible anterior sólo tras acreditar ausencia de cambios físicos.


**Alcance fijo:** 54 rutas de la matriz oficial, no 4. Rama qa, QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. Ningún cierre anticipado.
 
## Evidencia causal reutilizable

- [CI 46724093407](https://github.com/solqaryn/Solqaryn/actions/runs/46724093407), [barrido 46724093621](https://github.com/solqaryn/Solqaryn/actions/runs/46724093621), [certificación viva 46724093405](https://github.com/solqaryn/Solqaryn/actions/runs/46724093405): SUCCESS en 052670c8, 408/408 recorridos, 2691/2691 backend, 105/105 regresiones visuales. Se conservan las evidencias de cierres 4+8+10, estados y uso poblado del historial de la matriz.
- [CI 46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627) y [barrido 46730660824](https://github.com/solqaryn/Solqaryn/actions/runs/46730660824), SHA 5dd621f2: en curso al preparar esta ampliación. [Certificación viva 46730660514](https://github.com/solqaryn/Solqaryn/actions/runs/46730660514): SUCCESS. Scope Lock propio aprobado en job 142940793415. No cancelar ni relanzar estos gates.
- El nuevo workflow ejecuta solamente la cobertura complementaria: 54 casos individuales por grupo de resolución, cuatro grupos en paralelo, 216 resultados previstos. Reutiliza bootstrap, API compilada, navegador y MySQL descartable ya definidos. El evento de disparo no modifica ni cancela los workflows anteriores. No se vuelve a ejecutar la suite de 150 rutas ni las 105 regresiones visuales por este cambio exclusivamente de pruebas y documentación.

## Matriz de aceptación complementaria

| Ruta | Prueba complementaria concreta | Evidencia previa conservada |
| --- | --- | --- |
| `/productos` | Productos: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/categorias` | Categorias: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/categorias/nueva` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/categorias/1/editar` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/sucursales` | Sucursales: lector real, consulta UI/API con codigo, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/sucursales/nueva` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/sucursales/1/editar` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/almacenes` | Almacenes: lector real, consulta UI/API con codigo, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/ubicaciones-almacen` | UbicacionesAlmacen: lector real, consulta UI/API con codigo, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/colores` | Colores: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, catálogo activo dependiente propio y exclusión B | CI 052670c8: lista, CRUD, vacío real, recuperación de mutaciones y uso poblado con variante real aprobados; evidencia histórica conservada |
| `/tallas` | Tallas: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, catálogo activo dependiente propio y exclusión B | CI 052670c8: lista, CRUD, vacío real, recuperación de mutaciones y uso poblado con variante real aprobados; evidencia histórica conservada |
| `/marcas` | Marcas: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, catálogo activo dependiente propio y exclusión B | CI 052670c8: lista, CRUD, vacío real, recuperación de mutaciones y uso poblado con variante real aprobados; evidencia histórica conservada |
| `/modelos` | Modelos: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, catálogo activo dependiente propio y exclusión B | CI 052670c8: lista, CRUD, vacío real, recuperación de mutaciones y uso poblado con variante real aprobados; evidencia histórica conservada |
| `/metodos-pago` | MetodosPago: lector real, consulta UI/API con nombre, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/proveedores` | Proveedores: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/proveedores/nuevo` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/proveedores/1/editar` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/clientes` | Clientes: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/clientes/nuevo` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/clientes/1/editar` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/tipo-clientes` | TiposClientes: lector real, consulta UI/API con nombre, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/tipo-clientes/nuevo` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/tipo-clientes/1/editar` | Guardado por perfil no administrador con permiso explícito, guard para lector, readback y acceso cruzado | Certificado en alcance probado de CI: dirigido 4/4 y alta/edición real por familia en 72bca517; ampliación aprobada en ae2437e5 |
| `/roles` | Roles: lector real, consulta UI/API con nombre, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/descuentos` | Descuentos: lector real, consulta UI/API con nombre, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/impuestos` | Impuestos: lector real, consulta UI/API con nombre, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/auditoria` | Auditoría: permiso Ver insuficiente sin condición administrativa, lectura real autorizada | Acreditada en alcance probado |
| `/periodos-contables` | Configuracion: lector real, consulta UI/API con id, guard sin permiso y sesión | Acreditada en alcance probado |
| `/solicitudes-compra` | Compras: lector real, consulta UI/API con numeroSolicitud, aislamiento por identidad persistida, denegación de POST /enviar, POST /aprobar, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/ordenes-compra` | Compras: lector real, consulta UI/API con numeroOrden, aislamiento por identidad persistida, denegación de POST /enviar-aprobacion, POST /aprobar, guard sin permiso y sesión | Acreditada en alcance probado |
| `/compras` | Compras: lector real, consulta UI/API con numeroCompra, aislamiento por identidad persistida, denegación de POST /confirmar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/facturas-proveedor` | Compras: lector real, consulta UI/API con numeroFactura, aislamiento por identidad persistida, denegación de POST /registrar, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/facturas-proveedor/1` | Acceso directo por ID persistido, lectura propia, denegación ajena, acción no autorizada y control UI | Acreditada en alcance probado de CI: detalle dirigido 4/4 en 34d7401 |
| `/devoluciones-proveedor` | Compras: lector real, consulta UI/API con numeroDevolucion, aislamiento por identidad persistida, denegación de POST /confirmar, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/devoluciones-proveedor/1` | Acceso directo por ID persistido, lectura propia, denegación ajena, acción no autorizada y control UI | Acreditada en alcance probado de CI: detalle dirigido 4/4 en 34d7401 |
| `/notas-credito-proveedor` | Compras: lector real, consulta UI/API con numeroNotaCredito, aislamiento por identidad persistida, denegación de POST /registrar, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/notas-credito-proveedor/1` | Acceso directo por ID persistido, lectura propia, denegación ajena, acción no autorizada y control UI | Acreditada en alcance probado de CI: detalle dirigido 4/4 en 34d7401 |
| `/evaluaciones-proveedor` | Compras: lector real, consulta UI/API con id, aislamiento por identidad persistida, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/recepciones-compra` | Compras: lector real, consulta UI/API con numeroRecepcion, aislamiento por identidad persistida, denegación de POST /confirmar, guard sin permiso y sesión | Acreditada en alcance probado |
| `/ventas` | Ventas: lector real, consulta UI/API con numeroVenta, aislamiento por identidad persistida, denegación de POST /confirmar, DELETE , guard sin permiso y sesión | Acreditada en alcance probado |
| `/cotizaciones` | Ventas: lector real, consulta UI/API con id, aislamiento por identidad persistida, denegación de POST /enviar, POST /aceptar, POST /convertir, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/pedidos-venta` | Ventas: lector real, consulta UI/API con id, aislamiento por identidad persistida, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/devoluciones-clientes` | Ventas: lector real, consulta UI/API con id, aislamiento por identidad persistida, denegación de POST /confirmar, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/cuentas-por-cobrar` | Facturacion: lector real, consulta UI/API con numeroFactura, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/cuentas-por-pagar` | Finanzas: lector real, consulta UI/API con id, aislamiento por identidad persistida, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/plan-cuentas` | Finanzas: lector real, consulta UI/API con nombre, guard sin permiso y sesión | Acreditada en alcance probado |
| `/asientos-contables` | Finanzas: lector real, consulta UI/API con numero, guard sin permiso y sesión | Acreditada en alcance probado |
| `/centros-costo` | Finanzas: lector real, consulta UI/API con codigo, aislamiento por identidad persistida, denegación de PATCH /desactivar, DELETE , guard sin permiso y sesión | Certificado en CI descartable: dirigido 4/4 y cierre real A/B de los cuatro tipos aprobado en 72bca517; regresión V8 cerrada en d7be96c4; ampliación aprobada en ae2437e5 |
| `/inventario/movimientos` | MovimientosInventario: lector real, consulta UI/API con id, guard sin permiso y sesión | Certificado en alcance probado de CI: dirigido 4/4 y cierre real por empresa en 72bca517; ampliación aprobada en ae2437e5 |
| `/inventario/transferencias` | MovimientosInventario: lector real, consulta UI/API con numero, aislamiento por identidad persistida, denegación de POST /solicitar, guard sin permiso y sesión | Acreditada en alcance probado |
| `/inventario/conteos` | MovimientosInventario: lector real, consulta UI/API con numero, aislamiento por identidad persistida, denegación de POST /iniciar, POST /cerrar, POST /aprobar, POST /generar-ajuste, guard sin permiso y sesión | Acreditada en alcance probado |
| `/inventario/reservas` | MovimientosInventario: lector real, consulta UI/API con numero, aislamiento por identidad persistida, denegación de POST /activar, POST /consumir, POST /expirar, guard sin permiso y sesión | Acreditada en alcance probado |
| `/inventario/ajustes` | Inventario: lector real, consulta UI/API con numeroAjuste, aislamiento por identidad persistida, denegación de POST /confirmar, guard sin permiso y sesión | Acreditada en alcance probado |
| `/inventario/existencias` | Inventario: lector real, consulta UI/API con varianteSku, aislamiento por identidad persistida, guard sin permiso y sesión | Acreditada en alcance probado |

## Límites del cierre

Los resultados nuevos deben estar en verde y reconciliarse con los escenarios de cada fila, sin convertir el número de casos aprobados en certificaciones. El ensayo V10 de Centros de costo no autoriza aplicación al servicio; permanece como bloqueo operativo independiente de esa ruta. No se modifica la aplicación, contratos API, permisos reales, configuración de servicios ni datos servidos. No se incorpora ninguna de las 96 rutas posteriores. La matriz conserva criterios binarios y evidencias históricas; no se declara certificada una fila por esta publicación.

## Reconciliación causal y reparación del runner

El SHA 5dd621f2b8cc5509dfb325124b36f21643eabfed quedó íntegramente en verde: CI 46730660627, certificación viva 46730660514 y barrido 46730660824. Los cuatro jobs 142940794297, 142940794813, 142940794964 y 142940795035 registran 108/108 cada uno (432/432). El diff hacia 818b758e sólo añade pruebas, workflow y documentación; la aplicación, el barrido anterior y sus fixtures originales son idénticos. Se conserva su evidencia sin relanzarlo.

La ejecución 46733330839 sobre 818b758efacd521fe2fdf759c21310e5abdec200 quedó cancelada. Jobs 142950367312 y 142950367654: 54 fallos cada uno (51 timeouts y 3 HTTP 404 por grupo). Scope Lock PASS. El Angular development usa http://localhost:5005 (frontend/src/environments/environment.ts), mientras la API de pruebas usa http://127.0.0.1:5005. El predicado exacto u.origin===apiOrigin descartaba todas las respuestas reales, incluso los monitores de acciones denegadas. Los repositorios CompraRepository y VentaRepository filtran CreadoPorUsuarioId de no administradores; DevolucionClienteRepository filtra por creador de la venta. Los fixtures comerciales eran de e2e_admin, no del lector, por lo que los 404 eran autorización correcta.

Corrección exclusiva de la suite complementaria: predicado compartido restringido a HTTP local, ambos hosts y puerto 5005; monitoriza lectura, escritura y acceso denegado; añade diagnóstico sanitizado y preflight de navegador real. En el MySQL descartable del workflow asigna al lector únicamente la titularidad de la compra y venta identificadas por el manifiesto, valida IDs, empresa, creador anterior y relación con devolución; prueba además que otro usuario con Ver de la misma empresa recibe 404. No se modifica el RBAC ni la aplicación. Se mantienen las 54 pruebas, sin skips, tolerancias nuevas ni cambios de timeout. La modificación de datos se restringe al bootstrap efímero. Revisión estática y contratos verificados; ejecución integral local no disponible. Nuevo resultado causal pendiente.

El resultado verde anterior no convierte automáticamente rutas en certificadas. Los estados integrales y las brechas documentales se conservan hasta que la evidencia de la nueva ejecución y las dependencias aplicables se reconcilien.

## Corrección del único fallo observado en la segunda ejecución

Ejecución [46738310462](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462), SHA b7dd75aeccf8862043f2d59008d16b29c012cf49, cancelada por el propietario. El job [142968183605](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462/job/142968183605) (768,1024,1280,1440) concluyó con 53/54 pruebas aprobadas y un fallo; el log del job [142968182653](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462/job/142968182653) (412,414,430,480), aunque su estado global es cancelado, también registra 53/54 y un fallo. Ambos muestran QA_PRIORITY54_OWNER_FIXTURES=PASS y QA_PRIORITY54_BROWSER_ORIGIN=PASS. Se acreditan 106 resultados individuales de prueba, no certificaciones. Los otros dos grupos quedaron cancelados sin resultado final acreditado. El único fallo observado en ambos grupos es /plan-cuentas, strict mode violation de locator('main'): el shell #main-content y el main interno con aria-labelledby=plan-cuentas-title coinciden. No hay evidencia de fallo HTTP ni de persistencia en esa prueba.

Revisión del template real frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts y del log causal: el componente declara main.plan-cuentas, con nombre accesible exacto Plan de cuentas. Se acota únicamente esa ruta al landmark identificado dentro de #main-content y se exige unicidad y visibilidad. Las aserciones de API, registros/estado vacío, permisos y ausencia de mutaciones se mantienen. Las otras 53 rutas, bootstrap, configuración, timeouts y workflow quedan byte a byte sin cambios salvo esta rama condicional. No se modifica la aplicación ni se oculta la observación de landmarks main anidados: la conformidad semántica de accesibilidad sigue su evaluación propia, no se certifica por este ajuste. Se relanza exclusivamente el workflow complementario de 54 rutas porque la matriz anterior quedó cancelada y no tiene cuatro conclusiones completas; no se relanzan las suites causales aprobadas de 5dd621f2. Revisión estática del selector contra plantilla/log y diff; ejecución integral local no disponible. Resultado causal pendiente.

## Resultado causal aprobado y controles restantes — 2026-12-01

Ejecución [46739630665](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665), SHA `bd41f1aa12dedaff0ae9cd24d303d081b8481ef8`, SUCCESS: cuatro grupos con 54/54 casos, 216/216, sin fallos ni omisiones; jobs [142972893272](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893272) (320–390), [142972892828](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972892828) (412–480), [142972893441](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893441) (768–1440), [142972893565](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893565) (1920–2560). Cada log contiene las 54 rutas únicas, Scope Lock PASS, preflight de origen HTTP y titularidad PASS. Los casos de interacción de esta suite se ejecutan en 320, 412, 768 y 1920 px; la navegación/tema de los 16 anchos procede del barrido anterior, no atribuir 16 anchos a cada interacción.

[Barrido 46730660824](https://github.com/solqaryn/Solqaryn/actions/runs/46730660824), [CI 46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627) y [certificación viva 46730660514](https://github.com/solqaryn/Solqaryn/actions/runs/46730660514) SUCCESS en `5dd621f2b8cc5509dfb325124b36f21643eabfed`; 432/432 recorridos, 24/24 nuevos RBAC de catálogos (seis por grupo), jobs 142940794297/142940794813/142940794964/142940795035. Diff hasta bd41f1aa restringido al arnés complementario y documentación, sin cambios en aplicación ni suite previa: conservar evidencia causal. La disponibilidad servida no demuestra identidad del SHA desplegado.

| Ruta | Resultado complementario causal |
| --- | --- |
| `/productos` | 4/4 (46739630665) |
| `/categorias` | 4/4 (46739630665) |
| `/categorias/nueva` | 4/4 (46739630665) |
| `/categorias/1/editar` | 4/4 (46739630665) |
| `/sucursales` | 4/4 (46739630665) |
| `/sucursales/nueva` | 4/4 (46739630665) |
| `/sucursales/1/editar` | 4/4 (46739630665) |
| `/almacenes` | 4/4 (46739630665) |
| `/ubicaciones-almacen` | 4/4 (46739630665) |
| `/colores` | 4/4 (46739630665) |
| `/tallas` | 4/4 (46739630665) |
| `/marcas` | 4/4 (46739630665) |
| `/modelos` | 4/4 (46739630665) |
| `/metodos-pago` | 4/4 (46739630665) |
| `/proveedores` | 4/4 (46739630665) |
| `/proveedores/nuevo` | 4/4 (46739630665) |
| `/proveedores/1/editar` | 4/4 (46739630665) |
| `/clientes` | 4/4 (46739630665) |
| `/clientes/nuevo` | 4/4 (46739630665) |
| `/clientes/1/editar` | 4/4 (46739630665) |
| `/tipo-clientes` | 4/4 (46739630665) |
| `/tipo-clientes/nuevo` | 4/4 (46739630665) |
| `/tipo-clientes/1/editar` | 4/4 (46739630665) |
| `/roles` | 4/4 (46739630665) |
| `/descuentos` | 4/4 (46739630665) |
| `/impuestos` | 4/4 (46739630665) |
| `/auditoria` | 4/4 (46739630665) |
| `/periodos-contables` | 4/4 (46739630665) |
| `/solicitudes-compra` | 4/4 (46739630665) |
| `/ordenes-compra` | 4/4 (46739630665) |
| `/compras` | 4/4 (46739630665) |
| `/facturas-proveedor` | 4/4 (46739630665) |
| `/facturas-proveedor/1` | 4/4 (46739630665) |
| `/devoluciones-proveedor` | 4/4 (46739630665) |
| `/devoluciones-proveedor/1` | 4/4 (46739630665) |
| `/notas-credito-proveedor` | 4/4 (46739630665) |
| `/notas-credito-proveedor/1` | 4/4 (46739630665) |
| `/evaluaciones-proveedor` | 4/4 (46739630665) |
| `/recepciones-compra` | 4/4 (46739630665) |
| `/ventas` | 4/4 (46739630665) |
| `/cotizaciones` | 4/4 (46739630665) |
| `/pedidos-venta` | 4/4 (46739630665) |
| `/devoluciones-clientes` | 4/4 (46739630665) |
| `/cuentas-por-cobrar` | 4/4 (46739630665) |
| `/cuentas-por-pagar` | 4/4 (46739630665) |
| `/plan-cuentas` | 4/4 (46739630665) |
| `/asientos-contables` | 4/4 (46739630665) |
| `/centros-costo` | 4/4 (46739630665) |
| `/inventario/movimientos` | 4/4 (46739630665) |
| `/inventario/transferencias` | 4/4 (46739630665) |
| `/inventario/conteos` | 4/4 (46739630665) |
| `/inventario/reservas` | 4/4 (46739630665) |
| `/inventario/ajustes` | 4/4 (46739630665) |
| `/inventario/existencias` | 4/4 (46739630665) |

Defectos de aplicación comprobados en Plan de cuentas: main anidado en el landmark de navegación y `guardar()` mostraba éxito/cerraba el formulario sin verificar el envelope de mutación. Se cambia el elemento interior a sección con nombre accesible, se valida success e identidad devuelta, se mantiene el formulario ante rechazo y se bloquean edición/cancelación/actualización e inputs durante escritura. Se conserva el guard de RBAC y la API existente; se cancela la suscripción al destruir el componente. Se amplía exclusivamente el caso de /plan-cuentas del arnés complementario con unicidad de main, ausencia de acciones para lector, rechazo 200 success=false, conservación de datos, guardado y edición reales, rechazo POST/PUT de lector y cancelación; el éxito se consulta en MySQL descartable. No se cambia el contrato contable, la propiedad de registros, esquema, ni datos servidos. El modelo CuentaContable no declara EmpresaId y el repositorio consultado no filtra por ella: la clasificación global/privada y sus operaciones autorizadas se deben reconciliar antes de certificar el aislamiento de esta ruta; no afirmar exclusión A/B sin contrato acreditado. Prueba causal del cambio pendiente.

La matriz de estados conserva las brechas concretas por ruta. No se sustituye el criterio de cierre integral ni se cuenta una certificación por el resultado de un único caso. Centros de costo conserva la dependencia operativa V10; las galerías reales y las transiciones de documentos sólo se consideran ejercitadas si existe evidencia propia.

## Reconciliación causal de3a67ca

SHA `de3a67ca8bebdc0f8c0ef6e1d294a3a2735988d3`: [CI 46745370207](https://github.com/solqaryn/Solqaryn/actions/runs/46745370207), [barrido 46745370217](https://github.com/solqaryn/Solqaryn/actions/runs/46745370217), [cierre 54 46745370221](https://github.com/solqaryn/Solqaryn/actions/runs/46745370221) y [certificación viva 46745370264](https://github.com/solqaryn/Solqaryn/actions/runs/46745370264) SUCCESS. Cierre 54: 216/216, jobs 142993492314, 142993492219, 142993491759, 142993492287, incluidos los cuatro casos de Plan de cuentas. Barrido 432/432, jobs 142993491874, 142993491722, 142993492201, 142993491256. Backend 2691/2691, 0 omitidas (142993491904), regresión visual 105/105 (142993492510), Scope Lock PASS (142993492623 y cuatro grupos del cierre). No inferir SHA servido del smoke.

CERTIFICADA la corrección funcional de Plan de cuentas sobre de3a67ca: landmark único, guardado rechazado sin falso éxito, controles durante procesamiento, alta/edición reales, persistencia, denegación POST/PUT al lector y cancelación. No equivale al cierre integral de la ruta: propiedad empresarial de CuentaContable y equivalencia servida siguen pendientes. El presente changeset no modifica ese componente ni sus aserciones.

Revisión conjunta de los diez formularios de las cinco familias: los callbacks de cliente, proveedor, sucursal y tipo de cliente cerraban el formulario en cualquier HTTP exitoso; categoría aceptaba `data.id` sin validar success ni el ID de edición, con riesgo adicional para la galería. Se corrigen los cinco componentes para exigir success true e identidad válida y conservar el borrador ante rechazo; categoría valida los datos confirmados y no continúa a galería ante un guardado sin acreditar. En cliente, se corrige lectura de crédito rechazada presentada como ausencia de política y respuestas rechazadas de sus seis mutaciones (crear, editar, bloquear, liberar, autorizar, revocar) que antes reemplazaban el estado. No se conceden permisos nuevos. Se amplían los diez casos existentes con dos envelopes negativos por ruta, conservación y recuperación con escritura real; el escenario de crédito existente incluye lectura rechazada y recuperación por Actualizar, más rechazo controlado previo a cada mutación real y verificación de persistencia. Los HTTP 200 negativos se interceptan antes de llegar al backend sólo en MySQL descartable. Sin cambios en contratos API/DTO, esquema, roles, datos servidos ni infraestructura. Resultado causal pendiente. No se declara certificada una ruta por el resultado del test ni se amplía la cohorte.
