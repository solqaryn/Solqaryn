# Acta de cierre UX-04 — SOLQARYN QA, 24/12/2026 22:04 HN

**Certificado dentro del alcance de UX-04.** Rama QA exclusiva. Sin modificación de producción, Dev, Main, DNS ni la matriz de storefront previa. UX-04 cubre confirmaciones de transacciones, archivos y acciones masivas, rechazo sin escritura, efecto único, recuperación de resultado incierto, identidad/empresa/permiso y preservación histórica. UX-06 conserva el control transversal final de los 1.821 eventos; no se extiende este cierre a los proveedores externos no activados ni al selector de ingreso neutro.

## Resultado coordinado

- Aplicación exacta desplegada: `100555c5bc5599b658f0ea4eaf6be5e06ee02228`.
- [CI integral 51713099128](https://github.com/solqaryn/Solqaryn/actions/runs/51713099128) SUCCESS: 3.022/3.022 backend, cero advertencias y errores; 172/172 frontend (73+99); cuatro grupos de 153/153 Chromium en 16 anchos, 612/612 recorridos; smoke, higiene y alcance aprobados. No son 612 pantallas distintas. Se preservó cobertura y se corrigió causalmente la regresión histórica que intentaba ejecutar POST sin aceptar el diálogo.
- [QA desplegado 51720234393](https://github.com/solqaryn/Solqaryn/actions/runs/51720234393/job/159884880972) SUCCESS sobre el mismo SHA servido, con código de prueba únicamente `d2e97ef19723a38c4ba5927432125fa3cc9b439a`. Marcas exactas QA_UX04_LIVE_SHA, QA_UX04_LIVE_EXPORT_CANCEL_AND_CONFIRM, QA_UX04_LIVE_PERMISSIONS_ISOLATION, QA_UX04_LIVE_BROWSER = PASS. La primera corrida se detuvo por toolchain antes de navegador; corrección del runner sin alterar código de aplicación. Chromium real sobre las dos empresas sintéticas; confirmación, rechazo, CSV con una fila sintética, neutralización de fórmula, permiso efectivo posterior a consentimiento, ausencia de cruce y perfil lector sin exportación, 390/1280 px.
- Render QA `dep-dcmuabbtqb8s73b9d4v0` y Vercel administrativo QA `dpl_WNbN9jh7QN44BV7WBisp1d2SaXsF`, verificación directa y proxy HTTP 200 del SHA exacto, entorno QA, MySQL conectado, TLS activo. La web pública y producción siguen intactas.

## Pruebas dirigidas

| Grupo | Control principal | Resultado y evidencia |
|---|---|---|
| A Cobros | Consentimiento, rechazo, reintento | [17 unitarias y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51683519712) |
| B Caja | Confirmaciones e idempotencia física por sesión | [22 backend + 5 interfaz y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51688049217) |
| C Bancos | Operaciones, anulación y conciliación | [42 pruebas y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51691911761) |
| D Finanzas/CxP | Consentimiento y pérdida de respuesta/recarga | [41 pruebas y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51696405506) |
| E Proveedores | Confirmación/anulación y recarga | [30 pruebas y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51699511722) |
| F Clientes | Reversión concurrente por segundo operador y recuperación exacta | [26 backend, 27 interfaz, Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51703376258) |
| G Costeo, centros, cargas | Confirmación antes de regla/estado/expediente | [55 pruebas y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51706008173) |
| H Correo, empresa, secuencia, suscripción | Consentimiento, vigencia y contexto; correo .invalid aislado | [58 pruebas y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51708502394) |
| I Contabilidad y facturas | Asiento, enlace/revocación y auditoría; transporte externo simulado | [71 interfaz y Chromium](https://github.com/solqaryn/Solqaryn/actions/runs/51710776555) |
| J CSV clientes | Privacidad, permiso, fórmula y descarga únicamente tras aceptación | [11 backend, 8 interfaz y Chromium aislado](https://github.com/solqaryn/Solqaryn/actions/runs/51712843240); [LIVE](https://github.com/solqaryn/Solqaryn/actions/runs/51720234393) |

## Integridad y conciliación

- Migraciones `20261224233000_QaCajaMovimientoIdempotencia` y `20261225023700_QaHistorialEnvioFacturaResultado`: respaldo cifrado verificado, restauración separada, SQL exacto ensayado y aplicado solamente en QA; históricos y restricciones conservados, copias retiradas. Auditor Hostinger fijo de solo lectura PASS; MySQL 8.4.13, 148 tablas, 35 triggers, 132 migraciones; TLS requerido y activo, cero escrituras del auditor. Sin consultar Aiven.
- Permiso `CLIENTES.EXPORTAR`: Javier autorizó expresamente el 24/12 a las 21:35 HN. Respaldo cifrado, prueba idempotente en copia y SQL acotado al único rol Administrador empresarial existente ID 1, con una membresía activa; SHA256 `7fd2b61d4e78ed7d67122cc9b4de14a3f975fe704d652db60e90bdc83a8903d21`. Solo un permiso (243→244), una asignación (766→767), anteriores y roles preservados por huella. Sin exportación real.
- Retiro del ensayo LIVE: QA_LIVE_FIXTURE_CLEANUP y QA_LIVE_BASELINE_RESTORED = PASS; cero fixtures, iguales cantidades antes/después: 178 empresas, 263 usuarios, 287 membresías, 275 roles, 244 permisos, 767 asignaciones, 50 clientes y 46 tipos de cliente. Se retiró el secreto temporal de GitHub QA y se confirmó que la clave de auditoría permanece. Los registros de seguridad legítimos conservan su trazabilidad; no quedaron credenciales de ensayo operativas ni datos comerciales temporales.

## Trazabilidad y límites

El [anexo de identificadores](QA_UX_04_TRAZABILIDAD_2026-12-24.csv) concilia 274 IDs del inventario UX-01 (135 explícitos de UX-04 y 139 compartidos). Constituye evidencia causal y mapeo de disposiciones, **no** 274 ejecuciones individuales de navegador. Las cuatro acciones externas se verificaron sin transporte real; la pasarela externa y la emisión fiscal no se certifican aquí. Quedan para sus puntos respectivos las acciones transversales compartidas UX-06 y el ingreso administrativo neutral sin selector. La misma matriz maestra pasa de 13 a 14 de 83 tareas certificadas al registrar este cierre; no se eliminan pendientes ajenos a UX-04.
