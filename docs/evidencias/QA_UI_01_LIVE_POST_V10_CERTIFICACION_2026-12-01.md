# QA-UI-01 — Certificación de recuperación operativa LIVE post-V10

Fecha local 1 de diciembre de 2026 (logs UTC 2 de diciembre). Estado: **CERTIFICADA la recuperación operativa y el alcance de pruebas LIVE descrito**. QA-UI-01 integral permanece NO CERTIFICADO. No se certifican rutas completas por inferencia.

## Identidad, causalidad y controles

[Run 46815114387](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387), SHA causal `325578a194b966b8bd0b21ecdd52b03913190422`, intento 1 SUCCESS. Cinco trabajos obligatorios SUCCESS: plan 143234708158, identidad 143234816642, smoke-after 143235258689, live-auth 143235501804 y cierre obligatorio 143236516099. CI, sweep, priority, smoke previo y V10 omitidos intencionalmente por equivalencia causal acreditada (QA_POST_V10_CAUSAL_EQUIVALENCE=PASS); ninguna prueba seleccionada quedó omitida. QA_REQUIRED_CLOSURE=PASS. No repetir DDL ni gates ya acreditados.

Identidad HTTP y equivalencia: QA_DEPLOYED_BOTH_SHA=PASS (backend/frontend b5ec1209, HEAD 325578a1 equivalente); durante LIVE backend b5ec1209 y frontend 325578a1, ambos árboles funcionales equivalentes y proxy QA verificado. Readiness directo/proxy y binding MySQL PASS. Posteriormente Render dep-dc7qih9srm7s73ai4b80 LIVE y Vercel QA 2ijLS7i8tbwj9ccXMoibZLdHPEkr SUCCESS sobre 325578a1, confirmados por sus conectores personales. No es necesaria otra ejecución ni despliegue manual para publicar esta evidencia documental.


| Trabajo obligatorio | Resultado | Evidencia |
|---|---|---|
| Scope Lock y equivalencia causal | SUCCESS | [143234708158](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387/job/143234708158) |
| Identidad y reapertura | SUCCESS | [143234816642](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387/job/143234816642) |
| Disponibilidad, aislamiento y smoke | SUCCESS | [143235258689](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387/job/143235258689) |
| Autenticación real y revocación | SUCCESS | [143235501804](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387/job/143235501804) |
| Cierre sin omisiones obligatorias | SUCCESS | [143236516099](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387/job/143236516099) |

## Cobertura LIVE exacta

Cada fila de API corresponde a cuatro controles aprobados: empresa propia autorizada y sin datos de otro tenant; perfil sin permiso 403; contexto de otra empresa 403; sesión anónima 401. Se trata de identidades sintéticas A/B, sin operaciones de escritura de negocio.

| Endpoint ejercitado | Propio | Sin permiso | Ajeno | Anónimo |
|---|---|---|---|---|
| `/almacenes?pagina=1&tamanoPagina=10` | PASS | PASS | PASS | PASS |
| `/ubicaciones-almacen?pagina=1&tamanoPagina=10` | PASS | PASS | PASS | PASS |
| `/reservas-inventario?page=1&pageSize=20` | PASS | PASS | PASS | PASS |
| `/sucursales/activas` | PASS | PASS | PASS | PASS |
| `/almacenes/activos` | PASS | PASS | PASS | PASS |
| `/ubicaciones-almacen/activas` | PASS | PASS | PASS | PASS |
| `/colores` | PASS | PASS | PASS | PASS |
| `/tallas` | PASS | PASS | PASS | PASS |
| `/marcas` | PASS | PASS | PASS | PASS |
| `/modelos` | PASS | PASS | PASS | PASS |
| `/colores/activos` | PASS | PASS | PASS | PASS |
| `/tallas/activos` | PASS | PASS | PASS | PASS |
| `/marcas/activas` | PASS | PASS | PASS | PASS |
| `/centros-costo/activos` | PASS | PASS | PASS | PASS |
| `/centros-costo?pagina=1&tamanoPagina=10` | PASS | PASS | PASS | PASS |

Total: 60 controles de API, adicionalmente login A/B, contexto A/B, anónimo tenant/recurso, identidad Render/proxy y readiness. Chromium: almacenes, ubicaciones internas y reservas de inventario a 390/1280 px, 6 recorridos PASS más login. Estados vacíos, filtros y restablecimiento, ausencia de botón de creación para perfil de lectura, selector dependiente deshabilitado en ubicaciones, rango invertido de reservas sin petición y geometría de pantalla. Revocación de identidades temporales y readback independiente PASS.

## Despliegues y preservación

- [Render personal QA LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc7qih9srm7s73ai4b80), [Vercel personal QA SUCCESS](https://vercel.com/solqaryn-platform/solqaryn_qa/2ijLS7i8tbwj9ccXMoibZLdHPEkr), SHA 325578a1. Durante pruebas se verificó equivalencia del padre funcional b5ec1209 con HEAD.
- [Certificado físico V10](./QA_UI_01_V10_APLICACION_CERTIFICACION_2026-12-01.md) conserva respaldo, ensayo, aplicación y preservación de 142 tablas/119 migraciones. No se repitió migración.
- Scope Lock exacto y árbol funcional equivalente comprobados. Esta publicación sólo modifica documentos. Sin nueva ejecución de pruebas requerida, sin nuevo despliegue manual y sin cambios de datos, aplicación o permisos.

## Dictamen y pendientes

La recuperación operativa post-V10 queda CERTIFICADA. No quedan controles obligatorios omitidos de esta corrida. Se conservan 0/54 rutas prioritarias y 0/150 rutas integrales certificadas: las 9 rutas relacionadas con estas lecturas conservan brechas por operación/dependencia, accesibilidad/modales y/o perfiles. No se acredita escritura LIVE, todos los consumidores ni 16 resoluciones con estos seis recorridos; se preserva la evidencia previa de barrido. Plan de cuentas requiere reconciliar propiedad y contrato; detalles requieren escenarios de parámetros, acciones y perfiles. Continuar exclusivamente QA-UI-01, misma cohorte, conforme a la [matriz activa](./QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md). No avanzar a QA-UI-02.
