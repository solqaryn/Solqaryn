# QA-UI-01 — Consolidación causal de evidencias funcionales

**Estado: consolidación parcial publicada. NO constituye certificado definitivo.** Fecha: 2026-11-30. Repositorio solqaryn/Solqaryn, rama qa, modo QA_MANUAL_OWNER, Scope Lock STRICT.

## 1. Evidencia causal vigente

SHA de referencia: `2237f6f355f94d99fc67547770aef22bbf8b42c3`.

| Control | Resultado | Evidencia |
|---|---|---|
| Compilación y pruebas, higiene y scope | SUCCESS | [46466216274](https://github.com/solqaryn/Solqaryn/actions/runs/46466216274) |
| Barrido integral y recorridos auténticos | SUCCESS | [46466216154](https://github.com/solqaryn/Solqaryn/actions/runs/46466216154) |
| Disponibilidad, aislamiento y smoke QA | SUCCESS | [46466216215](https://github.com/solqaryn/Solqaryn/actions/runs/46466216215) |
| Vercel personal QA | READY, rama y SHA exactos | [dpl_8kPj2aZua2kWGFYaxsnjob8JLShq](https://vercel.com/solqaryn-platform/solqaryn_qa/dpl_8kPj2aZua2kWGFYaxsnjob8JLShq) |

## 2. Matriz funcional

| Grupo de anchos (px) | Job | Pruebas | Interacciones auténticas |
|---|---|---:|---:|
| 320,360,375,390 | [142015491895](https://github.com/solqaryn/Solqaryn/actions/runs/46466216154/job/142015491895) | 9/9 | 3/3 |
| 412,414,430,480 | [142015491593](https://github.com/solqaryn/Solqaryn/actions/runs/46466216154/job/142015491593) | 9/9 | 3/3 |
| 768,1024,1280,1440 | [142015491248](https://github.com/solqaryn/Solqaryn/actions/runs/46466216154/job/142015491248) | 9/9 | 3/3 |
| 1920,2048,2400,2560 | [142015491724](https://github.com/solqaryn/Solqaryn/actions/runs/46466216154/job/142015491724) | 9/9 | 3/3 |
| Total | 16 anchos de navegación | 36/36 | 12/12 |

Los 12 recorridos corresponden a tres casos ejecutados a 320, 412, 768 y 1920 px: almacenes (alta, confirmación y cancelación, lectura persistida, edición cancelada, foco, búsqueda, vacío, recuperación, paginación y limpieza), ubicaciones (filtro de almacén y padres) y reservas (búsqueda, rechazo de fechas invertidas, limpieza). Cada grupo registra 49/49 fixtures verificados y 416 fuentes con cero hallazgos de redacción interna. Se usa API y MySQL desechable del runner, no mocks ni datos empresariales desplegados.

## 3. Dictamen por subpunto

1. Navegación, carga estable y geometría: certificado en alcance del barrido; antecedentes en el registro activo.
2. Textos genéricos: certificado para fuentes, plantillas y estados renderizados ejercitados.
3. Modales, filtros y acciones: certificado para correcciones y regresiones ejercitadas.
4. Validación funcional integral: CI aprobado; pendiente evidencia autenticada sobre QA desplegado y delimitación de interacciones/estados no ejercitados.
5. Certificación documental definitiva: consolidación presente, cierre pendiente. No se retira QA-UI-01 del registro activo ni se extiende el dictamen a otros módulos.

## 4. Bloqueo operativo y aceptación pendiente

La consulta de Render del servicio QA `srv-dc3390c0916s73fi7q30` en workspace personal My Workspace fue rechazada por discrepancia de workspace. El conector identifica SOLQARYN (`tea-dc32ubgm7kps73cvkoi0`) como el espacio al que pertenece dicho servicio. **Acción humana requerida:** confirmar explícitamente que ese workspace de la cuenta personal es el autorizado para el servicio QA indicado. No se reintentará contra otro workspace sin confirmación. Fingerprint: QA-UI-01/RENDER_WORKSPACE_CONFIRMATION/srv-dc3390c0916s73fi7q30/tea-dc32ubgm7kps73cvkoi0.

Tras autorización, verificar identidad, rama qa y versión LIVE del servicio Render; comprobar equivalencia del código backend respecto al SHA causal cuando corresponda. Verificar Vercel y proxy QA con identidad de empresa y permisos reales. Para la prueba autenticada desplegada, utilizar mecanismos QA autorizados de identidades aisladas, con permisos mínimos y revocación comprobada; no reutilizar credenciales de usuarios empresariales, no modificar registros preexistentes, no suprimir auditoría. Comprobar los recorridos y controles de acceso pertinentes a la corrección, sin extrapolar a estados no ejecutados. El smoke de disponibilidad no es evidencia de esas interacciones. Registrar resultados y límites antes de dictamen definitivo.

## 5. Alcance del changeset

Sólo documentación. No se cambia aplicación, arquitectura, contratos, migraciones, RBAC, secretos, infraestructura, workflows, skills ni automatizaciones. No se han realizado mutaciones en Render, Vercel o base de datos. Mantener DEV y MAIN fuera del alcance. La equivalencia de código con el SHA causal se acredita por el diff del commit documental. Rollback mediante revert en qa.

## 6. Identidad Render resuelta y prueba desplegada preparada

El propietario confirmó workspace SOLQARYN de su cuenta personal. Servicio `srv-dc3390c0916s73fi7q30`, rama qa, [deploy LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc6g4a4ipgvc73crr1u0) en `a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e`. Comparación con `81f06102`: 37 archivos, ninguno de backend, render.yaml ni gobierno. Vercel personal QA [READY](https://vercel.com/solqaryn-platform/solqaryn_qa/dpl_FWdnUUyTwRVxLJMzMhCq6CVWYqhU) en `81f06102eb28755ccbcee3524c24cc259ab9e6fe`, equivalente a `2237f6f3` (3 archivos documentales). No requiere redesplegar backend.

Prueba única QA no programada: navegador auténtico 390/1280, listados vacíos, filtros de almacenes/ubicaciones/reservas, dependencia de padre, rechazo de rango invertido, limpieza, RBAC y rechazo cruzado/anónimo. Dos empresas/roles/usuarios temporales, grants existentes de lectura, revocación y readback independientes; se conservan identidades inactivas para auditoría. No se modifican registros empresariales preexistentes. Pendiente resultado y delimitación de estados restantes.

## 7. Incidente de aislamiento físico y corrección causal

Run [46473268670](https://github.com/solqaryn/Solqaryn/actions/runs/46473268670), job 142040530253: Scope Lock, readiness Render/proxy, login y contexto A/B aprobados. El GET de almacenes devolvió HTTP 200 pero no cumplió el contrato de página vacía de la empresa sintética; se abortó antes del navegador. El log no contiene filas ni permite reconstruir qué datos devolvió la API. Revocación de identidades aprobada dos veces, incluida verificación independiente. Inspección confirmó que Almacen y UbicacionAlmacen tenían sólo soft-delete sin ownership tenant en sus filtros. Se añade alcance por Sucursal.EmpresaId y protección de writes basada en autoridad privada y parentesco persistido/actual; no se agrega columna ni migración. Se conserva la unicidad global de códigos de almacén por contrato físico, con comprobación booleana sin exponer filas. Pruebas de regresión A/B, tenant sin autorización, legacy, soft-delete, escritura ajena y marcador de lectura sin autorización de escritura. La prueba desplegada mantiene la condición estricta e incorpora diagnóstico estructural sin datos de filas. No certificar ni redesplegar hasta verificar gates del nuevo SHA; no repetir el run viejo contra versión anterior.

## 8. Revisión causal de los tres Quality Gates fallidos (961909e6)

- Run 46474429214, job 142044634570: `Snapshot table count mismatch`; Scope Lock, conexión Aiven 8.4.11, fixture mysqldump y restauración de fixture aprobados. V9 aplicado certificado (46342084051) 142 tablas/118 migraciones, frente a 138 del workflow V4. Seleccionar únicamente tuplas de historial/marcadores aprobadas, validar topología antes/después del dump y restauración, conteos por tabla exactos, cifrado y hashes; generar referencia CHECK V8 en MySQL local 8.4.11. V9 conserva definer fuente verificado por huella SHA-256 en copia local; live sigue exigiendo CURRENT_USER(). Tests del parser y tuplas inválidas, sin repetir DDL aplicada.
- Run 46474428905, job 142044634531: 2679/2683 pruebas no Integration, cuatro fallos (tres de TransferenciaInventarioRepository y uno físico). Los fixtures N16 no tenían sucursal principal; se completa relación requerida, se mantiene filtro tenant/soft-delete y se hace coherente CountAsync con materialización cuando un almacén no es visible. Regresión nueva de total, listado y detalle.
- Run 46474429157, job 142044636224: 6/7 pruebas MySQL aprobadas. Fallo compartido con CI unitario: mutar UbicacionAlmacen.AlmacenId viola clave alterna; EF rechaza antes de la validación de propiedad. Acreditar excepción exacta de clave inmutable y persistencia de ambas ubicaciones; mantener pruebas ForbiddenAccessException para inserciones/escrituras detached ajenas y autoridad de lectura. Evitar error 500 real: servicio rechaza cambio de almacén incluso sin hijas, formulario bloquea selector en edición con orientación funcional, conserva getRawValue y campos editables. Prueba de navegador real en recorrido de ubicaciones y test servicio sin escrituras.
- Cinco gates restantes SUCCESS sobre 961909e6: Oracle EF10, barrido, disponibilidad, checkout MySQL y sucursales V8. No extrapolar al nuevo SHA; conservar controles y esperar nueva evidencia. No se aplican migraciones ni se modifican recursos QA desplegados, datos, IAM, dependencias, skills ni ramas DEV/MAIN. Rollback por revert QA.

## 9. Corrección de barrido y ensayos históricos V6/V9

Evidencia del SHA `70c7fa17b38883e4a6ec388d535a2099bd7140b4`: [compilación](https://github.com/solqaryn/Solqaryn/actions/runs/46478117836) 2685/2685 pruebas; [MySQL A/B](https://github.com/solqaryn/Solqaryn/actions/runs/46478117968) 7/7; [V4](https://github.com/solqaryn/Solqaryn/actions/runs/46478117895) restore exacto 142/118, QA_CHECKOUT_SCHEMA=PASS, QA_V4_APPLIED_REGRESSION=PASS migration_reapplied=NO y QA_ORIGINAL_DB_WRITES=0; Oracle EF10 y disponibilidad SUCCESS. No se infiere certificado LIVE de estos resultados.

- [46478118080](https://github.com/solqaryn/Solqaryn/actions/runs/46478118080): los cuatro jobs tienen 5/9 pruebas aprobadas; las tres pruebas de interacción por grupo y los controles de catálogo/copy pasaron. Las 16 pruebas de barrido fallaron por una única causa reproducida en /ubicaciones-almacen/1/editar: el selector de almacén bloqueado intencionalmente intercepta el clic. Exigir su valor y estado inmutable, abrir el selector de padre por foco/Enter, verificar asociación aria-controls, opción raíz, copy, geometría, cierre y bloqueo conservado. No force, esperas artificiales ni omisión de ruta.
- [46478117871](https://github.com/solqaryn/Solqaryn/actions/runs/46478117871): scope y fixture mysqldump/restauración aprobados; el backup abortó por exigir precondición de V8 (117 entradas, V9 ausente) a QA con V9 vigente (142/118). [46478117958](https://github.com/solqaryn/Solqaryn/actions/runs/46478117958) CANCELLED sin jobs; su baseline fijo de V6 también estaba desfasado. Los dos workflows conservan la exclusión mutua QA live-admin, replican el procedimiento de respaldo/restauración V4 ya aprobado (identidad de origen, topología antes/después, conteos por tabla, cifrado y hashes, referencia V8 8.4.11 y huella autenticada del definer V9, grants sin cambios). V6 admite exactamente baseline 138/114 sin V6 o sucesores certificados con V6 presente; V9 admite baseline 139/117 sin V9 o 142/118 con V9 aplicado. Se mantienen captura, SQL exacto, update sólo en loopback desechable y verificador histórico para baseline exacto. Para esquema ya aplicado se genera SQL exacto sin ejecutarlo, se comprueba modelo EF y contrato completo read-only restaurado (columnas, constraints, marcadores, triggers y owner), sin downgrade ni reaplicación. Artefacto preaplicación V9 se conserva sólo cuando se ejecutó el ensayo histórico; no presentar copia actual como respaldo anterior a V9. Limpiar temporales siempre.

Cambios exclusivamente de CI/e2e y documentación; no se cambia código de aplicación, dependencias, IAM/RBAC, migraciones ni arquitectura; no tocar DEV/MAIN, skills, automatizaciones o infraestructura. Pendiente nuevo resultado. Rollback por revert QA.

## 10. Gates correctivos aprobados y sincronización LIVE

SHA `f224e7ccab6fd342f9ed8efa6bf09c93ca759f39`: [CI 46495321990](https://github.com/solqaryn/Solqaryn/actions/runs/46495321990) 2685/2685, scope aprobado; [barrido 46495321991](https://github.com/solqaryn/Solqaryn/actions/runs/46495321991) 36/36 y 16 anchos, 416 fuentes sin hallazgos en cada grupo; [V6 46495321960](https://github.com/solqaryn/Solqaryn/actions/runs/46495321960) y [V9 46495322126](https://github.com/solqaryn/Solqaryn/actions/runs/46495322126) restauración 142/118, filas exactas, IAM preservado y cero escrituras originales, migración no reaplicada; [disponibilidad 46495322031](https://github.com/solqaryn/Solqaryn/actions/runs/46495322031) SUCCESS. Equivalencia backend/runtime con `70c7fa17b38883e4a6ec388d535a2099bd7140b4` acreditada por diff; pruebas de propiedad A/B 46478117968, V4 46478117895 y Oracle EF10 46478117957 SUCCESS en SHA anterior equivalente.

[Render personal QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc6t4mm7bikc739c8f00) LIVE y [Vercel personal QA](https://vercel.com/solqaryn-platform/solqaryn_qa/dpl_F7HcFMwuJiKgrMSPiWJCyncnzXnj) READY comprobados en sus conectores autorizados: repo correcto, rama qa, SHA exacto f224e7cc, alias QA, workspace SOLQARYN autorizado. Sin cambios de esquema ni nuevo despliegue requerido.

## 11. Reejecución causal de QA-UI-01 desplegado

Una única ejecución por push manual del propietario, limitada a padre f224e7cc, attempt=1, Scope Lock, equivalencia de código desplegado, gates causales y estado Vercel. Se reutiliza el probe autenticado ya existente y su revocación verificada. Se añaden catálogos de sucursales, almacenes y ubicaciones: listas vacías para tenant sintético, rechazo por permiso, cruzado y anónimo. No se crean registros de negocio. Se exige evidencia explícita del login y los seis casos de navegador (tres rutas a 390 y 1280 px), con diagnósticos por etapa sin secretos ni contenido de filas. Las identidades temporales se desactivan y pierden grants, con verificación independiente. No se cambia aplicación, configuración de recursos, esquema, dependencias, IAM canónico, skills ni automatizaciones DEV. Pendiente resultado; el certificado final debe delimitar cobertura y estados no acreditados. Rollback por revert QA.

## 12. Resultado LIVE y dictamen del ciclo

Run [46499888573](https://github.com/solqaryn/Solqaryn/actions/runs/46499888573), job 142134692687, SHA `0edc8d59a2409ac33f8916329af62382e0a6b440`: SUCCESS, scope y equivalencia, readiness, login/tenant A/B, 24/24 comprobaciones de acceso de seis recursos, 6/6 recorridos autenticados 390/1280, QA_UI01_LIVE_AUTH=PASS y QA_UI01_REVOKE=PASS en finally y paso independiente. Render LIVE f224e7cc y Vercel READY 0edc8d59, equivalente para runtime. Se certifican los cinco subpuntos en el alcance ejercitado mediante [certificación del ciclo](./QA_UI_01_CERTIFICACION_2026-11-30.md); conservar explícitamente remanente de cobertura no ejercitada en el registro activo. No atribuir certificación universal ni modificar datos comerciales. Continuar QA-UI-02.
