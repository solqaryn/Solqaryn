# QA — Punto 14: historial comercial integral por registro

**Estado vigente: CERTIFICADO Y CERRADO en QA, dentro del alcance ensayado.** Cierre: 29 de noviembre de 2026 (Honduras; ejecuciones UTC del 30 de noviembre). Las etapas siguientes conservan la trazabilidad histórica; sus pendientes quedan resueltos por la sección de certificación final.

## Alcance
- Sucursales, almacenes y ubicaciones: existencias actuales, movimientos, transferencias, reservas, conteos, ajustes, consumos, compras, recepciones, devoluciones a proveedor, preparaciones, ventas, facturas y devoluciones de clientes. Sucursal por almacenes propios; ubicación exacta, sin expansión implícita a descendientes.
- Proveedores: compras, solicitudes, órdenes, recepciones, facturas de proveedor, devoluciones, notas de crédito, cuentas por pagar, aplicaciones y evaluaciones.
- Clientes: reservas, cotizaciones, pedidos, preparaciones, ventas, facturas, pagos, devoluciones, notas de crédito y política de crédito vigente.
- Productos, variantes y categorías: inventario y documentos de compra/venta vinculados por líneas y claves persistidas, sin sumar el total del documento a cada producto. Categoría significa asociación actual, no reconstrucción de clasificaciones históricas. No se atribuyen operaciones por coincidencias de nombres. Los registros sin vínculo acreditado quedan fuera.

## Contrato
GET historial-comercial/{tipo}/{registroId}/empresas/{empresaId} devuelve catálogo autorizado; GET de la misma ruta/{fuente} devuelve página. Desde/hasta inclusivos por fecha de origen, orden descendente fecha/ID, página de 1–100 elementos, indicador hayMas. Proyecciones de solo lectura, sin datos personales adicionales. No se infieren relaciones legacy por coincidencias ni se deshabilitan filtros de propietario; documentos sin EmpresaId se verifican mediante la cadena de claves autorizadas. Permiso Ver del maestro más Ver de la fuente, tenant verificado en servidor y empresa de ruta, respuesta privada no-store. Cabeceras documentales únicas mediante EXISTS. No se calcula un saldo histórico a partir del stock actual ni un saldo global sumando documentos de etapas distintas.

Frontend: acceso desde detalles de los ocho tipos, modal institucional adaptativo, selector de fuentes, fechas, resultados y paginación, navegación al origen sólo para rutas acreditadas; cancela consultas al cerrar/cambiar contexto. Las fuentes sin ruta de detalle estable muestran referencia/ID.

## Cambios y validación
Sin tablas, DDL, migraciones, nuevas credenciales, almacenamiento Cloudinary ni mutaciones de negocio. Conserva puntos 9–13. QA exclusiva. Pruebas de servicio y contrato HTTP, escenarios visuales simulados y suite MySQL descartable dedicada a traducción SQL de las 26 fuentes, aislamiento A/B, relaciones inconsistentes, fechas y duplicados. Quality gates y resultado vivo pendientes de evidencia exacta. Render sólo tras gates y verificación de paridad del SHA; comprobar Vercel personal QA y pruebas autenticadas antes de certificar. Rollback mediante revert del changeset QA y restauración de versión QA aprobada; no requiere rollback de esquema. No acceder ni modificar MAIN/DEV.

## Corrección de compilación

SHA inicial 0c491c20: Scope Lock PASS; jobs 141633299660 y 141633299884 detectaron CS1061 por referencia sombreada de ProductoVarianteId en devolución de cliente. Corrección de la variable interna, sin cambiar el vínculo ni permisos. Validación causal del SHA corregido pendiente.

## Corrección del fixture MySQL

Run 46354067247: 11/12 pruebas aprobadas; la prueba relacional falló durante creación de la segunda empresa por UX_Almacenes_Codigo_Activo (HC duplicado). Se asigna código HC-{owner} al almacén de cada fixture, preservando el índice y todas las verificaciones de aislamiento. Pendiente resultado causal de la nueva ejecución.

## CI causal y despliegue acreditados; validación viva preparada

SHA `a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e`: runs 46354725484 (12/12), 46354725468, 46354725566 y 46354725477 SUCCESS; barrido 46354067260 SUCCESS, mismo árbol runtime salvo fixture de test/documentos. Render personal QA dep-dc6g4a4ipgvc73crr1u0 LIVE y Vercel personal QA dpl_ZuF7bmVQKY3fm26LNdv9DicMDNFC READY con el SHA exacto, verificados por conector. La prueba viva dedicada crea dos empresas sintéticas, tres identidades no administradoras, 8 maestros por empresa, stock y borradores de compra/venta con relaciones conocidas; nunca confirma documentos ni toca registros ajenos. Consulta todas las fuentes por ambos tenants, RBAC negativo, filtros, paginación, equivalencia Render/proxy, 16 interfaces reales, y verifica que las operaciones de historial no cambian los datos sintéticos. Revocación y cierre exactos, preservando filas históricas sintéticas inactivas; no borrar auditoría. Comprobación independiente de limpieza. Certificación integral pendiente de resultado vivo y nueva atestación de despliegues. Sin DDL ni cambios de runtime/skills/otros entornos. Rollback de prueba por revert QA; no repetir fixtures inciertos.

## Validación autenticada parcial y corrección visual dirigida

Run [46357282025](https://github.com/solqaryn/Solqaryn/actions/runs/46357282025), job 141644212672, SHA 5de0f4c4e4b68f46912b58dae040b7138c4d6db5: 238 consultas de fuente PASS (26 fuentes, ocho tipos en A/B), 16 catálogos y aislamiento PASS, paginación/fechas/paridad Render-proxy A/B PASS, RBAC PASS. Navegador 13/16 PASS; fallaron únicamente A sucursales, A almacenes y B almacenes, antes de abrir el historial (FAIL_RECORD). Revocación y cierre de fixtures PASS tanto en finally como en paso independiente. El readback de invariancia final no se alcanzó por el fallo visual y se exige en el correctivo. Se verificó que ambos listados son paginados, con búsqueda real `buscar` y debounce; la prueba anterior buscaba un botón directamente sin sincronizar la respuesta ni usar búsqueda, con timeout por defecto de las aserciones. Se corrige el procedimiento con búsqueda exacta, espera explícita, validación de HTTP/tenant/ID, fila y apertura, conservando todas las aserciones del historial. Se vuelven a ejecutar sólo los tres escenarios pendientes, con seed atómico ya probado, dos identidades sintéticas de permisos mínimos, y cierre independiente. No se repiten las 238 consultas aprobadas ni se modifica el runtime. Render dep-dc6g4a4ipgvc73crr1u0 LIVE en a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e; Vercel dpl_AL4qwKu7567KqBokFjJKoSKPGAcV READY en 5de0f4c4e4b68f46912b58dae040b7138c4d6db5, con árbol frontend equivalente. Certificación integral aún pendiente de prueba correctiva causal y readback final.

## Certificación integral definitiva del punto 14

Repositorio `solqaryn/Solqaryn`, rama `qa`, modo `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`. Skill instalada y canónica QA coincidentes. Stack verificado en los manifiestos vigentes. SHA de cierre técnico `e98c444c9e84f8a0524b05602f1004284fdcc4a8`.

### Evidencia causal y despliegue

| Control | Ejecución / versión | Resultado |
|---|---|---|
| Compilación, pruebas y regresión visual | [46354725468](https://github.com/solqaryn/Solqaryn/actions/runs/46354725468) | SUCCESS |
| Historial comercial y MySQL descartable | [46354725484](https://github.com/solqaryn/Solqaryn/actions/runs/46354725484) | SUCCESS, 12/12 |
| Auditoría Oracle EF10 | [46354725566](https://github.com/solqaryn/Solqaryn/actions/runs/46354725566) | SUCCESS |
| Certificación viva preexistente | [46354725477](https://github.com/solqaryn/Solqaryn/actions/runs/46354725477) | SUCCESS |
| Barrido integral de rutas | [46354067260](https://github.com/solqaryn/Solqaryn/actions/runs/46354067260) | SUCCESS |
| Render personal QA | [dep-dc6g4a4ipgvc73crr1u0](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc6g4a4ipgvc73crr1u0) | LIVE |
| Vercel personal QA | dpl_8A7kjJYDNBrLSZQdUKF9NpaMFd5i | READY |

Los cuatro gates del primer SHA corresponden a `a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e`, que es el backend LIVE. El barrido corresponde a `0002e3b8c3d2513e63c22a0cf5609a86c1ddf94f`; la comparación demuestra que los tres cambios posteriores fueron un fixture de prueba y dos documentos. Vercel está READY en `e98c444c9e84f8a0524b05602f1004284fdcc4a8`, rama qa. La comparación con el SHA del backend muestra únicamente tres archivos de prueba/workflow y dos documentos. No hay diferencias en el código de aplicación, migraciones ni contratos de ejecución; el Scope Lock y la equivalencia se aprobaron en el gate correctivo. Render y Vercel se revalidaron directamente al cierre.

### Validación real autenticada acumulada

Run [46357282025](https://github.com/solqaryn/Solqaryn/actions/runs/46357282025), job 141644212672: conclusión global FAILURE por tres escenarios de localización de filas. Sus marcadores acreditan 238 consultas de fuentes (26 fuentes distintas, combinaciones válidas de ocho registros en A/B), 16 catálogos y controles de aislamiento, paginación, fechas, paridad Render/proxy y RBAC. El navegador aprobó 13 de 16 escenarios. Ambas comprobaciones de revocación y cierre aprobaron. No se alcanzó el readback de invariancia final ni se publicó el artefacto visual en esa ejecución. Se conservan únicamente los resultados parciales acreditados, no se presenta el run como SUCCESS.

Run [46358509130](https://github.com/solqaryn/Solqaryn/actions/runs/46358509130), job 141648098038, SHA `e98c444c9e84f8a0524b05602f1004284fdcc4a8`: SUCCESS, 12/12 pasos aprobados, ninguno fallido u omitido. La búsqueda real por nombre, respuesta autenticada con ID exacto y apertura de fila aprobaron los tres escenarios pendientes, sin repetir los 13 escenarios ni las 238 consultas aprobadas.

| Registro | Escritorio A | Móvil B |
|---|---|---|
| Sucursales | PASS, correctivo | PASS, inicial |
| Almacenes | PASS, correctivo | PASS, correctivo |
| Ubicaciones de almacén | PASS, inicial | PASS, inicial |
| Proveedores | PASS, inicial | PASS, inicial |
| Clientes | PASS, inicial | PASS, inicial |
| Productos | PASS, inicial | PASS, inicial |
| Variantes | PASS, inicial | PASS, inicial |
| Categorías | PASS, inicial | PASS, inicial |

El resultado acumulado es 16/16. Las pruebas verifican acceso al historial desde la interfaz, fuente, documento relacionado, filtro de fechas, respuestas GET autorizadas con tenant y no-store, dimensiones y cierre del modal. Los fixtures prueban registros vinculados de compra, venta y existencias; otras fuentes se consultan también con resultados vacíos esperados. La cobertura no implica que cada estado y cada tipo documental se haya poblado y ensayado de extremo a extremo. Se mantiene la distinción de asociación actual de categorías, ubicación exacta, existencias vigentes y documentos sin ruta de detalle. No se certifican flujos ajenos a este punto.

### Integridad y limpieza final

En el correctivo constan `QA_H14_READONLY_READBACK=PASS`, `QA_H14_AUTHORITIES_REVOKED=PASS`, `QA_H14_FIXTURES_CLOSED=PASS` y `QA_H14_TARGETED_VISUAL_CERTIFICATE=PASS`. La verificación antes/después compara cantidades de documentos y líneas, stock físico y totales de compras/ventas de las dos empresas sintéticas del correctivo. No es una huella de todas las filas de la base ni una prueba retrospectiva de invariancia del primer intento. La revocación comprueba cero usuarios, roles, empresas y asociaciones temporales activas, y cero permisos temporales remanentes en el alcance consultado. El cierre comprueba cero borradores activos, existencias sintéticas y maestros activos en ese mismo alcance. Revocación y cierre se ejecutaron en finally y nuevamente en el paso independiente del workflow; los dos intentos acreditan ambos marcadores. Se conservan filas históricas sintéticas inactivas, no se declara eliminación física total.

Evidencia visual correctiva [15349416616](https://github.com/solqaryn/Solqaryn/actions/runs/46358509130/artifacts/15349416616), `qa-historial-comercial-14-visual-correctivo`, 129426 bytes, SHA-256 `ff2a9b15160a68d946372acb5bc9fd38928b80e0060ff8b3ccc1acfd6777ff14`, vigente al cierre, expira 2026-12-14T05:18:36Z. Se verificaron metadatos y publicación de las tres capturas correctivas; no se afirma inspección manual de imágenes ni disponibilidad de las 13 capturas del intento inicial.

### Cierre

Punto 14 CERTIFICADO Y CERRADO en QA, incluida la verificación final de integridad y limpieza dentro del alcance ensayado. No queda un control adicional pendiente de este bloque 9–14. Se conservan los puntos 9–12 certificados y 13 evaluación cerrada. Sólo documentación en el changeset de cierre; sin nuevos gates dirigidos, DDL, mutaciones de negocio, código, cambios de permisos, configuración de infraestructura, skills, automatizaciones, MAIN o DEV. Una compilación automática de Vercel QA puede acompañar el commit documental sin alterar el árbol de aplicación. Rollback documental mediante revert ordinario en qa. SKREF-06 consultada en su origen y pin autorizado para redacción técnica.
