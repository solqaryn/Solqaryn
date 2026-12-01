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
