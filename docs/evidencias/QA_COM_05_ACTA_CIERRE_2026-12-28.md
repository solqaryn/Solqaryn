# Acta de cierre QA COM-05 — Productos más vendidos

**Fecha:** 28 de diciembre de 2026 (Honduras). **Ámbito:** SOLQARYN, rama `qa`, Render y Vercel QA. **Predecesor:** COM-04 certificado. **Estado:** pruebas técnicas y reales aprobadas, limpieza comprobada; formalización por control documental exacto.

## Contrato y resultado

Ranking por empresa, período móvil UTC, canal Todos/Web/ERP y criterio unidades netas o importe histórico neto de devolución. Ventas confirmadas, factura válida, devoluciones vigentes por línea exacta; excluir anulaciones, borradores, fechas no elegibles, producto inactivo/agotado y datos de otro tenant. Importe histórico antes de impuestos, envío y descuento global no repartido; no es cobranza/ingreso financiero. No mezclar monedas. Desempate por ID, selección opcional sólo como filtro, límite después de stock actual. La sección vacía no aparece. Sin contador ficticio, caché comercial duplicada ni datos privados en el portal. [Contrato](../adr/QA_COM05_RANKING_NETO_ERP.md).

| Control | Resultado | Evidencia |
|---|---|---|
| Candidato MySQL dirigido, 23 casos | 22/23 originales, uno falló por precedencia del SQL generado; diagnóstico reprodujo causa sin cambiar alcance | [52354335560](https://github.com/solqaryn/Solqaryn/actions/runs/52354335560), [52355690360](https://github.com/solqaryn/Solqaryn/actions/runs/52355690360) |
| Recuperación exclusiva del caso y modelo/SQL/frontend | 1/1 recuperado junto a 22 aprobados preservados; 23/23 total, cero omitidos; modelo EF y SQL exacto, lint, admin 649.99/650 kB, portal compilado | [52356778731](https://github.com/solqaryn/Solqaryn/actions/runs/52356778731) job 161938191577 |
| Publicación byte por byte | 24 fuentes exactas, artefactos y Scope Lock PASS | [52358784094](https://github.com/solqaryn/Solqaryn/actions/runs/52358784094) job 161945031707 |
| CI causal | Scope, aislamiento, backend 3371/3371 sin omitidos ni warnings, frontend incluyendo Chromium/route/budget verde; checkout, FN05, galerías, sucursales y UX04B verdes | [52358784513](https://github.com/solqaryn/Solqaryn/actions/runs/52358784513) jobs 161945269223, 161945269227, 161945269270, 161945269310; [FN05](https://github.com/solqaryn/Solqaryn/actions/runs/52358783967) |
| Chromium real, plataforma/A/B | 12 comprobaciones ranking, 32 dimensiones, editor, RBAC, aislamiento, exacto pre/post; seis capturas sin PII | [52362623463](https://github.com/solqaryn/Solqaryn/actions/runs/52362623463) job 161958203354 |

## Esquema, seguridad e infraestructura QA

Artefacto dirigido 18075652686 ZIP SHA256 `f302d2c2e355b452efcc53cc653124a3f3241064f3e4c09ecd22c2fb43d2b2ef`; SQL SHA256 `d628b6d547c695a029c0bc1b0caf8488dd8e055ebba581d954ba541d3e80e651`. Respaldo cifrado verificado y restaurado en contenedor sin red, 196 tablas, 151 migraciones, 111 triggers. `QA_COM05_REHEARSAL=PASS`: 195 tablas originales no históricas comparadas por huella de filas y DDL, sin diferencias fuera del delta; 3 columnas nullable, índice, no backfill, 152 migraciones y 111 triggers; copia y temporizador retirados. `QA_COM05_ACTIVE_DDL=PASS`, 196/152/111; `QA_COM05_RUNTIME_GRANTS=PASS only_9_column_privileges legacy_locked=YES`. Sólo SELECT/INSERT/UPDATE de las tres columnas para cuenta Render QA, aislamiento y TLS; sin permisos globales, otras bases ni cambio de datos históricos. Hostinger mantiene su runtime separado.

Revisión real `2d4935058a5c8c5028e1b4b4500ccbf6abd29566` en Render `dep-dcpatbjtqb8s73aa7ln0` y ambos Vercel QA `dpl_9PVfESofP5ixokp4XZBHXXvE8feB`, `dpl_GFEQr79msVujXaHvLhGRyg6x4pmQ`. Readiness 200/base conectada, admin 200 ambas cabeceras exactas, portal 200 noindex, ruta privada pública 404. `QA_COM05_EXACT_POSTDEPLOY_SMOKE=PASS`. Nada en producción/MAIN/DEV, DNS ni compras.

## Recorrido real y reconciliación

Tres cuentas sintéticas con permisos mínimos: plataforma, empresa A editor, empresa B lector. Sesiones autenticadas por Chromium real, acceso cruzado denegado. A orden unidades ERP (4), empate (4), web (3 tras devolución); importe web 300, ERP 200, empate 100; producto agotado excluido aun con 20 unidades históricas. B independiente, 120 HNL y stock 8; A conserva precios 50/25/100 HNL y stock vigente 8. Cambiar criterio a importe, canal Web, canal ERP, período 1 día vacío, restaurar unidades; B no cambia en cada transición. 16 tamaños por empresa, bordes de tarjetas y títulos táctiles; seis capturas revisadas a 320/768/1440 px. Ventana compartida personalmente A/B y formulario administrativo: A una respuesta transitoria 503 previa, reintento normal correcto; A tres tarjetas disponibles y B sólo una propia, sin campaña vacía. Sin simular login manual: Chromium autenticó los tres actores sintéticos. 

Artefacto LIVE 18077764250 SHA256 `d8fcc6aa6955a31a68fe6e38b2809441de2379c6520a0d6c38be5326b9cbeba8`. `QA_COM05_LIVE=PASS RANKINGS=PASS RESPONSIVE=PASS RBAC=PASS EXACT_POSTFLIGHT=PASS`. JSON verificado: preflight/postflight/editor/scope/publicPrivate true, rankChecks=12, responsive=32; seis capturas.

Auditoría MySQL de operador: `QA_COM05_DB_AUDIT_PASS NET_UNITS=3,4,4,20 ERP_prices_stock_unchanged=PASS NO_PAYMENT_NO_KARDEX_NO_FISCAL`; salida 0. Sólo documentos ERP sintéticos aislados, ninguna operación de negocio real. `QA_COM05_CLEANUP_PASS actors=3 synthetic_tenants=2 plan=1 synthetic_documents_removed campaigns_removed audit_preserved`; `QA_COM05_LEASE_AND_TIMER_CLOSED`. Se retiraron publicaciones, documentos y actores temporales, se conservó auditoría, secreto QA exacto eliminado y **ausente tras recarga**; no quedan leases activos.

## Controles separados y observaciones

No se declara verde el control histórico Hostinger MySQL [52358784016](https://github.com/solqaryn/Solqaryn/actions/runs/52358784016) con credencial y esquema anteriores. No reactivar secretos ni modificar runtime antiguo por apariencia de CI; el coordinador completo [52358784513](https://github.com/solqaryn/Solqaryn/actions/runs/52358784513) seguía en curso al cierre de evidencia, aunque sus cuatro jobs causales están verdes. Readiness real de Render/Vercel exacto comprobado antes/después. Se observó además una denegación de SELECT en catálogo público PrefijosInternacionales durante la prueba (18:55 UTC), sin impedir los tres logins, editor ni ranking, y se registra para reparación específica del catálogo, no se atribuye a COM-05 ni se amplían permisos a ciegas.

**Conclusión:** COM-05 cumple contrato funcional y técnico en QA operativo; tras gate documental verde, matriz única 46/83 (55.42%), 34 pendientes y 3 diferidos autorizados. Continuar siguiente fila en orden.
