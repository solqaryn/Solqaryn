# QA — Lote 29, preaplicación V12 y ventana de cambio

Alcance exclusivo: solqaryn/Solqaryn, rama qa, base solqaryn_qa; PROJECT_SCOPE_LOCK=STRICT. Candidato d1fdf048703a16cb4687cbf01c3c810f07665340.

## Evidencia acreditada

- Candidato: run [49112019419](https://github.com/solqaryn/Solqaryn/actions/runs/49112019419), job 151073757364: 11/11 pruebas, A/B MySQL, confirmación y snapshot EF sin cambios pendientes.
- Ensayo exacto: run [49113177674](https://github.com/solqaryn/Solqaryn/actions/runs/49113177674), job 151077409142, SHA 0a9cdeaf1b3c7501496cf6461fa630616cd3ddc3: SUCCESS. Coincidencia del SQL aprobado, respaldo cifrado, restauración de 142 tablas con conteos exactos, aplicación de V12 sólo en MySQL local, historia 120→121, conservación de datos y estructura no afectada, FK e índices verificados, cero propietarios históricos sin resolver (CargasMasivas tenía cero filas). IAM origen sin cambios; QA_ORIGINAL_DB_WRITES=0 y QA_V12_SOURCE_DDL=NOT_RUN.
- Respaldo cifrado [16675877811](https://github.com/solqaryn/Solqaryn/actions/runs/49113177674/artifacts/16675877811), 1430180 bytes, digest registrado sha256:01650a84c038e56b76454a8aed7e7b6d1bae98dcbbbd14b6960e5e8487a531d6. Metadatos verificados; no se afirma descarga independiente del ZIP en esta intervención.

## Transición real (todavía no activada)

1. El propietario autoriza explícitamente la aplicación de **20261213140000_QaCargaMasivaOwnershipV12** en solqaryn_qa y confirma exclusión de escritores directos (DBeaver, procesos y demás conexiones externas). Verificar entorno QA y HEAD vigente. Mantener la aplicación servida en V11 hasta que se acredite la compatibilidad.
2. Completar LIVE del lote 30 antes de cerrar la disponibilidad de la API. Habilitar mantenimiento QA con el mecanismo canónico existente, comprobar 503 de mantenimiento, health e identidad del código, comprobar ausencia de otras sesiones y mantener la exclusión de escritores durante toda la ventana. No cambiar otras ramas ni servicios.
3. Generar una nueva copia consistente cifrada durante la ventana, verificar digest, descargar y cotejar el artefacto cifrado, restaurarla en loopback y volver a ensayar el SQL exacto aprobado. Comparar las huellas de datos y esquema de origen con la copia restaurada; exigir historia 120 y ausencia de V12 y de nuevas cargas históricas sin titularidad. Verificar grants y definer antes de cualquier DDL.
4. Aplicar exactamente V12 una vez, con TLS y la identidad del entorno QA ya autorizada. Acreditar historia 121 y marcador único, FK/índices, datos previos y grants intactos. Si falla un paso, detener sin reintentar DDL, preservar respaldo y ventana. No ejecutar Down destructivo ni reasignar propietarios por inferencia.
5. Integrar sólo el delta causal aprobado de diez archivos backend sobre el HEAD actual, actualizando arquitectura/contrato físico y changelog. Validar CI y equivalencia de SHA desplegado. Reabrir disponibilidad cuando corresponda según el gate; ejecutar pruebas autenticadas de cargas masivas y verificar A/B y confirmación funcional con fixture autorizada. No certificar por el ensayo local únicamente.

Estado: ensayo restaurado aprobado; autorización específica de V12 y exclusión de escritores pendientes de confirmación. No hay DDL real ni publicación de código V12 aplicativo. Rollback: respaldo de ventana verificado y recuperación autorizada por el propietario; revert del código sin reescritura de historia.

## Actualización de la preparación

Propietario autoriza ejecutar V12; el arnés de aplicación única se publica con preflight de solo lectura y activación separada. Se conserva el requisito de confirmación de exclusión sostenida de escritores directos y mantenimiento QA verificado. No se crea el archivo de activación. El LIVE dirigido del lote 30 ya aprobó identidad estable y superficies ejercitadas en 49128562757; no se atribuye cierre de operaciones pendientes. El candidato sigue fuera del runtime y no hay DDL de origen.

Preflight [49129059988](https://github.com/solqaryn/Solqaryn/actions/runs/49129059988) SUCCESS: esquema actual 142:120:1:0, cero cargas históricas, una sesión adicional visible, cero escrituras. Aplicación SKIPPED. La ventana todavía no está acreditada; no se crea activación ni se aplica V12.

## Drenaje autorizado por el propietario

Autorización expresa para detener conexiones que impidan la gestión QA. Drenaje limitado a `solqaryn_qa_user` y `solqaryn_qa`, con HTTP 503 institucional, identidad y lectura de sesiones; sólo conexiones ociosas sin transacción acreditada. No se modifican grants, servidor compartido, otras cuentas, datos ni esquema. Sin DDL ni archivo de activación. Se mantiene la condición de exclusión sostenida antes de V12. El lote 30 ha acreditado las operaciones positivas de configuración empresarial/plantillas en 49129286232.

## 2026-12-13 Honduras — V12: recuperación del drenaje tras confirmación del propietario

Run [49130129448](https://github.com/solqaryn/Solqaryn/actions/runs/49130129448) FAILURE, job 151131037700: mantenimiento e identidad aprobados, una sesión visible persistente, cero terminaciones, cero DDL, metadata de transacción no acreditada. El propietario había autorizado detener conexiones que impiden QA y confirma ahora que la única sesión está inactiva, sin procesos en ejecución, y autoriza proceder con la migración. Se autoriza desconectar únicamente la conexión original del usuario/base QA, comprobando estado Sleep y antigüedad en muestras sucesivas, revalidación inmediata, sin afirmar inexistencia de transacción cuando INNODB_TRX es inaccesible; MySQL puede revertir trabajo no confirmado al cerrar. Una transacción conocida abierta, una consulta activa, otra cuenta o cualquier reconexión impiden continuar. Se exige quietud visible en cuatro muestras y se conservan todos los gates V12 de respaldo fresco, ensayo exacto, IAM, huellas, cero sesiones antes/después y verificación física. No se modifica IAM ni se declara exclusión sostenida por mera observación. Sin DDL en este changeset. Lote 30 conserva certificación de configuración empresarial/plantillas; 79/150 rutas integrales certificadas. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert del arnés.

## 2026-12-13 Honduras — V12: corregir espacio final del registro

Run [49131349238](https://github.com/solqaryn/Solqaryn/actions/runs/49131349238) FAILURE antes de acceder a QA: Scope Lock PASS y git diff --check rechazó una línea vacía nueva al final de QA_LOTE29_V12_PREAPLICACION_2026-12-13.md. Corrección exclusiva de formato, padre causal y lista exacta del delta; script de drenaje y controles sin modificaciones. No hubo terminación ni DDL en ese intento. Se mantiene la autorización de desconectar la única sesión inactiva y la ventana de mantenimiento.
