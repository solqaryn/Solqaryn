# QA-UI-01 — Lote 01/30: primeras cinco rutas

## 2026-12-07 — Decisión binaria y cierre formal de la tanda dirigida

**CERTIFICADO: cinco de cinco escenarios funcionales dirigidos del lote 01.**
**NO CERTIFICADO: cierre funcional integral de las cinco rutas y QA-UI-01 completo.**
Se documenta esta decisión usando únicamente evidencia ya ejecutada; no se solicitan ni disparan nuevas pruebas, y el criterio integral no se reduce.

- Rama y operación: `qa`, `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`.
- HEAD con ejecución acreditada: `a186fa62846037e63e3df361c6389d4de550352f`.
- [Run final 47829021855](https://github.com/solqaryn/Solqaryn/actions/runs/47829021855), push/qa, intento 1, completed/SUCCESS, los tres trabajos plan, navegador y required-closure SUCCESS.
- Evidencia final: [JUnit 16062194953](https://github.com/solqaryn/Solqaryn/actions/runs/47829021855/artifacts/16062194953), digest publicado por GitHub `sha256:77f11e169e15be536df7c24cdc3b00e852ea84d211a77121e63a8b9a0691d655`. El log acredita `QA5_ROUTE_PASS=/metodos-pago`, `QA_UI01_BATCH5_BROWSER=PASS approved_prior=4 executed_residual=1 routes=5 omissions=0` y `QA_UI01_BATCH5_CLOSURE=PASS prior=4 recovered=1 routes=5`. El hash del ZIP procede de metadatos de GitHub; esta actualización documental no volvió a descargarlo ni verificó localmente sus bytes.
- Cuatro aprobaciones preservadas por verificación causal de ZIP y jobs: `/colores`, `/marcas`, `/modelos` en [47824254673](https://github.com/solqaryn/Solqaryn/actions/runs/47824254673); `/tallas` en [47825552587](https://github.com/solqaryn/Solqaryn/actions/runs/47825552587). Ambos runs globales permanecen FAILURE históricos por sus casos faltantes y cierres fail-closed; no se contabilizan como runs íntegramente verdes.
- [Cierre CI y responsive 47824061818](https://github.com/solqaryn/Solqaryn/actions/runs/47824061818): SUCCESS en compilación y tests frontend/backend, smoke, cuatro grupos responsive; su SHA `1a3e2616` conserva las correcciones aplicativas de Métodos de pago, mientras los SHAs posteriores modificaron el arnés y la documentación. No atribuir el cierre CI anterior a un nuevo despliegue LIVE.
- [47129802842](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842) certificó lectura y recuperación LIVE autenticada de los cuatro catálogos en el alcance ejercitado. [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) aprobó 16 casos de diálogos locales y cuatro recorridos comerciales, sin convertir el mapa de 334 archivos en 334 consumidores aprobados.

| Ruta | Resultado E2E dirigido acumulado | Certificación integral | Brecha verificable en matriz vigente |
| --- | --- | --- | --- |
| `/colores` | PASS, datos poblados, aislamiento, filtro, detalle y cuatro anchos | NO CERTIFICADA | Reconciliar consumidores aplicables restantes y equivalencia operativa por dependencia |
| `/tallas` | PASS, datos poblados, aislamiento, filtro, detalle y cuatro anchos | NO CERTIFICADA | Reconciliar consumidores aplicables restantes y equivalencia operativa por dependencia |
| `/marcas` | PASS, datos poblados, aislamiento, filtro, detalle y cuatro anchos | NO CERTIFICADA | Reconciliar consumidores aplicables restantes y equivalencia operativa por dependencia |
| `/modelos` | PASS, datos poblados, aislamiento, filtro, detalle y cuatro anchos | NO CERTIFICADA | Reconciliar consumidor por marca y demás dependencias aplicables, especialmente selectores derivados |
| `/metodos-pago` | PASS, GET 503 y recuperación, filtro, datos poblados, vista, validación, cancelación, A/B y cuatro anchos | NO CERTIFICADA | La evidencia actual no acredita integralmente desde UI edición, activación/desactivación, eliminación, reordenamiento, denegaciones RBAC granulares y equivalencia desplegada |

Las cuatro rutas de catálogo comparten un componente Angular y su alta/edición/consulta se realizan en modales, no mediante subrutas adicionales. No se presume que un E2E de sólo lectura certifique sus consumidores transversales ni que 13 unitarias y un E2E dirigido de Métodos de pago certifiquen todas sus operaciones UI reales. La matriz `QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md` sigue siendo la fuente de criterio integral. **Contador integral: 0/150** hasta que esas brechas se acrediten o se demuestre documentalmente que no aplican; no alterar el criterio para imprimir un certificado.

**Cambios de esta acta:** exclusivamente trazabilidad y documentación; sin aplicación, migraciones, pruebas nuevas, workflows, datos, IAM, proveedor, despliegue o automatización. Cualquier corrección de esta acta se revierte con el commit documental que la publica. `MAPA_ARQUITECTURA: SIN_CAMBIO`.


**Fecha:** 2026-12-07, America/Tegucigalpa.
**Repositorio y alcance:** `solqaryn/Solqaryn`, `qa`, `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`.
**Versión de producto:** `1.0.0`. **Dato de progreso al preparar esta tanda:** `0/150` rutas con certificación integral.

## Inventario de las cinco rutas y su evidencia

| Ruta | Escenarios previos conservados | Nueva cobertura y condición de cierre | Estado inicial |
| --- | --- | --- | --- |
| `/colores` | CRUD, vacío, filtros, recuperación, roles, A/B, 16 anchos, diálogos, producto variante y lectura LIVE en alcance ejercitado | Revalidación integrada de registro propio poblado, filtro, detalle, aislamiento y cuatro dimensiones; reconciliar consumidores aplicables | NO CERTIFICADA integral |
| `/tallas` | Mismos controles aprobados, incluido tamaño mínimo de un carácter | Revalidación integrada; reconciliar consumidores aplicables | NO CERTIFICADA integral |
| `/marcas` | Mismos controles, modelos dependientes, restricciones e identidad LIVE | Revalidación integrada con datos propios/ajenos; reconciliar consumidores aplicables | NO CERTIFICADA integral |
| `/modelos` | Mismos controles y dependencia de marca activa, local/LIVE | Revalidación integrada de marca persistida, dato poblado, filtro, detalle y A/B; reconciliar consumidores aplicables | NO CERTIFICADA integral |
| `/metodos-pago` | Comprobación de routing/permiso y regresión comercial parcial | Corrección de código y autoridad; 13 pruebas unitarias, E2E de recuperación 503, datos reales, filtros, modal, validación, cancelación, API propia/ajena/anónima y responsive; faltan otras operaciones para cierre integral | NO CERTIFICADA integral |

## Defectos confirmados y corrección

1. Contrato UI/API de código de método de pago incompatible: 50 y guiones admitidos en la UI frente a máximo 40, caracteres alfanuméricos y `_` en el backend. El formulario ahora valida el mismo subconjunto seguro.
2. Los botones de Métodos de pago conservaban un booleano de permisos del inicio, incluso si el backend revocaba permisos durante la sesión. Pasan a derivarse del permiso runtime reactivo.
3. Mutaciones interpretadas como éxito sin comprobar `success=true` ni el documento y estado devueltos. Se exige respuesta coherente y relectura; los mensajes no aseguran éxito cuando el servidor rechaza.
4. Lecturas y confirmaciones podían extenderse a un contexto empresarial obsoleto. Se liga el listado/editor a la sesión empresarial verificada y se rechazan respuestas anteriores.

No se alteran rutas Angular, controladores backend, esquemas, roles, migraciones o datos LIVE. Las pruebas de negocio usan MySQL descartable y credenciales generadas por el runner QA.

## Recuperación del parser YAML
El primer intento [47824057615](https://github.com/solqaryn/Solqaryn/actions/runs/47824057615) sobre `1a3e2616da24138895a7e1202090f59fd5bcfac2` terminó FAILURE sin trabajos iniciados. Causa verificada: dos puntos sin comillas en el nombre del trabajo del workflow; el parser YAML rechazó el archivo antes de ejecutar plan o navegador. La corrección conserva todos los casos funcionales y el cambio frontend, actualiza la procedencia para demostrar el intento fallido y publica de nuevo exclusivamente el workflow afectado. La nueva ejecución permanece sin certificado hasta resultar aprobada.

## Recuperación E2E con tres pruebas conservadas
[Run 47824254673](https://github.com/solqaryn/Solqaryn/actions/runs/47824254673) sobre `a2ea9739`: plan PASS; navegador 3/5 PASS; cierre FAIL correctamente. Los resultados de `/colores`, `/marcas` y `/modelos` ya aprobaron la lectura poblada, aislamiento A/B y cuatro anchos en MySQL descartable. `/tallas` falló por esperar exclusivamente `/dashboard` al autenticar, mientras el login redirigió a `/perfil` cuando no seleccionó ruta inicial, comportamiento documentado en su código; se exige navegar después realmente a `/tallas` con permiso. `/metodos-pago` no alcanzó el aviso 503: el arnés ahora acredita que el GET recibió efectivamente el 503 y publica la ruta de navegación para distinguir petición ausente/guardia de error de pantalla. No se afirma todavía que el producto funcione si el control falla.

Tres casos verdes preservados mediante JUnit auténtico de artefacto `16062870374`, digest SHA-256 `10fdb4a9e75cbec47db043214e4b786335a627cb3e918ecde3eed2a47d4b1355`. La recuperación selecciona únicamente Tallas y Métodos de pago con `--grep`; el plan valida el ZIP y el grafo de jobs, sin relanzar `/colores`, `/marcas`, `/modelos`. Cierre binario del lote aún PENDIENTE. QA-UI-01 integral NO CERTIFICADO, contador 0/150.

## Recuperación del último escenario pendiente — Métodos de pago

La ejecución [47825552587](https://github.com/solqaryn/Solqaryn/actions/runs/47825552587) sobre `9afc5920` terminó FAILURE con Scope Lock PASS, Tallas PASS y Métodos de pago FAIL. El caso de métodos acreditó GET 503 y navegación protegida `/metodos-pago`, pero no vio el estado de error; el cierre obligatorio rechazó correctamente el conjunto. Informe JUnit `16061114657`, SHA-256 `cc68fbce77837ac31bd283dcde26d89f83e343297053df5310f3ae65778cc684`.

La recuperación **no reejecuta los cuatro casos aprobados**. Su plan verifica los dos artefactos firmados por digest, el historial de SHAs y el cierre previo. El único caso reejecutado conserva todos los controles y mantiene una caída HTTP 503 para toda consulta GET mientras valida mensaje accesible y ausencia de registros obsoletos. Únicamente tras ello libera la falla y exige reintento efectivo, listado poblado, aislamiento A/B, filtros, detalle, formularios y las cuatro resoluciones. Si vuelve a fallar, registra URL, alertas, número de intercepciones y texto de pantalla para diagnosticar el defecto exacto sin relajar la prueba.

**Certificación integral:** ninguna ruta nueva hasta acreditar los escenarios pendientes de la matriz, permisos y consumidores aplicables. `QA-UI-01` permanece **NO CERTIFICADO**.

## Diagnóstico definitivo — interceptación de frontend en vez de API

En el escenario de recuperación, la expresión `u.pathname === '/metodos-pago'` estaba capturando también `http://127.0.0.1:4200/metodos-pago` (documento HTML), aunque el control pretendía limitarse a `http://127.0.0.1:5005/metodos-pago` (API). Por eso podía registrar un 503 sin que Angular hubiese cargado la pantalla. Esto explica la observación del log [47825552587](https://github.com/solqaryn/Solqaryn/actions/runs/47825552587), sin atribuirla incorrectamente a un error funcional del backend.

La corrección exige dos identidades simultáneas: **navegación del frontend HTTP 200 `text/html`** y **respuesta API GET 503**. Solamente esta última se intercepta, hasta comprobar el mensaje de error accesible y la ausencia de datos obsoletos; después se libera la caída para validar la recarga del servidor. El plan causal verifica el guardia exacto de origen y conserva los artefactos previos de cuatro pruebas aprobadas. No se crea una cuarta prueba redundante ni se rebaja ninguna aserción.

La ejecución [47827103506](https://github.com/solqaryn/Solqaryn/actions/runs/47827103506) corresponde a un intento ya publicado antes de identificar la captura cruzada de origen: su resultado no acredita el escenario. No emitir certificado integral hasta comprobar el nuevo JUnit y todas las obligaciones de la ruta.

## Cierre del segundo problema de origen — `localhost` del frontend

El intento [47827395980](https://github.com/solqaryn/Solqaryn/actions/runs/47827395980) terminó FAILED: el documento Angular se cargó, pero `page.waitForResponse` nunca recibió el 503 esperado y el interceptor reportó cero intervenciones. La fuente de desarrollo `frontend/src/environments/environment.ts` define `apiUrl: 'http://localhost:5005'`, mientras el primer filtro corregido buscaba `http://127.0.0.1:5005`. Son hosts distintos para Playwright aunque apunten al mismo backend local. **El fallo era del arnés de prueba y no constituye una falla demostrada del backend.**

La prueba pendiente ahora usa exactamente `http://localhost:5005/metodos-pago` para interceptar y comprobar 503. Se conserva `http://127.0.0.1:5005` para los contextos API directos del runner, sin mezclar ambas responsabilidades. El verificador causal compara explícitamente la URL con la declaración de Angular, preserva los cuatro casos previos aprobados e impide cierre si la recuperación del quinto no aprueba. QA-UI-01 continúa abierto; no se declara certificación integral por este cambio de prueba.

## Cierre estricto de este lote

El workflow `QA - Primera tanda de cinco rutas` exige: plan Scope Lock e identidad, un JUnit con cinco nombres únicos exactos y sin fallos/errores/skips, y cierre obligatorio. La CI coordinada ejecuta los 13 casos unitarios junto a las regresiones de catálogos, compilación y el barrido aplicable.

**No contabilizar ninguna ruta completa** por aprobar sólo el barrido visual o los cinco E2E dirigidos. Tras los resultados, reconciliar estados de cada ruta, autorización efectiva, operaciones CRUD, dependencias/consumidores, datos desplegados aplicables y las otras doce resoluciones conservadas. Marcar `CERTIFICADA` de forma binaria sólo cuando la matriz detallada demuestre que no hay operaciones/estados aplicables pendientes.

Fuentes previas: [CI catálogos 46724093407](https://github.com/solqaryn/Solqaryn/actions/runs/46724093407), [RBAC 46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627), [diálogos/consumidores 46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397), [LIVE autenticada 47129802842](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842) y [barrido 47754024649](https://github.com/solqaryn/Solqaryn/actions/runs/47754024649). Estas evidencias se conservan con el alcance realmente ejercitado, no se convierten automáticamente en certificación integral del HEAD nuevo.

**Otros lotes:** los restantes 145 identificadores están registrados en `frontend/src/app/testing/qa-responsive-catalog.ts` y `QA_UI_01_MATRIZ_ESTADOS_2026-11-30.md`; no se inician fuera de QA-UI-01 hasta cerrar esta primera tanda. No iniciar QA-UI-02. MAPA_ARQUITECTURA: SIN_CAMBIO.
