# Lote 34 — Conteos físicos de inventario (CANDIDATO)

## 2026-12-14 Honduras — Lote 34 CANDIDATO: conteos físicos, reconciliación de guardado y respuesta

- Alcance QA-UI-01: alta, edición y detalle de conteo de inventario. El lote 33 permanece certificado con 89/150 rutas globales y 54/54 prioritarias; no se incrementa el contador por este candidato.
- Causa: una finalización sin emisión podía dejar habilitada una operación de escritura o una lectura vacía sin diagnóstico. Se trata como respuesta no verificable; se bloquea el reenvío hasta consulta explícita. Alta/edición verifica tipo, almacén, ubicación, categoría, modo ciego, observaciones normalizadas y variantes solicitadas contra el resultado persistido. La captura de cantidades y la transición requieren relectura coherente; no se permiten cantidades fuera del entero de API ni cierre sin líneas.
- Responsive: tamaño dinámico de ayudas, grids con mínimo cero, acciones adaptables, captura sin margen negativo. Once casos unitarios adicionales cubren finalizaciones vacías, reenvío, alcance alterado, relectura, captura, límite entero y ajuste; fixture E2E de alta por ubicación alineado con el contrato Borrador y alcance físico real. Se mantienen las pruebas existentes. No se modifican backend, permisos, tenancy, esquema, migraciones ni integraciones.
- Validación pendiente: CI causal del candidato, barrido responsive, verificador SQL LIVE y ciclo autenticado integral. No se atribuye PASS local ni LIVE. Reversión mediante revert del changeset.


## Criterio de cierre pendiente

CI del SHA exacto, alta/edición/detalle LIVE, captura por lotes, modo ciego, cierre/aprobación, generación idempotente de ajuste, RBAC/aislamiento, conciliación independiente de MySQL, responsive, revocación y verificación de despliegue. Matriz vigente sin incremento hasta evidencia completa.
