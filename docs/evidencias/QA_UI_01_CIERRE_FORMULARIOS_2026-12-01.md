# QA-UI-01: segunda validación de diez formularios

Alcance exclusivo: alta y edición de clientes, proveedores, categorías, sucursales y tipos de cliente. La primera validación del commit `d9977cac` aprobó [Chromium 46567917792](https://github.com/solqaryn/Solqaryn/actions/runs/46567917792) con 40 escenarios dirigidos y [CI 46567917745](https://github.com/solqaryn/Solqaryn/actions/runs/46567917745). Las pruebas ya incorporadas cubren rechazo, bloqueo, recuperación y descarte; esa evidencia no basta para certificar el guardado.

La segunda corrida añade alta y edición desde Chromium con diálogo real, lectura nueva del registro, rechazo de alta y edición por un rol lector autenticado, certeza de que una edición no autorizada no cambió el registro y ausencia del registro en las lecturas autorizadas de una segunda empresa. Solo corre con la API real y MySQL descartable de GitHub Actions en `qa`, sin accesos externos ni datos de negocio. Las dependencias como crédito y carga de imágenes se comprueban por su alcance específico, sin extender el certificado a operaciones que esta corrida no ejerce.

## Reconciliación — 2026-12-01

[Chromium 46641192018](https://github.com/solqaryn/Solqaryn/actions/runs/46641192018), SHA `b0104b60`: aprobaron 40/40 escenarios dirigidos de los diez formularios y 20/20 pruebas por familia de alta y edición real (5 familias x 4 grupos), incluida lectura persistida y rechazo de escritura al lector. El fallo único de cada grupo corresponde al aislamiento de Centros de costo del cierre 4+8, no a estos formularios. Se acredita el alcance ejercitado, no la totalidad de estados dependientes ni una instalación desplegada. CI nuevo pendiente tras corrección V10.

## Certificación de los escenarios ejercitados — 2026-12-01

[Chromium 46651161847, intento 2](https://github.com/solqaryn/Solqaryn/actions/runs/46651161847/attempts/2), SHA `72bca517`: 316/316 global, incluidos los 40/40 escenarios dirigidos de los diez formularios y las 20/20 pruebas de alta y edición por familia, confirmadas en logs de los cuatro grupos (142655413674, 142694438187, 142655413698, 142655413181). Certificados los recorridos efectivamente ejercitados, con persistencia MySQL descartable, permisos del lector y ausencia del registro en el listado de B. `d7be96c4` sólo modifica fixture V8 y documentación; conserva esta evidencia. Las dependencias y operaciones no ejercitadas siguen pendientes; no se certifica instalación servida ni QA-UI-01 integral.

## Dependencias adicionales del editor

Se amplía la prueba real de las cinco familias con GET y PUT cruzados directos (no sólo ausencia en el listado). Categorías, sucursales y proveedores verifican galería recién creada vacía, rechazo de lectura ajena y rechazo de escritura por lector, sin llamadas a almacenamiento externo. En el editor de cliente se ejercitan desde Chromium la creación y edición de la política de crédito, bloqueo/liberación y autorización/revocación de excepción, con diálogos reales y lectura persistida, rechazo de permisos y comprobación geométrica. Las cargas reales de imágenes no se sustituyen por este ensayo de API vacío. Resultados nuevos pendientes de CI causal; no se declara certificado integral hasta reconciliar cada dependencia.

## Corrección de acceso directo a crédito — 2026-12-01

Barrido 46670138655: los dos grupos que ejecutaron Chromium reprodujeron HTTP 200 para la consulta por identificador de política de crédito de A desde B. Se conserva la evidencia de los otros cuatro formularios aprobados y se corrige la propiedad derivada del cliente en persistencia, bloqueo y escritura; se exige 404 en GET/PUT ajeno y acciones de bloqueo/excepción, lista ajena vacía y 403 para mutación de lector. Pendiente resultado de regresión causal; no se modifica ninguna aserción aprobada de las otras familias.


## Certificación de dependencias adicionales y corrección de crédito — 2026-12-01

[barrido 46689240918](https://github.com/solqaryn/Solqaryn/actions/runs/46689240918) SUCCESS sobre `ae2437e5376a65118043f43c154a72fb6a39b564`: 82/82 en cada grupo, 328/328 totales; jobs 142791938902 (320–390), 142791938575 (412–480), 142791938030 (768–1440), 142791938595 (1920–2560). Los tres escenarios de cierre residual de compras, ventas y devolución de cliente aprobaron 12/12; cierre 4+8 4/4, altas/ediciones por familia 20/20, estados de los diez formularios 40/40. CI [46689241061](https://github.com/solqaryn/Solqaryn/actions/runs/46689241061) SUCCESS, backend 2688/2688 sin omitidas (job 142791718550), frontend SUCCESS, Scope Lock PASS (job 142791719226). [Certificación viva 46689241301](https://github.com/solqaryn/Solqaryn/actions/runs/46689241301) SUCCESS en disponibilidad, aislamiento y smoke; no acredita despliegue del nuevo runtime. Run anterior [46685392997](https://github.com/solqaryn/Solqaryn/actions/runs/46685392997) CANCELLED.

**CERTIFICADOS los escenarios adicionales ejercitados:** cinco familias, 20/20 recorridos de alta/edición y 40/40 estados dirigidos. GET/PUT cruzados, denegación de mutaciones al lector, galerías nuevas vacías (sin llamadas a almacenamiento externo), política de crédito de cliente con alta/edición, bloqueo/liberación y excepción/revocación desde Chromium y lectura persistida. El rechazo HTTP 404 de acceso de B al crédito de A, HTTP 403 del lector y conservación de datos propios quedan acreditados. Se conserva la distinción entre galería vacía y carga real de imágenes, y entre pruebas CI y operación desplegada. No cerrar otros estados o permisos no ejercitados ni declarar QA-UI-01 integralmente certificado.
