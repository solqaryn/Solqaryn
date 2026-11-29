# QA-FN-05 — Mantenimiento de runtime Node.js 24 de GitHub Actions

Estado: CAMBIO PREPARADO; certificación de las nuevas versiones pendiente de ejecuciones causales.

Alcance manual autorizado: exclusivamente rama qa de solqaryn/Solqaryn. Advertencia de la ejecución 46261570384, job 141342224036: actions/checkout@v4 y actions/setup-node@v4 declaran Node.js 20 y el runner los fuerza a Node.js 24. GitHub retiró Node 20 de los runners el 23-09-2026: https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/ . Runner de la prueba certificada: 2.338.2. La advertencia no invalida el certificado funcional anterior.

## Cambio y procedencia

Se actualizan 17 referencias en los cinco workflows causales de la certificación integral. Versiones estables oficiales y commits con firma verificada mediante GitHub; action.yml leído tanto en tag como en el SHA exacto, todos declaran runs.using node24 y conservan los inputs empleados. SHA fijado para impedir deriva del tag:

| Acción | Versión | SHA |
|---|---|---|
| actions/checkout | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | [v7.1.0](https://github.com/actions/setup-node/releases/tag/v7.1.0) | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| actions/setup-dotnet | [v6.1.0](https://github.com/actions/setup-dotnet/releases/tag/v6.1.0) | `0f4a354dd5547a28c70b7853dbd95d5b67886e73` |
| actions/upload-artifact | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

## Impacto y controles

- `.github/workflows/qa-fn-05-checkout-erp-live.yml`: 2 referencias.
- `.github/workflows/qa-fn-05-checkout-erp-integral.yml`: 4 referencias.
- `.github/workflows/qa-ci.yml`: 9 referencias.
- `.github/workflows/qa-schema-recovery.yml`: 1 referencias.
- `.github/workflows/qa-live-certification.yml`: 1 referencias.

El diff se comprobó mediante sustitución reversible exacta de las referencias. Se conservan triggers, permisos, concurrencia, condiciones, entradas, cachés, nombres de artefactos, aserciones y todos los comandos. El entorno de aplicación no cambia: Node.js 24.21.0, npm 11.19.0 como versión declarada, SDK .NET 10.0.401 y stack vigente. La caché npm explícita se conserva; no se configura registro ni autenticación nueva. No se modifica frontend, backend, API, DTO, DDL, secretos, RBAC, configuración de despliegue, infraestructura, Skills, automatizaciones ni otras ramas.

La prueba comercial desplegada ya ejecutada es de intento único: se mantiene intacta su condición de padre histórico y run_attempt. No se reactiva, no se crea otro pedido y no se repiten cobros. Su job debe quedar omitido en este push. La regresión técnica MySQL descartable, su preflight de lectura, QA CI, certificación viva y esquema Oracle ejercitan las nuevas acciones sin repetir documentos contables. El smoke de binding vivo conserva la tabla temporal de sesión original, sin escrituras comerciales persistentes. Rollback si procede: revert documental y de referencias, sin reescribir historia. No se modifica ningún otro workflow histórico o ajeno a estos cinco controles.

Certificación del mantenimiento sólo cuando se acrediten SHA, resultados y ausencia de la advertencia Node20 en los jobs ejecutados. El certificado del recorrido original permanece válido e inalterado.

[Certificación funcional original](./QA_FN_05_CHECKOUT_ERP_INTEGRAL_CERTIFICACION_DEFINITIVA_2026-11-29.md)
