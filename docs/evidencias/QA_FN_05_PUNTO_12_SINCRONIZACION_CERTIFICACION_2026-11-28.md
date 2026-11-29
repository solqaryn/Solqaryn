# QA-FN-05 — Punto 12, etapa 5: sincronización Render/Vercel certificada

Fecha local 2026-11-28 (UTC-06:00); ejecución UTC 2026-11-29. Estado: CERTIFICADA la sincronización y reapertura operativa QA. La prueba autenticada de cobros concurrentes se ejecuta separadamente.

## Evidencia causal

- QA_MANUAL_OWNER, solqaryn/Solqaryn rama qa, Skill instalada/canónica coincidente. Scope Lock aprobado sobre 85752167993bdaca54b9c0d40dbcd56ca0eeab5a; siete gates causales de 8b75118a87fdce3e4a63782e73b3ef1c7244b64b y equivalencia funcional demostrada.
- V7 ya aplicada y certificada en run 46227082070 (historial 116, 138 tablas preservadas); respaldo fresco cifrado 15295454933. No se volvió a ejecutar DDL.
- GitHub [run 46228274509](https://github.com/solqaryn/Solqaryn/actions/runs/46228274509), job 141238121760, intento 1, 7/7 pasos SUCCESS, sin omisiones. Comprobación de reapertura a las 05:15:51 UTC, proxy y storefront a las 05:16:01 UTC.
- Render personal, servicio srv-dc3390c0916s73fi7q30, workspace tea-dc32ubgm7kps73cvkoi0, rama qa, auto-deploy desactivado. [Deploy dep-dc5r9hd6e07s73br1e20](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc5r9hd6e07s73br1e20), LIVE 05:15:12 UTC, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a.
- Vercel personal, proyecto solqaryn_qa, alias solqarynqa-nu.vercel.app, [deploy dpl_2ruU5ZKq5rrHpQUhHhqf6CqBDNPZ](https://vercel.com/solqaryn-platform/solqaryn_qa/2ruU5ZKq5rrHpQUhHhqf6CqBDNPZ), READY, rama qa, mismo SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. Acreditación externa de metadatos realizada por el propietario/agente mediante conexiones personales autorizadas, no mediante una afirmación del servidor.

## Resultados de disponibilidad y seguridad

| Control | Resultado |
| --- | --- |
| Migración causal V7 | QA12_V7_CAUSAL_LIVE_MIGRATION=PASS |
| Readiness y mantenimiento retirado | QA12_RENDER_READY_AND_MAINTENANCE_OFF=PASS |
| Rechazo anónimo de facturas | QA12_RENDER_ANONYMOUS_DENIED=PASS |
| Proxy y cabecera QA | QA12_VERCEL_PROXY_QA=PASS |
| Login, tienda, bootstrap y robots noindex | QA12_VERCEL_STOREFRONT=PASS |
| Rechazo anónimo por proxy | QA12_VERCEL_ANONYMOUS_DENIED=PASS |
| Smoke de sincronización | QA12_SYNC_SMOKE=PASS |

QA12_COBROS_REAL_NOT_EXECUTED durante etapa 5. No se alteró código de aplicación, datos, esquema, usuarios, roles o permisos. Etapa 6 autorizada: prueba autenticada de cobro ERP interno en facturas nuevas y empresas sintéticas, sin cargos externos ni facturas anteriores. Retirar accesos de fixtures y preservar auditoría. No cerrar el punto 12 por disponibilidad sola.
