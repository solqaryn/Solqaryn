# QA-UI-01: recuperación de navegación y continuidad de facturación

Fecha de revisión: 7 de diciembre de 2026, America/Tegucigalpa.
Repositorio: `solqaryn/Solqaryn`. Rama: `qa`. Modalidad: `QA_MANUAL_OWNER`. `PROJECT_SCOPE_LOCK=STRICT`.

## Certificación completada

**CERTIFICADO: corrección de la verificación tenant concurrente durante la navegación protegida.** Este certificado cierra ese defecto concreto; QA-UI-01 integral permanece **NO CERTIFICADO**.

SHA causal: `ad1d1dc03d28dd6fb05ca12196b37476fb0a12de`.
Ejecución: [47754024649, QA - Cierre coordinado integral](https://github.com/solqaryn/Solqaryn/actions/runs/47754024649), intento 1, evento push de qa, resultado SUCCESS.

Los guards reales de autenticación y permisos comparten la verificación pendiente de una misma empresa y sesión. Se mantiene la autorización del servidor, la invalidación al cambiar de sesión o empresa y el rechazo de respuestas antiguas. Las 11 pruebas causales de `tenant-context.concurrency.spec.ts` aprobaron: concurrencia de ambos guards; denegación de permisos; respuesta incompatible y HTTP 403; cancelación de uno o todos los suscriptores; verificación nueva tras completar; recuperación de un fallo compartido; secuencia A-B-A; limpieza del contexto; y nueva sesión sin reutilizar la solicitud anterior.

La ejecución anterior [47742581443](https://github.com/solqaryn/Solqaryn/actions/runs/47742581443), sobre `73518199e315077cbb787945c37b80e046f76b57`, conserva su evidencia histórica de fallo. No se atribuye el resultado nuevo a ese SHA ni se afirma aquí que la ejecución anterior fuera cancelada.

## Resultados comprobados

| Control | Evidencia y resultado |
|---|---|
| Scope Lock y plan | Job `146422980567`, paso `Scope Lock QA y plan de pruebas`: SUCCESS. |
| Higiene y scope | Job `146423074882`: SUCCESS. |
| Frontend | Job `146423074947`: SUCCESS. Compilación de producción, lint, auditoría, routing y regresiones requeridas aprobados. |
| Autoridad y routing | 68 pruebas aprobadas en cinco archivos. Las 11 pruebas causales están incluidas en esas 68, no se suman de nuevo. |
| Navegador | JUnit del artefacto `16031899146`: 105 pruebas, cero fallos, errores u omisiones. |
| Backend | TRX del artefacto `16032194711`: 2.722 pruebas ejecutadas y aprobadas; filtro `Category!=Integration`. No acredita por sí solo pruebas de integración. |
| Rutas responsive | Cuatro artefactos, 16 informes JSON, 150 rutas únicas por ancho, 2.400 registros PASS sobre el mismo SHA. |
| Disponibilidad QA | Job `146423074868`: SUCCESS. Es smoke; no sustituye equivalencia funcional autenticada ni acredita por sí solo el SHA desplegado. |
| Cierre requerido | Job `146429783826`, paso `Bloquear verde con controles obligatorios omitidos`: SUCCESS. |

Los cuatro jobs de barrido aprobados fueron `146423075018`, `146423075020`, `146423075054` y `146423075073`. Anchos comprobados: 320, 360, 375, 390, 412, 414, 430, 480, 768, 1024, 1280, 1440, 1920, 2048, 2400 y 2560.

En cada ancho los modos registrados son `LOGIN=2`, `TIENDA_PREVIEW=10`, `AUTH_BASE=89` y `AUTH_FIXTURE=49`. Estos resultados acreditan los escenarios ejecutados por el barrido, no todos los estados internos y operaciones de cada ruta.

El grafo contiene 10 jobs SUCCESS y 16 SKIPPED. Los jobs omitidos incluyen suites funcionales dirigidas, QA LIVE autenticada, V10, identidad de despliegue y controles posteriores. No se contabilizan como ejecutados ni aprobados en esta corrida. El verificador de continuidad conserva el conjunto exacto de IDs y sus conclusiones.

## Integridad de los artefactos

Los seis ZIP fueron descargados, sus SHA-256 calculados y comparados con el digest de GitHub. Los informes JUnit, TRX y JSON se inspeccionaron directamente.

| Artefacto | ID | SHA-256 del ZIP |
|---|---:|---|
| qa-storefront-browser-regression | 16031899146 | `8c7ec21882d8022ea0b637e80a30d90bdfbf89d605c83ab6d8cf53e595548a47` |
| qa-backend-tests | 16032194711 | `2e84ea62b70cbcbff01c6ed2b0387c95b1f102ee01bc68ff004943f5834c9e9d` |
| qa-route-audit-0 | 16033089258 | `94e2e35af8ed138922aa7cfd1281c2a8dd695757263c4d83f321b8ab4709df24` |
| qa-route-audit-1 | 16033805182 | `5783ee968abdc7c17bd2a40c2673c355c4743ac680222a896cc191cb84c70f4d` |
| qa-route-audit-2 | 16032853861 | `b11af7a04928d6db8fb7274d609fb2de98d5c46b708fbe4a1158fb2ba0c44f75` |
| qa-route-audit-3 | 16033003157 | `27fa66c86a02f64d536dc4d046defad3d050d6cc569e6aed5fd9ee75a548ca8b` |

## Continuidad agrupada de factura

Se añade una suite de 34 casos contra el componente real `FacturaViewComponent`, con servicios y transporte simulados. Cubre identificadores inválidos; reutilización de rutas y respuestas tardías; empresa cambiada durante lectura; errores 403, 404 y 503 con recuperación; cancelación de dependencias y ventanas pendientes; moneda y perfil POS58; historial poblado, vacío, inválido y recuperado; enlaces no HTTPS, con credenciales o vencidos; exclusión entre preparación y revocación; configuración SMTP rechazada; reintento de correo con clave estable y separación por destinatario/usuario; revocación de permisos; desaparición del contexto tenant; y destrucción del componente.

Estado de esta suite al publicar: **PENDIENTE DE EJECUCIÓN Y VALIDACIÓN EN GITHUB ACTIONS**. No se declara aprobada por haberla escrito. La revisión local acredita sintaxis TypeScript, estructura YAML, recuento estático de 34 casos y 10 pruebas aprobadas del verificador Python. No se ejecutó Angular localmente ni se presenta una revisión estática como prueba funcional.

El workflow `qa-ui01-invoice-continuity.yml` exige Scope Lock íntegro, procedencia causal del run aprobado, equivalencia del código aplicativo y resultado de exactamente 34 pruebas aprobadas sin omisiones. Conserva el log y el informe JSON; el cierre falla si el plan o la suite no aprueban. Se activa sólo por su archivo o la carpeta nueva. No repite el barrido general ni las 105 pruebas de navegador previamente aprobadas.

## Alcance, equivalencia y pendientes

El changeset añade pruebas, un workflow dirigido y documentación. Los árboles `frontend`, `backend`, `scripts` y `.agents` permanecen idénticos al SHA causal aprobado. La suite se copia al directorio de tests únicamente dentro del runner. No cambia API, contratos, esquema, migraciones, dependencias, permisos de negocio ni configuración de infraestructura. No se envía correo real, se realiza emisión fiscal ni se escribe en datos LIVE. No requiere despliegue aplicativo.

La [matriz principal](QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md) y sus estados integrales se conservan sin promover rutas por estas evidencias. Incremento de rutas integralmente certificadas en esta intervención: **0**. Continúan pendientes los escenarios y operaciones no acreditados de QA-UI-01, la equivalencia poblada LIVE y las validaciones externas aplicables, incluidas entrega SMTP real, proveedor fiscal e impresión física. QA-UI-02 no se inicia.

El changelog anterior se conserva byte por byte en `CHANGELOG_AI_HISTORICO_ad1d1dc0.md`. Gobernanza y controles de seguridad no cambian. Rollback: revert del changeset nuevo, sin revertir la corrección causal aprobada. MAPA_ARQUITECTURA: SIN_CAMBIO.
