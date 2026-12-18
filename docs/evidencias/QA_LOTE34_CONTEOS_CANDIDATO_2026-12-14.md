# Lote 34 — Ejecuciones previas de conteos (histórico)

**Lectura vigente para QA-FN-03 (17 de diciembre de 2026, Honduras).** Conteo cerrado en el alcance del lote 34: conteo ciego hasta aprobación y ajuste borrador idempotente; 12/12 conciliaciones. No se confirmó ese ajuste del conteo: ese encadenamiento permanece en P2. Ver [acta de cierre](./QA_LOTE34_CONTEOS_2026-12-14.md).

Ver la [conciliación documental de QA-FN-03](./QA_FN_03_CONCILIACION_DOCUMENTAL_2026-12-17.md) para distinguir cierres, límites y pendientes. Este archivo conserva evidencia de preparación o recuperación, no reemplaza el cierre posterior. Los estados y conteos de la cronología corresponden a la fecha de cada ejecución.

## 2026-12-14 Honduras — Lote 34: sincronización real de catálogos en navegador

- Run [49306740194](https://github.com/solqaryn/Solqaryn/actions/runs/49306740194), SHA `f4c775f33c773ef79c769ddc442d27a1152b5ff6`: causal SUCCESS; residual FAILURE en `count create UI warehouse open`. Scope Lock, diez pruebas del verificador, EXPLAIN 12/12 en MySQL QA, identidad y huella pública, RBAC de fixtures, catálogos API y doble revocación PASS. No se acreditaron alta ni conciliaciones finales.
- La lectura directa de catálogos no acreditaba que el navegador hubiese terminado sus propias peticiones y actualizado las opciones Angular. El selector de almacén estaba presente y habilitado, pero no abrió. Se elimina esa carrera potencial mediante espera y validación de respuestas reales QA del navegador, selección por puntero con espera acotada sólo para apertura no mutante, overlay cerrado, opción exacta y comprobación de ubicación del almacén. Se comprueba también el checkbox de conteo ciego. La causa exacta del fallo de apertura requiere confirmación LIVE. No se modifican aplicación, RBAC, datos, reglas de mutación ni criterios de aprobación.
- Se conserva el CI causal 49294476687 aprobado y el Scope Lock del SHA anterior; nueva ejecución residual necesaria. Matriz 89/150 sin alteraciones; rollback por revert, MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-14 Honduras — Lote 34: recuperación del recorrido de alta LIVE

- Run [49305121774](https://github.com/solqaryn/Solqaryn/actions/runs/49305121774), SHA `b095b1245ad516d2f5ca84391d2a901a1aef6792`: causal SUCCESS, residual FAILURE en `count create UI`, motivo expectation. Scope Lock, referencias semánticas, diez pruebas del verificador, EXPLAIN 12/12, identidad QA, huella pública, tres sondas RBAC de fixture y revocación doble PASS. No se acredita alta ni conciliación del conteo: las doce conciliaciones finales no se ejecutaron porque faltó la prueba de IDs completa; su resultado se conserva como FAIL, no como un fallo demostrado de SQL o de inventario.
- Causa del diagnóstico incompleto: el arnés agrupaba varias aserciones de navegación, opciones y disponibilidad del formulario bajo una sola etapa. Se alinea la interacción con la prueba E2E de conteos: combobox por nombre accesible, foco/Enter, opción exacta y cierre de overlay; diálogo institucional por rol y nombre exacto. Se añaden verificaciones independientes de catálogos por API y subetapas de navegación, control, selección, alerta, disponibilidad y confirmación. No se relaja ninguna condición de autorización, escritura, persistencia, responsive o conciliación; no se presume que el error de aplicación esté resuelto sin evidencia LIVE.
- El nuevo workflow conserva el CI causal 49294476687, la cadena exacta de ascendencia y la revocación independiente. Sin cambios aplicativo/backend, esquema, permisos, otras ramas ni matriz de certificación; 89/150 certificadas, 61 pendientes. MAPA_ARQUITECTURA: SIN_CAMBIO. Reversión mediante revert del changeset.

## 2026-12-14 Honduras — Lote 34: recuperación del filtro de activación LIVE

- El candidato `1be1c8b462a1d8eeb9db5b9b4b354cae0400b5af` no registró ejecuciones porque el filtro push conservaba la ruta del workflow anterior. Se sustituye exclusivamente el filtro por la ruta real del lote 34 y se fija la ascendencia exacta de ambos commits. No se elimina ninguna condición de seguridad ni se reejecuta el CI causal 49294476687.
- El verificador de doce consultas, diez pruebas, el recorrido de navegador y la revocación permanecen intactos. 89/150 certificadas; cierre LIVE pendiente de resultados reales.

## 2026-12-14 Honduras — Lote 34: CI causal aprobado y candidato LIVE consolidado

- Run [49294476687](https://github.com/solqaryn/Solqaryn/actions/runs/49294476687), intento 1, SHA `c7bccbda0e1221236060384dc50ca1bf40d6a9aa`, SUCCESS. Plan, higiene/Scope Lock, backend (2836/2836), frontend (45/45 inventario, 138/138 suite agrupada, 105/105 regresion visual), smoke y cuatro grupos responsive de 16 anchos aprobados. Se reutiliza este resultado exacto sin repetir la regresion.
- Se integra la reconciliacion de solo lectura preparada para el lote 34: doce consultas, diez pruebas con datos sinteticos y EXPLAIN de todas las consultas contra MySQL QA antes de cualquier provision. Se acredita estado aprobado, snapshot, captura, diferencia, vinculo a ajuste borrador, unicidad, ausencia de efecto fisico y Kardex de ajuste, e independencia de empresa B. El arnes conserva guards de identidad QA, huella publica, dos identidades sinteticas de privilegio minimo, revocacion independiente, filtrado de logs y bloqueo de operaciones no autorizadas/proveedores.
- Recorrido autenticado de alta/edicion/detalle, modo ciego, inicio, captura por lote, cierre, aprobacion y generacion/repeticion idempotente de ajuste borrador; controles de acceso anonimo y lectura cruzada, estados y persistencia, 16 anchos por ruta y captura adicional en proceso. No confirma el ajuste ni modifica empresas preexistentes. CI causal y codigo aplicativo intactos. Sin migraciones ni otras ramas; rollback por revert. MAPA_ARQUITECTURA: SIN_CAMBIO.
- 89/150 rutas certificadas, 61 pendientes; lotes 01–33 preservados. Lote 34 pendiente de evidencia LIVE real, no se acredita por publicar el arnes.

## 2026-12-14 Honduras — Lote 34 CANDIDATO: conteos físicos, reconciliación de guardado y respuesta

- Alcance QA-UI-01: alta, edición y detalle de conteo de inventario. El lote 33 permanece certificado con 89/150 rutas globales y 54/54 prioritarias; no se incrementa el contador por este candidato.
- Causa: una finalización sin emisión podía dejar habilitada una operación de escritura o una lectura vacía sin diagnóstico. Se trata como respuesta no verificable; se bloquea el reenvío hasta consulta explícita. Alta/edición verifica tipo, almacén, ubicación, categoría, modo ciego, observaciones normalizadas y variantes solicitadas contra el resultado persistido. La captura de cantidades y la transición requieren relectura coherente; no se permiten cantidades fuera del entero de API ni cierre sin líneas.
- Responsive: tamaño dinámico de ayudas, grids con mínimo cero, acciones adaptables, captura sin margen negativo. Once casos unitarios adicionales cubren finalizaciones vacías, reenvío, alcance alterado, relectura, captura, límite entero y ajuste; fixture E2E de alta por ubicación alineado con el contrato Borrador y alcance físico real. Se mantienen las pruebas existentes. No se modifican backend, permisos, tenancy, esquema, migraciones ni integraciones.
- Validación pendiente: CI causal del candidato, barrido responsive, verificador SQL LIVE y ciclo autenticado integral. No se atribuye PASS local ni LIVE. Reversión mediante revert del changeset.


## Criterio de cierre pendiente

CI del SHA exacto, alta/edición/detalle LIVE, captura por lotes, modo ciego, cierre/aprobación, generación idempotente de ajuste, RBAC/aislamiento, conciliación independiente de MySQL, responsive, revocación y verificación de despliegue. Matriz vigente sin incremento hasta evidencia completa.
