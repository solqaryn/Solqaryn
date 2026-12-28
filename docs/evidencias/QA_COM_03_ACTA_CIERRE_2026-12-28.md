# Acta de cierre QA COM-03 — Ofertas, descuentos y promociones

**Fecha:** 28 de diciembre de 2026 (Honduras). **Ámbito:** QA exclusivamente, rama `qa`, Render y Vercel. **Predecesor:** COM-02 certificado. **Estado:** alcance funcional, técnico y limpieza aprobados; formalización por control documental exacto de este commit.

## Alcance acreditado

- Autoridad única ERP: porcentajes, elegibilidad, prioridad, acumulación, vigencia UTC, moneda, variantes y límites; descuentos condicionales o por código/cupo no se anuncian como universales. Las reglas privadas permanecen en el ERP; no se añadió un segundo cálculo ni reserva de cupos públicos.
- Catálogo/campañas por empresa resuelta, precios y existencias frescos, tachado exclusivamente por promoción real; Ofertas no muestra cupones privados. Checkout recalcula con la misma fuente, expiración coherente y snapshot de pedido/factura conservado. Los cambios entre cotización y aceptación se rechazan sin pedido duplicado.
- Seguridad, aislamiento A/B, permisos plataforma/empresa, precedencia de controles de servidor, noindex y separación de portal público/administrativo; no se modificó esquema, DNS, producción, permisos globales, credenciales reales ni infraestructura de cobro. [ADR](../adr/QA_COM03_PROMOCIONES_PRECIO_PUBLICO.md).

## Registros exactos

| Evidencia | Resultado | Corrida |
|---|---|---|
| Backend dirigido, incluyendo MySQL descartable A/B catálogo → cotización → cambio concurrente → factura snapshot | 51/51, cero omitidos | [52330861492](https://github.com/solqaryn/Solqaryn/actions/runs/52330861492) job 161849291690 |
| Cupón/cliente privado, límite total y por cliente, exclusión pública | 1/1 | [52332123400](https://github.com/solqaryn/Solqaryn/actions/runs/52332123400) job 161853616434 |
| Lint completo y compilaciones Angular administrativa/pública, límite administrativo 649.99/650 kB | Aprobado | [52333114842](https://github.com/solqaryn/Solqaryn/actions/runs/52333114842) |
| Publicación exacta, 40 fuentes verificadas | Aprobada | [52333521652](https://github.com/solqaryn/Solqaryn/actions/runs/52333521652) |
| CI causal del HEAD producto: unidades, frontend, scope e higiene, MySQL aislado | 3367/3367 unidad, cero omitidos; jobs causales verdes | [52333522031](https://github.com/solqaryn/Solqaryn/actions/runs/52333522031) |
| Checkout/factura/cobro aislado, GEO07/GEO11, recuperación restante exacta sin repetir COM-03 | 3/3 | [52336196777](https://github.com/solqaryn/Solqaryn/actions/runs/52336196777) |
| Chromium real plataforma y dos empresas, precio/cotización, permisos, cambio/restauración, 16 dimensiones por portal | Aprobado | [52339669088](https://github.com/solqaryn/Solqaryn/actions/runs/52339669088), job 161879465627 |

**Revisión de producto:** `5dc51802e533910ff4929931a56b6a8efa5a52a6`; revisiones backend y frontend desplegadas `2f921d9990158b57f780b4692ce150673c9dee61`, equivalentes (sólo se añadió workflow de regresión). Render dep-dcp8tfl9fdbs73b3gpq0; Vercel administrativo dpl_8KUfYGe61LZCTKt9TdS62tN16Wxr; Vercel público dpl_GYCb5yZSWjSTgMR7XupJ8TZfKUd8. Readiness 200 y base conectada; ambos headers exactos antes y después; portal 200, noindex y ruta administrativa pública 404. Hostinger base única: 196 tablas, 151 migraciones, 111 triggers; migración COM-01 presente. VPS runtime independiente sin despliegue.

## Recorrido real, auditoría y limpieza

- Plataforma se autenticó con permiso mínimo y no accedió a descuentos privados. Empresa A vio cinco reglas propias y B sólo su cupón; sin cruces ni escritura por lector. A mostró precio ERP 100 HNL y promoción 75; desactivación de una regla lo llevó inmediatamente a 85, reactivación a 75. B mantuvo 120. Cotización con variante exacta y huella fiscal; sin publicar cupos, cupones ni reglas vencidas. 32 observaciones de anchura (16 por portal) con foco, título táctil y navegación. Rechazo de acceso privado anónimo/público y de producto/ámbito cruzado.
- Ventana compartida observada personalmente: portada A 100 tachado → 75, título abre detalle exacto, 25 HNL (25%) de ahorro y existencias 8; B muestra 120 sin tachado; Ofertas de B devuelve 0 productos. Formulario administrativo accesible. El login manual interactivo no se completó por el mecanismo seguro de introducción de contraseñas de esta ventana para las claves generadas; los tres logins **sí** fueron acreditados por Chromium real. No se usaron credenciales del propietario.
- Artefacto sanitizado 18069585820, SHA256 `31ae3d5bfe9ee76e6c6292ae4157236ebb9e939c04dec83c3d9b6c266629e645`. Resultado exacto `QA_COM03_LIVE=PASS UI=PASS A_B=PASS PRICING=PASS QUOTE=PASS WIDTHS=16 CHANGED_RESTORED=PASS`.
- Auditoría de operador en Hostinger posterior: `QA_COM03_LIVE_DB_AUDIT_PASS ERP_prices_unchanged=PASS NO_ORDERS_NO_INVOICE_NO_PAYMENTS`. Limpieza exacta: `QA_COM03_CLEANUP_PASS actors=3 synthetic_tenants=2 plan=1 campaigns_removed audit_preserved`; `QA_COM03_LEASE_CLOSED` y temporizador detenido. Secreto GitHub QA retirado y ausente tras recarga. Ninguna credencial ni cuenta temporal vigente.
- Dos controles históricos no verdes por configuración retirada: [Hostinger audit 52333521495](https://github.com/solqaryn/Solqaryn/actions/runs/52333521495) requiere un secreto revocado y esquema histórico; [FN-05 integral 52333521478](https://github.com/solqaryn/Solqaryn/actions/runs/52333521478), comparación a SHA histórico y variables Aiven retiradas. No se falsifican como verdes ni se reactivan. La regresión exacta restante 3/3 y la auditoría de la base actual aportan evidencia causal independiente del punto. Queda pendiente actualizar esos controles históricos sin abrir la base ni debilitar su aislamiento. Coordinador general no se declara íntegramente verde.

**Conclusión:** COM-03 cumple el contrato de ofertas, descuentos y promociones en QA; continuar COM-04. Matriz única a 44/83 únicamente después del gate formal.
