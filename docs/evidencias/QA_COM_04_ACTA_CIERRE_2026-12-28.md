# Acta de cierre QA COM-04 — Temporada y liquidación

**Fecha:** 28 de diciembre de 2026 (Honduras). **Ámbito:** SOLQARYN, rama `qa`, Render y los dos proyectos QA de Vercel. **Predecesor:** COM-03 certificado. **Estado:** alcance funcional, técnico y limpieza aprobados; formalización mediante control documental exacto.

## Contrato y alcance

- Colecciones Temporada (tipo 4) y Liquidación (tipo 5), manuales y automáticas, por empresa, con calendario UTC y estados, prioridad y límite. La selección de categorías y productos manuales es unión sin duplicación dentro de una sección; una categoría configurada pero inválida no amplía el alcance automáticamente. Un producto puede participar en secciones comerciales distintas.
- Disponible se calcula con inventario ERP de la variante operable, no con cantidades históricas de catálogo. Productos agotados, inactivos, archivados o sin fuente autoritativa quedan excluidos. Existencia y precio normal no se modifican por pertenecer a una colección. Sólo el descuento real autorizado por el motor ERP permite precio promocional; no se fabrican liquidaciones ni precios tachados.
- Interfaz administrativa empresarial con permisos jurídicamente separados de plataforma, editor E2E reutilizado, cambios de estado y versión confirmados. Portal público con título táctil, foco y navegación; sin exposición de datos privados. No se cambió esquema, arquitectura, datos comerciales reales, DNS ni producción. [Contrato](../adr/QA_COM04_TEMPORADA_LIQUIDACION.md).

## Evidencias reproducibles

| Control | Resultado | GitHub |
|---|---|---|
| MySQL aislado A/B y pruebas dirigidas, activación/vigencia, reserva/restauración, selección, borrado lógico, precios | 5/5, cero omitidos; lint, frontend administrativo 649.99/650 kB y público compilado | [52343226944](https://github.com/solqaryn/Solqaryn/actions/runs/52343226944) job 161891659665 |
| Publicación exacta 17/17 fuentes | Verde | [52344170397](https://github.com/solqaryn/Solqaryn/actions/runs/52344170397) job 161894874151 |
| CI causal producto: scope, aislamiento MySQL, backend, frontend | 3369/3369 backend, cero omitidos; 176 Chromium (73+99+4), lint, dependencias, routing y presupuesto aprobados | [52344170730](https://github.com/solqaryn/Solqaryn/actions/runs/52344170730) jobs 161895174188, 161895174106, 161895174584, 161895174587 |
| Chromium real plataforma, A/B, permisos, precios, stock, 16 tamaños por portal y navegación | Evidencia parcial aprobada en artefacto; corrida roja por timeout antes de pausa, **no** se declara verde | [52348217796](https://github.com/solqaryn/Solqaryn/actions/runs/52348217796) job 161908762927 |
| Recuperación exclusiva editor A, pausa y reactivación, A/B público, denegación privada y revisión final | Verde; sin repetir pruebas aprobadas | [52350072108](https://github.com/solqaryn/Solqaryn/actions/runs/52350072108) job 161915158070 |

Revisión desplegada backend y ambos frontends `63d26dca25cbca91200037db8c29ccae3120e3e9`, Render `dep-dcp9ldbrjlhs738avnk0`, Vercel administrativo `dpl_7LkXMAV1wL5ezMNKTesugovFR3Wn`, Vercel público `dpl_7THJpdyS5R9LpEw5KqXPkQxtdKS5`. Readiness Render 200 y base conectada; administrativo 200 con ambas revisiones exactas, público 200/noindex y ruta privada pública 404. Verificación directa de operador: `QA_COM04_EXACT_POSTDEPLOY_SMOKE=PASS`. Hostinger runtime por separado permanece en revisiones anteriores; no se desplegó sobre VPS. MySQL único QA: 196 tablas, 151 migraciones, 111 triggers.

## Navegador real y seguridad

Plataforma autenticada con permiso mínimo; A vio cuatro campañas y B una propia, lector B sin edición, rechazos de acceso cruzado. A publicó sólo liquidación prioritaria y temporada, un producto por sección, 100 HNL, ocho unidades, sin descuento; B sólo temporada y 120 HNL, ocho unidades. Excluidos productos sin inventario autoritativo o agotados, campañas pausadas y vencidas. 16 dimensiones por portal, foco, navegación al detalle (32 observaciones). Ventana compartida inspeccionada personalmente en A/B y detalle A; se confirmó stock 8, precio normal y orden de secciones. El acceso administrativo manual no se simuló: las tres identidades se autenticaron por Chromium real bajo el mecanismo autorizado de credenciales sintéticas.

Artefacto parcial 18072327215 SHA256 `91759d89f2f2674718966a33fe1d9e949ca0e1164c16026736dd41cf4d7e1033`; ambos portales y permisos verdaderos, sólo pausa/restauración y controles finales faltaban. Timeout antes de pausa. Se recuperó con rol/combobox del selector ya aprobado en COM-02 y marcadores específicos. Artefacto recuperación 18073800574 SHA256 `63a990053dcd151b75a04e5faca0814a1b72ee85bbbb7dfe900c0aee559047fd`, todos sus controles verdaderos: `QA_COM04_RECOVERY=PASS EDITOR=PASS PAUSED_RESTORED=PASS AB_PUBLIC=PASS PRIVATE_ISOLATION=PASS EXACT_POSTFLIGHT=PASS`. Pausa v2 retira temporada A de inmediato; B no cambia; reactivación v3 restaura A. Prueba de API privada denegada desde público/anónimo. Misma revisión exacta antes y después.

## Auditoría y cierre operativo

Auditoría de operador posterior a ambos intentos: `QA_COM04_LIVE_DB_AUDIT_PASS ERP_prices_stock_unchanged=PASS NO_ORDERS_NO_INVOICE_NO_PAYMENTS`. Para la recuperación se verificó además Estado:Version persistido 2:3. Primer intento: `QA_COM04_CLEANUP_PASS actors=3 synthetic_tenants=2 plan=1 campaigns_removed audit_preserved` y `QA_COM04_LEASE_CLOSED`. Recuperación: `QA_COM04_CLEANUP_PASS actors=1 synthetic_tenants=2 plan=1 campaigns_removed audit_preserved` y `QA_COM04_RECOVERY_LEASE_CLOSED`. Identidades, planes y publicaciones aislados retirados, sesiones revocadas, temporizadores detenidos; ambos secretos efímeros QA eliminados y **ausentes tras recarga**. Auditoría conservada; ningún usuario real, pedido, factura, pago ni stock ERP real alterado.

Los controles históricos de auditoría VPS [52344170196](https://github.com/solqaryn/Solqaryn/actions/runs/52344170196) (secreto revocado y esquema anterior) y smoke del coordinador [job 161895175132](https://github.com/solqaryn/Solqaryn/actions/runs/52344170730/job/161895175132) (comparación de runtime Hostinger anterior con HEAD actual) **no están verdes**. No se reactivan credenciales ni se falsea su estado. Verificación VPS independiente: readiness 200/MySQL conectado, no-store/noindex; revisiones previamente desplegadas sin cambios, portal 200 noindex, robots Disallow:/, API pública y dirección inexistente 404. Render/Vercel de esta certificación comprobados exactos; rediseño de controles históricos pendiente fuera de COM-04.

**Conclusión:** COM-04 cumple el contrato funcional y técnico en el QA actualmente autorizado, con evidencias complementarias verificadas y limpieza; matriz única pasa a 45/83 sólo tras cierre documental verde. Continuar COM-05.
