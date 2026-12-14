# Lote 34 — Conteos físicos de inventario (CANDIDATO)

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
