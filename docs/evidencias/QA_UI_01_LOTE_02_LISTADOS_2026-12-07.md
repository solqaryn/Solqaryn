# QA-UI-01 — Lote 02: cinco listados prioritarios

## 2026-12-07 Honduras — Recuperación limitada de los dos perfiles de estado y del cliente MySQL

[Run 47883060669](https://github.com/solqaryn/Solqaryn/actions/runs/47883060669), SHA `219e31b98f31d000548bafa1fd9b5d5ba057844f`: plan, CI frontend/backend/higiene, smoke y tres grupos de resoluciones SUCCESS; grupo 768/1024/1280/1440 con 12 aprobados y dos fallos (ACTIVAR y DESACTIVAR), cierre bloqueado. Los otros tres grupos aportan 18 aprobados. Ambos perfiles fallaron en la comprobación visual de Sucursales después de acreditar PATCH y GET del detalle persistido. La plantilla de Sucursales difiere por los espacios/saltos en el badge, incompatibles con una comparación regex de texto bruto anclada; el snapshot de error no se publicó, por lo que no se atribuye una causa de runtime no demostrada. Se sincronizan las lecturas paginadas, se valida identidad/estado del GET real de recarga y se exige badge visible en celda de estado con texto exacto normalizado y clase correcta, ausencia del interruptor no autorizado y una sola escritura. Los 30 JUnit aprobados se preservan con inventario, digest y causalidad; recuperación exclusiva de los dos casos RBAC.

[Run 47883060332](https://github.com/solqaryn/Solqaryn/actions/runs/47883060332): fallo antes de la auditoría SQL, porque apt intentó actualizar mysql-server del runner y dpkg falló al configurarlo. Se elimina la instalación y se usa el cliente del contenedor MySQL 8.4.11 de referencia ya existente, con identidad comprobada, wrapper compatible con scripts Python de entorno mínimo, stdin y argumentos intactos, verificación local de versión y consulta. No se cambia ninguna consulta, fingerprint, conexión, TLS, condición de sólo lectura ni control de esquema QA. Sin modificaciones de aplicación, esquema, IAM, servicios externos o datos de negocio. El contador integral permanece 5/150; el lote 02 sigue NO CERTIFICADO hasta acreditar ambos controles y equivalencia autenticada LIVE. Rollback mediante revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-07 Honduras — Cierre causal de recuperación y corrección de autorización del lote 02

[Run 47879030808](https://github.com/solqaryn/Solqaryn/actions/runs/47879030808), SHA `0a1852c8d90c44d845d3c526285019570be32c46`, intento 1 SUCCESS. Plan y Scope Lock 146838432087; grupos 146838673989, 146838674065, 146838674123, 146838674032; cierre 146844429795: todos SUCCESS. Logs: QA_LOTE02_CAUSAL=PASS preserved=467 pending=9; QA_LOTE02_RETRY=PASS en 2+2+2+3 casos; QA_REQUIRED_CLOSURE=PASS. Se resuelve la recuperación de 476/476 casos acumulados de las dos ejecuciones. Cuatro JUnit publicados: 16085069991, 16086119078, 16086407938, 16084759738. Sin transferencia de certificación entre rutas.

Continuidad del mismo lote: se detecta que PUT de TiposClientes podía cambiar Activo bajo permiso Editar, eludiendo permisos Activar y Desactivar. Se rechaza el cambio de estado en el servicio antes de modificar la entidad, se restringe persistencia de edición a cambios rastreados sin reescribir estado ni eliminación, y el formulario conserva el valor original deshabilitando el control. Se mantiene la edición de datos y predeterminados y las reglas de sistema/asignación. Clientes y Proveedores informan inactivación, no desaparición del registro. Se agregan cuatro pruebas unitarias de edición y una matriz de siete perfiles reales de lectura/acción/denegación para las cinco rutas, con operaciones reales por modal, denegaciones de las demás escrituras y lectura persistida; prueba de dependencia de tipo-cliente asignado y clasificación protegida. Las seis regresiones afectadas se ejecutan en los cuatro grupos, más ocho casos dirigidos de RBAC/dependencia en 768-1440. CI y smoke normales obligatorios por cambios aplicativos. Resto de suites previas conservadas según alcance y causalidad, sin nuevo barrido de rutas ajenas. Sin migraciones, cambios de estructura de datos, IAM LIVE ni servicios externos. El lote 02 queda **NO CERTIFICADO** hasta cerrar regresión y equivalencia autenticada LIVE; contador integral 5/150. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback mediante revert.

## 2026-12-07 Honduras — Reparación causal de lectura de logs del lote 02

[Run 47877547427](https://github.com/solqaryn/Solqaryn/actions/runs/47877547427), SHA `e56a39dfea1fd32207c5e5e84443a2d8082c6ed0`, intento 1: FAILURE antes de las pruebas de navegador. Scope Lock y self-tests aprobados; falló exclusivamente el proceso `gh api` al rechazar secuencias ANSI en el log del job 146811156486. El cierre obligatorio bloqueó correctamente la ejecución incompleta; no hubo pruebas nuevas. Se corrige la lectura en el verificador mediante `--allow-escape-sequences` con captura privada UTF-8, normalización y sin imprimir los logs. Se conserva íntegra la validación causal original de los 467 casos aprobados y nueve fallidos; se añade comprobación de la cadena de commits y del fallo del plan anterior, así como equivalencia exacta del árbol aplicativo, arnés E2E y workflows. Se mantiene una única ejecución coordinada y únicamente los nueve casos pendientes. No se certifica ninguna ruta nueva hasta evidencia causal e integral. Sin cambios aplicativos, datos, IAM, migraciones, LIVE o automatizaciones.

## 2026-12-07 Honduras — Recuperación de los nueve fallos del lote 02

[Run 47871205057](https://github.com/solqaryn/Solqaryn/actions/runs/47871205057), SHA `3d45f7262dbc232843d082f737e5b7bf847a82f7`, intento 1 FAILURE. Scope Lock/plan, higiene, backend, frontend de producción (incluidas 10 pruebas del nuevo auxiliar) y smoke SUCCESS. Barrido: 117/119, 117/119, 117/119 y 116/119: **467 casos aprobados, nueve fallos**. Clientes y Proveedores fallaron al exigir desaparición del detalle/filas tras DELETE (o 404); los servicios existentes aplican desactivación auditada, preservan el registro para historia y excluyen de catálogos activos. Se corrige la comprobación según ese contrato real: identidad y estado inactivo persistidos, listado administrativo y filtros coherentes, ausencia en activos y autocompletado, respuesta DELETE explícita y número de escrituras exacto. Se conserva 404 para las otras tres familias. El acceso denegado a catálogos falló sólo en el grupo 1920 por navegación a /perfil en vez de /dashboard; se fija solicitud de empresa en contexto nuevo, se exige membresía y permisos reales e identidad de los grants UI/API antes de comprobar el mismo rechazo 403 y guard de ruta. No se atribuye causa de redirección no demostrada. Sin cambios aplicativos, IAM, schema o datos LIVE. La recuperación coordinada verifica SHA/diff, jobs y logs previos, y limita JUnit a 2+2+2+3 casos (sin repetir los 467). El lote 02 sigue NO CERTIFICADO; las cinco certificaciones integrales anteriores permanecen.

Fecha: 2026-12-07, Honduras.
Base QA: `f2e8b6725f78f21324063cb6ba8e29d186fa931c`.

## Alcance y motivo

Se seleccionan cinco listados de las 54 rutas prioritarias por el patrón común de CRUD administrativo, dependencias y permisos de mutación. Se preserva el lote 01 certificado. No se transfieren evidencias ni certificaciones de una ruta a otra.

## Implementación

- Listados de categorías, sucursales, proveedores, clientes y tipos de cliente: respuesta de activación/desactivación validada por éxito explícito, identificador y estado solicitado; DELETE validado por éxito explícito y contrato de objeto vacío.
- Una operación a la vez por listado, incluyendo la espera de la confirmación; revalidación de contexto y permiso efectivo, y descarte de respuestas obsoletas.
- Recarga del listado desde el servidor; mensajes de error cuando el resultado no puede acreditarse. Se mantienen las restricciones de registros de sistema, predeterminados y asignados en tipos de cliente, y la recuperación de página en sucursales.
- Backend y esquema sin modificación. No se realizan escrituras sobre datos QA LIVE. Las regresiones E2E usan el entorno desechable del flujo coordinado existente.

## Evidencia pendiente

La prueba unitaria dirigida valida el contrato de mutación, cancelación, exclusión de concurrencia, revocación y contexto. Los cinco recorridos E2E incorporan confirmación/cancelación, rechazo de respuesta incoherente, activación/desactivación reales y eliminación lógica con verificación del servidor. No se presume éxito de CI antes de su conclusión. Para cada ruta resta reconciliar el resultado causal con los permisos granulares, estados/dependencias aplicables y la equivalencia LIVE. Ninguna ruta de este lote se declara certificada por el changeset.

| Ruta | Estado integral |
|---|---|
| /categorias | NO CERTIFICADA |
| /sucursales | NO CERTIFICADA |
| /proveedores | NO CERTIFICADA |
| /clientes | NO CERTIFICADA |
| /tipo-clientes | NO CERTIFICADA |

Conteo integral previo conservado: 5/150. No se toca DEV, MAIN, PROD, R1 ni las automatizaciones.
