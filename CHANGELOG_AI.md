# CHANGELOG_AI

## 2026-12-07 Honduras — Reparación causal del Scope Lock previo a tres escenarios residuales

El primer intento [47847544047](https://github.com/solqaryn/Solqaryn/actions/runs/47847544047), SHA `ca1cb46455098aa3863d1c0b13df9157597538d4`, terminó FAILURE en el plan inicial; el verificador `scripts/verify-project-scope.mjs` detectó una palabra de identidad retirada en el texto de error de `.github/qa/qa-ui01-five-integral/verify.py` y detuvo correctamente el flujo. Navegador SKIPPED: no hubo resultado funcional negativo ni ejecución de los tres escenarios. Se modifica exclusivamente esa cadena de diagnóstico y el enrutamiento causal del verificador para exigir padre original, intento fallido y diff de sólo tres archivos de documentación/arnés; el Scope Lock canónico queda intacto. Los tres casos funcionales y fixtures quedan byte a byte conservados, sin nuevos tests ni cambios de aplicación. Nueva ejecución dirigida pendiente. QA-UI-01 y cinco rutas NO CERTIFICADOS integralmente hasta acreditar los controles aplicables. Rollback por revert; MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras — Resolución agrupada de consumidores y RBAC de cinco rutas QA-UI-01

Se completa el inventario de consumidores directos `CatalogoProductoService` en el árbol QA: mantenimiento de catálogo y tres superficies de Productos (listado, formulario, variantes); el generador usa `@Input` y Compras/Ventas, Solicitudes/Órdenes e Inventario consumen las variantes/DTO, no instancias nuevas del servicio directo. Se conservan certificados de 46920019397, 46914406830, 46960065484 y LIVE 47129802842 bajo equivalencia por hash Git; el catálogo Product-list requiere recorrido integrado residual y se agrega. En Métodos de pago se añade escenario real UI sobre editar, activar/desactivar, reordenar, eliminar y readback, más siete perfiles granulares con denegaciones HTTP 403 y operaciones permitidas sobre MySQL efímero. Un único workflow dirigido `qa-ui01-five-integral.yml` con tres pruebas nuevas, Scope Lock, recuperación causal, reporte JUnit exacto y cierre fail-closed; no repetición de 5 E2E previos ni 20 de catálogo. No se modifica aplicación ni se ejecutan mutaciones LIVE; estado integral sigue pendiente del resultado y equivalencia QA desplegada. Acta: [QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md](docs/evidencias/QA_UI_01_INTEGRAL_CINCO_RUTAS_2026-12-07.md). Rollback revert, MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras — Conciliación documental sin repetir pruebas del lote de cinco rutas

La primera tanda funcional dirigida quedó acreditada: [run 47829021855](https://github.com/solqaryn/Solqaryn/actions/runs/47829021855), SHA `a186fa62846037e63e3df361c6389d4de550352f`, plan/navegador/required-closure SUCCESS. Casos individuales preservados: Colores, Marcas y Modelos (47824254673), Tallas (47825552587), Métodos de pago (47829021855): cinco aprobados sin omisiones, informe 16062194953 con SHA256 de metadatos GitHub `77f11e169e15be536df7c24cdc3b00e852ea84d211a77121e63a8b9a0691d655`. Cierre coordinado 47824061818 SUCCESS conservado. Se publica el resultado binario de lo ejecutado y se actualiza la matriz oficial sin nuevas corridas. No existe todavía evidencia suficiente para cerrar **integralmente** esas cinco rutas: consumidores pendientes en los cuatro catálogos, y operaciones UI/RBAC granular y equivalencia desplegada insuficientemente acreditadas para Métodos de pago. La matriz mantiene **0/150 rutas integralmente certificadas**; nadie puede promoverlas por una prueba dirigida o build verde. Acta: [QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md](docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md). Solo cambios documentales en qa, rollback por revert, sin pruebas ni workflows nuevos; MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras — Corrección del origen HTTP usado realmente por Angular

[Run 47827395980](https://github.com/solqaryn/Solqaryn/actions/runs/47827395980) sobre `59d85b56`: Scope Lock PASS, navegador FAIL porque el filtro de errores estaba restringido a `http://127.0.0.1:5005`, pero el bundle Angular compilado con `--configuration development` usa `frontend/src/environments/environment.ts` con `apiUrl: 'http://localhost:5005'`. El log informó `QA5_METODOS_NO_503`, interceptaciones 0 y expiración de espera, lo que no corresponde a un error funcional de la API. El documento HTML ya no fue interceptado.

Corrección del **único test pendiente**: `UI_API_ORIGIN='http://localhost:5005'` para el `page.route` y el `waitForResponse`; la API de preparación y las credenciales de MySQL runner continúan fijadas en `http://127.0.0.1:5005`. Se preservan el control de documento HTML 200, la respuesta API 503 hasta que se observe el error accesible, el reintento 200 posterior, la tabla poblada, tenant A/B y responsive. El plan causal ahora comprueba que el origen del test es igual al origen definido por el entorno Angular; no repite los cuatro casos aprobados por dos JUnit anteriores. Cambios: test, plan de verificación y documentos; sin alterar backend, aplicación, migraciones, datos LIVE ni versión 1.0.0. La nueva ejecución es requisito para el cierre; estado 0/150 certificaciones integrales.


## 2026-12-07 Honduras — Causa raíz del 503 E2E: interceptación del documento frontend

En el escenario aislado de Métodos de pago, `page.route(u => u.pathname === '/metodos-pago')` interceptaba indistintamente **el documento HTML Angular en 127.0.0.1:4200** y el endpoint **API en 127.0.0.1:5005**. La respuesta 503 de Playwright alcanzaba la navegación del frontend y la prueba observaba un 503 sin que Angular pudiera materializar el estado de error. La inspección de los logs [47825552587](https://github.com/solqaryn/Solqaryn/actions/runs/47825552587) confirma 503 simulado y ausencia del título de error; el código establece el cruce de origen. No era evidencia de un fallo 503 del backend LIVE. La publicación [e9f17c73](https://github.com/solqaryn/Solqaryn/commit/e9f17c730c92246210b3ab8ac29d44a97a0a31ad) mantenía la caída pero no limitaba su origen, por lo que su ejecución [47827103506](https://github.com/solqaryn/Solqaryn/actions/runs/47827103506) no se acredita.

Corrección exacta: matcher y `waitForResponse` exigen `url.origin === 'http://127.0.0.1:5005'` y `pathname === '/metodos-pago'`. Se exige explícitamente documento Angular HTTP 200 y contenido HTML, GET API HTTP 503 real para el navegador, visualización del error accesible, ausencia de filas persistidas y recuperación posterior al reintento. Se mantiene la caída de API durante el control, evitando éxitos posteriores que oculten el fallo. Se añade guardia de regresión causal del origen en `verify.py` y se preservan los cuatro JUnit ya verdes; sólo se ejecuta el escenario pendiente de Métodos de pago. Cambian únicamente arnés, verificador y evidencia; no se alteran frontend aplicativo, backend, base de datos, migraciones ni CI coordinada.

Estado de certificación: todavía NO CERTIFICADO. `0/150` rutas integrales hasta completar la matriz y los controles restantes. Rollback: revert exacto del commit; MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras — Recuperación del único escenario E2E fallido de Métodos de pago

[Run 47825552587](https://github.com/solqaryn/Solqaryn/actions/runs/47825552587), SHA `9afc5920291afb8382427fd777ba79571339fef5`: plan causal SUCCESS, JUnit del navegador 1 PASS (`/tallas`) y 1 FAIL (`/metodos-pago`), cierre fail-closed. El navegador confirmó GET HTTP 503 y ruta `/metodos-pago`, pero el estado visual esperado no se materializó. Fuente causante aún no confirmada: una respuesta 200 posterior puede borrar el error de la simulación que fallaba una sola petición. Se corrige el escenario para mantener **todas las respuestas GET en 503** hasta verificar estado de error accesible sin datos obsoletos; sólo después se libera la falla para acreditar el reintento real. Se añade salida diagnóstica de DOM y ruta si no aparece el estado de error, sin eliminar aserciones ni tolerar falsos éxitos.

El verificador de procedencia exige **dos JUnit anteriores auténticos** y su SHA256: `16062870374` con tres casos verdes y `16061114657` con Tallas verde; restringe la nueva ejecución únicamente a Métodos de pago y no repite los cuatro aprobados. El conjunto de cambios se limita al arnés E2E, al workflow del lote y su bitácora; frontend aplicativo, backend, CI general, datos LIVE y migraciones permanecen intactos. No se certifica hasta un cierre verde y revisión de la matriz integral. QA-UI-01: 0/150 rutas con certificación integral. MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras — Recuperación causal de dos escenarios E2E del lote de cinco

La ejecución [47824254673](https://github.com/solqaryn/Solqaryn/actions/runs/47824254673), SHA `a2ea9739211ff8c9faf169e6b6459ad325d535be`, aprobó el Scope Lock y la preparación real de API/MySQL/Angular/Chromium; el navegador ejecutó cinco casos, con 3 PASS (`/colores`, `/marcas`, `/modelos`) y 2 FAIL (`/tallas`, `/metodos-pago`). Artefacto JUnit `16062870374`, digest informado `10fdb4a9e75cbec47db043214e4b786335a627cb3e918ecde3eed2a47d4b1355`. El cierre obligatorio rechazó ese resultado. Tallas exigía la ruta inicial `/dashboard` y observó `/perfil`, fallback definido por `LoginComponent`; se mantiene la exigencia de que la navegación posterior a `/tallas` autorice el acceso real. Métodos de pago no presentó el 503 esperado; se añade espera explícita de la respuesta GET 503 controlada, comprobación de destino protegido y diagnóstico de la causa, sin maquillar la condición.

El verificador causal de recuperación comprueba el informe JUnit auténtico y sus tres casos aprobados, el grafo de jobs y las tres generaciones SHA. El nuevo navegador ejecuta exclusivamente los dos casos fallidos. La fuente de los otros tres escenarios conserva el flujo de login previo; no se cambian aplicación, CI general, backend ni esquemas. Nuevo resultado aún PENDIENTE; QA-UI-01 sigue NO CERTIFICADO 0/150. MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 — Recuperación del YAML de la primera tanda
[47824057615](https://github.com/solqaryn/Solqaryn/actions/runs/47824057615), SHA `1a3e2616da24138895a7e1202090f59fd5bcfac2`, terminó FAILURE sin jobs: la etiqueta `name: Lote QA: ...` contenía un colon sin entrecomillar, causando error de parsing YAML antes del Scope Lock y de los cinco casos. Validación de YAML local confirmó el rechazo y que al entrecomillar se vuelve válido. Se corrige únicamente el nombre del job, la etiqueta de artefacto, el plan causal de recuperación y la documentación, preservando íntegros el código aplicativo, las 13 pruebas unitarias y los cinco casos E2E. La nueva ejecución está pendiente de CI; no se atribuye el fallo a una prueba funcional, porque ninguna se inició. QA-UI-01 sigue NO CERTIFICADO; contador integral sin incremento.


## 2026-12-07 Honduras — Tanda 01/30 de certificación de rutas (cinco catálogos)

Modo QA_MANUAL_OWNER; repositorio `solqaryn/Solqaryn`; rama `qa`; PROJECT_SCOPE_LOCK=STRICT; versión de producto 1.0.0.

Primera tanda solicitada de cinco rutas: `/colores`, `/tallas`, `/marcas`, `/modelos` y `/metodos-pago`. Se conservan los certificados parciales causales de los primeros cuatro; el quinto no tenía cobertura suficiente para cierre. Se detecta en Métodos de pago discordancia del código UI/API (frontend admitía guion y 50 caracteres, backend únicamente letras/números/guion bajo y máximo 40), permisos de acciones capturados una vez en el inicio y ausencia de verificación de resultado en mutaciones. Se corrigen validaciones, permiso reactivo, contexto empresarial y respuestas de create/update/activar/desactivar/eliminar/reordenar, sin suprimir controles del servidor. Trece nuevas pruebas unitarias y cinco casos E2E dirigidos con datos reales en MySQL descartable comprueban formulario, rechazo, recuperación, estados poblados, aislamiento A/B y cuatro resoluciones por ruta; el barrido de 16 resoluciones anteriormente aprobado se preserva por equivalencia cuando corresponda.

Se agrega el Quality Gate dirigido `qa-ui01-first-five.yml` con Scope Lock, plan causal, cinco casos obligatorios y cierre fail-closed; la CI coordinada conserva su regresión de catálogos y añade la nueva suite de Métodos de pago. Cambios de alcance exclusivamente frontend/arnés/CI/documents en `qa`; backend, esquema, migraciones, dependencias, cuentas externas y automatizaciones intactos. El lanzamiento y los resultados deben verificarse en GitHub antes de emitir certificados. Hasta entonces 0/150 rutas integralmente acreditadas; QA-UI-01 NO CERTIFICADO. Documento de seguimiento: [QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md](docs/evidencias/QA_UI_01_LOTE_01_CINCO_RUTAS_2026-12-07.md). Revert del changeset como rollback. MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras: continuidad dirigida de factura certificada
SUCCESS de [47815357982](https://github.com/solqaryn/Solqaryn/actions/runs/47815357982) en QA SHA `9c33bc3479742331ded0330dae7b5b152f7a1113`: plan, suite de 34 casos y cierre obligatorio aprobaron. Artefacto `16058310727`, digest publicado por GitHub `ad3a2425eca0b94b2ccb1a52fdfdc388a4cb37f37da9939383644fcb720e69fc`. Se certifica exclusivamente el alcance unitario simulado de continuidad, no las operaciones externas, estado LIVE poblado ni las 150 rutas integrales. Evidencia: [certificado](docs/evidencias/QA_UI_01_CONTINUIDAD_FACTURA_2026-12-07.md). Cambios documentales, sin despliegue ni nueva prueba. QA-UI-01 integral NO CERTIFICADO. MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-12-07 Honduras: recuperación tenant certificada y tanda agrupada de factura

Modo QA_MANUAL_OWNER; repositorio solqaryn/Solqaryn, rama qa, PROJECT_SCOPE_LOCK=STRICT.

Se confirma SUCCESS de [47754024649](https://github.com/solqaryn/Solqaryn/actions/runs/47754024649), SHA `ad1d1dc03d28dd6fb05ca12196b37476fb0a12de`: 10 jobs aprobados y 16 omitidos según plan. Se certifica exclusivamente la corrección de concurrencia tenant durante navegación protegida. Las 11 pruebas causales están incluidas en 68 pruebas de autoridad/routing. JUnit: 105 pruebas de navegador aprobadas; TRX: 2.722 pruebas backend no clasificadas como Integration aprobadas; 16 informes de 150 rutas suman 2.400 registros responsive PASS. Se descargaron y verificaron los seis artefactos por SHA-256. No se convierten jobs omitidos ni escenarios parciales en certificaciones integrales.

Certificado y alcance: [QA_UI_01_RECUPERACION_TENANT_2026-12-07.md](docs/evidencias/QA_UI_01_RECUPERACION_TENANT_2026-12-07.md).

Se desarrolla una tanda de 34 casos del componente real FacturaViewComponent para continuidad de rutas, lecturas tardías, recuperación, historial, enlaces, impresión pendiente, moneda y reintento de correo. Los servicios de red, SMTP y handoff externo se simulan; no se envían correos reales ni se escriben datos LIVE. Se añade un workflow QA dirigido con Scope Lock, evidencia causal, comprobación de equivalencia y cierre que exige todos los casos aprobados. Las 34 pruebas quedan PENDIENTES de su ejecución nueva. Revisión local: sintaxis TypeScript, YAML, recuento de casos y 10 pruebas del verificador Python aprobadas; Angular no ejecutado localmente.

No cambia código aplicativo, API, esquema, dependencias ni infraestructura. Se conservan los árboles frontend/backend/scripts/.agents del SHA aprobado y las suites anteriores. No se solicita ni ejecuta despliegue. Rollback por revert del changeset nuevo. MAPA_ARQUITECTURA: SIN_CAMBIO.

QA-UI-01 integral permanece NO CERTIFICADO; incremento de rutas integrales: 0. QA-UI-02 sin iniciar. La matriz principal no se altera ni se trunca.

## Historial preservado

El contenido completo anterior de CHANGELOG_AI.md se conserva sin modificación en [CHANGELOG_AI_HISTORICO_ad1d1dc0.md](CHANGELOG_AI_HISTORICO_ad1d1dc0.md), con el mismo blob `4310e4f1378906f6a1d53d4374beaeaae013b924`. Ese archivo mantiene los enlaces a los historiales previos.
