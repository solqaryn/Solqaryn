## 2026-12-06 Honduras — Recuperación de lectura acreditada; desarrollo agrupado de facturación

En SHA `55fab6040ddc6b6e3bd961b14c3773f0a549f13a`, [47697228663](https://github.com/solqaryn/Solqaryn/actions/runs/47697228663) y [47697228621](https://github.com/solqaryn/Solqaryn/actions/runs/47697228621) concluyeron SUCCESS. La primera ejecución acredita recuperación de lectura, 404/403/503, seis respuestas inconsistentes, 16 resoluciones y cero escrituras de negocio; JUnit [16007583962](https://github.com/solqaryn/Solqaryn/actions/runs/47697228663/artifacts/16007583962) con digest publicado por GitHub `7014863498b3769ae1cb22d9556cec4b53630d614255ecd29d0b8ab4e976569b`. Conservadas las evidencias de titularidad, pagos y exportación de sus SHA causales.

Desarrollo agrupado: moneda persistida en vista, detalle de cobro, siete perfiles QuestPDF y mensajes de correo/WhatsApp, sin conversiones ni cambios de importe. Se corrige reutilización de ruta de factura y pagos, se cancelan suscripciones del documento previo, se limpian paneles/estados, se comprueba cabecera PDF antes de descargar o imprimir, se protege ventana pendiente y se corrige la medida POS58. Historial de envíos y pagos, catálogo de cobro y estado SMTP distinguen carga, error, ausencia y recuperación; correo no presenta un rechazo como éxito y conserva la clave de reintento en memoria para el mismo usuario, empresa, destinatario y documento. Preparación y revocación de enlaces se excluyen mutuamente; se evita compartir enlaces vencidos o no HTTPS. Se mantiene el contrato RBAC y la API existentes. No se añade caso de prueba, workflow, migración, proveedor ni dependencia; no se modifica configuración de infraestructura o datos LIVE. Se consultaron referencias Impeccable y Humanizer fijadas en el registro, sin ejecutar scripts externos. Mapa de arquitectura sin cambio; rollback mediante revert. Este changeset se prepara para publicación en QA y activación de su CI coordinado por autorización expresa del propietario. No está todavía compilado, desplegado ni certificado. Proveedor externo, emisión fiscal real, entrega SMTP real, impresión física, equivalencia poblada LIVE y demás controles del registro continúan pendientes. La idempotencia SMTP del servidor sigue limitada al caché vigente; no se garantiza entrega exactamente una vez ante reinicio. QA-UI-01 integral NO CERTIFICADO; no se declara cierre de los otros puntos. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-06 Honduras — Titularidad de factura certificada; siguiente lectura segura

[Run 47696123916](https://github.com/solqaryn/Solqaryn/actions/runs/47696123916), SHA `9d18a12b32481f72a416c6d8d6e89624f55e1b04`: plan 146229390309, navegador 146229507164 y cierre 146230520947 SUCCESS. [JUnit 16006767865](https://github.com/solqaryn/Solqaryn/actions/runs/47696123916/artifacts/16006767865) descargado, SHA-256 `f9815d351616d0638ab3ff11f2839a3d235ca8fb88f488f7d731bff9ace8b733` verificado localmente, 1 caso, cero fallos/errores/omisiones. Guard anónimo sin intención ni peticiones de negocio, lector real, factura ajena 404, propia 200, acciones ocultas, guard de pagos, aislamiento, restauración e integridad PASS. El plan acredita las siete descargas y 32 comprobaciones responsive anteriores sin repetirlas. Los dos intentos fallidos anteriores quedan resueltos en ese alcance. Certificación causal del alcance ejercitado; no de la ruta integral.

Siguiente brecha: factura-view dejaba una pantalla sin explicación ante error de lectura y aceptaba el objeto de respuesta sin validar identidad/estructura. Se incorpora carga segura cancelable al destruir el componente, estado de error accesible con reintento, mensaje indistinguible para 403/404, rechazo de respuestas inconsistentes y ocultación de acciones cuando falta factura válida. E2E dirigido: 404 real de API, 503 y 403 controlados, carga, seis respuestas corruptas obtenidas sobre lectura real, recuperación real sin recargar por botón/teclado, 16 resoluciones de error, saldo y detalles intactos y cero escrituras de negocio. Se preservan los controles de RBAC del servidor. Impacto: frontend factura-view (TS, HTML, SCSS), QA dirigido, evidencia y changelog; sin cambio de API/DTO, backend, esquema, IAM, proveedor, infraestructura, LIVE ni arquitectura. Se conserva la documentación histórica con su SHA; el cambio aplicativo exige la regresión general automática que corresponda y la prueba nueva. Referencias originales Impeccable y Humanizer verificadas en pins registrados, sin ejecución de scripts externos; PRODUCT.md y DESIGN.md ausentes, se preservan tokens y patrón visual existente. Moneda no HNL requiere corrección conjunta con QuestPDF; quedan pendientes asimismo cambio de parámetros en instancia reutilizada, impresión física, operaciones externas/fiscales y equivalencia poblada LIVE. No se incrementa el recuento binario de rutas integrales. Revisión estática; nueva prueba pendiente de ejecutar. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-06 Honduras — Recuperación del guard anónimo en el residual de factura

[Run 47445587001](https://github.com/solqaryn/Solqaryn/actions/runs/47445587001), SHA `97d828f86e4136e76d2e1a50b2717a3f73bd60a7`: plan 145434099304 PASS, navegador 145434263357 FAIL antes de autenticar el lector, cierre 145435914812 FAIL por dependencia. [JUnit 15898439617](https://github.com/solqaryn/Solqaryn/actions/runs/47445587001/artifacts/15898439617) descargado y SHA-256 local comprobado `880a4d1865e04a5f684606b37acd3afe3d72281d296fa8640ad8d1913acbc336`; 1 fallo, 0 errores/omisiones, sin marcadores funcionales de navegador. Causa confirmada: `playwright.qa-responsive.config.ts` precarga la intención de empresa 1, mientras el residual entró directamente a login sin invocar authGuard. El helper compartido exige ahora navegación anónima a la factura protegida, redirección real a login, intención ausente y cero peticiones de negocio antes del login auténtico y tenant gate. Se conserva la comprobación estricta y toda la cobertura de titularidad, RBAC y restauración de fixture. Se añade verificación del segundo intento fallido, su JUnit, SHA, jobs, pasos y delta exacto; las siete descargas, 32 comprobaciones responsive y evidencias anteriores se mantienen, sin repetición. Revisión estática de la corrección y validación local de ambos JUnit históricos; ejecución residual pendiente. Sin cambios de código aplicativo, permisos, API, DTO, migraciones, infraestructura, arquitectura ni datos LIVE. Rollback mediante revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación dirigida de titularidad de factura

[Run 47444379526](https://github.com/solqaryn/Solqaryn/actions/runs/47444379526), SHA `592e1d0f4855f9c06b4093371ab1995e46933fe8`: plan 145429974335 PASS, navegador 145430135407 FAIL en línea 258, cierre 145431646663 FAIL por dependencia. [JUnit 15898358850](https://github.com/solqaryn/Solqaryn/actions/runs/47444379526/artifacts/15898358850) descargado y SHA-256 comprobado `4d02b2dad977a5ed681c4aa47ee82c5dca61796d95c483e999d50a0673017aa1`; 1 fallo, cero errores/omisiones. El JUnit acredita carga, detalle, líneas, total, siete PDF, recuperación, seguridad documental, 32 combinaciones A4/POS80 e historial/navegación/preferencia. FacturaRepository restringe al no administrador por vendedor, generador o creador de venta. El 404 de factura ajena al lector es correcto. Se divide E2E y se selecciona exclusivamente residual mediante grep de título: lector sin titularidad recibe 404 sin documento; se asigna temporalmente GeneradaPorUsuarioId del fixture al lector exclusivamente en MySQL descartable, lectura 200, acciones ocultas, guard de pagos, aislamiento, restauración exacta en finally y saldo/detalle intactos. Se verifica SHA, jobs, pasos, JUnit fallido y marcadores previos; no se repiten PDF ni resoluciones aprobados. Se reconstruye solo entorno necesario. Revisión estática; residual pendiente. Sin cambios de aplicación, API, DTO, RBAC, esquema, infraestructura ni datos LIVE. Revert como rollback. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — CERTIFICADO alcance ejercitado de pagos online; siguiente vista de factura

[Run 47434153659](https://github.com/solqaryn/Solqaryn/actions/runs/47434153659), SHA `8443281dcf04fe5b3d4f5de706f414fafd686552`, intento 1 SUCCESS: plan 145394883842, navegador 145395062461 y cierre 145397204750 SUCCESS. [JUnit 15895092644](https://github.com/solqaryn/Solqaryn/actions/runs/47434153659/artifacts/15895092644) descargado y verificado localmente: SHA-256 `2f48d4855bc5c74e13b4a46ac5ab6909bffa1f867bccd4e31a2d364749ed0773`, 1 caso, cero fallos/errores/omisiones. Moneda readonly e ineditable, cuatro montos inválidos, proveedor no configurado sin escritura, tres estados sintéticos persistidos en MySQL descartable, cuatro filtros, HTTPS, transporte y cuatro respuestas corruptas, 16 resoluciones, guard lector, aislamiento A/B y saldo intacto: PASS. [Cierre coordinado 47432571639](https://github.com/solqaryn/Solqaryn/actions/runs/47432571639), SHA `17e8463f1582908523d44e5c28bfbd9cdcf19ac7`, SUCCESS con diez jobs aprobados y dieciséis omitidos según plan; frontend/backend, higiene, cuatro grupos responsive, smoke y cierre aprobados. Equivalencia de aplicación probada por delta exclusivamente de QA y evidencia. No se acredita transacción externa exitosa, proveedor operativo ni estados poblados LIVE. Las rutas integrales permanecen NO CERTIFICADAS.

Siguiente alcance elegido: `/facturas/:id`, dependencia directa de pagos. Se incorpora caso dirigido sobre factura real de fixture y MySQL descartable: lectura persistida, carga, líneas y total, siete perfiles de papel reales con catálogo, siete descargas desde UI con bytes iguales a respuesta HTTP, MediaBox y encabezados privados, rechazo de formato desconocido y error de descarga con reintento, 32 comprobaciones responsive A4/POS80, preferencia persistida, historial de envíos en lectura, navegación a pagos y regreso, perfiles administrador/lector/sin permiso y empresa ajena, saldo intacto. Las descargas pueden generar auditoría local; no se ejercita envío SMTP/WhatsApp, revocación, emisión fiscal ni impresión física; no se accede a proveedor externo ni se modifica LIVE. Se conserva la aplicación y todas las suites aprobadas; se exige el JUnit nuevo y se reconstruye solo el entorno necesario. El componente aún requiere revisar estados de error de lectura y moneda no HNL (la plantilla usa L. fijo); no se declaran certificados. Se mantiene QA-UI-01 integral NO CERTIFICADO, QA-UI-02 sin iniciar. Revisión de impacto: solo pruebas QA, documentación y nuevo workflow; sin cambios de API/DTO, esquema, RBAC, frontend aplicativo, backend, infraestructura o arquitectura. Revert del changeset como rollback. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación de aserción de moneda online

[Run 47432571444](https://github.com/solqaryn/Solqaryn/actions/runs/47432571444), SHA `17e8463f1582908523d44e5c28bfbd9cdcf19ac7`: plan 145389375214 PASS, job 145389510929 falló exclusivamente en `Ejecutar exclusivamente pagos online`, cierre 145391318581 FAIL por dependencia. Backend dirigido 9/9 y frontend dirigido 9/9 (2 archivos) PASS; compilaciones, bootstrap descartable y Chromium PASS. [JUnit 15894695583](https://github.com/solqaryn/Solqaryn/actions/runs/47432571444/artifacts/15894695583) descargado y verificado localmente: SHA-256 `89034d7497ed4cc6ba318e4c35bfb4331e5ecbfe1ad6b51bfeb940279c61ad2a`, 1 caso, 1 fallo, 0 errores/omisiones. El login y tenant administrador aprobaron. Angular Material representa el atributo booleano readonly como `readonly="true"`; la aserción esperaba cadena vacía, sin defecto acreditado en el componente. Se comprueban ahora la propiedad DOM readOnly, habilitación e imposibilidad real de editar, con marcador obligatorio nuevo. Se fija el intento fallido, evidencia JUnit, jobs, pasos aprobados, delta exacto y equivalencia de árboles de aplicación. No se repiten las unitarias aprobadas; se reconstruye el entorno descartable necesario y se ejecuta exclusivamente el caso E2E fallido y su cierre. El resto de escenarios y marcadores se conserva. No hay cambios de frontend aplicativo, backend, esquema, contratos, permisos, infraestructura, proveedor ni datos LIVE. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — QA-UI-01: pagos online, filtros y recuperación

Siguiente brecha concreta tras [cobro manual aprobado 47429236207](https://github.com/solqaryn/Solqaryn/actions/runs/47429236207). El dominio y la restricción MySQL admiten solo estados 1, 2 y 3, pero el selector exponía también 4 y 5; se limita a los tres estados persistibles. Se rechazan fracciones inferiores al centavo antes de iniciar y respuestas de listado con filas nulas, duplicadas, empresa/factura distinta o estado fuera del contrato. Nueva prueba dirigida: proveedor demo no registrado (rechazo real sin escritura), historial sintético de tres filas exclusivamente en MySQL descartable, lecturas reales API y navegador, cuatro filtros, enlaces HTTPS sin navegación externa, transporte/recuperación y cuatro respuestas inconsistentes, 16 anchos, aislamiento A/B y lector sin escritura ni acceso directo; factura sin cambios. Pruebas unitarias dirigidas de frontend y proveedor simulado ya existente en backend; no constituyen una transacción externa exitosa. No se instala/configura proveedor comercial, no se usan credenciales reales ni datos LIVE, no se cambia esquema ni RBAC ni contrato HTTP. Revisión de impacto: consumidor único factura/pagos; no afecta acciones del cobro manual, servicios backend, infraestructura ni arquitectura. Regresión unitaria del componente compartido y verificación causal del JUnit aprobado; rollback mediante revert. La prueba nueva está pendiente. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — CERTIFICADO alcance ejercitado de cobro manual desde formulario

[Run 47429236207](https://github.com/solqaryn/Solqaryn/actions/runs/47429236207), SHA `13325805bf3c83618e1e324790a3a329186038e3`, intento 1 SUCCESS: plan 145377846207, navegador 145378022659 y cierre 145380366301 SUCCESS. Scope Lock y verificación causal PASS; compilación frontend/backend, MySQL descartable y Chromium PASS. [JUnit 15893016971](https://github.com/solqaryn/Solqaryn/actions/runs/47429236207/artifacts/15893016971) descargado y comprobado: SHA-256 `faa1b36ae4bc7e64250454b6aaba430155213f2ef7d9ec33f40c9f4d9fedf64e`, 1 caso, 0 fallos, 0 errores, 0 omitidos. Marcadores de login y tenant real administrador/lector, monto inválido, 16 resoluciones, respuesta perdida después de persistir exactamente un cobro, recuperación automática con la misma clave sin duplicados, cobro total y exclusión CxC, cancelación sin POST, anulación con un POST y restauración de saldo/proyección, guard lector sin solicitudes de negocio: PASS. Se resuelve el run fallido 47426714828. Conservadas las evidencias anteriores, sin escrituras LIVE ni checkout externo. La ruta `/facturas/1/pagos` conserva pendientes de estados internos y operaciones no ejercitadas, incluido el flujo online; `/cuentas-por-cobrar` conserva escenarios poblados LIVE no ejecutados, perfiles y dependencias restantes. Recuento binario integral sin incremento; QA-UI-01 NO CERTIFICADO, QA-UI-02 sin iniciar. Este changeset es documental, sin cambios en arquitectura, aplicación, pruebas, workflows ni persistencia. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación causal del formulario de cobros

[Run 47426714828](https://github.com/solqaryn/Solqaryn/actions/runs/47426714828), SHA `1a5c42c5e4d8326626ebcd6f445b6b1e93a0da05`: el log del job 145369031783 acredita PROJECT SCOPE GATE OK; falló después `git diff --check` por una línea vacía al final de este documento de evidencia. El navegador 145369186242 quedó omitido y el cierre 145369183683 falló por dependencia. Se elimina el EOF sobrante y se fija el padre fallido exacto, su padre aprobado, sus jobs y los conjuntos exactos de archivos original, correctivo y acumulado. Se conservan los controles de equivalencia y el informe LIVE autenticado anterior; se añade comprobación del diff correctivo además del acumulado. Sin cambios en código aplicativo, pruebas del navegador, permisos, contratos, infraestructura ni datos LIVE. Nueva ejecución exclusivamente del formulario sobre MySQL descartable; resultado pendiente. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar. Rollback mediante revert revisado.

## 2026-12-04 Honduras — CERTIFICADO alcance LIVE ejercitado de CxC; cobros desde formulario

[Run 47424744479](https://github.com/solqaryn/Solqaryn/actions/runs/47424744479), SHA `d5a36a79a4a092f598b1c6fb8e3d3320a28fb704`, intento 1 SUCCESS: plan 145362189580, navegador 145362350249 y cierre 145364174895 SUCCESS. [Informe 15889498452](https://github.com/solqaryn/Solqaryn/actions/runs/47424744479/artifacts/15889498452) descargado y comprobado localmente: SHA-256 `6287ef45a1f6dea0edfa711b9bd74c956bb4c58f9b86d49feb3069f1d1024f20`. Identidad estable backend dd0eae0a/frontend d5a36a79, cuenta QA autenticada, rechazo de transporte/envelope/estructura/fila nula, recarga y actualización PASS, 16 anchos de error y 16 de recuperación; cero escrituras de negocio. population=EMPTY, duplicate/balance/cancelled/detail/paymentLink=NOT_RUN_NO_RECORDS. Se conserva el E2E poblado aprobado 47423212798, sin declarar equivalencia de registros poblados LIVE.

Siguiente alcance: /facturas/:id/pagos, dependencia directa de CxC. El E2E previo ejercitó mutaciones mediante API, no envío mediante formulario. Se agrega una prueba nueva y aislada: factura real del fixture y método activo acreditado, selección real del método, monto cero/negativo bloqueado, 16 anchos con formulario e historial, cobro parcial desde UI con respuesta perdida después de persistir, misma clave de recuperación automática al recargar, conteo de pagos sin duplicación, cobro total desde UI y exclusión del listado CxC, cancelación de diálogo sin POST, anulación con motivo por UI, saldo e historial persistidos y reaparición en CxC, guard directo de perfil lector. No se inicia checkout externo, no se altera proveedor real, permisos, contratos, código aplicativo, infraestructura ni datos LIVE; solo MySQL descartable con los guards existentes. Se reutiliza el arnés aprobado de preparación y autenticación, se conserva el E2E anterior intacto y se verifica causalmente el informe LIVE autenticado. El nuevo workflow se activa únicamente por su propio archivo en qa y exige plan, navegador y cierre. Revisión estática previa; prueba nueva pendiente de ejecución. Se elige el formulario por la brecha concreta de cobertura. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — CERTIFICADO el alcance funcional ejercitado de CxC; equivalencia LIVE dirigida

[Run 47423212798](https://github.com/solqaryn/Solqaryn/actions/runs/47423212798), SHA `dd0eae0a84227484a95da13cbccab1b8f3a0d9bf`, intento 1 SUCCESS: plan 145356884282, navegador 145357047244, cierre CxC 145359114720 y cierre coordinado 145359163270 SUCCESS. 18 jobs omitidos según el plan; se preservan cinco gates aprobados de 47417083175. Logs y [JUnit 15889856875](https://github.com/solqaryn/Solqaryn/actions/runs/47423212798/artifacts/15889856875) comprobados: SHA-256 `d278c75c74b5a8f22067dc525c23869ab12ebe325d23a85ba226615bf8b0364d` coincide; 1 caso, 0 errores, 0 fallos, 0 omisiones. `QA_CXC_INTEGRAL=PASS real_fixture=PASS recovery=PASS malformed=PASS navigation=PASS partial=PASS paid_exclusion=PASS annulment=PASS rbac=PASS isolation=PASS widths=16`. Se acreditan guard anónimo sin lecturas, formulario real, selección de empresa, administrador/lector, facturas persistidas, recuperación y rechazo de respuestas incompatibles, navegación, cobro parcial/total y anulación por API con lectura posterior en UI, aislamiento y 16 resoluciones en MySQL descartable. No se acredita envío desde el formulario de pagos ni operaciones LIVE.

Nueva tanda LIVE de solo lectura: cuenta QA existente y empresa verificada, guard anónimo, rechazo 503, envelope rechazado, estructura incompatible y fila nula, recuperación auténtica, revisión de 16 resoluciones tanto en error como en estado recuperado, recarga y actualización; cuando existan registros, duplicados/saldo incompatible/anulación simulados exclusivamente en respuesta del navegador, enlaces conforme a permisos auténticos, navegación de detalle y pagos si autorizada, lectura de identidad. Los estados poblados ausentes se declaran NOT_RUN_NO_RECORDS; no se crean facturas ni cobros LIVE. Bloqueo de métodos de mutación salvo autenticación, informe limitado a marcadores y anchos, identidad SHA por capa antes/después. El plan valida grafo previo, ZIP/digest y marcadores exactos; conserva frontend, backend, guards, CI y E2E previo intactos. No se repiten CI general ni E2E descartable. Se elige esta tanda por la equivalencia desplegada pendiente de CxC. Sin cambio de contratos, arquitectura, permisos, esquema, Skills, infraestructura ni datos LIVE. Revisión estática; ejecución LIVE pendiente; rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación del verificador JUnit del E2E CxC

[Run 47421955431](https://github.com/solqaryn/Solqaryn/actions/runs/47421955431), SHA `d6472d82505a64be39b6772baafdd398e48e3818`, intento 1 FAILURE. El plan 145352495428 aprobó Scope Lock y ambos self-tests, pero falló en verify-login-retry.py con `RuntimeError: exact failed case`. El cierre 145352689823 falló por dependencia; 19 jobs omitidos, incluido CxC 145352688757, sin artefactos nuevos. No hubo una nueva ejecución del navegador. Se descargó el ZIP auténtico 15884767219 del run 47417083175 y se verificó localmente su SHA-256 `02759e0e9b6832873d6abce388a1744dfa38cae8db2686225d79f00795e56e89`. El JUnit contiene tests=1, failures=0, errors=1, skipped=0, y un único elemento error de tipo TimeoutError, no failure. La aserción anterior rechazaba el formato legítimo del fallo. Se corrige el lector para exigir exactamente identidad, conteos, clase, mensaje, traza y etapa del timeout observado. Prueba local del parser contra ZIP auténtico: PASS; 13 mutaciones negativas rechazadas. El verificador ejecutará las mismas pruebas contra el archivo autenticado en CI, comprobará los 21 jobs del plan fallido y preservará la cadena causal de los cinco gates aprobados en 47417083175. Se mantiene byte a byte la prueba E2E CxC con el selector real de empresa, sus criterios y el workflow. Sin modificaciones en aplicación, seguridad, base de datos, infraestructura ni otros módulos. Solo plan, E2E CxC y cierres obligatorios; no repetir CI general ni smoke. QA-UI-01 no certificado integralmente; rollback por revert.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación del acceso autenticado en E2E de cuentas por cobrar

[Run 47417083175](https://github.com/solqaryn/Solqaryn/actions/runs/47417083175), SHA `47f108fde424452d519d5fdee2c13460d61d578e`, intento 1 FAILURE. Cinco jobs SUCCESS: plan 145335547908, smoke QA 145335711614, backend 145335711616, frontend 145335711678 e higiene/scope 145335711842. Logs: 11 unitarias CxC (bloque 68/68), 105 visuales, compilación de producción, routing, presupuestos y auditorías aprobados. E2E 145335711560 FAILURE tras `QA_CXC_STAGE=fixture_and_api_isolation`: `TimeoutError: page.waitForURL: Timeout 30000ms exceeded.` en login, línea 43, esperando /dashboard. Los cierres 145337893923 y 145341458761 fallaron por dependencia. [JUnit fallido 15884767219](https://github.com/solqaryn/Solqaryn/actions/runs/47417083175/artifacts/15884767219), digest publicado `sha256:02759e0e9b6832873d6abce388a1744dfa38cae8db2686225d79f00795e56e89`.

Causa contrastada en código: authGuard revoca empresa solicitada en acceso anónimo; LoginComponent exige selector de empresa antes de dashboard. El arnés omitía esta selección. Se comprueba revocación de intención local, cero consultas CxC anónimas, login real, selector de empresa, respuesta auténtica de membresía y permisos de administrador/lector; sin tokens inyectados ni autorización simulada. El lector inicia sin empresa persistida. Se mantienen escenarios poblados, rechazo, recuperación, navegación, cobros/anulación MySQL descartable, aislamiento y 16 resoluciones. El JUnit exige cinco marcadores adicionales de guard y acceso. Verificación causal exige grafo exacto de 24 jobs, cinco aprobados, tres fallidos y 16 skips, pasos obligatorios, ZIP/digest del fallo y equivalencia íntegra de frontend/backend, seguridad, infraestructura y CI general. Únicamente E2E CxC, plan y cierres obligatorios; se reutilizan gates aprobados. Revisión estática previa; ejecución pendiente. Sin escrituras LIVE ni cambios de DEV/MAIN/PROD; rollback por revert. QA-UI-01 integral NO CERTIFICADO.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — CERTIFICADO alcance LIVE ejercitado de CxP; recuperación y proyección de cuentas por cobrar

[Run 47412679968](https://github.com/solqaryn/Solqaryn/actions/runs/47412679968), SHA `46f88406ffd56d3d9c640d9055e750f53221e548`, intento 1 SUCCESS: plan 145320103608, navegador 145320272630 y cierre 145321907486 SUCCESS. Logs comprobados: sesión autenticada, los 16 anchos 320 a 2560, identidad estable backend 9aa3e73b/frontend 46f88406, `QA_CXP_LIVE_AUTHENTICATED=PASS` y `QA_CXP_LIVE_CLOSURE=PASS`. [Informe 15880679766](https://github.com/solqaryn/Solqaryn/actions/runs/47412679968/artifacts/15880679766), digest publicado `sha256:944f5bcbc62de0af0c63d15f4f60f4ca3175c678ef7ca18866cd43e93bfa0745`. Resultado: population=EMPTY, paging/detail/duplicate=NOT_RUN_NO_RECORDS, combinedState=EMPTY. Se acredita lectura vacía, recuperación, rechazo de página incompatible, filtros, paginador táctil/teclado y 16 resoluciones LIVE, sin escrituras de negocio. Las operaciones pobladas locales permanecen acreditadas en 47383795748. No se acredita detalle ni paginación poblada LIVE, operaciones LIVE de escritura, perfiles no ejercitados ni recuperación fuera del componente. CxP integral NO CERTIFICADA.

Siguiente alcance: /cuentas-por-cobrar. El controlador expone GET read-only de facturas vigentes con saldo positivo, ordenadas por vencimiento. El componente aceptaba cualquier arreglo y podía mostrar duplicados, identificadores inválidos, saldos incompatibles o documentos anulados; no cancelaba ni limpiaba la consulta al perder Facturacion:Ver. Se valida el arreglo completo antes de renderizar, preservando estados de carga/error/vacío y separación de monedas; se cancelan lecturas y se revocan datos y acciones cuando falta el permiso. No se modifica contrato HTTP, cálculo backend, repositorio, esquema, RBAC, IAM ni flujo de pagos. Se amplían las pruebas unitarias y se añade E2E sobre factura persistida en MySQL descartable: fallo de transporte y recuperación, tres respuestas incompatibles, navegación por enlaces reales, actualización posterior a cobro parcial, cobro total y anulación del pago por API, denegación de lector y empresa B, guard anónimo, 16 resoluciones. Las mutaciones son únicamente sobre fixtures descartables y no prueban envío de pago desde el formulario. Se conserva CI general y smoke por el cambio aplicativo; se añade gate dirigido sin repetir el E2E específico ni el LIVE de CxP ni el barrido integral. Verificación causal exige los tres jobs LIVE, ZIP/digest y reporte exacto anterior, diff acotado y árboles backend/seguridad/CxP intactos. Revisión estática previa; ejecución pendiente. Referencias Impeccable y Humanizer leídas desde sus pins autorizados, sin ejecutar sus herramientas. Sin cambios en arquitectura, infraestructura, Skills o datos LIVE; rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación dirigida de la etapa responsive LIVE de cuentas por pagar

[Run 47408695429](https://github.com/solqaryn/Solqaryn/actions/runs/47408695429), SHA `2f752888a6a2b9ea10f5d4abe02ff9d2148e2d02`, intento 1 FAILURE. Plan 145306082190 SUCCESS: Scope Lock, self-tests, digest/contenido del JUnit anterior y cuatro gates causales aprobados. Job LIVE 145306253162 aprobó acceso configurado, Scope Lock, sintaxis, toolchain, Chromium e identidad exacta (backend 9aa3e73b, frontend 2f752888). El navegador informó `QA_CXP_LIVE=FAIL stage=responsive`; el log no contiene ancho, aserción concreta ni geometría, por lo que no permite atribuir una causa aplicativa exacta. La estabilidad final y publicación del informe quedaron SKIPPED, el cierre 145308052692 FAILURE por dependencia; cero artefactos LIVE. Se preserva la certificación local ejercitada de 47383795748 y no se declara aprobada la validación LIVE.

Recuperación: se elimina la transición del arnés que podía cambiar el viewport antes del cierre completo del overlay. Se exige ausencia de panel/listbox y selector colapsado antes y después de cada cambio, viewport exacto, sincronización de dos frames y scroll real previo al hit testing. Se conservan las aserciones de cuatro botones, 44 px, objetivos auxiliares sin intercepción, clic de prueba y real, teclado, contenido visible y desbordamiento máximo 2 px; sin force, cambio de tolerancia ni desactivación de animaciones. Se registra cada ancho aprobado y el subpaso exacto de fallo; diagnóstico limitado a dimensiones, conteos y categorías fijas, sin datos de negocio, secretos, URLs ni capturas. El verificador exige la secuencia completa de los 16 anchos realmente ejercitados y añade casos negativos de evidencia incompleta. Se comprueba causalmente el run fallido, sus jobs/pasos y ausencia de artefacto final, además del JUnit local aprobado. El nuevo SHA conserva íntegros los árboles de aplicación, seguridad, Skills e infraestructura. No se presupone que la sincronización sea la causa única del fallo anterior: la comprobación auténtica sigue pendiente. Una sola ejecución LIVE dirigida, sin repetir unitarias, E2E MySQL, regresiones visuales ni suites generales ya aprobadas; sin mutaciones de negocio. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — CERTIFICADO alcance local ejercitado de cuentas por pagar; validación LIVE dirigida

[Run 47383795748](https://github.com/solqaryn/Solqaryn/actions/runs/47383795748), SHA `9aa3e73b1ea240bc3c315a8db8dff7682f1c2c23`, intento 1 SUCCESS. Plan 145218622196, navegador 145218821700, cierre CxP 145221225652 y cierre coordinado 145221304265 SUCCESS; los otros 17 jobs fueron omitidos conforme al plan causal aprobado. El job verificó el JUnit, caso `cxp real paging detail recovery and operation identity`, 1/1 aprobado, sin fallos. [Artefacto 15867450541](https://github.com/solqaryn/Solqaryn/actions/runs/47383795748/artifacts/15867450541), digest publicado `sha256:644310898e516e694cdd5fecf64696c26438f1957e45b227254ed59c4c315998`. Logs comprobados directamente: `QA_CXP_PAGINATOR_HIT_AREA=PASS widths=16 pointer=PASS keyboard=PASS navigation=44px` y `QA_CXP_INTEGRAL=PASS seeded=11 paging=PASS draft_filter=ISOLATED list_recovery=PASS detail_identity=PASS retry_key=PASS lost_response=RECONCILED rbac=PASS isolation=PASS widths=16 reversal=PASS annul=PASS generation=PASS`. Quedan acreditados los escenarios locales ejercitados con persistencia MySQL descartable; las 13 unitarias, los 105 visuales, la compilación de producción y los gates previos conservan su evidencia causal. No se acredita por extrapolación la ruta integral ni operaciones LIVE.

Nueva tanda: navegador QA autenticado de solo lectura, rechazo 503, metadatos incompatibles, duplicados cuando existan filas, recuperación, paginador real de 10/20, cuatro controles de navegación de 44 px y apertura/cierre en las 16 resoluciones, separación de filtros borrador/aplicados cuando haya segunda página, cuatro estados y dos condiciones, moneda normalizada, combinación y limpieza, filtro inválido sin GET, recuperación e identidad del detalle cuando existan filas, guard anónimo, estabilidad de SHA por capa, bloqueo de mutaciones de negocio y artefacto sin datos de negocio. La prueba declara NOT_RUN si no existe población o segunda página; no confunde esos casos con aprobación funcional. El plan exige identidad de QA, conjunto exacto de archivos, árboles aplicativos intactos, cuatro jobs aprobados, 17 skips previstos y descarga/verificación del digest y contenido del JUnit anterior. Revisión estática del arnés; ejecución nueva pendiente. No se modifica aplicación, API, DTO, esquema, IAM, Skills ni infraestructura. No se realizan escrituras de negocio LIVE. Rollback por revert. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación del conteo incorrecto del arnés CxP

[Run 47375743420](https://github.com/solqaryn/Solqaryn/actions/runs/47375743420), SHA `2e2eb71ed424d7eb1c2769493bf082e0ecfd2ac4`, intento 1 FAILURE. Plan 145190237147 aprobó Scope Lock y verificación causal de cinco jobs anteriores. Job 145190421583 aprobó compilación de producción, presupuestos, routing, API/MySQL y compilación local. El navegador persistió las 11 obligaciones y aprobó recuperación inicial del listado, pero falló antes del clic por una aserción nueva incorrecta: se esperaban cuatro elementos auxiliares `mat-mdc-paginator-touch-target` y Chromium encontró uno. Los cuatro botones de navegación sí estaban presentes. No se acredita aún el hit testing ni los escenarios posteriores. Los cierres 145192958313 y 145193049646 fallaron por dependencia. [JUnit 15861389572](https://github.com/solqaryn/Solqaryn/actions/runs/47375743420/artifacts/15861389572), digest publicado `sha256:75dd4d6bee12660bb8f473050b34fef23b672f05f609d79dbca24aeed667972a`; el nuevo plan comprobará el ZIP y el diagnóstico exacto.

Se corrige la premisa del arnés: exige presencia de objetivos auxiliares y comprueba `pointer-events: none` en todos los presentes, sin permitir un conjunto vacío. Conserva los cuatro botones y sus áreas de 44 px, el hit testing y la selección real de tamaño. Añade apertura efectiva del selector y cierre por teclado en las 16 resoluciones. No se usa force click ni se omiten aserciones de negocio. Se conservan las comprobaciones de filtros, segunda página, recuperación de detalle, aplicación, conciliación, permisos, reversión, anulación y generación. No se cambia el código aplicativo, CSS, backend, contratos ni configuración de Playwright. El nuevo plan verifica la cadena de los dos runs anteriores, los cinco jobs aprobados, el paso de compilación de producción y el nuevo JUnit fallido; exige identidad exacta de los árboles frontend/backend/scripts/.agents. La única recuperación coordinada ejecutará el E2E completo y sus cierres, reconstruyendo solamente el entorno descartable necesario para el navegador y reutilizando la compilación de producción aprobada. No se relanzan las 13 unitarias ni los 105 visuales aprobados. Revisión estática y causal previa a publicación; ejecución funcional pendiente. Sin cambios en infraestructura, Skills, datos LIVE ni ramas externas. Rollback por revert. CxP y QA-UI-01 integral NO CERTIFICADOS.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-04 Honduras — Recuperación del E2E de cuentas por pagar

[Run 47211991288](https://github.com/solqaryn/Solqaryn/actions/runs/47211991288), SHA `0c0b7340334aa25ace51c811084db7c9b28b8e8a`, intento 1 FAILURE. Plan, higiene, backend, smoke y frontend aprobados (jobs 144631527365, 144631687217, 144631687062, 144631687129 y 144631687135). Las 13 unitarias de CxP y la regresión visual de 105 casos aprobaron según logs. E2E 144631687032: timeout de 480 s en línea 161, el elemento `mat-mdc-paginator-touch-target` interceptó 917 intentos sobre el selector de tamaño; la persistencia de 11 cuentas y la recuperación inicial de lectura precedieron al fallo. El JUnit [15779081354](https://github.com/solqaryn/Solqaryn/actions/runs/47211991288/artifacts/15779081354) tiene digest publicado `sha256:dac2abb55bccaccd61434570aa2f89c992276d09bdaf91d15b5adafe277c51f6`. El nuevo verificador exige comprobar ese ZIP y la causa exacta. Los dos cierres fallaron por dependencia.

Causa aplicativa confirmada en `frontend/src/styles.scss`: las reglas existentes de área táctil auxiliar y botones de 44 px contemplaban cuatro consumidores, no CxP. Se incorpora exclusivamente `app-cuentas-por-pagar` a ambas reglas y se aplica a sus tarjetas el patrón móvil ya existente para bitácora, sin alterar los consumidores anteriores. No se cambia el componente TypeScript ni los contratos, RBAC, idempotencia o persistencia. El E2E conserva clic real, añade comprobaciones de hit testing, teclado, objetivos táctiles de 44 px y 16 resoluciones, tiempos de acción acotados y marcadores de etapa. Se comprueba también la recarga de lista tras fallo antes de persistir y se espera el cierre real del modal. Se mantienen las aserciones de datos, aplicaciones, reintento, conciliación, reversión, anulación, generación y permisos. No se acreditan operaciones posteriores al fallo hasta su nueva ejecución.

Única ejecución coordinada: plan con equivalencia estricta de los cinco jobs anteriores, CSS comprobado contra el patrón exacto y JUnit fallido, compilación de producción/presupuestos/routing nuevos por cambio visual, E2E completo de CxP sobre MySQL descartable y cierres obligatorios. Se preservan las 13 unitarias y 105 visuales previas y no se repiten suites generales no afectadas. Revisión estática de diff y contratos; ejecución de compilación y navegador pendiente. Sin cambios de arquitectura, backend, Skills, infraestructura ni datos LIVE. Rollback por revert. QA-UI-01 y CxP integral NO CERTIFICADOS; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — Certificación de paginación local de devoluciones y corrección de cuentas por pagar

[Run 47207476331](https://github.com/solqaryn/Solqaryn/actions/runs/47207476331), SHA `eb91bb8aab8cf698476335e531a8aa07ae3ddc6a`, intento 1 SUCCESS. Plan 144615518249 aprobó Scope Lock y causalidad; navegador 144615761188 y cierre 144618392892 SUCCESS. [JUnit 15776901625](https://github.com/solqaryn/Solqaryn/actions/runs/47207476331/artifacts/15776901625), SHA256 `de74fb5d7b18990a2bc5d394e1808acd7ab88d8cd4ac79ff2a3a6322138f9c2a`, ZIP descargado y comprobado localmente: 1/1, cero fallos, errores y skips. Marcador `QA_RETURNS_PAGING=PASS seeded=23 drafts=21 confirmed=1 canceled=1 page2_recovery=PASS filters_reset=PASS rbac=PASS isolation=PASS widths=16`. CERTIFICADA la paginación poblada local de devoluciones, recuperación en segunda página, metadatos incompatibles, reinicio de filtros y aislamiento de empresa/propietario con persistencia real y 16 resoluciones. Los listados y 105 visuales anteriores conservan sus evidencias. Devoluciones LIVE continúa sin registros accesibles para el usuario QA; no se certifica paginación LIVE.

Siguiente alcance: /cuentas-por-pagar. Se corrige la aceptación de metadatos de página y filas inconsistentes, cancelación de lecturas previas de detalle, validación de identificadores/moneda/estado/condición y montos finitos compatibles con el saldo, separación de filtros editados y aplicados, limpieza de información al recargar y ante falta de permiso, estado de error y reintento del detalle, región de tabla accesible. Se impide iniciar una segunda operación o cambiar selección mientras hay una mutación/confirmación modal en curso; se valida la identidad de las respuestas de generación, aplicación, reversión y anulación antes de recargar y seleccionar por GET real. Para aplicaciones de saldo, se conserva la carga y clave idempotente durante la vida del componente mientras el resultado sea incierto; la lectura de detalle reconcilia una aplicación ya persistida, o permite reintentar exactamente la misma carga. No se presume recuperación tras recargar/navegar fuera del componente. El backend sigue siendo autoridad de permisos, datos, idempotencia y transacciones; no hay cambios de API, DTO, esquema, IAM, dependencias ni arquitectura.

Se incorporan 13 casos unitarios dirigidos y un E2E autenticado con 11 cuentas nuevas asociadas a facturas registradas, órdenes aprobadas y recepciones confirmadas en MySQL descartable. Prueba paginación con tamaño diez, borrador de filtros no aplicado, filtros inválidos y reales, recuperación de 503, rechazo de duplicados y detalle de otra identidad, reintento con la misma clave tras fallo antes de persistir y reconciliación después de persistir con recarga de lista y detalle, aislamiento, rol de lectura, generación desde factura registrada, cancelación de confirmación modal, reversión de ambas aplicaciones, anulación y 16 resoluciones. Cierre único coordinado con CI, smoke y nuevo E2E; no se relanzan las suites dedicadas ya certificadas de devoluciones/compras/listados. La CI general se mantiene para el cambio aplicativo. Scope Lock y verificación causal exigen el JUnit anterior, diff exacto y árboles backend/scripts/.agents intactos. No se han ejecutado todavía las pruebas nuevas ni se certifica CxP integral. No se modifica DEV, MAIN, PROD, Skills, infraestructura ni datos LIVE. Reversión por revert del changeset. Referencias Humanizer e Impeccable consultadas en origen y pin autorizados; no se ejecutaron herramientas externas ni se consultaron referencias sin allowlist. QA-UI-01 integral NO CERTIFICADO; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — Certificación LIVE de lecturas comerciales y paginación residual de devoluciones

[Run 47200977277](https://github.com/solqaryn/Solqaryn/actions/runs/47200977277), SHA `a0bc4238ba92ae5e6a01f8cd9047935e6935d488`, intento 1 SUCCESS. Plan 144592208971 aprobó Scope Lock, autoprueba 16/16 y verificación de tres escenarios locales y 105 visuales. Job LIVE 144592570181 y cierre 144594261997 aprobados. Identidad estable: backend a1c2663b032abcbc35b14b7a252f5345f7f20c39, frontend a0bc4238ba92ae5e6a01f8cd9047935e6935d488. [Informe 15771083695](https://github.com/solqaryn/Solqaryn/actions/runs/47200977277/artifacts/15771083695), SHA256 `92c9c78999a569a7cb58b25138662d2afe71903688e384b5101a8e935d3631f7`, ZIP descargado, digest y contenido JSON comprobados. CERTIFICADOS los escenarios realmente ejercitados: tres rutas protegidas y autenticadas, recuperación, metadatos inconsistentes, 11 filtros de estado, limpieza, 16 resoluciones por ruta y 0 escrituras de negocio. Cotizaciones: vacío real, cinco filtros vacíos; duplicados/paginación NOT_RUN_NO_RECORDS. Pedidos: poblado, rechazo de duplicados PASS, un filtro poblado y dos vacíos; paginación NOT_RUN_SINGLE_PAGE. Devoluciones: vacío real, tres filtros vacíos, filtro de venta válido e inválido PASS, sin registros; duplicados/paginación NOT_RUN_NO_RECORDS. No se acredita paginación LIVE ni operaciones comerciales de escritura por extrapolación. No se modifican datos LIVE para fabricar estados poblados.

Nueva tanda dirigida a la paginación local de devoluciones de clientes, que anteriormente quedó NOT_RUN_SINGLE_PAGE. Se añade un escenario Playwright de 23 devoluciones persistidas vinculadas a 23 ventas y facturas distintas (21 borradores, una confirmada y una anulada), creadas mediante API real exclusivamente en MySQL descartable, con producto y existencias aislados. Se contrasta la lista completa con las dos páginas ordenadas, conteos y límites, se provoca 503 e identidad de página incorrecta desde página 2, se verifica recuperación de esa misma página sin filas antiguas, 16 resoluciones y reinicio a página 1 al cambiar estado o aplicar/limpiar filtro de venta. Se comprueba el alcance de empresa y propietario también en página 2 y la denegación de acceso sin permiso. El plan verifica el informe LIVE exacto, los tres jobs aprobados y SHA256; el cierre exige el nuevo caso JUnit sin fallos ni omisiones. No se repiten los tres casos locales comerciales ni los 105 visuales certificados. El entorno local compila únicamente para servir el navegador. No se modifica código aplicativo, esquema, permisos, arquitectura, Skills, infraestructura ni datos LIVE. Preflight de alcance y revisión estática de arnés; ejecución completa del nuevo escenario pendiente de GitHub. QA-UI-01 integral NO CERTIFICADO 0/150; QA-UI-02 sin iniciar. Rollback por revert; referencia Humanizer consultada en origen y pin autorizado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — Certificación local de listados comerciales y regresión visual; validación LIVE dirigida

[Run 47198532032](https://github.com/solqaryn/Solqaryn/actions/runs/47198532032), SHA `a1c2663b032abcbc35b14b7a252f5345f7f20c39`, intento 1 SUCCESS. Plan 144583339688 aprobó Scope Lock, autoprueba del lector de logs 8/8 y recuperación causal de cotizaciones y 88 visuales. Job 144583572400 aprobó pedidos y devoluciones; [JUnit 15769379582](https://github.com/solqaryn/Solqaryn/actions/runs/47198532032/artifacts/15769379582), SHA256 `58721d74e338f8d26cf93a7981645b801c017613d6e80a6c9dea7064d69cca66`, descargado y verificado: 2/2, cero fallos, errores u omisiones. Pedidos: recuperación, filtros, permisos, aislamiento, 16 resoluciones y paginación poblada PASS. Devoluciones: recuperación, filtros, permisos, aislamiento y 16 resoluciones PASS; paginación NOT_RUN_SINGLE_PAGE. La protección por propietario de la venta se conserva. Cotizaciones preserva el caso aprobado en 47189015610 (artefacto 15765728135). CERTIFICADOS los tres escenarios locales efectivamente ejecutados; las 13 unitarias, compilación y controles anteriores conservan su evidencia.

Job 144583572673: [artefacto 15771076950](https://github.com/solqaryn/Solqaryn/actions/runs/47198532032/artifacts/15771076950), SHA256 `99adc83ba3a23226a1a9901b1212d1ce7eb6c2b816fff83363c09eacc2f44412`, descargado y verificado: phase7-e2e.xml, 17/17 sin fallos, errores, omisiones ni flaky registrados. Se certifica la regresión visual acumulada 105/105 (88 históricos verificados por el plan y 17 nuevos). Cierre obligatorio 144586082643 SUCCESS. No se certifica la paginación local de devoluciones con varias páginas ni las rutas completas por extrapolación.

Nueva tanda única LIVE para /cotizaciones, /pedidos-venta y /devoluciones-clientes: comprobar el SHA de ambas capas antes/después, cuenta y tenant QA designados, bloqueo de ruta anónima, recuperación de 503, página incoherente, duplicados sólo cuando existan registros reales, estado vacío/poblado, 16 resoluciones, paginación real si existe más de una página, los once filtros de estado (5+3+3), limpieza y filtro de venta válido/inválido para devoluciones. La validación no ejecuta mutaciones de negocio; bloquea todas las escrituras excepto autenticación/renovación. El informe sólo contiene resultados de controles y conteos de escenarios, no registros ni identificadores comerciales. Estados no ejercitados se consignan explícitamente. El plan exige procedencia y SHA256 de ambos artefactos aprobados, cuatro jobs anteriores y equivalencia exacta de frontend/backend y controles. Se incorpora autoprueba del informe (dos casos válidos y catorce negativos); sintaxis JavaScript del nuevo arnés comprobada, Python/YAML y Chromium sujetos al nuevo runner. No se repiten las pruebas locales certificadas. Sin cambios aplicativos, esquema, IAM, Skills, infraestructura ni datos LIVE; no se ejecutan operaciones comerciales ni se amplía el alcance de permisos. QA-UI-01 integral NO CERTIFICADO 0/150; QA-UI-02 sin iniciar. Rollback por revert; Humanizer consultada en origen y pin autorizado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — Corrección de la lectura histórica ANSI

[Run 47191129351](https://github.com/solqaryn/Solqaryn/actions/runs/47191129351), SHA `bd617c1dd3ff4ecf2e75ebfe61e2c52a202faa92`, intento 1 FAILURE. El Scope Lock del HEAD aprobó en el job 144556646331. El verificador superó los controles anteriores a la lectura del log; GitHub CLI rechazó la respuesta del job histórico 144549165738 por secuencias ANSI y devolvió exit 1. El cierre falló por dependencia y las dos ramas de pruebas quedaron omitidas. No hubo nueva ejecución de casos funcionales ni visuales.

Corrección: habilitar la recepción de secuencias de escape únicamente para ese log histórico autenticado y capturarlo como bytes, sin imprimirlo; retirar CSI y normalizar CRLF antes de analizar resultados. Exigir los mismos 88 PASS consecutivos, títulos únicos y último caso exacto, sin omitir validaciones de identidad, artefacto o SHA. Se verifica la cadena de padres, el diff acumulado y el diff directo de la reparación, preservando ambos árboles aplicativos y el spec comercial. Preflight: análisis del log real recuperado por GitHub con 88/88 PASS, orden y unicidad correctos; autoprueba local equivalente del parser en Python con dos entradas válidas y seis inválidas: 8/8. La misma autoprueba se ejecuta en CI antes de acceder a las evidencias. La llamada CLI en el runner y los 19 escenarios siguen sujetos al nuevo resultado. No se alteran pruebas comerciales, permisos, lógica de negocio, migraciones, Skills, infraestructura ni datos LIVE. Una sola ejecución dirigida; se conservan cotizaciones y los 88 visuales aprobados. QA-UI-01 integral NO CERTIFICADO. Rollback mediante revert. Referencia Humanizer consultada en origen/pin autorizado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — Recuperación dirigida de listados comerciales y regresión visual interrumpida

[Run 47189015610](https://github.com/solqaryn/Solqaryn/actions/runs/47189015610), SHA `b0fab09712aa75b60776b5f755e0cd8083c3d3ae`, intento 1 CANCELLED. Scope Lock, higiene, backend y smoke aprobados; frontend: lint, las 13 unitarias nuevas, compilación de producción, presupuestos y routing aprobados. [JUnit 15765728135](https://github.com/solqaryn/Solqaryn/actions/runs/47189015610/artifacts/15765728135), SHA256 `52915d4c1988a7a334b47db48d977dc24e8f4751122c54a5acffcc6400a17cd7`, descargado y comprobado: tres casos, un éxito, un fallo y un error, sin skips. Cotizaciones PASS (paginación, recuperación, filtros, RBAC, aislamiento y 16 resoluciones); se certifica ese alcance local y se conserva sin repetirlo. Pedidos: timeout al reabrir el selector durante el cierre del panel Material; se sincroniza con aria-expanded y ausencia del panel, sin ocultar respuestas ausentes. Devoluciones: el fixture pertenece al creador administrador de la venta y la lectura por un usuario no administrador tiene alcance por propietario (DevolucionClienteRepository.AplicarAlcanceAsync). Se corrige el actor de la prueba poblada, y se verifica explícitamente que el lector de la misma empresa no vea esa devolución ni su detalle, además del aislamiento entre empresas y la denegación sin permiso. No se amplían permisos del producto.

[Log frontend 144549165738](https://github.com/solqaryn/Solqaryn/actions/runs/47189015610/job/144549165738): 88/105 casos visuales aprobados antes de la cancelación; último PASS, tarjetas de compras y contabilidad a 2048. Se conservan los 88 resultados y se seleccionan únicamente 17 restantes: tarjetas a 2400/2560, costeo en 13 anchos y tema en 390/1440. Una ejecución dirigida: comprobación causal del HEAD, diff exacto, digest del JUnit y logs de los 88 PASS; dos E2E comerciales y 17 visuales con JUnit exacto, cierre obligatorio. No se relanzan los casos verdes ni los gates de compilación/seguridad ya aprobados; la compilación local necesaria para el navegador se mantiene. Los árboles frontend/backend quedan idénticos al SHA anterior. Sin modificación de lógica aplicativa, contratos, permisos, esquema, Skills ni datos LIVE; MySQL descartable exclusivamente. Validación de los dos casos reparados y los 17 pendientes aún pendiente de GitHub. No se certifica QA-UI-01 integral ni se inicia QA-UI-02. Rollback: revert del changeset; referencia Humanizer consultada en origen/pin autorizado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADA lectura LIVE de evaluaciones; siguiente tanda de listados de ventas

[Run 47185204774](https://github.com/solqaryn/Solqaryn/actions/runs/47185204774), SHA `57ab4fd1b071c24ef80bbdba9f1fb2d45064cd78`, intento 1 SUCCESS. Plan 144535138710 Scope Lock, QA_EVALUATION_LIVE_REPORT_SELF_TEST=PASS cases=18 y QA_EVALUATION_LIVE_CAUSAL=PASS; navegador 144535327504, identidad estable backend=3e59cb6c9348c24ed197f3ce6c6d8ae8ac5456b1 frontend=57ab4fd1b071c24ef80bbdba9f1fb2d45064cd78, autenticación y cierre 144537087729 aprobados. [Artefacto 15763898507](https://github.com/solqaryn/Solqaryn/actions/runs/47185204774/artifacts/15763898507), SHA256 `e396c2be5cbf669efe9c6787ab2e9b5b2871db37909b6b828be20783ba04d9b6`: ZIP descargado y verificado localmente, informe exacto con listRecovery, inconsistentPage, invalidFilters, clearFilters y generationGuard PASS, 16 resoluciones, 1 ruta anónima protegida y businessWrites=0. population=EMPTY, filteredState=EMPTY, paging/detail/combined=NOT_RUN_NO_RECORDS. CERTIFICADOS los escenarios LIVE ejercitados; no se certifican detalle, paginación ni filtros combinados poblados, ni generación real LIVE. No hay registros accesibles para la cuenta designada; se preservan las pruebas locales con 21 evaluaciones.

Siguiente tanda: `/cotizaciones`, `/pedidos-venta` y `/devoluciones-clientes`. Los tres listados aceptaban páginas inconsistentes y filas duplicadas; el filtro de venta inválido se transformaba en consulta sin filtro, y dos paginadores admitían navegación fuera de rango. Se valida página/tamaño exactos, cardinalidad, totalPages, ID Int32 positivo, unicidad, estado y pertenencia al filtro; permisos de lectura, cancelación de consultas previas y recuperación. Se añade limpieza de filtros de devoluciones y regiones accesibles en pedidos y devoluciones. Formularios, detalles, transiciones, contratos API y persistencia no cambian. Se añaden 13 casos unitarios y tres E2E autenticados sobre MySQL descartable (11 cotizaciones y 11 pedidos nuevos para paginación real, devolución persistida, transporte, respuestas inconsistentes, filtros, lectura sin permiso, aislamiento y 16 resoluciones). Paginación poblada de devoluciones y escrituras quedan fuera de esta tanda; no se acreditan por equivalencia. El plan verifica padre/diff exactos, los tres jobs LIVE anteriores y ZIP auténtico; se seleccionan CI, smoke, tres escenarios nuevos y cierre obligatorio, sin repetir suites previas de compras. Preflight estático de reemplazos exactos y preservación de los formularios/detalles; ejecución de TypeScript, Python, YAML y Chromium pendiente de GitHub. Referencias Impeccable y Humanizer consultadas en origen/pin autorizado. Rollback por revert; sin cambio arquitectónico, esquema, IAM, Skills, infraestructura ni datos LIVE. QA-UI-01 integral 0/150, QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADO alcance local de evaluaciones de proveedor; validación LIVE dirigida

[Run 47178087348](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348), SHA `3e59cb6c9348c24ed197f3ce6c6d8ae8ac5456b1`, intento 1 SUCCESS. Scope Lock del plan 144509412327, backend 144509716382, higiene 144509716407, frontend 144509716430, navegador 144509716471, smoke 144509716915 y cierres 144511778601/144518326941 aprobados. [JUnit 15762366345](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348/artifacts/15762366345), SHA256 `8f2bfd6a6a0a8fa8e08d312793c4b619542ae99e051c466c9a454abdf2eeb50a`, descargado y verificado: tests=1, failures=0, errors=0, skipped=0; marcador `QA_EVALUATION_POPULATED=PASS seeded=21 generated=1 paging=PASS recovery=PASS stale_detail=REJECTED rbac=PASS isolation=PASS widths=16`. CERTIFICADOS los escenarios ejecutados en MySQL descartable: 21 evaluaciones persistidas, filtros inválidos y vacíos, página inconsistente, recuperación, detalle concurrente, generación real y relectura, idempotencia, RBAC, aislamiento y 16 resoluciones. No equivale a certificación LIVE ni a ruta integral.

Nueva tanda exclusiva LIVE de `/evaluaciones-proveedor`: verificación causal de los ocho gates y JUnit anterior por digest; protección anónima, autenticación en la cuenta/tenant QA existente, 503 y metadatos inconsistentes, reintento, filtros inválidos sin GET, filtro real y limpieza, estado poblado/vacío, 16 resoluciones, paginación real si disponible, detalle con 503/identidad alterada/reintento y filtros combinados si existen registros; validación de entrada de generación sólo si existe permiso, sin POST de negocio. Se registran explícitamente los estados no ejercitados. Scope Lock, identidad estable de ambas capas y cierre obligatorio; no se repite CI general ni escenarios certificados. Preflight: sintaxis del cuerpo JavaScript validada en V8 y diff exacto revisado; workflow basado en el arnés LIVE de recepciones aprobado, sintaxis YAML/Python y self-test de 18 casos se verifican en el nuevo runner. No se ejecutó Chromium local. Sin cambios aplicativos, API, esquema, permisos, Skills, infraestructura ni datos LIVE. Referencia Humanizer consultada en su pin autorizado. Rollback mediante revert del changeset. QA-UI-01 integral continúa NO CERTIFICADO 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: recuperación de sintaxis del workflow de evaluación

En `8f1b8ed9e3096f22d5a318f61c6dcd610f5265e6` GitHub rechazó [47177403563](https://github.com/solqaryn/Solqaryn/actions/runs/47177403563) y [47177399951](https://github.com/solqaryn/Solqaryn/actions/runs/47177399951), ambos FAILURE, sin jobs ni artefactos. La etiqueta sin citar del job reutilizable contenía dos puntos seguidos de espacio; el defecto se reprodujo localmente con PyYAML (ScannerError), y la etiqueta corregida se analizó correctamente. Se reemplaza únicamente ese separador en el workflow, se conserva el código aplicativo y las pruebas de evaluación completas y se ajusta la ruta causal al padre exacto bloqueado y al diff acumulado autorizado. El nuevo plan exige cero jobs/artefactos de ambas ejecuciones rechazadas y la evidencia LIVE previa aprobada. No se repiten pruebas funcionales anteriores de recepciones. Los gates CI, smoke y evaluación permanecen obligatorios; pendientes de resultado. La certificación LIVE de recepciones en 47172745743 permanece intacta. Sin cambios de arquitectura, permisos, Skills, infraestructura ni datos LIVE.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADA revalidación LIVE ejercitada del formulario de recepciones

[47172745743](https://github.com/solqaryn/Solqaryn/actions/runs/47172745743), SHA `a971b395f9bfadb138d3b48532769d5d06dd765a`, intento 1 SUCCESS. Plan 144490252682 Scope Lock y QA_RECEIPT_FORM_LIVE_CAUSAL=PASS; navegador 144490423369 QA_RECEIPT_FORM_LIVE_IDENTITY=PASS backend=9ea6d6aad0733cca247c874b5113d3d13d2fa85c frontend=a971b395f9bfadb138d3b48532769d5d06dd765a, QA_RECEIPT_FORM_LIVE_RECOVERY=PASS, QA_RECEIPT_FORM_LIVE_AUTHENTICATED=PASS e identidad estable. Cierre 144492392394 QA_RECEIPT_FORM_LIVE_CLOSURE=PASS mandatory=2. [Artefacto 15758178443](https://github.com/solqaryn/Solqaryn/actions/runs/47172745743/artifacts/15758178443), SHA256 c5024eb21eb629ef8bf16ec109104ced30d69c92e8868c5ca5a974ec12003e33, descargado y verificado contra contenido exacto: catalogRecovery=PASS, inconsistentPage=PASS, cancel=PASS, anonymousRoutes=1, viewports=16, businessWrites=0, catalog=EMPTY, warehouses=POPULATED. CERTIFICADOS en ese despliegue recuperación de catálogos, rechazo de metadatos inconsistentes, consulta auténtica del catálogo vacío y almacenes activos, cancelación y geometría. laterPage, orderBalance y balanceRecovery = NOT_RUN_NO_APPROVED_ORDER; no se certifican como LIVE. Conservados los controles locales y los demás controles LIVE anteriores. Los pendientes de datos poblados requieren disponibilidad autorizada de registros; no crear registros de negocio LIVE. QA-UI-01 integral sin certificar; QA-UI-02 sin iniciar.

## 2026-12-03 Honduras — QA-UI-01: evaluación de proveedores, estados y operaciones

Siguiente pendiente independiente de las 54 rutas prioritarias: `/evaluaciones-proveedor`. En el componente vigente se detectó que los identificadores inválidos se convertían en filtros nulos, se aceptaban páginas inconsistentes, el detalle anterior podía sobrescribir al vigente y la generación no verificaba success ni la identidad de la recepción. Se corrigen validaciones de ID entero positivo dentro de Int32 y fechas, filtro invertido, cancelación de lecturas, metadatos/cardinalidad/duplicados/coherencia de los IDs filtrados, estado accesible de carga y error de detalle con reintento, permisos efectivos, bloqueo de generación simultánea y validación de respuesta antes de declarar éxito. Se conserva el backend N2.9 (sin scoring ni ranking, sin cambio de contrato o de datos); se relee la evaluación generada, se conserva el input al fallar y se muestra error sanitizado. La tabla recibe semántica de región y encabezados, y las acciones de recuperación se adaptan al ancho disponible.

Cinco unitarias y un E2E nuevo sobre MySQL/API descartables: 21 evaluaciones reales a partir de recepciones confirmadas, filtro inválido sin GET, rango invertido, 503 y duplicado con recuperación, paginación, detalle real tardío cancelado y reintento, generación rechazada y generación auténtica con relectura, repetición sobre la misma recepción sin aumentar el total, lector/no autorizado, aislamiento A/B, vacío real y 16 resoluciones. Los once escenarios previos permanecen idénticos. Se añade un modo exclusivo de evaluación al runner existente con su Scope Lock; CI y smoke obligatorios por cambio de frontend. El verificador exige HEAD/padre exactos, diff restringido, los tres jobs LIVE aprobados y el ZIP auténtico de recepciones por digest y contenido, y selección fail-closed. Preflight del script real: 252/252 combinaciones de selección e identidad, incluidas las cuatro de compatibilidad con flag nuevo ausente; hash del blob cotejado, bash -n aprobado. El ZIP previo fue verificado localmente. No se ha compilado Angular ni ejecutado el nuevo escenario Chromium localmente; resultado de Actions pendiente. Referencias Impeccable y Humanizer consultadas en origen/pin autorizados. Sin cambios de arquitectura, backend, API, esquema, IAM, Skills, infraestructura ni datos LIVE. Rollback por revert. La ruta integral sigue sin certificar hasta evidencias causales suficientes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADO catálogo local completo de órdenes; revalidación del formulario LIVE

[47165711357](https://github.com/solqaryn/Solqaryn/actions/runs/47165711357), SHA `9ea6d6aad0733cca247c874b5113d3d13d2fa85c`, intento 1 SUCCESS. Plan 144465100562: Scope Lock, QA_RECEIPT_INVOCATION_SELF_TEST=PASS cases=86, QA_RECEIPT_ORDERS_SETUP_RECOVERY=PASS y QA_RECEIPT_ORDERS_RETRY_CAUSAL=PASS independent_gates=5 preserved_cases=2 selected_cases=1. [Navegador 144465333464](https://github.com/solqaryn/Solqaryn/actions/runs/47165711357/job/144465333464): QA_RECEIPT_INVOCATION=PASS, QA_RECEIPT_FORM_ALL_ORDERS=PASS seeded=102 later_page=PASS retry=PASS duplicate=REJECTED preselection=PASS widths=16 writes=0, 1 passed, QA_RECEIPT_ORDERS_RETRY_JUNIT=PASS cases=1. Cierres 144468122135 y 144468209905 SUCCESS; QA_RECEIPT_ORDERS_CAUSAL_CLOSURE=PASS preserved=2 executed=1. [JUnit 15757490253](https://github.com/solqaryn/Solqaryn/actions/runs/47165711357/artifacts/15757490253), SHA256 ca12352eec716394701632dc2c5a92cae5bb9cc21dc6dee918d4c0193216bd60, ZIP descargado y verificado localmente: tests=1, failures=0, errors=0, skipped=0, marcador exacto. CERTIFICADO el catálogo completo de 102 órdenes aprobadas en MySQL descartable, selección fuera de la página inicial, rechazo de duplicado, recuperación de página posterior, preselección y 16 resoluciones, sin escrituras desde el navegador. Se conservan las dos regresiones aprobadas y los cinco gates independientes del run 47160363353. El diff ce2dc03a..9ea6d6aa contiene únicamente arnés de pruebas y documentación; frontend, backend y controles de alcance no cambiaron.

Nueva tanda exclusivamente de lectura: revalidación causal del formulario modificado en QA desplegado, sin repetir listado/detalles LIVE previos ni los E2E locales. Workflow dedicado con Scope Lock, padre exacto, diff restringido, cuatro jobs aprobados y JUnit auténtico por digest, equivalencia del código con ce2dc03a, frontend exacto y backend equivalente, identidad estable antes y después. Navegador: protección anónima de alta, autenticación con cuenta/tenant QA ya configurados, fallo 503 controlado de órdenes, respuesta GET real con metadato de página alterado y rechazo posterior, reintento de ambas dependencias, paginación real completa y comprobación del catálogo, selección fuera de primera página si existe, 503 y recuperación de saldo real si hay órdenes disponibles, preservación de observaciones, selector de almacén cuando corresponda, 16 resoluciones y cancelación sin guardar. Sólo se publica informe sin registros de negocio; cualquier intento de escritura de negocio bloquea el resultado. Estados no disponibles se registran explícitamente como no ejercitados, sin contabilizarlos como certificados. Preflight: sintaxis del cuerpo JavaScript comprobada en V8; validadores aislados de artefacto/informe ejecutados en Python con ZIP auténtico, ZIP alterado, tres informes válidos y doce inválidos (17/17). El workflow comprueba además sintaxis de los archivos completos antes de autenticar. No se ejecutó Chromium LIVE localmente. Sin cambios aplicativos, API, esquema, IAM, Skills, infraestructura ni datos LIVE; referencia Humanizer consultada en pin autorizado. Rollback por revert. Pendientes estados poblados LIVE cuando exista disponibilidad autorizada y certificación integral QA-UI-01 (0/150); QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: reparar identidad del workflow exclusivo de órdenes

[47163159633](https://github.com/solqaryn/Solqaryn/actions/runs/47163159633), SHA `1f5ed98fd50a0193a5732e82173003edda045eb9`, intento 1 FAIL. Plan 144458206422 SUCCESS, Scope Lock y QA_RECEIPT_ORDERS_RETRY_CAUSAL=PASS independent_gates=5 preserved_cases=2 selected_cases=1. El [job 144458409473](https://github.com/solqaryn/Solqaryn/actions/runs/47163159633/job/144458409473) falló en Scope y credenciales desechables: el workflow reutilizable exigía literalmente GITHUB_WORKFLOW=QA - Cierre coordinado integral mientras el caller real era QA - Recuperacion causal del catalogo de ordenes. Salida 1 antes de generar credenciales o preparar API, compilar frontend y ejecutar navegador. Cierres 144458939789 y 144459011445 fallidos por dependencia; cero artefactos nuevos. La ejecución original 47160363353 terminó FAIL con los cinco gates independientes aprobados y dos casos E2E aprobados; catálogo completo sigue sin certificar.

Corrección: una única selección fail-closed en select-receipt-case.sh, utilizada tanto al iniciar el runner como al ejecutar el escenario. Permite exclusivamente tres modos del cierre coordinado y el modo de recuperación exclusiva asociado a su caller exacto; rechaza identidad, rama, evento, intento y combinaciones no autorizadas. Se conservan verificación de Scope Lock, conexión MySQL local con TLS, credenciales descartables, selección exacta de escenario y JUnit obligatorio. Prueba local del script real: bash -n aprobado; 86 combinaciones (81 de caller/flags, más cinco de identidad inválida), cuatro admitidas y 82 rechazadas, todas con el resultado esperado. Git blob e6e705982a1ecb102933be533c8f80ab8f6e6ed8 coincide con los bytes probados. El plan repetirá esas comprobaciones y acreditará la recuperación bloqueada, el diff acumulado, los cinco gates originales y los dos casos JUnit anteriores. El E2E corregido de 102 órdenes y los diez escenarios previos no cambian. Se ejecuta sólo el escenario pendiente en el runner descartable; no CI general ni regresiones aprobadas. Sin validación Chromium local, certificación funcional pendiente de nueva ejecución. Referencia Humanizer consultada en origen/pin autorizado. No cambia código aplicativo, API, esquema, RBAC, Skills, infraestructura ni datos LIVE; rollback por revert. QA-UI-01 integral no certificado, QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: recuperación exclusiva del catálogo completo de órdenes

[47160363353](https://github.com/solqaryn/Solqaryn/actions/runs/47160363353), SHA `ce2dc03ac3c8e3b2dd7033972ef15b34e562df90`, intento 1. Scope Lock y QA_RECEIPT_ALL_ORDERS_CAUSAL=PASS (144445810374), backend 144446034019, higiene 144446034271 y smoke 144446034345 aprobados; frontend 144446034203 todavía en ejecución al diagnosticar. [Navegador 144446034221](https://github.com/solqaryn/Solqaryn/actions/runs/47160363353/job/144446034221): Crear y recuperación de dependencias aprobados, catálogo completo fallido (2/3). [JUnit auténtico 15754680228](https://github.com/solqaryn/Solqaryn/actions/runs/47160363353/artifacts/15754680228), SHA256 0e815fc62b06d02b77974e036fee2a427448582426e41eeb51b723a699875630, ZIP descargado, verificado y leído. Contiene los dos marcadores de ejecución aprobados y un failure expect.toEqual en línea 889: seen=[1] en lugar de [1,2] al reintentar la respuesta duplicada. El primer intento 503 de página 2 sí alcanzó su comprobación. La prueba no esperaba la respuesta alterada ni acreditaba que el error anterior hubiese desaparecido; por ello se corrige la sincronización, sin atribuir una nueva regresión al código aplicativo ni certificar el recorrido restante.

El escenario mantiene la aserción [1,2] y todos los controles originales; ahora mantiene retenida la respuesta real de página 2, verifica el estado de carga y desaparición del error anterior, exige una única solicitud de página 2, libera la respuesta duplicada, comprueba HTTP 200, autenticación/tenant y el contenido alterado antes de comprobar el nuevo rechazo y reintento. Los diez escenarios anteriores quedan idénticos. El workflow de recuperación exclusivo usa el mismo grupo de concurrencia del cierre coordinado (sin cancelar la ejecución previa) y conserva el Scope Lock. Su verificador exige el HEAD/padre exactos, diff de nueve archivos sin cambios aplicativos, los cinco gates independientes aprobados en la ejecución original concluida, sus tres jobs fallidos esperados, JUnit por digest y resultados de los tres escenarios. Si el frontend pendiente termina fallido, no se acepta la equivalencia. Se selecciona únicamente el escenario fallido, con MySQL descartable, compilación local al arnés, JUnit de un caso y marcador de ejecución exacto, y cierre obligatorio; no se repiten las dos regresiones aprobadas ni la CI general si su evidencia causal se acredita. Los demás modos del workflow reutilizable y el cierre coordinado quedan intactos. Preflight ejecutado en Python sobre el ZIP auténtico, variantes negativas y estados de jobs simulados, y selección exacta: 15/15 comprobaciones, hash Git del verificador cotejado. No se ejecutó Chromium local; validación funcional nueva pendiente. Referencia Humanizer consultada en pin autorizado. Rollback por revert del changeset; sin cambios de arquitectura, backend, frontend aplicativo, API, migraciones, IAM, Skills, infraestructura ni datos LIVE. QA-UI-01 integral pendiente 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADAS recuperación de dependencias y regresión de alta; catálogo de órdenes sin truncar

[47157419821](https://github.com/solqaryn/Solqaryn/actions/runs/47157419821), SHA `bebc7d77dbc007906b5c17fa798140a52fea63a7`, intento 1 SUCCESS. Plan 144435170735: Scope Lock y QA_RECEIPT_FORM_CAUSAL=PASS. Higiene 144435596391, frontend 144435596454, smoke 144435596645, backend 144435596744 SUCCESS. [Navegador 144435596760](https://github.com/solqaryn/Solqaryn/actions/runs/47157419821/job/144435596760): QA_RECEIPT_INTEGRAL_CREAR=PASS; QA_RECEIPT_FORM_DEPENDENCIES=PASS catalogs=PASS recovery=PASS late_balance=PASS complete_order=PASS widths=16 writes=0; 2 passed. Cierres 144438627467 y 144441830055 SUCCESS. [JUnit 15751318642](https://github.com/solqaryn/Solqaryn/actions/runs/47157419821/artifacts/15751318642), SHA256 59c6d06e6ae269db1788558b0737d760b28c4d8bdaa057acc9b8232893d25e37; ZIP descargado e inspeccionado, dos casos exactos, sin failure/error/skipped, ambos marcadores reales. CERTIFICADOS en ese SHA los escenarios locales de recuperación de catálogos/saldo, respuesta tardía, orden completa, límite de cantidad, cancelación, 16 resoluciones y alta idempotente. Evidencia local previa no afectada y evidencia LIVE previa se conservan en sus respectivos alcances.

Nueva tanda: el formulario sólo solicitaba page=1,pageSize=100; las órdenes aprobadas posteriores quedaban inaccesibles. Se usa la API existente con estado Aprobada, orden descendente por número único por empresa, páginas secuenciales de 100 y publicación atómica del catálogo completo. Se verifica identidad, cardinalidad, metadatos, totales constantes y ausencia de duplicados entre páginas; cualquier fallo invalida el conjunto y el reintento comienza en página uno. Se mantiene la preselección por ID, recuperación de dependencias, RBAC, aislamiento y validaciones del backend. Tres pruebas unitarias nuevas (205 órdenes, páginas posteriores inválidas/recuperación, vacío). Se añade un E2E con 102 órdenes aprobadas creadas por API exclusivamente en MySQL descartable, selección real fuera de la primera página, 503 y duplicado en segunda página, reintento, preselección mediante parámetro, 16 resoluciones, invariancia y aislamiento. Los diez casos anteriores permanecen literalmente intactos; se ejecutan tres: el nuevo y las dos regresiones directamente afectadas del formulario. El verificador exige padre/diff exactos, ocho jobs aprobados, ZIP y marcadores auténticos. Preflight local aislado: 9/9 comprobaciones de digest, JUnit válido/inválido y regex de selección; compilación y E2E nuevos no ejecutados localmente. La lectura paginada no ofrece un snapshot transaccional global; detecta cambios de cardinalidad y duplicados, no garantiza detectar una sustitución concurrente de igual cardinalidad. El catálogo completo se mantiene en memoria del formulario; sin nueva cota arbitraria de 100 ni cambio de contrato API. Sin cambios de backend, esquema, IAM, dependencias, Skills, infraestructura ni datos LIVE. Scope Lock del SHA base aprobado; Skill instalada idéntica a canónica QA; DEV consultado sólo como autoridad de lectura, con su variante exclusiva de automatizaciones DEV. Referencias Impeccable y Humanizer consultadas en origen/pin autorizado; sin ejecutar herramientas externas. Rollback por revert. Pendiente resultado de CI/E2E y revalidación causal de alta LIVE; datos poblados LIVE no disponibles. QA-UI-01 integral 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADO alcance LIVE de recepciones; recuperación de dependencias de alta

[47155521372](https://github.com/solqaryn/Solqaryn/actions/runs/47155521372), SHA `dedca0af769348397e73c543cf3f6d24ace28e57`, intento 1 SUCCESS, jobs 144428340968, 144428571904 y 144429942887 aprobados. QA_RECEIPT_LIVE_CAUSAL=PASS, perfiles=8 y listado poblado=1 preservados. [Navegador autenticado](https://github.com/solqaryn/Solqaryn/actions/runs/47155521372/job/144428571904): identidad QA backend f54dec6ccc3e56179ebc30da78eb883f256372d1 y frontend dedca0af769348397e73c543cf3f6d24ace28e57 estable; QA_RECEIPT_LIVE_LIST=PASS, QA_RECEIPT_LIVE_NEGATIVE_DETAIL=PASS, QA_RECEIPT_LIVE_CREATE_CANCEL=PASS y cierre QA_RECEIPT_LIVE_CLOSURE=PASS mandatory=2. [Artefacto 15749539080](https://github.com/solqaryn/Solqaryn/actions/runs/47155521372/artifacts/15749539080), SHA256 27f9c2cc21313383dd362a9da692ea941d88b840cda67e7858da823bac0bb0ba, descargado y leído: 3 rutas anónimas protegidas, 16 resoluciones, businessWrites=0. CERTIFICADO el alcance efectivamente ejercitado en ese despliegue: lectura, filtros, recuperación, ID inválido, 404/reintento y apertura/cancelación de alta. No se certifican pagination, pageSize ni populatedDetail (NOT_RUN_NO_RECORDS) ni orderBalance (NOT_RUN_NO_APPROVED_ORDER). No se crean fixtures LIVE.

Siguiente tanda local de QA-UI-01: se detectó que el formulario de recepción dejaba sin recuperación directa los fallos de órdenes aprobadas, almacenes activos y saldo, y admitía catálogos duplicados o respuestas de saldo estructuralmente inconsistentes. Se añade estado de carga accesible, fallo de catálogos con ocultación de formulario y reintento de ambas dependencias, estados vacíos explícitos, validación de identidades/estado/duplicados de catálogos, validación de estado aprobado, identidad, cantidades finitas no negativas, unicidad y coherencia del indicador completa en saldo, y reintento de saldo de la orden vigente sin perder observaciones. Se bloquea guardado durante fallo/carga y se conserva el contrato de idempotencia. Tres pruebas unitarias nuevas y un caso E2E con tres órdenes reales (dos pendientes y una recibida completamente) sobre MySQL descartable: 503 de almacenes, duplicado en respuesta real de órdenes, recuperación, 503 de saldo, identidad incorrecta, reintento, respuesta tardía de otra orden, orden completa, exceso de cantidad, 16 resoluciones, cancelación, lectura persistida e aislamiento. Los nueve casos E2E anteriores permanecen literalmente intactos; se seleccionan únicamente el caso nuevo y la regresión Crear por modificación de su formulario. Siete perfiles restantes, listado poblado y suites de proveedores no se relanzan. CI y smoke obligatorios por cambio aplicativo. El verificador exige padre exacto, diff restringido, los tres jobs LIVE y el ZIP auténtico por digest/contenido exacto. Comprobación local aislada: ZIP auténtico, rechazo de ZIP alterado, selección exacta y siete comprobaciones JUnit (10/10); no equivale a compilación ni E2E ejecutados. La apertura/cancelación LIVE queda acreditada para su SHA anterior y exige revalidación causal del formulario cambiado; los controles LIVE no afectados se conservan. La carga de órdenes sigue limitada a la primera página de 100 (pendiente independiente si hay más órdenes). Referencias Impeccable y Humanizer consultadas en origen/pin autorizado sin ejecutar sus herramientas. Sin cambio de API, esquema, IAM, Skills ni infraestructura; rollback por revert. Sin escrituras de negocio LIVE. QA-UI-01 integral 0/150, QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADO listado poblado local de recepciones; siguiente equivalencia LIVE

[47150928581](https://github.com/solqaryn/Solqaryn/actions/runs/47150928581), SHA `f54dec6ccc3e56179ebc30da78eb883f256372d1`, intento 1 SUCCESS. Plan 144411856468: Scope Lock, QA_RECEIPT_PAGINATOR_RETRY_CAUSAL=PASS, QA_RECEIPT_PAGINATOR_JUNIT_ERROR=PASS y QA_RECEIPT_PAGINATOR_CAUSAL=PASS preserved_profiles=8 selected_cases=1. Backend 144412089825, frontend 144412089860, higiene 144412089902, smoke 144412090366 SUCCESS. [Navegador 144412089915](https://github.com/solqaryn/Solqaryn/actions/runs/47150928581/job/144412089915): QA_RECEIPT_LIST=PASS documents=22 pages=3 widths=16 late_read=PASS recovery=PASS, un caso aprobado, QA_RECEIPT_LIST_JUNIT=PASS cases=1. Cierre 144414634745 QA_RECEIPT_LIST_CLOSURE=PASS y cierre coordinado 144418844163 QA_REQUIRED_CLOSURE=PASS. [JUnit 15749535593](https://github.com/solqaryn/Solqaryn/actions/runs/47150928581/artifacts/15749535593), SHA256 4fb17076cfb0ec23e46889ea4145dc8ac0f82c58ab5d77fd56859c4e39bf715e, ZIP descargado e inspeccionado: tests=1, failures=0, errors=0, skipped=0, marcador exacto. CERTIFICADO el escenario local del listado con 22 documentos objetivo y un documento de otra orden, paginación real (tres páginas con tamaño 10), clic efectivo en selector, filtros, vacío, rango inválido, respuestas tardías, 503, envelope inconsistente, reintento, navegación al detalle, invariancia y aislamiento. Se conservan los ocho perfiles locales certificados del run 47142840020. No se acredita equivalencia funcional LIVE por smoke.

Nueva tanda read-only QA: `/recepciones-compra`, `/recepciones-compra/nueva` y detalle con ID real accesible. El workflow exclusivo verifica los ocho jobs aprobados y JUnit anterior por digest, Scope Lock, cuenta/tenant QA configurados y coincidencia de identidad desplegada por capa antes y después. Prueba tres rutas anónimas protegidas; listado autenticado con recuperación 503 y envelope negativo, filtros por estado, vacío real, ID/rango inválidos sin GET, limpieza y 16 resoluciones; tamaño de página y navegación si hay registros suficientes; detalle inválido/404 y reintento, y detalle poblado por estado disponible con apertura/cancelación de acciones autorizadas; formulario con catálogos reales, saldo de orden aprobada si existe, selector de almacén y cancelación sin guardar. Sólo GET/HEAD/OPTIONS y POST de autenticación/renovación permitidos; bloquea cualquier intento de mutación de negocio, no publica datos sensibles ni documentos. Registra explícitamente estados sin registros o permisos, que no cuentan como certificados. El nuevo verificador de ZIP/informe se contrastó en lógica aislada con el artefacto real, bytes alterados, dos informes válidos y doce inválidos (16/16 comprobaciones); no se ha ejecutado localmente el navegador autenticado. El cambio es sólo arnés de prueba y documentación, con rollback por revert. No se repiten las pruebas locales aprobadas ni CI general; no cambia código aplicativo, esquema, IAM, Skills, infraestructura ni datos LIVE. Referencia Humanizer consultada en pin autorizado. QA-UI-01 integral sigue pendiente, 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: recuperación causal del paginador, formato JUnit error

[47150319724](https://github.com/solqaryn/Solqaryn/actions/runs/47150319724), SHA `7d5de44244ba35b4a05778511fffdfe0a2cb96a9`, intento 1 FAIL. [Plan 144409655211](https://github.com/solqaryn/Solqaryn/actions/runs/47150319724/job/144409655211): Scope Lock, QA_CATALOG_RECOVERY_SELF_TEST y QA_UI01_IDENTITY_SELF_TEST aprobados; verify-paginator.py rechazó el caso previo con "exact prior failed list case". Cierre 144409889134 fallido por dependencia; los demás jobs omitidos. La corrección CSS del paginador todavía no se ejecutó.

Se descargó el [ZIP original 15748477904](https://github.com/solqaryn/Solqaryn/actions/runs/47148103759/artifacts/15748477904) y verificó SHA256 17413d85f88e3a4791f7d8e44ea18184070e2ce282c701c6348d8fc93f019075. Contiene un único caso con error de tipo TimeoutError (page.waitForResponse) y causa mat-mdc-paginator-touch-target intercepts pointer events; no contiene failure. El verificador ahora exige ese formato exacto, título, cardinalidad, tipo, causa y digest; conserva las comprobaciones de identidad, jobs y diff original. La lógica de lectura del ZIP se probó localmente con el artefacto auténtico y diez variantes negativas (bytes alterados, caso faltante, duplicado, título incorrecto, verde, omitido, elemento incorrecto, tipo incorrecto, mensaje incorrecto y causa ajena): 11/11 comprobaciones aprobadas. La ruta de recuperación exige el padre bloqueado exacto, sus dos jobs fallidos, los demás omitidos, y el diff acumulado de la reparación CSS. Se preservan CSS, E2E, backend y workflows; se selecciona el caso del listado aún no validado y los gates de CI/smoke exigidos por el cambio CSS previo. Ocho perfiles previos certificados; listado sin certificar hasta resultado funcional. Sin cambios de arquitectura, migraciones, IAM, Skills, infraestructura ni datos LIVE. Rollback por revert. QA-UI-01 integral pendiente 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: corrección del área táctil del paginador de recepciones

[47148103759](https://github.com/solqaryn/Solqaryn/actions/runs/47148103759), SHA `4cccde1811cabbe543d4836594054560ef3d056d`, intento 1 FAIL. Plan 144401658242 SUCCESS: Scope Lock, QA_RECEIPT_LIST_JUNIT_SELF_TEST=PASS cases=7, QA_RECEIPT_LIST_RETRY_CAUSAL=PASS y QA_RECEIPT_LIST_CAUSAL=PASS preserved_profiles=8 selected_cases=1. Backend 144401867193, higiene 144401867240, frontend 144401867365 y smoke 144401867466 SUCCESS. [Navegador 144401867443](https://github.com/solqaryn/Solqaryn/actions/runs/47148103759/job/144401867443): el escenario creó las 22 recepciones de la orden, comprobó persistencia, aislamiento, listado y navegación de páginas; falló al cambiar de 20 a 10 registros (línea 608), porque mat-mdc-paginator-touch-target intercepta el clic real del mat-select. Los cierres 144404742667 y 144407139645 fallaron por dependencia. [JUnit 15748477904](https://github.com/solqaryn/Solqaryn/actions/runs/47148103759/artifacts/15748477904), SHA256 17413d85f88e3a4791f7d8e44ea18184070e2ce282c701c6348d8fc93f019075. Ocho perfiles locales anteriores continúan certificados; el nuevo caso de listado no se certifica parcialmente.

Corrección: extender a app-recepciones-compra-shell las dos reglas institucionales existentes en frontend/src/styles.scss para compras, ventas y centros de costo. Se preserva área nativa mínima de 44 px en los botones; la capa táctil auxiliar queda contenida y sin interceptar puntero. No se altera ningún otro selector, lógica de paginación, contrato API, permisos, datos ni aserciones E2E. El verificador de recuperación exige padre y HEAD exactos, diff restringido, igualdad del CSS salvo las dos extensiones de alcance, cinco jobs aprobados y tres fallidos exactos y JUnit fallido por digest y causa de intercepción. El plan conserva CI y smoke obligatorios por cambio de CSS aplicativo, ejecuta exclusivamente el caso funcional fallido y no repite los ocho perfiles ni suites documentales. Referencias Impeccable y Humanizer consultadas en origen/pin autorizado; sin ejecutar código externo. Revisión estática, sin checkout ejecutable local; prueba de clic real pendiente de Actions. Rollback por revert. Sin cambios de arquitectura, esquema, IAM, Skills, infraestructura ni datos LIVE. QA-UI-01 integral pendiente 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: recuperación del verificador del listado de recepciones

[47146603903](https://github.com/solqaryn/Solqaryn/actions/runs/47146603903), SHA `0dac44639eecc2639c2412e614673b3c9bc94d97`, intento 1 FAIL. [Plan 144396216362](https://github.com/solqaryn/Solqaryn/actions/runs/47146603903/job/144396216362): PROJECT SCOPE GATE OK, QA_CATALOG_RECOVERY_SELF_TEST=PASS, QA_UI01_IDENTITY_SELF_TEST=PASS. El verificador `verify-list.py` falló en la línea 62 con NameError (variable c sin definir al evaluar el JUnit); el cierre dependiente 144396541185 falló y los demás jobs quedaron omitidos. No hubo ejecución funcional nueva. Permanecen certificados los ocho perfiles locales del SHA 843b653c, run 47142840020 y JUnit 15745621598.

Se corrige la evaluación de todos los casos y se exige cardinalidad, nombres exactos y ausencia de failure/error/skipped en cada caso. La lógica aislada se ejecutó localmente con siete comprobaciones: ocho casos válidos, conjunto incompleto, duplicado, nombre inesperado y presencia de cada uno de los tres marcadores negativos; PASS. Se incorpora el mismo self-test al verificador antes de consultar GitHub. El enrutamiento de recuperación exige padre fallido exacto, ancestro verde, diff acumulado original y diff correctivo restringido, jobs fallidos/omitidos exactos y JUnit anterior por digest; conserva código aplicativo, E2E y workflows sin cambios respecto del commit fallido. Se relanza únicamente la tanda que no llegó a ejecutarse, incluidos CI, listado poblado y smoke obligatorios. No se repiten los ocho perfiles ni suites de proveedores. Sin cambios de arquitectura, API, esquema, IAM, Skills, infraestructura ni datos LIVE. Cierre nuevo pendiente de GitHub; rollback por revert. QA-UI-01 integral sigue sin certificar, 0/150, QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADOS ocho perfiles locales de recepciones; listado poblado

[47142840020](https://github.com/solqaryn/Solqaryn/actions/runs/47142840020), SHA `843b653ca78ee8384a3f7c3178c89137ac6c206e`, intento 1 SUCCESS. Plan 144382739843: Scope Lock y QA_RECEIPT_UTC_RECOVERY_CAUSAL=PASS. Higiene 144382982930, backend 144382982957, frontend 144382983074 y smoke 144382983873 SUCCESS. [E2E 144382983655](https://github.com/solqaryn/Solqaryn/actions/runs/47142840020/job/144382983655): Crear, Editar, Confirmar, Aprobar, Rechazar, Anular, Lector y SinAcceso 8/8; QA_RECEIPT_INTEGRAL=PASS cases=8. Cierre 144386043596 y cierre coordinado 144389262640 SUCCESS. [JUnit 15745621598](https://github.com/solqaryn/Solqaryn/actions/runs/47142840020/artifacts/15745621598), SHA256 b0dfd90631070cd41c430d29a80f43b33ee4e0d21986e2a2e13143230e2d0e41. CERTIFICADOS estos ocho escenarios en MySQL descartable, incluidas confirmación y anulación con fecha UTC a microsegundos, igualdad estricta con relectura, reintento idempotente y saldo revertido, permisos efectivos, concurrencia, recuperación y aislamiento. Los ocho casos aprobados permanecen intactos en el archivo E2E. El smoke no acredita la operación autenticada LIVE.

Siguiente tanda QA-UI-01: listado de recepciones. El componente aceptaba metadatos de una página distinta, conteos inconsistentes y filas duplicadas; un ID de orden no válido podía ampliar o enviar indebidamente la consulta. Se valida ID entero positivo del rango API, página y tamaño solicitados, total de páginas, cardinalidad y unicidad; se preserva el tratamiento de error y la posibilidad de reintentar. Se añaden dos pruebas unitarias. Nuevo E2E con 22 recepciones reales de una orden (20 borradores, una recibida y una anulada), más un registro de otra orden, paginación de 20 y 10, filtros combinados, vacío filtrado, rango invertido sin GET, lectura tardía real, 503 y metadatos incorrectos con recuperación, navegación al detalle, 16 resoluciones e invariancia/aislamiento. Se usan exclusivamente fixtures descartables. El verificador exige el SHA causal anterior, sus ocho jobs aprobados, digest del JUnit y conservación literal de los ocho E2E. Se selecciona sólo el nuevo caso de listado, CI y smoke por cambio aplicativo; no se repiten los ocho E2E ni suites de proveedores. Revisión estática sin checkout local; resultado nuevo pendiente. Referencias Impeccable y Humanizer consultadas en pins autorizados sin ejecutar código externo. No cambia API, esquema, IAM, Skills, infraestructura ni datos LIVE; rollback por revert. Certificación integral QA-UI-01 continúa pendiente, contador 0/150, QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — QA-UI-01: recuperación causal de fechas UTC de recepciones

- [47136986874](https://github.com/solqaryn/Solqaryn/actions/runs/47136986874), SHA `4c1d9c686a075e1a66c1580c661fdfe3c22210c2`, intento 1: plan Scope Lock, CI frontend/backend y smoke aprobados; [job 144362085013](https://github.com/solqaryn/Solqaryn/actions/runs/47136986874/job/144362085013) 7/8, único fallo Anular. [JUnit 15740721353](https://github.com/solqaryn/Solqaryn/actions/runs/47136986874/artifacts/15740721353), SHA256 9e5b90e12732168003730ee52e39e91d5b82d40dd72e618f7ec3937018e0af34. Diferencia: POST devuelve 15:23:35.3722118Z y GET 15:23:35.372211. El snapshot Oracle declara ambas fechas datetime(6).
- Corrección en RecepcionCompraService: normalizar los instantes UTC de confirmación y anulación a microsegundos antes de persistir, y marcar UTC al mapear valores hidratados de MySQL. Se mantiene igualdad estricta del documento, se exige marcador Z y precisión de hasta seis decimales, y se añade relectura inmediata de confirmación y reintento idempotente de anulación sin doble reversión. Pruebas unitarias de fechas nulas, siete decimales y DateTimeKind de origen.
- El verificador causal exige el padre fallido exacto, los jobs aprobados y fallidos, digest del JUnit y siete casos aprobados más el fallo concreto. Se revalida la suite de ocho perfiles porque todos consumen el mapper compartido; no se repiten suites de proveedores ni barridos generales. El cierre coordinado conserva CI, smoke y cierre obligatorio. Revisión estática; compilación y E2E causal pendientes. Sin cambio de esquema, dependencias, roles, IAM, Skills, infraestructura ni datos LIVE. Rollback por revert del changeset. Sin incrementar 0/150 ni certificar recepciones hasta evidencia suficiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-03 Honduras — CERTIFICADOS documentos poblados locales; corrección de recepciones de compra

[47134013377](https://github.com/solqaryn/Solqaryn/actions/runs/47134013377), SHA `ecaf9eff3716bf8bbd3a8b8bfb56a2a3a0087c98`, intento 1 SUCCESS. Plan 144351069961: Scope Lock y QA_SUPPLIER_POPULATED_CAUSAL=PASS preserved_live=6 preserved_create=3. [Navegador 144351280469](https://github.com/solqaryn/Solqaryn/actions/runs/47134013377/job/144351280469): QA_SUPPLIER_POPULATED_FACTURAS=PASS documents=12, DEVOLUCIONES=PASS documents=22 y NOTAS=PASS documents=12; los tres incluyen late_read=PASS late_action=PASS uncertain=PASS. QA_SUPPLIER_POPULATED=PASS cases=3 y cierre 144353614272 QA_SUPPLIER_POPULATED_CLOSURE=PASS families=3. [JUnit 15738932657](https://github.com/solqaryn/Solqaryn/actions/runs/47134013377/artifacts/15738932657), SHA256 eb5cac811e010db419957a1de9b1f6f20754e74e764fbd13e2edea012657eba2. CERTIFICADOS los tres escenarios locales con 46 documentos objetivo, dos páginas por familia, filtros, 16 resoluciones de tabla y detalle poblados, respuestas tardías de lectura y acción, aislamiento y relectura tras resultado incierto. La equivalencia LIVE previa sigue acreditada sólo en los estados realmente ejercitados (sin documentos existentes); no se introducen registros en el entorno servido. Se mantienen los 24 perfiles y nueve casos de formularios de proveedores aprobados.

Siguiente tanda: recepción de mercancía, dependencia de facturas/devoluciones. Se detectó que el detalle inicializaba el ID desde snapshot una sola vez, aceptaba envelopes sin validar y no aislaba la respuesta de operaciones respecto de un cambio de parámetro; además el formulario generaba una nueva clave de idempotencia para cada intento de un mismo payload. Se reutiliza DetalleDocumentalConsulta con validación de ID, estado, totales e identidad, suscripción cancelable al paramMap, ocultación de datos ante rechazo, reintento válido, cierre del diálogo anterior al cambiar de documento, comprobación de permisos al despachar y versionado de resultado de confirmación/anulación. Un resultado de acción incierto exige releer. El formulario conserva la clave por payload exacto durante la vida de la instancia, bloquea controles mientras guarda y valida identidad de la orden confirmada. No se afirma idempotencia entre distintas instancias de navegador ni para payloads distintos. Ajustes responsive acotados de formulario y detalle; prueba unitaria nueva de estabilidad de clave. Se consultaron Impeccable y Humanizer en origen/pin registrado, sin ejecutar herramientas externas.

Ocho nuevos E2E con perfiles efectivos y DB descartable: Crear, Editar, Confirmar, Aprobar, Rechazar, Anular, Lector y SinAcceso. Crear incluye Almacenes:Ver como dependencia ya exigida por el controlador, sin modificar roles servidos. Casos de autorización/denegación, acceso directo, datos reales, cancelación, recuperación de alta después de que el servidor haya persistido y se pierda la respuesta, misma clave/mismo ID y un único borrador; edición API (no existe ruta de edición en UI), confirmación con saldo materializado, navegación con diálogo y operaciones pendientes, 503 antes de despacho y reconciliación, anulación con motivo y saldo revertido, identificadores inválidos y 404, rechazo de envelope y recuperación, aislamiento A/B, geometría de 16 anchos en formulario y detalle. Se conserva la evidencia anterior por digest de JUnit y diff causal. Único workflow coordinado: CI, smoke QA y ocho E2E nuevos; sin repetir barrido general ni suites de proveedores. Compilación/ejecución pendientes de Actions; revisión estática sin checkout ejecutable local. Sin cambios de API/DTO, backend, esquema, datos servidos, IAM, dependencias, Skills o infraestructura. Rollback por revert. Continúa QA-UI-01; no se incrementa 0/150 hasta acreditar los requisitos integrales de cada ruta. Los escenarios LIVE poblados de proveedores requieren datos autorizados disponibles; no se sustituyen por una prueba local.

## 2026-12-03 Honduras — CERTIFICADO alcance LIVE documental ejecutado; nueva tanda poblada descartable

[47131843512](https://github.com/solqaryn/Solqaryn/actions/runs/47131843512), SHA `915f082d0fe63d4d1ec4993cd35821f96178d142`, intento 1 SUCCESS. [Plan 144343362341](https://github.com/solqaryn/Solqaryn/actions/runs/47131843512/job/144343362341): Scope Lock y QA_SUPPLIER_LIVE_CAUSAL=PASS preserved_authenticated=9 preserved_supplier_forms=9. [Navegador 144343612067](https://github.com/solqaryn/Solqaryn/actions/runs/47131843512/job/144343612067): acceso configurado, identidad QA verificada y estable, tres listados y tres detalles negativos PASS, seis rutas anónimas protegidas, recuperación de 503/envelope negativo, filtros, vacío real, geometría de 16 resoluciones, tres aperturas/cancelaciones de alta PASS, cero escrituras de negocio. [Cierre 144345770656](https://github.com/solqaryn/Solqaryn/actions/runs/47131843512/job/144345770656): QA_SUPPLIER_LIVE_CLOSURE=PASS mandatory=6. [Artefacto JSON 15738685043](https://github.com/solqaryn/Solqaryn/actions/runs/47131843512/artifacts/15738685043), SHA256 6b4068b12eabd602273689671e77a15a2137b62be2a9246cca6f8aa03c406b87. CERTIFICADO ese alcance de ejecución real en las tres familias. El informe registra en las tres pagination=NOT_APPLICABLE_SINGLE_PAGE, populatedDetail=NOT_RUN_NO_RECORDS y editForm=NOT_RUN_NO_EDITABLE_RECORD. No se atribuyen pruebas de páginas adicionales, detalles poblados ni edición LIVE; no existen documentos accesibles en ese contexto. Se preservan los resultados locales aprobados de 24 perfiles y nueve formularios, así como las nueve interfaces LIVE anteriores.

Nueva tanda QA-UI-01: tres E2E independientes, uno por familia (factura, devolución y nota de crédito). Se reutiliza la preparación de usuarios/roles y la cadena probada de producto, variante, proveedor, orden aprobada, recepción confirmada y documentos dependientes sobre API y MySQL descartables. Se preparan 46 documentos objetivo (12 facturas, 22 devoluciones, 12 notas), además de dependencias, para demostrar dos páginas reales de cada listado; conteos y filas exactos, ausencia de duplicados u omisiones, avance, retroceso, reinicio de página por filtro de estado, y geometría de tablas y detalle poblados en 16 anchos. Se retiene una respuesta GET real de un filtro antiguo mientras llega otra, y se comprueba que no reemplace la consulta vigente; cambio de parámetros en la misma instancia con GET anterior retenido; respuesta de confirmación real de documento A retenida hasta visualizar B, sin contaminación de estado ni persistencia ajena; rechazo 503 controlado antes del servidor, ocultación de acciones ante resultado incierto, relectura independiente y recuperación; invariancia y aislamiento A/B. Las escrituras se limitan al runner descartable; no se fabrican registros LIVE. Verificador causal del nuevo workflow exige el JSON anterior por SHA256 y el conjunto exacto de jobs y cambios, y cierre JUnit de los tres casos sin omisiones. No se relanzan los 24 perfiles, nueve formularios, nueve LIVE previos, ni CI general. Sólo arnés de pruebas y documentación, sin cambios de código aplicativo, API, esquema, IAM, Skills, infraestructura ni datos LIVE. Revisión estática, ejecución funcional pendiente de Actions; rollback por revert. El contador de rutas integrales permanece 0/150 y QA-UI-02 sin iniciar.

## 2026-12-03 Honduras — CERTIFICADA equivalencia LIVE autenticada de nueve interfaces

[47129802842](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842), SHA `94441738214cce87f897f654e10fe7b7759e7164`, intento 1 SUCCESS. [Plan 144336076249](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842/job/144336076249): Scope Lock y QA_LIVE_AUTH_CONTINUATION_CAUSAL=PASS supplier_forms=9 residual_local=9. [Navegador 144336316305](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842/job/144336316305): QA_LIVE_ACCESS=CONFIGURED, QA_LIVE_AUTH_IDENTITY=PASS backend=79a86fabe8f4d760b64320c436ff19e6600f249e frontend=94441738214cce87f897f654e10fe7b7759e7164; nueve rutas anónimas protegidas, ocho listas y reporte administrativo PASS, QA_EQUIVALENCE_AUTHENTICATED=PASS routes=9 y QA_LIVE_AUTH_IDENTITY_STABLE=PASS. [Cierre 144338352114](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842/job/144338352114): QA_LIVE_AUTHENTICATED_CLOSURE=PASS routes=9. Certificado el alcance de lectura, recuperación, filtros y geometría de las nueve interfaces con la cuenta QA designada y sin mutaciones de negocio. No se acredita por ello el resto de operaciones o rutas. Se conservan los nueve escenarios de formularios de proveedores y las demás evidencias aprobadas. Los logs son la evidencia LIVE; no hubo artefacto adicional.

Nueva tanda: equivalencia LIVE documental de proveedores. Tres listas (facturas, devoluciones y notas de crédito), tres detalles negativos; recuperación de lecturas 503 y envelope rechazado antes del servidor, filtros de estado, vacío real, cotejo de filas y conteos API, 16 resoluciones, paginación cuando exista segunda página. Identificadores inválidos y detalle inexistente con denegación de exposición de datos. Cuando exista un documento real se comprueba su detalle y recuperación; cuando se muestre enlace de alta/edición se comprueba apertura y cancelación sin guardar. Los casos sin datos o permiso visible se registran como NOT_RUN o NOT_APPLICABLE, no como certificados. Se exige identidad QA estable y un informe JSON sin datos de negocio ni credenciales. No se repiten los nueve LIVE anteriores, E2E locales ni CI general. Sin cambios de código aplicativo, API, esquema, IAM, Skills, dependencias, infraestructura ni datos de negocio. Revisión estática; validación funcional pendiente. Rollback por revert. Contador integral 0/150; QA-UI-02 sin iniciar.

## 2026-12-03 Honduras — CERTIFICADO formularios documentales locales; habilitación de autenticación LIVE

[47128255037](https://github.com/solqaryn/Solqaryn/actions/runs/47128255037), SHA `79a86fabe8f4d760b64320c436ff19e6600f249e`, intento 1 SUCCESS. Plan 144330533787: Scope Lock y QA_SUPPLIER_FORMS_RETRY_CAUSAL=PASS preserved=7. Navegador 144330735314: edición de factura y nota de crédito 2/2 PASS, normalización exacta, cancelación, rechazo, recuperación, duplicidad, persistencia y aislamiento aprobados; QA_SUPPLIER_FORMS_RETRY=PASS cases=2. Cierre 144333251979: QA_SUPPLIER_FORMS_RETRY_CLOSURE=PASS total=9 preserved=7 recovered=2. [JUnit 15734467532](https://github.com/solqaryn/Solqaryn/actions/runs/47128255037/artifacts/15734467532), SHA256 1d6ea0a6b11063b685693a2c418d827f349cf0d883bc16e3af7fbdaa38f6f366. Los siete casos de [47125718093](https://github.com/solqaryn/Solqaryn/actions/runs/47125718093) y los gates de CI y smoke aprobados se conservan por equivalencia; CERTIFICADO el conjunto local de nueve escenarios (seis altas/ediciones, tres controles de identificador) de los tres formularios, incluido su guardado UI real. No se relanza el conjunto ni se interpreta como cobertura integral de rutas.

El propietario confirmó y mostró las tres referencias configuradas en Environment QA, con tenant designado 1. Se registra la existencia, no el contenido de los secrets ni una autenticación aún no realizada. Desbloqueada la ejecución del alcance LIVE pendiente: auditoría, períodos contables, solicitudes y órdenes de compra, colores, tallas, marcas, modelos y reportes administrativos. Se reutiliza sin modificación el navegador de equivalencia: login normal de la cuenta designada, comprobación de tenant, recuperación de lectura con fallos controlados antes de servidor, filtros, geometría de 16 resoluciones, control de escrituras de negocio, guard anónimo de nueve rutas y verificación de identidad QA en las respuestas reales. El nuevo gate exige Scope Lock, prueba causal de los dos JUnit de formularios (7+2), evidencia de recuperación local 9/9 de 47025892137 y el paso autenticado omitido de 47121307002; disponibilidad de referencias sin mostrar valores, identidad estable por capa con frontend SHA exacto y backend equivalente, readiness y estabilidad después del navegador, salida autenticada PASS. No se repiten los E2E descartables, CI general, migraciones ni el barrido global. La prueba sólo utiliza la cuenta autorizada mediante las referencias del environment QA; sin cambios de aplicación, datos de negocio, IAM, permisos, Skills, infraestructura ni despliegue manual. Revisión estática y verificación causal delegada al runner; rollback por revert del changeset. La certificación LIVE y el cierre integral QA-UI-01 siguen pendientes del resultado. Contador integral 0/150, QA-UI-02 sin iniciar.

## 2026-12-03 Honduras — Recuperación de dos ediciones; siete E2E aprobados

[47125718093](https://github.com/solqaryn/Solqaryn/actions/runs/47125718093), SHA `85b0adfa3222f21a36490f8d0fb0a9d728f7e94a`, intento 1 FAIL. Plan 144321426627, frontend producción 144321624473, higiene 144321624596, backend 144321624639 y smoke QA 144321625000 SUCCESS. [Navegador 144321624742](https://github.com/solqaryn/Solqaryn/actions/runs/47125718093/job/144321624742): 7 PASS, 2 FAIL. Alta e identificadores de facturas, alta/edición/identificadores de devoluciones y alta e identificadores de notas de crédito aprobados. Edición de factura y edición de nota fallaron en la verificación del valor inicial de numeroFactura/numeroNotaCredito: fixture en minúsculas, registro y formulario en mayúsculas. Los cierres 144324050770 y 144326840823 fallaron por esa dependencia. [JUnit 15732377929](https://github.com/solqaryn/Solqaryn/actions/runs/47125718093/artifacts/15732377929), SHA256 55b622cd7a77c8e3a8f8dc777f4a05b61daafa73938d18e9b8998ac2614fd7d8.

Causa comprobada: FacturaProveedorService.cs normaliza NumeroFactura con Trim().ToUpperInvariant() en NormalizarYValidarCabecera y la asignación a la entidad; NotaCreditoProveedorService.cs aplica NormalizarNumero con la misma normalización al crear y editar. No se modifica el contrato. El E2E exige el número canónico exacto tanto en el borrador persistido como en el formulario, conserva el ingreso original en minúsculas en PUT y exige la normalización exacta de la respuesta real y de la lectura posterior. Se mantienen las aserciones de cancelación, rechazo 503, duplicidad, geometría de 16 resoluciones, persistencia y aislamiento. Las únicas dos pruebas seleccionadas son supplier-form facturas Editar y supplier-form notas Editar. Verificador causal del nuevo workflow comprueba padre, HEAD QA, diff exacto, Scope Lock, código aplicativo y configuración inalterados, jobs previos y JUnit por SHA256 con los siete casos verdes y dos fallidos exactos. No se relanza CI general, smoke QA ni otros casos; se reconstruye exclusivamente el entorno descartable requerido para probar los dos fallos. Cierre obligatorio exige los 2/2 nuevos y la prueba causal de los 7/7 previos. Revisión estática sin checkout local completo. No se certifica todavía el conjunto de nueve. Sin cambios en aplicación, esquema, IAM, Skills, despliegues manuales ni infraestructura; rollback por revert.

LIVE autenticada: las tres referencias se configuran en Settings > Environments > QA (https://github.com/solqaryn/Solqaryn/settings/environments). Dos environment secrets, SOLQARYN_QA_LIVE_TEST_USERNAME y SOLQARYN_QA_LIVE_TEST_PASSWORD, con una cuenta existente dedicada a pruebas QA, autorizada para las nueve pantallas; environment variable SOLQARYN_QA_LIVE_TEST_TENANT_ID con el identificador numérico de su empresa QA. El titular puede comprobarlo en su sesión de QA mediante localStorage.getItem('solqaryn_empresa_solicitada_id'), sin compartir credenciales. Las referencias no se introducen en archivos ni logs. Las consultas del conector a metadatos de Environment/Secrets/Variables QA no están permitidas; se requiere configuración por el propietario. No se vuelve a ejecutar autenticación hasta que esté configurada. Smoke verde no equivale a autenticación. Contador integral 0/150; QA-UI-02 sin iniciar.

## 2026-12-03 Honduras — CERTIFICADO RBAC documental local; cierre de formularios de proveedor

[47123708279](https://github.com/solqaryn/Solqaryn/actions/runs/47123708279), SHA `44667d344d85aa47d544e49a2f3d6b19115b462e`, intento 1 SUCCESS: plan 144314226965, navegador 144314538149 y cierre 144317307200 SUCCESS. Scope Lock y QA_SUPPLIER_RBAC_CAUSAL=PASS preservaron los ocho casos de catálogos; QA_SUPPLIER_RBAC=PASS cases=24 y QA_SUPPLIER_RBAC_CLOSURE=PASS. Ocho perfiles en cada una de facturas, devoluciones y notas de crédito: 24/24, sin fallos ni omitidos. Permisos efectivos, denegaciones 403, acceso directo, estados y acciones, persistencia, invariancia, aislamiento A/B y geometría 320/1280; Crear/Editar por API real, Confirmar/Anular desde UI. Aprobar/Rechazar no conceden mutaciones documentales. [JUnit 15730213549](https://github.com/solqaryn/Solqaryn/actions/runs/47123708279/artifacts/15730213549), SHA256 8265230b5bb5b91e676c77614aedb6129bb72356a93cde17644b35d88cb8c1d7. CERTIFICADO exclusivamente este subalcance RBAC local. Los controles anteriores no se relanzan.

Nueva tanda: inspección de los tres editores detectó que Number(route.snapshot.paramMap.get('id')) convertía un identificador inválido en modo de alta y que los handlers de guardado de factura/nota no impedían por sí mismos un segundo submit. Se reutiliza idDetalleProveedor para distinguir alta de edición inválida, se bloquean envíos simultáneos en los tres editores y se evita presentar una edición de nota vacía después de un error de lectura. Se corrigen las restricciones de ancho de grids, campos y encabezados en los tres formularios sin alterar listas/detalles ni contratos HTTP. No se cambia arquitectura, routing, permisos, DTO, dependencias, esquema, datos LIVE ni migraciones. Referencias consultadas en sus pins: Impeccable harden/craft-floor y Humanizer; sin ejecutar scripts externos. Revisión estática, sin checkout ejecutable local; pendiente validación causal.

Nueve E2E nuevos: seis altas/ediciones con usuario de permiso exacto, dependencias API reales, validación de campos/cantidades, cancelación sin escritura, geometría de las 16 resoluciones, fallo 503 inyectado antes del servidor, segundo submit durante petición pendiente, preservación de valores, recuperación mediante guardado real, conteos e invariancia MySQL, navegación/relectura, aislamiento empresarial; tres controles de identificador cero, alfabético, fuera de rango y registro inexistente, sin mutación. Un único workflow coordinado selecciona compilación/CI y smoke QA por cambio de frontend, más nueve E2E y cierre obligatorio; el barrido general de rutas y las pruebas RBAC previas no se repiten. Verificador causal exige JUnit de 24 resultados previo por SHA256 y demuestra que listas, detalles y backend permanecen equivalentes. Rollback por revert de este changeset. El resultado de los nueve E2E y la equivalencia desplegada permanecen pendientes; smoke no equivale a autenticación LIVE. El bloqueo de acceso LIVE ya registrado en 47121307002 sigue sin una resolución acreditada; no se introducen credenciales. No se incrementa 0/150 ni se inicia QA-UI-02.

## 2026-12-03 Honduras — CERTIFICADO recuperación RBAC local de catálogos; nueva tanda documental de proveedores

[47121307002](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002), SHA `a8b605e24517b1b16b6962ba1510d33ecbea214c`, intento 1 SUCCESS: [plan 144305763981](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002/job/144305763981), [Chromium 144306008014](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002/job/144306008014), [cierre 144308660354](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002/job/144308660354) SUCCESS. Scope Lock, QA_CATALOG_RECOVERY_SELF_TEST=PASS, QA_CATALOG_PREEXECUTION_RECOVERY=PASS, QA_CATALOG_RETRY_CAUSAL=PASS preserved=106, QA_CATALOG_RBAC_RETRY=PASS cases=8 y QA_REQUIRED_CLOSURE=PASS. Crear y editar colores, tallas, marcas y modelos: 8/8 E2E, sin fallos ni omitidos, denegación 403 de las cuatro acciones restantes por perfil, invariancia, dependencia de marca, nombre exacto, POST/PUT único, lectura persistida y geometría del grupo 768/1024/1280/1440 según caso. [JUnit 15731712188](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002/artifacts/15731712188), SHA256 8ea664df31ac2d336f400f0a0f6137bde4017f8f649cbdefd11f64da086e1785. CERTIFICADO este alcance local; no se repiten los 106 casos, otras resoluciones, compras ni administración acreditados.

LIVE: [job 144306007348](https://github.com/solqaryn/Solqaryn/actions/runs/47121307002/job/144306007348) confirmó QA_CATALOG_LIVE_ACCESS=NOT_RUN_MISSING_EXISTING_QA_ACCOUNT y QA_CATALOG_LIVE_AUTHENTICATED=NOT_RUN; el paso de nueve interfaces quedó SKIPPED. El cierre registró NOT_RUN explícitamente; el verde corresponde al alcance local, NO a autenticación. Acción humana imprescindible: configurar en [environment QA](https://github.com/solqaryn/Solqaryn/settings/environments) las referencias de una cuenta QA de pruebas existente autorizada para estas nueve interfaces: secrets SOLQARYN_QA_LIVE_TEST_USERNAME y SOLQARYN_QA_LIVE_TEST_PASSWORD y variable SOLQARYN_QA_LIVE_TEST_TENANT_ID. No compartir credenciales en chat; el conector no admite gestión de estos metadatos. No se vuelve a lanzar ese bloque hasta disponer de acceso.

Nueva tanda QA-UI-01: tres familias documentales de proveedores (facturas, devoluciones y notas de crédito), ocho perfiles por familia (crear, editar, confirmar, aprobar, rechazar, anular, lector, sin acceso), 24 casos independientes. Contratos de los tres controladores: Compras.Ver/Crear/Editar/Confirmar/Anular; Aprobar/Rechazar no habilitan estas mutaciones. Se reutilizan fixtures descartables de roles y contexto de compra; cada caso prepara tres cadenas independientes de orden aprobada/recepción confirmada y documentos reales para probar borrador, estado final y alta con referencias válidas. Se comprueba permiso efectivo, lista filtrada, acceso directo y denegación de subrutas, visibilidad de acciones por perfil/estado, geometría 320 y 1280, denegaciones API 403, rechazo empresarial, invariancia y conteos antes/después; operaciones autorizadas Crear/Editar por API real y Confirmar/Anular desde UI, cancelación del modal de factura, motivo requerido y bloqueo de envío durante petición pendiente, respuesta y persistencia. No se presume acreditado el guardado visual completo de formularios Crear/Editar ni los 16 viewports nuevos. El gate de JUnit exige exactamente 24 casos aprobados y reutiliza el artefacto de catálogos por SHA256. Sin modificación de código aplicativo, esquema, IAM servido, infraestructura, permisos, dependencias o Skills; sólo arnés de pruebas local y documentación. Revisión estática sin checkout ejecutable completo; pruebas y compilación del entorno de ensayo pendientes de GitHub Actions. Rollback por revert. No se incrementa el contador de rutas 0/150 ni se inicia QA-UI-02; permanece pendiente reconciliar operaciones y LIVE.

## 2026-12-03 Honduras — Recuperación causal antes de ejecutar los ocho E2E; comprobación LIVE independiente

[47044423080](https://github.com/solqaryn/Solqaryn/actions/runs/47044423080), SHA `0ba710980286a5abb0d56eb6e09e886fd6d11836`, intento 1, FAIL: [plan 144040541446](https://github.com/solqaryn/Solqaryn/actions/runs/47044423080/job/144040541446) aprobó Scope Lock QA y QA_UI01_IDENTITY_SELF_TEST; falló exclusivamente la descarga del log histórico 144028916416 por protección de secuencias de terminal de GitHub CLI. Job sweep 144040668594 SKIPPED y cierre 144040669659 FAIL por dependencia; cero casos E2E ejecutados y cero artefactos de prueba. No hay evidencia nueva de fallo funcional de la aplicación. Se conserva el certificado administrativo 7/7 y 2/2, compras 8/8, los 106 casos verdes del grupo anterior y los restantes grupos de navegación, sujetos al control causal exacto.

Recuperación: verificación de ambos padres y de ambos conjuntos exactos de archivos, identidad QA y SHA vigente, diff sin cambios de runtime/fixtures/gates de seguridad, readback de jobs/artifacts, lectura privada acotada de los dos logs históricos con la opción explícita de GitHub CLI, eliminación de secuencias ANSI/control y comprobación de marcadores sin imprimir el log. Auto-test de normalización y rechazo de identidad obsoleta. Se mantienen byte a byte el E2E previamente corregido, los ocho casos y el workflow de barrido dirigido. No se repiten los 106 casos, grupos verdes, compilaciones generales, RBAC administrativo ni V10, ya certificada el 1 de diciembre de 2026.

En la misma corrida, un job independiente en environment QA comprueba exclusivamente disponibilidad de las tres referencias designadas para LIVE (dos secrets y una variable), sin mostrar valores ni crear usuarios, roles o permisos. Si están configuradas, realiza login normal y los nueve recorridos LIVE existentes de recuperación, filtrado y geometría, con control de escrituras del navegador, identidad QA por capa, SHA frontend exacto, equivalencia backend, readiness y estabilidad antes/después; requiere salida autenticada PASS. Si no están configuradas o el tenant no es válido, no instala Chromium ni se autentica; emite NOT_RUN explícito. Ese resultado no certifica LIVE; el cierre de la tanda sólo puede acreditar el ámbito local aprobado. No se altera el cierre integral ni el contador de rutas 0/150; las 54 prioritarias permanecen 0/54. No se efectúan migraciones, cambios de aplicación, datos, IAM, Skills ni infraestructura. Sólo QA. Revisión estática y self-test/Scope Lock en CI; sin checkout ejecutable local. Rollback por revert del changeset. Resultados nuevos pendientes.

## 2026-12-02 Honduras — CERTIFICADO RBAC administrativo local; recuperación de catálogos

[47040932004](https://github.com/solqaryn/Solqaryn/actions/runs/47040932004) SUCCESS en `d825f601ff178da703b8ba3bd41833bfe0ef2ce0`: plan 144028782390, navegador 144028888559 y cierre 144030301780 SUCCESS. Scope Lock QA, dos unitarias del guard de ruta, siete E2E sin fallos: lector, crear, cerrar y denegado de períodos contables; no administrador con grants de reportes y exportación (14 denegaciones HTTP 403 por perfil); aislamiento A/B de usuarios, roles y CSV y acceso directo del administrador. Los escenarios positivos ejercitan API, UI y persistencia MySQL descartable; los negativos verifican denegación e invariancia, sin mutar IAM LIVE. [JUnit 15687024127](https://github.com/solqaryn/Solqaryn/actions/runs/47040932004/artifacts/15687024127), digest declarado SHA256 abc89a16883a1fcb6fe3c27f635b6cb7ffd424d29d8b31556123b74e94f7c782. CERTIFICADO exclusivamente este alcance local. No acredita titularidad empresarial de períodos ni ejecución autenticada desplegada.

[47040932122](https://github.com/solqaryn/Solqaryn/actions/runs/47040932122) FAIL en el mismo SHA, con Scope Lock, CI backend, frontend y smoke QA aprobados. Tres grupos de anchos completos en verde; cuarto grupo 768/1024/1280/1440 con los cuatro barridos de rutas aprobados y 106 casos PASS, dos FAIL de RBAC individual de catálogos: CREAR excedió 240 s (no hay paso raíz exacto en los logs; cierre del contexto tras timeout) y EDITAR recibió nombre concatenado BASE+NUEVO en confirmación de Modelo. Se corrige el arnés para aislar los ocho pares operación/catálogo, acreditar foco y valor previo, reemplazar el nombre con interacción real y verificar valor antes de confirmar y cuerpo HTTP. Se agrega espera explícita de dependencia de marcas, límites de espera por acción, selección verificada y cierre JUnit exacto de ocho casos. Sin cambiar aserciones de autorización, persistencia, ni aplicación, esquema o IAM. Sólo se ejecuta el grupo 768 con los ocho casos de recuperación; se conservan todas las evidencias verdes del SHA anterior bajo verificador causal estricto. No se modifica el criterio general de cierre ni se inicia QA-UI-02. Revisión estática del cambio, sin checkout local completo; ejecución nueva pendiente. Rollback por revert del changeset.

La equivalencia funcional LIVE autenticada permanece NO CERTIFICADA: el cierre 47013779643 registró `QA_EQUIVALENCE_AUTHENTICATED_SCOPE=NOT_RUN_MISSING_EXISTING_QA_ACCOUNT`. No se ha acreditado cambio de esa condición; la consulta de metadatos de secrets/variables de QA no está admitida por el conector. Se requiere cuenta QA existente designada en las referencias ya definidas; no enviar credenciales al chat ni crear IAM por inferencia. No se aplica V10 ni se incrementa el contador integral de rutas.

## 2026-12-02 Honduras — CERTIFICADO RBAC granular local de compras; nueva tanda administrativa

[47038362020](https://github.com/solqaryn/Solqaryn/actions/runs/47038362020) SUCCESS sobre `04c2b6d69e0069f5343ac052978c1b229fa8a8af`, plan 144020176150, navegador 144020362385 y cierre 144021791825 SUCCESS. Scope Lock, QA_PURCHASE_RBAC_CAUSAL=PASS preserved_local=9, QA_PURCHASE_RBAC_FIXTURES=PASS roles=6 isolated=YES, QA_PURCHASE_RBAC=PASS cases=8 y QA_PURCHASE_RBAC_CLOSURE=PASS. Ocho perfiles aprobados en solicitudes y órdenes, dieciséis combinaciones perfil/módulo: creación, edición, confirmación, aprobación, rechazo, anulación, lector y sin acceso. Acciones aplicables permitidas, las restantes denegadas 403, visibilidad/habilitación, permisos efectivos, estados reales, invariancia y persistencia MySQL, aislamiento A/B y geometría móvil/escritorio en alcance probado. [JUnit 15686787674](https://github.com/solqaryn/Solqaryn/actions/runs/47038362020/artifacts/15686787674), SHA256 27ed54763e0ca678fb7e690dd0ad13c54f78f1738309f9e827603c724be2739e. No se repiten estos casos ni los nueve de recuperación. La autenticación LIVE no se infiere del resultado local.

Nueva tanda administrativa: se corrigió la inconsistencia comprobada en frontend/src/app/app.routes.ts: el hijo centro-reportes/administrativos tenía ReportesAdministrativos/Ver, sin soloAdministrador, aunque CentroReportesComponent.puedeVerAdministrativos y todos los endpoints del ReportesAdministrativosController exigen administrador efectivo. Se alinea el guard existente con el contrato de API y de navegación, sin modificar el guard compartido, sin conceder grants ni alterar backend, esquema o permisos existentes. Se añaden dos unitarias de contrato de ruta y siete E2E nuevos: cuatro perfiles de períodos (lector, crear, cerrar, denegado), dos perfiles no administradores con grants administrativos explícitos (lectura y exportación) con 14 denegaciones HTTP por perfil y navegación directa sin consultas de datos protegidos, y aislamiento de usuarios/roles/CSV entre dos empresas, con acceso directo de administrador. Los casos de períodos verifican acciones positivas reales mediante UI y persistencia, 403 y ausencia de cambio ante permisos faltantes, cancelación de cierre, filtros y geometría; no resuelven ni certifican titularidad empresarial de períodos. Fixtures de roles/usuarios y datos exclusivamente en MySQL descartable, sin mutaciones IAM LIVE. Cambios de aplicación limitados al requisito de administrador de una ruta; se preservan los demás consumidores y controles. Revisión estática sin checkout completo; gates causales y validación en CI. Pendientes: resultado de nueva tanda, validación desplegada del guard y autenticación LIVE con las referencias autorizadas, y reconciliación integral del resto de la matriz. No incrementar el contador de rutas incompletas. Sólo QA. Rollback del guard y arnés por revert del changeset.

## 2026-12-02 Honduras — CERTIFICADO recuperación local de nueve interfaces; RBAC granular de compras

[47025892137](https://github.com/solqaryn/Solqaryn/actions/runs/47025892137) SUCCESS sobre `2dd9bff2d15b170210f3f4a608325b536977b643`, plan 143978583842, navegador 143978686247 y cierre 143980245902 SUCCESS. Scope Lock, QA_RESIDUAL_RECOVERY_PLAN=PASS, preparación npm/MySQL/Chromium/frontend, QA_EQUIVALENCE_RESIDUAL=PASS cases=9 y QA_RESIDUAL_RECOVERY_CLOSURE=PASS. Nueve casos aprobados, 0 fallos/omitidos: auditoría, períodos, solicitudes, órdenes, colores, tallas, marcas, modelos y reportes. Carga demorada, estados de error/transporte y recuperación, lecturas auténticas, filtros/limpieza, reconciliación de registros y 16 resoluciones según cada caso. [JUnit 15681576721](https://github.com/solqaryn/Solqaryn/actions/runs/47025892137/artifacts/15681576721), digest SHA256 2c4162b5ae09f2770064268f393c8543540effb026b8f809fc06647af7ba49c1. Se acredita el alcance local y se conservan las evidencias públicas LIVE anteriores; no se afirma autenticación desplegada. Se inicia nueva tanda local específica de permisos granulares de compras: seis roles no administradores con exactamente una acción (Crear/Editar/Confirmar/Aprobar/Rechazar/Anular), lector y sin acceso; ocho casos para ambos consumidores, roles descartables con membresía y permisos exactos comprobados por API, autenticación normal, visibilidad y habilitación de acciones por estado y perfil, filtro/detalle de registros propios, 403 de operaciones no autorizadas sobre datos válidos, invariancia de registros/conteos ante rechazo, mutación permitida y lectura persistida, rechazo de acceso ajeno, geometría móvil y escritorio. No se repiten los nueve E2E aprobados, ni las pruebas administrativas, ni los controles públicos LIVE. No se modifica la aplicación, esquema, IAM servido, infraestructura, controles de seguridad o Skills; sólo arnés local, documentación y fixtures efímeros del MySQL del runner. Los grants de prueba no se aplican a datos QA servidos. Revisión estática sin checkout completo; validación causal y compilaciones en CI. Permanece la referencia de autenticación LIVE ausente descrita anteriormente; no se reejecuta ese bloque sin acceso. Ninguna ruta se declara integralmente certificada por inferencia. Rollback por revert de esta tanda.

## 2026-12-02 Honduras — CERTIFICADO control público LIVE; recuperación local acotada

[47013779643](https://github.com/solqaryn/Solqaryn/actions/runs/47013779643), SHA `6fd153aa7a24da73ac739dfaf260c3dea2637e69`, plan 143938021338 SUCCESS con Scope Lock, auto-test y recuperación causal; [LIVE 143938257005](https://github.com/solqaryn/Solqaryn/actions/runs/47013779643/job/143938257005) SUCCESS: equivalencia de árboles frontend/backend, frontend exacto `6fd153aa7a24da73ac739dfaf260c3dea2637e69`, backend `da39f483382cf6031598e33d836bfa9325649991`, readiness de ambas capas, pareja estable antes y después, 42/42 denegaciones HTTP reales y nueve rutas anónimas protegidas en Chromium. Marcadores reales QA_EQUIVALENCE_ANONYMOUS=PASS, QA_EQUIVALENCE_ANONYMOUS_BROWSER=PASS, QA_EQUIVALENCE_BROWSER_STABLE=PASS. Se certifica exclusivamente ese alcance público y la estabilidad de ese despliegue; no se certifica funcionamiento autenticado. El cierre 143943192911 falló deliberadamente con QA_EQUIVALENCE_AUTHENTICATED_SCOPE=NOT_RUN_MISSING_EXISTING_QA_ACCOUNT: las tres referencias del job QA_LIVE_USERNAME, QA_LIVE_PASSWORD y QA_LIVE_TENANT estaban vacías. Se intentó consultar metadatos del environment QA mediante el conector; el endpoint no está permitido. Acción imprescindible del propietario: configurar las referencias SOLQARYN_QA_LIVE_TEST_USERNAME y SOLQARYN_QA_LIVE_TEST_PASSWORD como secrets del environment QA, y SOLQARYN_QA_LIVE_TEST_TENANT_ID como variable del mismo environment, con una cuenta de pruebas ya autorizada para las nueve interfaces y tenant de pruebas; no enviar contraseñas al chat. No cambiar IAM ni usar cuentas de otro entorno. Se conserva el fallo de cierre y no se relanza LIVE sin acceso.

[47009954412](https://github.com/solqaryn/Solqaryn/actions/runs/47009954412), SHA 7a27eb82e9ec69adfe458bf970eee22604244bae, [job local 143925174144](https://github.com/solqaryn/Solqaryn/actions/runs/47009954412/job/143925174144): cancelado al límite de 90 minutos durante preparación de navegador. API y MySQL aislado, npm ci y toolchain aprobados; tras npm ci a las 19:17:29 Honduras no hubo salida del instalador anterior hasta las 20:45:41. El script iniciaba sudo apt-get update -qq para el cliente MySQL; no se puede determinar el subprocess exacto sin más logs. Los nueve E2E NO se ejecutaron y el JUnit no existe. No se clasifica ningún caso funcional como fallido o aprobado. Se sustituye la preparación monolítica por pasos acotados y observables: comprobar cliente MySQL existente y conectividad descartable, instalar sólo si falta con timeouts, descargar Chromium fijado por lockfile y verificar arranque real, instalar dependencias del navegador sólo si el arranque las requiere y con timeout, compilar de forma separada. Se conserva la configuración de MySQL, TLS, fixtures, credenciales descartables y gate exacto de 9 casos; límite global 50 minutos, con límites por fase, sin upload JUnit si el test no se ejecutó. Se refuerzan los nueve escenarios con comprobación de carga durante respuesta demorada, ocultación de resultados, reconciliación de filas y vacío tras recuperación y limpieza; selector de reintento de órdenes limitado al error de listado, y control de las cuatro consultas administrativas en rango inválido. Sin repetir casos verdes anteriores ni pruebas públicas LIVE. Revisión estática y gates de sintaxis/Scope Lock en CI; sin compilación local. No cambia código de aplicación, API, esquema, infraestructura, seguridad, roles, permisos, dependencias o Skills. Sólo QA. Pendientes: resultado local, autenticación LIVE y cobertura residual; no incrementar rutas certificadas integralmente. Rollback por revert de esta recuperación.

## 2026-12-02 Honduras — recuperación dirigida de identidad LIVE durante transición de Vercel

[47009954412](https://github.com/solqaryn/Solqaryn/actions/runs/47009954412), SHA `7a27eb82e9ec69adfe458bf970eee22604244bae`: [plan 143924921852](https://github.com/solqaryn/Solqaryn/actions/runs/47009954412/job/143924921852) SUCCESS (Scope Lock, sintaxis y QA_EQUIVALENCE_CAUSAL=PASS). [LIVE 143925174102](https://github.com/solqaryn/Solqaryn/actions/runs/47009954412/job/143925174102) FAIL en «Identidad por capa, readiness y denegaciones reales». Los logs acreditan equivalencia por capa y 21/21 pares de denegaciones (42 HTTP 401 reales), pero entre el inicio y el cierre cambió el SHA de frontend de da39f483382cf6031598e33d836bfa9325649991 a 7a27eb82e9ec69adfe458bf970eee22604244bae; backend permaneció da39f483382cf6031598e33d836bfa9325649991. Ambos SHA fueron verificados como equivalentes, no obstante la aserción final exacta falló: Served layers changed during public checks. Chromium y autenticación NO se ejecutaron. La causa es una transición de deployment inducida por la publicación anterior (Vercel construye todos los commits QA según frontend/scripts/vercel-ignore-build.mjs), no un fallo de las 42 respuestas ni de la aplicación. Se conserva ese resultado individual sin certificar el conjunto LIVE. El job local 143925174144 continúa independiente y no se cancela ni repite. Se añade una recuperación sólo LIVE: exigir frontend exacto del nuevo HEAD y tres muestras consecutivas de pareja de SHA equivalente estable, repetir únicamente el conjunto público que no cerró, preservar la aserción estricta final y permitir un único reinicio de lecturas ante transición equivalente acreditada, nunca ante un fallo HTTP. Se fija y revalida identidad también alrededor de Chromium. Auto-test de estabilización y fallo cerrado, control causal del run anterior y diff exacto; sin recompilar frontend/backend ni relanzar las pruebas locales. Cuenta QA existente únicamente; si no están configuradas las referencias de autenticación, el cierre LIVE queda explícitamente fallido por control no ejecutado, no se marca verde artificialmente. Sin cambios a la aplicación, esquema, IAM, infraestructura, credenciales, controles canónicos o entorno ajeno. Exclusivamente QA. Revisión estática; validación sintáctica y self-test en CI. Pendiente resultado del job local y nueva recuperación LIVE. No se incrementa contador integral; rollback mediante revert de la recuperación.

## 2026-12-02 Honduras — Equivalencia desplegada y recuperación conjunta de nueve interfaces

La evidencia local administrativa 46993713325 está aprobada y publicada en da39f483382cf6031598e33d836bfa9325649991; se preservan además 46963857094 y 46960065484. Vercel, cuenta personal y espacio SOLQARYN, proyecto QA prj_BIjoIFQz2oSHCosjj7lcc5blck9E, despliegue dpl_5ZzisXVeieeEMvrogCawjb9TmuSC READY, repo solqaryn/Solqaryn, ref qa y SHA da39f483382cf6031598e33d836bfa9325649991; alias canónico confirmado. Se incorpora una sola ejecución coordinada con verificación de Scope Lock y artefactos causales, identidad SHA por capa y equivalencia de árbol, readiness directo/proxy, 21 endpoints protegidos (42 respuestas 401 directas y por proxy), nueve rutas protegidas en Chromium, y nueve escenarios nuevos de recuperación de listados y reportes con MySQL descartable: transporte 503, envoltorio rechazado, lectura auténtica al reintentar, filtros, intervalo inválido, vacío filtrado y 16 resoluciones según caso. No se repiten las unitarias ni los casos locales anteriores. Prueba autenticada LIVE usa exclusivamente una cuenta de pruebas QA existente y designada, a través del login normal y las referencias de configuración SOLQARYN_QA_LIVE_TEST_USERNAME, SOLQARYN_QA_LIVE_TEST_PASSWORD y SOLQARYN_QA_LIVE_TEST_TENANT_ID del environment QA; no se ha comprobado que esas referencias estén configuradas. Si faltan, se registra NOT_RUN explícito, no PASS ni certificación funcional autenticada; las pruebas públicas y locales son independientes. No se crea usuario, rol, permiso, empresa ni sesión artificial, ni se modifica IAM, esquema, backend, frontend, dependencias o infraestructura. No hay mutaciones comerciales LIVE ni exportaciones de datos administrativos LIVE; las nueve exportaciones locales se conservan. La ejecución usa únicamente GitHub y los endpoints canónicos de QA. Sin checkout completo ni compilación local; revisión de sintaxis y contratos en CI. Certificación integral y contador de rutas permanecen sujetos a evidencias reales y restantes escenarios. Exclusivamente QA; rollback por revert de los nuevos arneses. [Documento de la tanda](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_EQUIVALENCIA_LIVE_ADMIN_COMPRAS_2026-12-02.md).

## 2026-12-02 Honduras — CERTIFICADO alcance funcional local administrativo

[Run 46993713325](https://github.com/solqaryn/Solqaryn/actions/runs/46993713325) SUCCESS en `3f98bc34cb42102d35b7933f4c518ffff6872c1e`, plan 143867295846, navegador 143867483809 y cierre 143869783119 SUCCESS. Scope Lock, QA_ADMINISTRATION_RETRY_CAUSAL=PASS, QA_ADMINISTRATION_UNITS_REUSED=PASS, QA_ADMINISTRATION_REPORTS_RETRY=PASS cases=1 y QA_REQUIRED_CLOSURE=PASS. Se verificó el digest y los tres resultados previos en CI, preservando 20/20 unitarias y dos E2E aprobados de 46971936826; el tercer E2E ahora aprobado acredita recuperación de respuesta rechazada, filtros de usuarios y roles con filas vacías/restauradas, detalle de permisos, nueve exportaciones auténticas (CSV/XLSX/PDF por tres secciones), consumidor autónomo, 16 resoluciones y rechazo de acceso no autorizado/anónimo. [JUnit nuevo 15664673965](https://github.com/solqaryn/Solqaryn/actions/runs/46993713325/artifacts/15664673965), digest declarado SHA256 9abf7cc44d680ebac070dd3b94c19bd32f1ac6c18d584c4a6949e7a2b3e43b52. Certificado local: períodos, bitácora y reportes en su alcance probado, 3/3 E2E acumulados y 20/20 unitarias. El fallo anterior queda resuelto. No se afirma equivalencia operativa LIVE ni titularidad contable; quedan controles residuales aplicables y no se contabilizan rutas incompletas. Exclusivamente QA; sin cambios de aplicación, seguridad, esquema ni infraestructura. No repetir pruebas aprobadas. [Evidencia oficial](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md).

## 2026-12-02 Honduras — recuperación del único E2E administrativo fallido

[Run 46971936826](https://github.com/solqaryn/Solqaryn/actions/runs/46971936826) FAIL sobre `bdc546c8ade0f0910fcaa3a15a5e71be2243cd5d`, intento 1: plan 143788742989 SUCCESS, Scope Lock y QA_ADMINISTRATION_CAUSAL=PASS. [Job 143788935185](https://github.com/solqaryn/Solqaryn/actions/runs/46971936826/job/143788935185): compilaciones, 20/20 unitarias en cuatro archivos, 2/3 E2E aprobados. Se acredita el alcance local exacto de períodos contables (21 períodos persistidos, alta/rechazo/cierre/confirmación/paginación y 16 resoluciones) y bitácora (filtros, paginación, detalle por teclado, aislamiento A/B y 16 resoluciones). Reportes falló al buscar el estado vacío de roles, línea 245. El estado existe en el template; el selector genérico de entrada visible puede seleccionar el panel saliente durante la transición de pestaña. Se corrige la hipótesis comprobable: esperar pestaña seleccionada y panel activo por aria-controls, usar nombres accesibles exactos, verificar valor y filas vacías/restauradas, y limitar exportaciones a ese panel; se conservan todas las aserciones anteriores. La causa exacta de la ausencia del estado se confirmará mediante el nuevo recorrido. [JUnit 15656850436](https://github.com/solqaryn/Solqaryn/actions/runs/46971936826/artifacts/15656850436), digest declarado SHA256 0df64f75bb70077f117db02a43d1dd8e4053ed44e49db6df5252d5de87dcbf45. El nuevo plan exige SHA, jobs, pasos, digest recalculado, casos exactos y equivalencia de aplicación y casos verdes. Cierre 143791926793 FAIL. Una única ejecución del E2E fallido con gate de un caso exacto y cierre obligatorio; se conservan 20 unitarias y 2 E2E verdes. Compilación y preparación necesarias. Sin cambios de aplicación, contratos, datos, IAM, dependencias, infraestructura o controles de seguridad. Revisión estática; no se declara ejecutada localmente. Pendientes: reportes, equivalencia desplegada, titularidad contable y demás brechas de matriz. No incrementar contador de rutas ni iniciar QA-UI-02. Exclusivamente QA; rollback por revert del arnés.

## 2026-12-02 Honduras — Resultado general aprobado y tanda funcional administrativa

[46963857170](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170) SUCCESS sobre 4de60d75ebd031f1f03fe0d3f9624c8f22be6308: Scope Lock, 2691/2691 backend sin omitidas, frontend y 105/105 regresiones visuales, 432/432 recorridos en cuatro grupos (108 por grupo), smoke y cierre obligatorio aprobados. El delta hasta 03db9f09d26900cf167e561a3d7c7691c883256a es sólo documental. Se conservan 4/4 unitarias y 2/2 recorridos reales de compras de 46963857094. [Evidencia y nueva tanda](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CIERRE_ADMINISTRATIVO_2026-12-02.md). Se corrigen conjuntamente fechas UTC, confirmación y estado de escritura de períodos; filtros completos, fin de día y paridad móvil de auditoría; respuestas rechazadas, consultas obsoletas, estados de roles y validación de exportaciones de reportes administrativos. Una única ejecución coordinada dirigida a componentes afectados, con MySQL descartable, pruebas unitarias, 3 E2E de persistencia, paginación, filtros, recuperación, accesibilidad y nueve exportaciones. Se preservan las pruebas generales y de compras aprobadas por alcance causal; no se modifica backend, contratos, base de datos, permisos canónicos, infraestructura, dependencias ni Scope Lock. La titularidad empresarial de períodos contables aún requiere reconciliación del contrato; no se altera ni se certifica por inferencia. Sin escrituras de negocio LIVE. Resultado nuevo y equivalencia desplegada pendientes. Revisión estática sin compilación local. Exclusivamente QA, contador integral sin incremento anticipado.

## 2026-12-02 Honduras — CERTIFICADO alcance local de tablas y decisiones de compras

[Run 46963857094](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094) SUCCESS sobre `4de60d75ebd031f1f03fe0d3f9624c8f22be6308`, plan 143759149079, navegador 143759339053 y cierre 143762431721 aprobados. Scope Lock, 4/4 unitarias, 2/2 E2E exactos, tablas de 11 registros por módulo con filtros/paginación y 16 resoluciones, envío/aprobación/rechazo/cancelación real y readback, recuperación de detalle y sincronización de órdenes PASS. [Certificado local](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_TABLAS_DECISIONES_COMPRA_CERTIFICACION_LOCAL_2026-12-02.md). Se conserva la evidencia de 46960065484 y 46920019397. La ejecución general 46963857170 continúa en curso al corte; no se relanza. Pendientes: RBAC granular de compras, equivalencia desplegada, reconciliación de consumidores y cobertura residual según matriz. Se intentó preparar una tanda conjunta, no publicada: control de seguridad de la herramienta rechazó su envío. Este changeset es estrictamente documental; no modifica aplicación, dependencias, migraciones, IAM, infraestructura, pruebas ni controles de CI. No se contabilizan rutas sin cobertura integral. Rollback por revert. Exclusivamente QA.

## 2026-12-02 Honduras — CERTIFICADO alcance de recuperación LIVE; siguiente tanda de tablas y decisiones

[Run 46960065484](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484) SUCCESS en `4f7c760780edbceaa5640e37a5aa9f0f1b0b193f`, intento 1, plan 143745247011, LIVE 143745554452 y cierre 143748435327 aprobados. Scope Lock, equivalencia por capa, readiness, 42/42 marcadores de navegador, recuperación de ambos editores en 16 resoluciones, parámetros inválidos, lector, lecturas A/B antes/después, rechazo ajeno/anónimo, cero escrituras comerciales y revocación independiente PASS. Se preservan 25/25 unitarias y 4/4 E2E locales de 46947797112 por equivalencia acreditada. [Certificado LIVE](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_RECUPERACION_EDITORES_COMPRA_CERTIFICACION_LIVE_2026-12-02.md). Próximo alcance: corregir la sincronización del listado de Órdenes tras cambios de estado (recarga del servidor conservando filtros y detalle, página válida), recuperación explícita e identidad de detalle; comprobar tablas pobladas, paginación, filtros, vacío filtrado, 16 resoluciones, transiciones reales con aprobación/rechazo/cancelación, rechazo de operación y readback A/B en MySQL descartable. Una sola ejecución coordinada con Scope Lock, causalidad, regresiones directas del shell, dos casos de navegador y cierre obligatorio; sin repetir 25 unitarias ni cuatro E2E no afectados. No se cambia backend, API, esquema, dependencias, roles, seguridad o infraestructura. No hay migración ni escritura comercial LIVE. Se preservan los certificados causales anteriores; el nuevo shell requiere evidencia propia y equivalencia desplegada. Revisión estática por API; compilación y pruebas pendientes de CI. Rollback por revert; recuento integral 0/54 y 0/150. Exclusivamente QA; no iniciar QA-UI-02.

## 2026-12-02 Honduras — CERTIFICADO alcance local de recuperación de editores; siguiente validación LIVE

[Run 46947797112](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112) SUCCESS en `c1002bc44e760a9796aca98783a3a18f7f79e1e4`, intento 1. Scope Lock, causalidad y cierre obligatorio PASS; plan 143700757577, pruebas 143701325734, cierre 143705011569. Compilaciones frontend/backend, readiness descartable, 25/25 unitarias (6 nuevas + 19 afectadas), 4/4 E2E con ambos editores y persistencia auténtica en MySQL descartable, sin fallos ni omitidos. JUnit 15641403982, SHA256 ad1f7c7a895bd93fdda06b76f557eb63e1d8aaf68babbb2247239391c9dcb0dd. [Certificado local](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_RECUPERACION_EDITORES_COMPRA_CERTIFICACION_LOCAL_2026-12-02.md). [Vercel QA](https://vercel.com/solqaryn-platform/solqaryn_qa/49MaF2ZGnWVrWUsCvqnsUZRDGSRD) READY del SHA causal por cuenta personal y equipo SOLQARYN; identidad del alias y equivalencia operativa nueva pendientes. Se publica una sola tanda LIVE de recuperación no mutante: 503 y envelope rechazado, bloqueos y geometría en 16 anchos por editor, recuperación con respuestas auténticas, 503 de detalle y 404 real, parámetros inválidos y lector sin edición. Identidades temporales A/B con permisos mínimos, revalidación por capa y revocación independiente; ninguna escritura comercial ni DDL. Conservar evidencias locales y LIVE anteriores de alcance no afectado. Sin cambios runtime, dependencias, migraciones, roles canónicos ni infraestructura; nuevo arnés y documentación solamente. La matriz mantiene 0/54 y 0/150 rutas integralmente certificadas; no iniciar QA-UI-02. El nuevo arnés fue revisado estáticamente; su ejecución y cierre se acreditarán en CI.

## 2026-12-02 Honduras — CERTIFICADO alcance LIVE de selectores y siguiente recuperación de editores

[Run 46934000493](https://github.com/solqaryn/Solqaryn/actions/runs/46934000493), SHA `43ae183b908a080b313a7f197440e7d75c1f2409`, intento 1 SUCCESS. Plan 143650473420, LIVE 143650587853 y cierre 143651265364 SUCCESS. Scope Lock, identidad, causalidad, 32/32 comprobaciones de formulario en 16 anchos por módulo, login A/B, lector, guardado inválido, ausencia de escrituras, lecturas propias antes/después (16), ajenas/anónimas (12) y revocación independiente PASS. Backend servido `058cca0fdda88932a968b9a488fe721901fec326`, frontend servido `43ae183b908a080b313a7f197440e7d75c1f2409`, equivalencia por capa demostrada; [Vercel QA](https://vercel.com/solqaryn-platform/solqaryn_qa/CgyNydoFp1ycHRAE6sYAEHydgMBF) SUCCESS. [Certificado LIVE](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_CERTIFICACION_LIVE_2026-12-02.md). No repetir los controles verdes no afectados. Revisión posterior del código real: ambos editores confundían respuesta rechazada/503 de catálogos con vacío; Órdenes permitía mostrar editor tras fallo de detalle, y Solicitudes perdía intención de editar al reintentar detalle. Se corrige diferenciación de carga/error/vacío, recuperación explícita, bloqueo de guardado durante fallo o carga, preservación del borrador y validación de identidad al leer/guardar. Orden inválida por parámetro no se convierte en alta. Se añade prueba causal de seis unitarias nuevas, regresión de las 19 directamente afectadas y cuatro E2E nuevos con catálogos reales, rechazo HTTP 503/envoltorio negativo, recuperación, variante auténtica, rechazo de guardado sin persistencia, creación y edición reales con readback por API, idempotencia de la orden y rechazo ajeno. Ejecución coordinada de una tanda, exclusivamente MySQL descartable, sin repetir las pruebas ajenas. Backend, esquema, dependencias, permisos, infraestructura y controles de seguridad intactos; no se aplican migraciones. La evidencia LIVE anterior no acredita el frontend nuevo. Pendiente CI y posterior equivalencia operativa aplicable. No se modifica el contador integral 0/54 ni 0/150; no iniciar QA-UI-02. Rollback por revert. Referencias Angular externas no ACTIVE; se conservan patrones internos del proyecto. Revisión estática mediante GitHub sin compilación local ni checkout completo.

## 2026-12-02 Honduras — CERTIFICADO el alcance local de selectores de compra

[Run 46931658184](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184), SHA `e4e66230e13da0253a19bffc6cc6f3ebbda5376f`, intento 1 SUCCESS: plan 143641643467, navegador 143641867851 y cierre 143643776959 SUCCESS; Scope Lock, cadena causal y cierre obligatorio PASS. 19/19 unitarias conservadas de 46928534844 (8 nuevas y 11 regresiones), compilación y 4/4 E2E exactos en 320/412/768/1920. JUnit 15634478495 descargado, SHA256 `fb114a0f18b975874ac9eb93211667394fcb7e0cf421b69a5f20bae42d1f53a3` recalculado, cuatro nombres únicos, cero failure/error/skipped. Se certifica el alcance local: respuestas obsoletas, selección y pertenencia, errores y recuperación, eliminación independiente de línea, variantes persistidas, A/B e inexistente con HTTP 400 sin datos, anónimo 401 y cancelación sin mutación. Se preservan los 20 escenarios de catálogos. [Certificado local](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CONSUMIDORES_SOLICITUDES_ORDENES_CERTIFICACION_LOCAL_2026-12-02.md). Vercel personal SOLQARYN QA READY sobre el SHA causal; no declarar LIVE por compilación. Se prepara una sola ejecución nueva exclusivamente LIVE para los dos formularios: identidad por capa y readiness en endpoints QA canónicos, esquema V10 ya existente, identidades temporales A/B con permisos mínimos de Compras, Productos y Proveedores, listados/catálogos vacíos reales, 16 resoluciones por formulario, añadir/retirar líneas, variante deshabilitada sin producto, validación inválida, cancelar, perfil lector, rechazo ajeno y anónimo, readback y revocación independiente. Sin escrituras de negocio ni nuevas migraciones; no repetir unitarias/E2E verdes, sin cambios de aplicación, DTO, API, schema, dependencias o infraestructura. Las operaciones pobladas de LIVE y otras brechas se mantienen pendientes según matriz. Revisión de identidad y delta antes de publicar; rollback del arnés por revert. Contador integral 0/54 y 0/150, no iniciar QA-UI-02. Exclusivamente QA.

## 2026-12-02 Honduras — Recuperación E2E de selectores de compra sin repetir unitarias

[Run 46928534844](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844), SHA `9c9f895d65a56defc6a27d6abe1cd5db0d29e1aa`, intento 1 FAIL. [Plan 143630261847](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844/job/143630261847) SUCCESS: Scope Lock, recuperación causal y conservación de 20 casos anteriores. [Job 143630411920](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844/job/143630411920): Scope, API/MySQL, compilación y unitarias SUCCESS; 8/8 de selección y 11/11 regresiones, 19/19, 2 archivos. Los cuatro E2E fallaron antes de la navegación en la línea 210 por HTTP 400 frente a [403,404]. [JUnit 15633636024](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844/artifacts/15633636024), ZIP descargado, SHA256 `6b8d87b2209b525da51b6b04724f1031fc6d121fa2ff1dff78036461c2dc472a` verificado: cuatro casos, cuatro fallos idénticos, cero errores y omitidos. Cierre 143632801568 FAIL; diez trabajos independientes SKIPPED. Causa comprobada en ProductoVariantesController.GetAll, ProductoVarianteService.ObtenerProductoAsync y ExceptionHandlingMiddleware: el producto fuera del ámbito se trata como inexistente y BusinessRuleException devuelve HTTP 400 con ApiResponse.Fail genérico. El arnés ahora exige exactamente 400, success=false, data=null, message='El producto no existe o fue eliminado.', errors=[] y equivalencia con un ID inexistente en ambos contextos; lectura propia completa, anónimo 401, autenticación, identidad de variante y ausencia de mutaciones permanecen exigidas. Se espera respuesta real del catálogo y fin de carga antes de interacción, y se verifica que ambas etiquetas son distintas. Sin cambios de aplicación, DTO, API, permisos, esquema, dependencias o unitarias. Se preservan las 19 unitarias por árbol equivalente y la evidencia causal del paso aprobado; el plan valida jobs, los tres artefactos y el JUnit fallido. Sólo cuatro E2E pendientes y controles necesarios de preparación, compilación local y cierre en una ejecución coordinada. No repetir las unitarias verdes ni los 20 casos certificados. Sin migraciones ni despliegue manual; Vercel personal SOLQARYN QA READY y SHA exacto de la aplicación `9c9f895d65a56defc6a27d6abe1cd5db0d29e1aa` verificado. Render no consultado por no requerir cambios backend. Sigue pendiente validación funcional y LIVE aplicable. Recuento integral 0/54 y 0/150. No iniciar QA-UI-02. Rollback mediante revert del arnés y orquestación. Exclusivamente QA.

## 2026-12-02 Honduras — Recuperación coordinada de selectores de compra

[Run 46923848438](https://github.com/solqaryn/Solqaryn/actions/runs/46923848438), SHA `aefc8a60118fd80aff010e4f9955e5a570104321`, intento 1 FAIL. El [plan 143612765833](https://github.com/solqaryn/Solqaryn/actions/runs/46923848438/job/143612765833) acredita SOLQARYN PROJECT SCOPE GATE OK y QA_UI01_IDENTITY_SELF_TEST=PASS; la causa exacta fue una línea vacía adicional al final del nuevo workflow (git diff --check, línea 169). Cierre 143612951636 FAIL; los once trabajos restantes SKIPPED, incluidas las pruebas nuevas, sin ejecución funcional ni migración. Se corrige el EOF y se reconoce el padre fallido en la cadena causal, conservando el conjunto original de archivos, los artefactos y los veinte casos verdes de 46920019397. La revisión previa también detecta que el catálogo rechazado podía interpretarse como vacío y permitir guardar una línea con variante nula: se registra el fallo por identidad de línea, se bloquean selector y guardado hasta recuperación explícita, se permite el catálogo vacío genuino y se conserva selección de las demás líneas al retirar una fila. Los dos formularios usan identidad de línea en su renderizado. Se amplían las seis pruebas aún no ejecutadas con aserciones de recuperación y payload y se añaden dos casos de transporte, catálogo vacío válido y fallo por línea; se ajusta el mock de la regresión afectada al contrato ApiResponse real, sin reducir aserciones. Los cuatro E2E nuevos se conservan íntegros. Una ejecución coordinada, Scope Lock completo y cierre obligatorio. Sin cambios en backend, schema, dependencias, permisos, infraestructura o controles de seguridad. La comprobación local del checkout sigue indisponible (DNS de GitHub); revisión estática y delta por API, compilación y pruebas aún pendientes. Cuenta personal y espacio SOLQARYN obligatorios para validación desplegada posterior. No se consulta otra infraestructura, ni se certifican rutas por inferencia. Rollback por revert de los cambios; no repetir DDL. Exclusivamente QA, recuento integral 0/54 y 0/150.

## 2026-12-02 Honduras — Siguiente tanda de consumidores: Solicitudes y Órdenes de compra

A partir del certificado documental `058cca0fdda88932a968b9a488fe721901fec326` y del mapa verificado de 334 archivos, se corrigen dos defectos de selección de variantes: respuestas de un producto anterior podían reemplazar las vigentes y, en órdenes, una respuesta vinculada a un índice podía acabar en otra línea al eliminar una fila. Se cancela la carga por identidad de línea, se comprueba pertenencia al producto, se descarta la respuesta obsoleta, se preserva el valor histórico en edición sin asignarlo a otro producto y se impide guardar combinaciones incompatibles o mientras la selección está cargando. La orden conserva la exigencia de variante activa; la solicitud conserva la variante opcional. Se conserva RBAC de API y las claves compuestas de empresa/producto/variante FK_QACT_040/042; sin cambios de DTO, API, datos, esquema, migraciones, permisos ni dependencias. La referencia Angular externa no está registrada ACTIVE en la allowlist QA; se aplica la arquitectura interna y el patrón vigente de selección por identidad. Pruebas nuevas: 6 unitarias sobre respuestas tardías, rechazo, recuperación y eliminación de línea, más regresión de solicitudes afectada y 4 casos Chromium con dos productos/variantes persistidos, selección real, cambio, eliminación y cancelación sin documentos; contextos propio/ajeno/anónimo. Se coordina una única ejecución con plan causal, Scope Lock, compilación y gate de resultados exactos, sin repetir los 20 casos de 46920019397 ni pruebas ajenas. El routing general permanece vigente para otros cambios; el caso especial exige padre exacto y allowlist completa. Prueba local causal pendiente, posterior comprobación desplegada cuando corresponda. Revisión estática y delta GitHub, sin checkout completo local. Rollback por revert del changeset. No se modifica el recuento integral 0/54, 0/150 ni se inicia QA-UI-02. Exclusivamente QA.

## 2026-12-02 Honduras — CERTIFICADO el alcance local de diálogos y consumidores comerciales

[Run 46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397), SHA `6ead81aa1090d13b8f5540623266655b4bf445a9`, intento 1 SUCCESS. Jobs 143598560867, 143598789983 y 143605320537 SUCCESS; Scope Lock, QA_CATALOG_FINAL_CAUSAL, QA_CATALOG_CONSUMER_MAP, QA_CATALOG_FINAL_BROWSER y QA_CATALOG_FINAL_CLOSURE PASS. 20/20 sin errores, fallos ni omisiones: 16 escenarios de cuatro catálogos en los 16 anchos oficiales y 4 escenarios comerciales Compras/Ventas en 320/412/768/1920. JUnit 15629390479 y mapa 15626097272 descargados y SHA256 verificados; 334 archivos únicos de referencia, no rutas certificadas. Certificado: [QA_UI_01_CERTIFICACION_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md](https://github.com/solqaryn/Solqaryn/blob/qa/docs/evidencias/QA_UI_01_CERTIFICACION_DIALOGOS_CONSUMIDORES_CATALOGOS_2026-12-02.md). Fallo 46917784464 resuelto, Skill QA verificada, sin repetición de pruebas aprobadas. Se conservan las evidencias LIVE de Productos; quedan por reconciliar los demás consumidores y equivalencia del alcance que corresponda. Revisión inicial detecta respuestas asíncronas potencialmente obsoletas en selectores de variantes de Solicitudes y Órdenes de compra (código localizado; falta prueba causal y corrección). Plan de cuentas: titularidad no acreditada. Recuento integral 0/54 y 0/150; no iniciar QA-UI-02. Changeset documental, sin modificaciones de aplicación, migraciones ni despliegue manual.

## 2026-12-02 Honduras — Recuperación del control de alcance de catálogos

[Run 46917784464](https://github.com/solqaryn/Solqaryn/actions/runs/46917784464), SHA `0cf03977fcdd3922949efc0b7c09067b75f408a6`, intento 1 FAIL. [Plan 143590492269](https://github.com/solqaryn/Solqaryn/actions/runs/46917784464/job/143590492269): el validador de alcance detectó dos etiquetas del arnés con terminología retirada; el inventario de consumidores y los 20 casos no se ejecutaron. Cierre 143590664564 FAIL, navegador 143590665645 SKIPPED. Se renombran exclusivamente esas etiquetas y se conserva intacto el validador. Se exige padre fallido exacto, delta correctivo de cinco archivos, delta original de doce archivos, tres jobs históricos y la evidencia LIVE previa exitosa de 46914406830. Skill instalada y Skill propia de QA verificadas idénticas (sin front matter); AGENTS.md confirma QA_MANUAL_OWNER; versiones de Angular, .NET y proveedor MySQL verificadas. Se conserva el árbol funcional, las pruebas aprobadas y las veinte pruebas nuevas sin reducir aserciones. Revisión por delta respecto del Scope Lock aprobado de `2cb185b8ee5714d594b17cf9f6a6f9b463518de6`; sin checkout completo local por falta de conectividad. La ejecución nueva debe aprobar el Scope Lock íntegro y la cadena causal antes del navegador. No se certifica todavía el alcance nuevo. Sin migraciones, cambios funcionales, despliegues manuales ni escrituras en otros entornos. Rollback por revert del commit correctivo, sin reescribir historial.

## 2026-12-02 Honduras — Certificación de recuperación LIVE de consumidores de Productos

[Run 46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830), SHA `2cb185b8ee5714d594b17cf9f6a6f9b463518de6`, intento 1 SUCCESS. Los tres trabajos obligatorios aprobados: [plan 143578282982](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578282982), [LIVE 143578533608](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143578533608), [cierre 143580900294](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830/job/143580900294). Scope Lock, pruebas negativas de identidad, cadena causal, recuperación previa y artefacto JUnit por SHA256 PASS. Se conservan 12/12 E2E y 4/4 unitarias de 46898073948, sin repetir V10 ni pruebas independientes.

QA_PRODUCT_LAYER_IDENTITY=PASS antes y después de la navegación, backend afa65622 y frontend 2cb185b8 (árbol backend equivalente demostrado); readiness Render/proxy y esquema MySQL 142 tablas/119 migraciones, creación de dos identidades temporales A/B, autenticación y contexto propio, vacío real por empresa, contexto ajeno HTTP 403 en ambos sentidos y anónimo HTTP 401 PASS. Cuatro formularios Chromium (320, 412, 768, 1920) PASS: cinco catálogos dependientes vacíos reales, nombre accesible, foco, geometría, cancelación, modelo deshabilitado en cabecera/fila/generador sin marca, cero mutaciones de negocio. Perfil lector B sin acción de creación PASS. QA_UI01_REVOKE=PASS dos veces, incluida comprobación independiente. QA_PRODUCT_CONSUMERS_LIVE=PASS y QA_PRODUCT_LIVE_RECOVERY_CLOSURE=PASS. Posteriormente [Render QA LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc83ijjbc2fs738m63b0) y [Vercel QA SUCCESS](https://vercel.com/solqaryn-platform/solqaryn_qa/GEBpHgdr1L851AGtKEsznVTZwAkj) confirmados sobre 2cb185b8. Se certifica el alcance exacto local y desplegado de consumidores corregidos, no se atribuye escritura LIVE ni cobertura integral a toda ruta. El registro de los dos fallos anteriores se conserva como histórico resuelto.

Nueva tanda dentro de los cuatro catálogos prioritarios: 16 casos de diálogos (cuatro catálogos por cuatro grupos, cada uno ejercita los cuatro tamaños oficiales del grupo, 16 resoluciones por catálogo), detalle exacto de registro inactivo, alta y confirmación de creación, activación y cancelación por teclado, contención de foco y dimensiones, retorno de foco, verificación de datos propios/ajenos y ausencia de mutaciones. Cuatro casos de consumidores comerciales de las cuatro dimensiones en Compras/Ventas: búsqueda remota real por Marca/Modelo/Color/Talla, SKU exacto, dos variantes persistidas con y sin existencias, disponibilidad diferenciada para compra/venta, contexto ajeno/anónimo, selección y consolidación del mismo SKU, retiro de fila, costo/precio y readback de stock sin crear documentos. Los fixtures y mutaciones preparatorias se limitan a MySQL/API descartables. Se añade inventario de referencias de consumidores en el árbol actual para reconciliar las dependencias; el inventario no constituye prueba funcional por sí solo. No cambiar runtime, DTO, API, permisos, dependencias, esquema ni infraestructura; sólo arnés/documentos. Nueva corrida selecciona exactamente 20 casos, gate final contra omisiones. Las pruebas aprobadas se preservan, no hay despliegue manual ni migración. Validación de la nueva tanda pendiente. Revisión de contratos reales, diff y controles de alcance; sin checkout ejecutable local completo.

Plan de cuentas mantiene su bloqueo de titularidad; no se reasignan cuentas ni se aplica una migración adicional. El recuento integral de rutas sigue 0/54 y 0/150 hasta reconciliar el inventario completo y las evidencias nuevas. Exclusivamente QA; no se inicia QA-UI-02.

## 2026-12-02 Honduras — Recuperación LIVE: saneamiento de diff y cadena causal

[Run 46909565830](https://github.com/solqaryn/Solqaryn/actions/runs/46909565830), SHA `377069704babfaececdb4a690eac318bf6673899`, intento 1 FAIL. El job plan 143560961120 acreditó Scope Lock y QA_PRODUCT_LAYER_IDENTITY_SELF_TEST=PASS, pero git diff --check rechazó un espacio final en el certificado local (línea 5). LIVE 143561227026 SKIPPED, cierre 143561225022 FAIL; no se iniciaron pruebas autenticadas ni fixtures de esta corrida. Error documental del changeset anterior, no fallo funcional ni de seguridad. Se corrige el espacio y se conserva git diff --check sobre el delta causal completo. Se verifica padre correctivo exacto, allowlist de siete archivos y las dos diferencias causales anteriores, y se reconcilian los jobs de la recuperación fallida. Se permite el SHA documental `377069704babfaececdb4a690eac318bf6673899` solamente después de comprobar que frontend, backend y los inputs de construcción/seguridad son idénticos a sus fuentes causales. Vercel confirma SUCCESS en 37706970; Render personal QA dep-dc818njrjlhs73c31ld0 LIVE sigue sirviendo afa65622 con árbol backend equivalente. No se acepta el frontend anterior afa65622. Se mantienen casos negativos, comprobación directa/proxy, artefacto JUnit por digest, readiness, aserciones LIVE y revocación. Revisado el contrato de las cinco consultas de catálogos y el permiso condicional Inventario.Crear/Almacenes.Ver: no se amplían privilegios del fixture ni se alteran los recorridos. Se conservan 12/12 E2E y 4/4 unitarias de 46898073948, así como pruebas previas, sin repetirlas. Ningún cambio de runtime, esquema, datos de negocio, infraestructura ni migración; nueva ejecución sólo de la recuperación LIVE y controles imprescindibles. No se acredita LIVE antes de resultado real. Revisión del diff completo en GitHub y comprobación de espacios finales antes de publicar; sin checkout completo local. Rollback documental y del arnés por revert. Exclusivamente QA.

## 2026-12-02 Honduras — Consumidores locales aprobados; recuperación exclusiva LIVE

[Run 46898073948](https://github.com/solqaryn/Solqaryn/actions/runs/46898073948), SHA `ca80ef86e19fcca5bfe7ddd8dca4325f3d0cccc3`, intento 1: plan 143519788931 SUCCESS (Scope Lock y evidencia causal), job local 143519975545 SUCCESS (Angular, API/MySQL descartable, 4/4 unitarias, 12/12 Playwright = 8 nuevos + 4 regresiones del formulario). [JUnit 15614456834](https://github.com/solqaryn/Solqaryn/actions/runs/46898073948/artifacts/15614456834), SHA256 `c2af9a8fb835f5f7c53a91b57111eb11aade0ec1dedd6103e056618220bc2568`. Se acreditan generador, vista previa, exclusión de inactivos/ajenos, duplicados, no submit prematuro, persistencia real de combinaciones, cambio de marca, edición/cancelación y alta real de variante, stock histórico preservado y aislamiento A/B en los cuatro anchos. Se conserva el total anterior 24/24 y los ocho casos adicionales nuevos, sin sumar cuatro regresiones como casos nuevos.

LIVE 143523073388 FAIL exclusivamente en identidad (RuntimeError: Deployed SHA or direct/proxy equivalence mismatch); el paso autenticado y preparación IAM quedaron SKIPPED. Los dos cierres dependientes fallaron como corresponde. GitHub/Vercel confirma SUCCESS de ca80ef86 y Render personal QA dep-dc818njrjlhs73c31ld0 LIVE en afa65622; el diff exacto es de 18 archivos, cuatro de frontend y resto de arnés/documentación, sin cambios de backend ni Dockerfile (COPY backend/). El requisito de SHA idéntico no contempló esa equivalencia por capa. No se declara un fallo de negocio LIVE ni se atribuye prueba autenticada a un despliegue verde.

Se añade una recuperación QA de alcance único: prueba causal de jobs y descarga JUnit por SHA256, cadena exacta de padres, allowlists completas de ambos changesets, diff de inputs de build backend y frontend, comparación de encabezados directos/proxy y ambiente QA, backend permitido sólo si su árbol es equivalente, frontend únicamente ca80ef86 o el nuevo HEAD documental equivalente. Se rechaza frontend anterior, tercero, encabezados duplicados, discrepancia proxy/backend y ambiente incorrecto mediante pruebas negativas. No se modifica ni relaja el gate general existente. Se reutiliza el recorrido autenticado original intacto (excepto selección explícita del verificador de recuperación), misma política de IAM temporal aislado y revocación, mismas aserciones de navegador, V10 ya aplicado. Ninguna migración, escritura de negocio LIVE, cambio de infraestructura ni despliegue manual; sin repetir unitarias/12 E2E aprobadas, barridos, preflight contable o V10. Revisión estática de scripts/diff y validación ejecutable en runner autorizado. Rollback por revert del arnés; pruebas nuevas LIVE pendientes. No cerrar rutas por adelantado.

Plan de cuentas continúa sin titularidad empresarial acreditada; 0/54 prioritarias y 0/150 integralmente certificadas. Exclusivamente qa; no avanzar a QA-UI-02.

## 2026-12-02 Honduras — Formulario de Productos acreditado y consumidores adicionales

[Run 46884670298](https://github.com/solqaryn/Solqaryn/actions/runs/46884670298), SHA `afa65622659d402390e8086e3a58e1ceb79ce6d7`, intento 1 SUCCESS. Plan 143472545312: Scope Lock y QA_PRODUCT_RETRY_CAUSAL=PASS, con 20 pruebas anteriores y consulta contable conservadas. Job 143472738646: cuatro formularios 320/412/768/1920 PASS, QA_PRODUCT_FORM_RETRY=PASS cases=4 preserved=20. Compilación Angular y API local aprobadas; [JUnit 15605197647](https://github.com/solqaryn/Solqaryn/actions/runs/46884670298/artifacts/15605197647), SHA256 1d2ee3bc751f79fc6fbaf151d70a1700d4bf44db2fb7c8cb8fd6620aa61b8b63. Gate 143474905230 QA_REQUIRED_CLOSURE=PASS. Total 24/24 de la tanda (20+4), sin repetir V10 ni preflight contable. Render personal QA dep-dc818njrjlhs73c31ld0 LIVE y Vercel QA 8HBryxjrfPdSodQThtrDxRsoiDhb SUCCESS sobre el SHA anterior acreditado; validación HTTP y autenticada de los consumidores modificados pendiente.

Se localizaron dos ligaduras reactivas equivalentes a la causa comprobada en el administrador de variantes y el generador de combinaciones. Corrección limitada a esos dos componentes y sus templates: FormControl como autoridad de disabled, habilitación por marca, selección incompatible descartada, sincronización en edición/cancelación, conservación de valor histórico al cargar y protección del submit del formulario padre durante vista previa. Sin cambio de DTO/API, backend, persistencia, IAM de negocio, dependencias, estilos ni esquema. Pruebas: 8 casos nuevos (generación/previsualización/duplicados y persistencia real de variantes, administrador de variantes con edición/cancelación y creación real, en cuatro anchos), 4 regresiones del formulario padre cuyo consumidor cambia, y unitarias existentes de stock/edición. Sólo fixtures MySQL descartables para escrituras de negocio; LIVE sobre SHA exacto con empresas/roles/usuarios temporales aislados, permisos mínimos de lectura y creación de A, B sin creación, cuatro recorridos de formulario vacío y revocación independiente. Sin escrituras de negocio LIVE ni migración. Gate final obligatorio. No se repiten los 20 casos independientes, pruebas contables, V10, CI o barridos no afectados; no se desactiva el routing normal para otros changesets. Se verifica equivalencia causal y metadatos de JUnit previo. Revisión estática sin checkout local completo; resultados de la nueva tanda pendientes de ejecución efectiva.

Se conserva Plan de cuentas con preflight físico acreditado (cero cuentas y referencias en la consulta) pero propiedad multitenant no certificada. Las rutas prioritarias continúan 0/54 y el total 0/150 hasta reconciliar todos los consumidores y escenarios; no iniciar QA-UI-02 ni añadir las subrutas de Productos a la cohorte como rutas certificadas. Rollback por revert, sin modificación de datos ni infraestructura. Sólo rama qa.

## 2026-12-02 Honduras — Corrección causal de los cuatro fallos del formulario de Productos

[Run 46816789829](https://github.com/solqaryn/Solqaryn/actions/runs/46816789829), SHA `1e2d04f4f9d41bb711d4efdf6f42b2113ad72520`, intento 1: Scope Lock SUCCESS (143240305355), preflight contable de solo lectura SUCCESS (143240410379). Browser 143240410400: 20 PASS (16 diálogos de catálogos y 4 filtros de Productos), cuatro FAIL (320, 412, 768, 1920 px; formulario modal, primera comprobación de aria-disabled de Modelo, esperado true, recibido false). Cierre 143242447201 FAIL por dependencia. [JUnit original 15572944225](https://github.com/solqaryn/Solqaryn/actions/runs/46816789829/artifacts/15572944225), SHA256 28f5af895ef49257385aef56fd8874c4b12a0fbd4dd7eeed4421643cb2c6d49d. No se repiten los 20 casos aprobados ni la consulta contable.

Causa: el template ligaba [disabled] a mat-select bajo formControlName, pero el estado del FormControl permanecía habilitado. Corrección limitada a ProductoFormComponent: modelo de cabecera y de variante nacen deshabilitados sin marca; sincronización enable/disable del control en cambio de marca, propagación de valores predeterminados, carga y creación/generación de variantes; se limpia el modelo incompatible en alta y se preservan las variantes históricas de solo lectura en edición. Se retiran las dos ligaduras disabled en conflicto. No cambian DTO, API, permisos, servicios, estilos, persistencia, migraciones ni otras interfaces. Las aserciones originales permanecen intactas. Regresión proporcional: compilación del runtime local y sólo los cuatro casos fallidos; gate exacto de nombres y ausencia de omisiones, evidencia anterior verificada por SHA, jobs y JUnit antes de reutilizarla. El routing de CI conserva el comportamiento normal para cualquier otro changeset; recuperación con padre y allowlist exactos. Sin nuevas consultas a la base QA ni DDL. Validación del nuevo SHA pendiente. Revisión estática del componente y consumidores; sin checkout local completo. Rollback mediante revert del cambio de formulario y routing, sin operaciones de datos.

El preflight contable acreditó 142 tablas, historial 119 con V10, cero escrituras, cero cuentas, cero jerarquías, cero referencias de asiento/configuración en el momento de la consulta. No prueba propiedad empresarial ni certifica Plan de cuentas. Se conserva su evidencia; no se amplía alcance. El recuento integral permanece 0/54 y 0/150; no declarar rutas certificadas por controles parciales. Exclusivamente QA.

## 2026-12-01 Honduras — Nueva tanda residual dirigida de catálogos y Plan de cuentas

Se preserva el cierre LIVE post-V10 de 46815114387 y su certificado en 50eb5335; no se repite DDL, respaldo, suites verdes ni barrido general. Se incorporan exclusivamente controles nuevos, en una ejecución QA con plan causal y gate final contra omisiones: 24 casos (320/412/768/1920) de teclado, foco, nombre accesible, contención y cancelación de edición/confirmaciones de cambio de estado/eliminación de Colores, Tallas, Marcas y Modelos; filtros dependientes de Productos con respuesta HTTP 503 y recuperación auténtica, combinación de cuatro selectores con registro persistido, cambio de marca sin modelo obsoleto, aislamiento y restablecimiento; formulario modal de Productos con marcas/modelos dependientes, propagación de predeterminados y exclusión de inactivos/ajenos. Los fixtures y mutaciones de prueba se limitan al runner local MySQL. La navegación transversal anterior de 16 resoluciones se conserva y no se atribuyen 16 anchos a los nuevos casos.

Plan de cuentas: CuentaContable, CuentaContableRepository y su índice de código son globales en el código actual; Finanzas.Ver/Crear/Editar no demuestra titularidad empresarial. AsientoDetalles, ConfiguracionesContables y jerarquía consumen estas cuentas; AsientoContableWriter consulta directamente el conjunto global. Se añade un preflight QA de sólo lectura (identidad exacta, historial V10 119, 142 tablas, transacciones READ ONLY, metadatos y agregados de relaciones, candidatos de membresía de creador y referencias). No se publican filas ni identificadores de negocio; una membresía actual no demuestra dueño histórico. No se reasignan cuentas, no se modifica DDL ni se acredita titularidad por esta consulta. Corrección de propiedad, migración compatible, asientos y consumidores requiere evidencia física y contrato explícito; se mantiene bloqueo de certificación de Plan de cuentas.

Alcance del changeset: arnés QA nuevo y documentos, sin cambios de runtime, contratos, permisos, datos fuente, dependencias ni infraestructura; sin despliegues manuales. Revisión estática de contratos y selectores; sin checkout ejecutable local de toda la aplicación, validación causal en GitHub Actions. Resultados nuevos pendientes: no marcar ruta integral CERTIFICADA antes de acreditar todas sus operaciones y dependencias. Recuento permanece 0/54 y 0/150. No iniciar otra cohorte ni QA-UI-02. DEV, MAIN y PROD intactos.

## 2026-12-01 Honduras — Cierre CERTIFICADO de recuperación LIVE post-V10

[Run 46815114387](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387), SHA causal `325578a194b966b8bd0b21ecdd52b03913190422`, intento 1 SUCCESS. Cinco trabajos obligatorios SUCCESS: plan 143234708158, identidad 143234816642, smoke-after 143235258689, live-auth 143235501804 y cierre obligatorio 143236516099. CI, sweep, priority, smoke previo y V10 omitidos intencionalmente por equivalencia causal acreditada (QA_POST_V10_CAUSAL_EQUIVALENCE=PASS); ninguna prueba seleccionada quedó omitida. QA_REQUIRED_CLOSURE=PASS. No repetir DDL ni gates ya acreditados.

Identidad HTTP y equivalencia: QA_DEPLOYED_BOTH_SHA=PASS (backend/frontend b5ec1209, HEAD 325578a1 equivalente); durante LIVE backend b5ec1209 y frontend 325578a1, ambos árboles funcionales equivalentes y proxy QA verificado. Readiness directo/proxy y binding MySQL PASS. Posteriormente Render dep-dc7qih9srm7s73ai4b80 LIVE y Vercel QA 2ijLS7i8tbwj9ccXMoibZLdHPEkr SUCCESS sobre 325578a1, confirmados por sus conectores personales. No es necesaria otra ejecución ni despliegue manual para publicar esta evidencia documental.

LIVE: 15 endpoints de consulta × 4 contextos (propio permitido, permiso insuficiente 403, empresa ajena 403, anónimo 401), 60 controles PASS; dos sesiones temporales A/B y contextos verificados; 6 recorridos Chromium en almacenes, ubicaciones y reservas (390 y 1280 px), login, vacío real, filtros, limpieza, geometría y restricciones de escritura ejercitados. Validación de rango invertido en reservas. Revocación y readback independiente PASS. V10 sigue CERTIFICADA, 142 tablas y 119 migraciones. La recuperación operativa pendiente tras V10 queda cerrada.

Alcance: sólo los escenarios efectivamente ejercitados y la equivalencia del despliegue causal. No se añaden certificaciones integrales de rutas: 0/54 prioritarias y 0/150 totales, según aceptación binaria. Las brechas restantes son operaciones/modales/estados y consumidores específicos de cada fila, parámetros de detalles, perfiles/acciones no cubiertos y clasificación de propiedad de CuentaContable. Los requisitos de escritura y dependencias no se sustituyen por lecturas LIVE. No abrir QA-UI-02 ni ampliar la cohorte. Este changeset es exclusivamente documental: sin modificación de aplicación, CI, pruebas, permisos, base de datos, infraestructura o gobierno. Equivalencia por diff restringido a documentación; revisión de contenido y readback de commit. No ejecutar nuevamente pruebas por este registro; rollback documental mediante revert. DEV, MAIN y PROD sin intervención operativa.

[Certificado de recuperación LIVE y cobertura exacta](docs/evidencias/QA_UI_01_LIVE_POST_V10_CERTIFICACION_2026-12-01.md).

## 2026-12-01 Honduras — V10 física certificada; recuperación exclusiva de controles LIVE

V10 CERTIFICADA en alcance físico sobre `b5ec1209c823cf085bb68b4c3101a3a2c441476e`: [run 46812364050](https://github.com/solqaryn/Solqaryn/actions/runs/46812364050), [job 143225643490](https://github.com/solqaryn/Solqaryn/actions/runs/46812364050/job/143225643490), intento 1, SUCCESS. Respaldo cifrado, restauración exacta, ensayo EF, descarga verificada, pre/post huellas de fuente y grants: PASS. 142 tablas preservadas, historial 118 -> 119, propietarios derivados determinísticamente de relaciones existentes, otros datos/esquema e IAM preservados. DDL iniciado una sola vez; prohibido repetirlo. [Certificado físico y recuperación](docs/evidencias/QA_UI_01_V10_APLICACION_CERTIFICACION_2026-12-01.md). Render QA dep-dc7qd8s9v7es73f8er30 LIVE tras retirar mantenimiento, Vercel QA status SUCCESS sobre el mismo SHA. Disponibilidad, identidad HTTP y flujos autenticados posteriores aún requieren prueba.

El run quedó SUCCESS global con deploy-identity, smoke-after y live-auth SKIPPED por propagación de dependencias omitidas. Corrección: condiciones explícitas always() y !cancelled() con resultados directos obligatorios, gate final que falla si un control seleccionado no concluye SUCCESS. Recuperación post-V10 de un solo uso con padre y allowlist exactos, resultado causal V10 y artefacto vigente verificados por API; V10 y suites aprobadas no se repiten. Identidad HTTP admite sólo el HEAD y el padre causal exacto cuya equivalencia íntegra del árbol funcional acredita el diff de orquestación/documentación; proxy/backend deben coincidir y Vercel QA debe tener status SUCCESS para el SHA efectivamente servido. Se conserva la verificación de historial 119, aislamiento, permisos, navegador real y revocación de fixtures. Sin cambios de código funcional, esquema, contratos, permisos, dependencias ni otros entornos. No iniciar migración ni reactivar mantenimiento. Revisión estática y self-test de identidad en el nuevo plan; resultado LIVE pendiente. Se mantienen 0/54 y 0/150 rutas certificadas integralmente: restantes operaciones/dependencias, Plan de cuentas y demás brechas no se declaran cerradas.

## Reconciliación causal y recuperación coordinada — 2026-12-01

[Run 46755359497](https://github.com/solqaryn/Solqaryn/actions/runs/46755359497), SHA `2b1c88730ab1a0dceb1b7d04be0b3c1a7995b7f2`: Scope Lock y planificación SUCCESS; backend 2691/2691, 0 omitidas (143029460333), frontend y 105/105 regresiones visuales (143029460400), cuatro grupos de barrido 108/108, 432/432 (143029460510, 143029460524, 143029460574, 143029460665), cuatro grupos de la cohorte 54/54, 216/216 (143029460443, 143029460506, 143029460517, 143029460529). Persistencia de galerías 46755358864, historial comercial A/B 46755359100 y Oracle EF10 solo lectura 46755358649: SUCCESS sobre el mismo SHA. Vercel status SUCCESS no demuestra equivalencia desplegada. Render LIVE sigue en fbffcb0f al inspeccionar su servicio QA personal.

Único fallo: job 143041493700, paso «Verificar SHA y mantenimiento QA antes del respaldo»: QA_V10_BLOCKED, mantenimiento institucional no establecido. Respaldo, restore, ensayo y DDL quedaron SKIPPED; no hubo aplicación V10 en esa corrida. Reapertura, equivalencia y pruebas LIVE posteriores omitidas. No relanzar la corrida antigua: contiene protección de un solo uso.

Recuperación exclusiva QA: padre causal exacto, intento 1, diff limitado a los tres archivos de orquestación y los cuatro documentos de reconciliación, readback GitHub de todos los gates aprobados, identificación del fallo previo y de pasos de respaldo/DDL omitidos. Se preservan los gates ordinarios y no se repiten suites idénticas. Antes de solicitar mantenimiento se valida cliente local, preflight de historial y ausencia de V10; después se exige HTTP 503 institucional y SHA del backend del nuevo run. Se conservan respaldo fresco cifrado, restauración, ensayo EF exacto, artefacto recuperable y verificado, huellas, aislamiento, IAM, ausencia de sesiones, HEAD fijo y prohibición de reintentar DDL o ejecutar Down. Reapertura y despliegue de Render por conector autorizado tras evidencia de migración; equivalencia exacta de ambas capas, readiness, smoke y LIVE autenticado obligatorios. No se introducen credenciales ni se cambia el contrato de entornos.

Alcance: orquestación QA y documentación; ninguna modificación de frontend, backend, esquema, contratos, roles, fixtures o aserciones de pruebas aprobadas. Estado de la nueva corrida, V10 y despliegue: pendientes de resultados; ninguna ruta integral certificada por esta reconciliación. La cobertura residual por operación/dependencia, propiedad de Plan de cuentas y escenarios LIVE no acreditados se conserva en la matriz. 0/54 y 0/150 rutas certificadas integralmente. Sin ampliación de cohorte ni cambios en DEV, MAIN o PROD. Revisión estática del diff y de la lógica; sin checkout ejecutable local de la aplicación. Recuperación ante fallo: no repetir DDL; mantener respaldo y mantenimiento si el DDL comenzó, reconciliar estado físico antes de reabrir; si no comenzó, recuperar el runtime compatible anterior sólo tras acreditar ausencia de cambios físicos.

## 2026-12-01 — QA-UI-01, tanda coordinada de cierre

SHA causal anterior `fbffcb0f859898d7ef253fa1176959a2b0740ec5`: CI 46749753945 SUCCESS; cierre 54 46749753740 SUCCESS (216/216); certificación viva 46749753644 SUCCESS. Barrido 46749754067 CANCELLED por el propietario. Job 143009252537: 107/108, fallo de selector estricto por dos etiquetas del mismo snackbar de crédito. Otros grupos cancelados, sin inferir resultados. El rechazo de crédito pasa a un único alert persistente con recuperación; se amplían pruebas de foco de catálogos, selección dependiente real de variantes, cancelación sin escritura y transiciones de los tres detalles de proveedor. Se añade identidad de versión QA en health de ambas capas.

Un solo workflow superior reúne las validaciones QA previamente disparadas por push, preservando los patrones y los disparadores manuales, y el PR de CI. La fase V10 de un solo uso exige éxito causal, mantenimiento exacto QA, respaldo fresco cifrado, restauración y ensayo exactos, descarga del artefacto y comparación de huellas, cero sesiones concurrentes, grants exactos y HEAD fijo. Verifica historial, integridad y propietarios antes de reapertura. No se ejecuta Down ni se reintenta el DDL. El mantenimiento y el despliegue de Render se hacen desde el conector autorizado, no desde secretos nuevos; hay checkpoints acotados dentro de la misma corrida. Ante fallo de DDL conservar mantenimiento y respaldo. Verificación de SHA desplegado y pruebas autenticadas posteriores obligatorias. Nunca cancelar durante DDL.

No se acredita por anticipado ninguna ruta integral. Permanecen brechas de cobertura de operaciones/dependencias de la cohorte, clasificación de plan contable y escenarios LIVE no ejercitados. No se ha aplicado V10 ni modificado DEV/MAIN/PROD. Sin checkout ejecutable local, compilación pendiente de CI. No se pudo verificar la configuración de checks requeridos de la rama; conservar los workflows manuales. Rollback de código mediante revert del changeset, recuperación V10 por protocolo autorizado con respaldo, nunca Down.

MAPA_ARQUITECTURA: SIN_CAMBIO (orquestación QA y diagnóstico de despliegue; sin cambios al modelo EF ni a permisos).

## 2026-12-01 — QA-UI-01: cierre de corrección de Plan de cuentas y reparación conjunta de cinco editores

- SHA `de3a67ca8bebdc0f8c0ef6e1d294a3a2735988d3`: [CI 46745370207](https://github.com/solqaryn/Solqaryn/actions/runs/46745370207), [barrido 46745370217](https://github.com/solqaryn/Solqaryn/actions/runs/46745370217), [cierre 54 46745370221](https://github.com/solqaryn/Solqaryn/actions/runs/46745370221) y [certificación viva 46745370264](https://github.com/solqaryn/Solqaryn/actions/runs/46745370264) SUCCESS. Cierre 54: 216/216, jobs 142993492314, 142993492219, 142993491759, 142993492287, incluidos los cuatro casos de Plan de cuentas. Barrido 432/432, jobs 142993491874, 142993491722, 142993492201, 142993491256. Backend 2691/2691, 0 omitidas (142993491904), regresión visual 105/105 (142993492510), Scope Lock PASS (142993492623 y cuatro grupos del cierre). No inferir SHA servido del smoke.
- CERTIFICADA la corrección funcional de Plan de cuentas sobre de3a67ca: landmark único, guardado rechazado sin falso éxito, controles durante procesamiento, alta/edición reales, persistencia, denegación POST/PUT al lector y cancelación. No equivale al cierre integral de la ruta: propiedad empresarial de CuentaContable y equivalencia servida siguen pendientes. El presente changeset no modifica ese componente ni sus aserciones.
- Revisión conjunta de los diez formularios de las cinco familias: los callbacks de cliente, proveedor, sucursal y tipo de cliente cerraban el formulario en cualquier HTTP exitoso; categoría aceptaba `data.id` sin validar success ni el ID de edición, con riesgo adicional para la galería. Se corrigen los cinco componentes para exigir success true e identidad válida y conservar el borrador ante rechazo; categoría valida los datos confirmados y no continúa a galería ante un guardado sin acreditar. En cliente, se corrige lectura de crédito rechazada presentada como ausencia de política y respuestas rechazadas de sus seis mutaciones (crear, editar, bloquear, liberar, autorizar, revocar) que antes reemplazaban el estado. No se conceden permisos nuevos. Se amplían los diez casos existentes con dos envelopes negativos por ruta, conservación y recuperación con escritura real; el escenario de crédito existente incluye lectura rechazada y recuperación por Actualizar, más rechazo controlado previo a cada mutación real y verificación de persistencia. Los HTTP 200 negativos se interceptan antes de llegar al backend sólo en MySQL descartable. Sin cambios en contratos API/DTO, esquema, roles, datos servidos ni infraestructura. Resultado causal pendiente. No se declara certificada una ruta por el resultado del test ni se amplía la cohorte.
- Impacto: cinco componentes Angular y template de crédito, dos pruebas dirigidas existentes, documentación QA. El diff preserva las aserciones anteriores y la propiedad empresarial. No se modifican workflows; los disparadores existentes pueden lanzar regresiones por cambios funcionales. Sin checkout ejecutable local; validación estática y CI causal pendiente. Revert del changeset como rollback; DEV/MAIN/PROD sin intervención.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: reconciliar las 54 rutas y corregir guardado y semántica de Plan de cuentas

- Ejecución [46739630665](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665), SHA `bd41f1aa12dedaff0ae9cd24d303d081b8481ef8`, SUCCESS: cuatro grupos con 54/54 casos, 216/216, sin fallos ni omisiones; jobs [142972893272](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893272) (320–390), [142972892828](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972892828) (412–480), [142972893441](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893441) (768–1440), [142972893565](https://github.com/solqaryn/Solqaryn/actions/runs/46739630665/job/142972893565) (1920–2560). Cada log contiene las 54 rutas únicas, Scope Lock PASS, preflight de origen HTTP y titularidad PASS. Los casos de interacción de esta suite se ejecutan en 320, 412, 768 y 1920 px; la navegación/tema de los 16 anchos procede del barrido anterior, no atribuir 16 anchos a cada interacción.
- [Barrido 46730660824](https://github.com/solqaryn/Solqaryn/actions/runs/46730660824), [CI 46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627) y [certificación viva 46730660514](https://github.com/solqaryn/Solqaryn/actions/runs/46730660514) SUCCESS en `5dd621f2b8cc5509dfb325124b36f21643eabfed`; 432/432 recorridos, 24/24 nuevos RBAC de catálogos (seis por grupo), jobs 142940794297/142940794813/142940794964/142940795035. Diff hasta bd41f1aa restringido al arnés complementario y documentación, sin cambios en aplicación ni suite previa: conservar evidencia causal. La disponibilidad servida no demuestra identidad del SHA desplegado.
- Defectos de aplicación comprobados en Plan de cuentas: main anidado en el landmark de navegación y `guardar()` mostraba éxito/cerraba el formulario sin verificar el envelope de mutación. Se cambia el elemento interior a sección con nombre accesible, se valida success e identidad devuelta, se mantiene el formulario ante rechazo y se bloquean edición/cancelación/actualización e inputs durante escritura. Se conserva el guard de RBAC y la API existente; se cancela la suscripción al destruir el componente. Se amplía exclusivamente el caso de /plan-cuentas del arnés complementario con unicidad de main, ausencia de acciones para lector, rechazo 200 success=false, conservación de datos, guardado y edición reales, rechazo POST/PUT de lector y cancelación; el éxito se consulta en MySQL descartable. No se cambia el contrato contable, la propiedad de registros, esquema, ni datos servidos. El modelo CuentaContable no declara EmpresaId y el repositorio consultado no filtra por ella: la clasificación global/privada y sus operaciones autorizadas se deben reconciliar antes de certificar el aislamiento de esta ruta; no afirmar exclusión A/B sin contrato acreditado. Prueba causal del cambio pendiente.
- Impacto: aplicación Angular de Plan de cuentas, un caso complementario y documentación QA. Sin cambios en contratos API/DTO, backend, migraciones, datos, permisos reales, secretos, proveedores ni infraestructura. Se revisa el diff completo, regresiones causales pendientes; no se dispone de checkout ejecutable local. Revert del changeset como rollback. Los workflows existentes conservan sus disparadores y controles; no se relanza manualmente el SHA anterior. DEV/MAIN/PROD no intervenidos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corregir selector ambiguo de Plan de cuentas en la cohorte 54

- Ejecución [46738310462](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462), SHA b7dd75aeccf8862043f2d59008d16b29c012cf49, cancelada por el propietario. El job [142968183605](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462/job/142968183605) (768,1024,1280,1440) concluyó con 53/54 pruebas aprobadas y un fallo; el log del job [142968182653](https://github.com/solqaryn/Solqaryn/actions/runs/46738310462/job/142968182653) (412,414,430,480), aunque su estado global es cancelado, también registra 53/54 y un fallo. Ambos muestran QA_PRIORITY54_OWNER_FIXTURES=PASS y QA_PRIORITY54_BROWSER_ORIGIN=PASS. Se acreditan 106 resultados individuales de prueba, no certificaciones. Los otros dos grupos quedaron cancelados sin resultado final acreditado. El único fallo observado en ambos grupos es /plan-cuentas, strict mode violation de locator('main'): el shell #main-content y el main interno con aria-labelledby=plan-cuentas-title coinciden. No hay evidencia de fallo HTTP ni de persistencia en esa prueba.
- Revisión del template real frontend/src/app/features/plan-cuentas/plan-cuentas.component.ts y del log causal: el componente declara main.plan-cuentas, con nombre accesible exacto Plan de cuentas. Se acota únicamente esa ruta al landmark identificado dentro de #main-content y se exige unicidad y visibilidad. Las aserciones de API, registros/estado vacío, permisos y ausencia de mutaciones se mantienen. Las otras 53 rutas, bootstrap, configuración, timeouts y workflow quedan byte a byte sin cambios salvo esta rama condicional. No se modifica la aplicación ni se oculta la observación de landmarks main anidados: la conformidad semántica de accesibilidad sigue su evaluación propia, no se certifica por este ajuste. Se relanza exclusivamente el workflow complementario de 54 rutas porque la matriz anterior quedó cancelada y no tiene cuatro conclusiones completas; no se relanzan las suites causales aprobadas de 5dd621f2. Revisión estática del selector contra plantilla/log y diff; ejecución integral local no disponible. Resultado causal pendiente.
- Impacto restringido a un selector del arnés E2E complementario y tres documentos QA; sin cambios de API/DTO, frontend de aplicación, backend, esquema, RBAC, datos, secretos, servicios, automatizaciones o infraestructura. Rollback mediante revert. Conservadas evidencias causales anteriores y 106 resultados individuales de esta corrida; no declarar certificaciones anticipadas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: reparar observador HTTP local y titularidad de fixtures de las 54 rutas

- El SHA 5dd621f2b8cc5509dfb325124b36f21643eabfed quedó íntegramente en verde: CI 46730660627, certificación viva 46730660514 y barrido 46730660824. Los cuatro jobs 142940794297, 142940794813, 142940794964 y 142940795035 registran 108/108 cada uno (432/432). El diff hacia 818b758e sólo añade pruebas, workflow y documentación; la aplicación, el barrido anterior y sus fixtures originales son idénticos. Se conserva su evidencia sin relanzarlo.
- La ejecución 46733330839 sobre 818b758efacd521fe2fdf759c21310e5abdec200 quedó cancelada. Jobs 142950367312 y 142950367654: 54 fallos cada uno (51 timeouts y 3 HTTP 404 por grupo). Scope Lock PASS. El Angular development usa http://localhost:5005 (frontend/src/environments/environment.ts), mientras la API de pruebas usa http://127.0.0.1:5005. El predicado exacto u.origin===apiOrigin descartaba todas las respuestas reales, incluso los monitores de acciones denegadas. Los repositorios CompraRepository y VentaRepository filtran CreadoPorUsuarioId de no administradores; DevolucionClienteRepository filtra por creador de la venta. Los fixtures comerciales eran de e2e_admin, no del lector, por lo que los 404 eran autorización correcta.
- Corrección exclusiva de la suite complementaria: predicado compartido restringido a HTTP local, ambos hosts y puerto 5005; monitoriza lectura, escritura y acceso denegado; añade diagnóstico sanitizado y preflight de navegador real. En el MySQL descartable del workflow asigna al lector únicamente la titularidad de la compra y venta identificadas por el manifiesto, valida IDs, empresa, creador anterior y relación con devolución; prueba además que otro usuario con Ver de la misma empresa recibe 404. No se modifica el RBAC ni la aplicación. Se mantienen las 54 pruebas, sin skips, tolerancias nuevas ni cambios de timeout. La modificación de datos se restringe al bootstrap efímero. Revisión estática y contratos verificados; ejecución integral local no disponible. Nuevo resultado causal pendiente.
- Impacto: exclusivamente arnés E2E complementario y documentación de QA. Sin cambios de contratos API/DTO, esquema, aplicación, configuración de servicios, roles reales, secretos, automatizaciones o despliegues. Revertir este changeset como rollback. Se conserva la prueba de acceso cruzado y se agrega verificación por usuario dentro de la empresa. No certificar hasta acreditar cobertura integral.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: cohorte completa de 54 rutas, cierre coordinado sin duplicar barridos

- Orden expresa del propietario: intervenir sobre las 54 rutas prioritarias en una sola tanda. Se congela exactamente la cohorte versionada y se añade [matriz de aceptación por ruta](docs/evidencias/QA_UI_01_CIERRE_PRIORIDAD_54_2026-12-01.md).
- Workflow QA independiente: 54 casos individuales en cada uno de cuatro grupos paralelos. Perfiles no administradores con permisos de lectura y edición delimitados; lectura UI/API real y denegación de acciones por ruta; alta/edición de las cinco familias por perfil autorizado, readback y acceso cruzado. No se modifica la suite aprobada, no se cancela el barrido en curso ni se ejecutan otra vez los 150 recorridos de navegación por este changeset.
- Se reutilizan los datos de prueba y bootstrap ya acreditados; nuevos roles y registros existen sólo en MySQL descartable bajo Scope Lock y verificación de identidad de QA. Sin cambios de aplicación, API, DTO, dependencias, esquema, roles reales, servicios, despliegues ni secretos. Revisión estática de las rutas y contratos de controlador; ejecución local integral no disponible; evidencia causal nueva pendiente.
- Mantener el criterio de certificación binario; las cuatro rutas de catálogo y las demás rutas conservan todas sus evidencias. No declarar aprobadas pruebas futuras. Rollback por revert del changeset. DEV/MAIN/PROD intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: consolidar recuperación aprobada y RBAC de acción individual

- [CI 46724093407](https://github.com/solqaryn/Solqaryn/actions/runs/46724093407), [barrido 46724093621](https://github.com/solqaryn/Solqaryn/actions/runs/46724093621) y [certificación viva 46724093405](https://github.com/solqaryn/Solqaryn/actions/runs/46724093405) SUCCESS sobre 052670c8b254e82cee5a84fc4747c97efbe5d2e4. Los cuatro grupos (142917146962, 142917146385, 142917146806, 142917146923) registran 102/102 cada uno, 408/408 en total, incluidos 20/20 recorridos nuevos de recuperación de mutaciones y uso poblado. Backend 2691/2691 sin omitidas (142917146839), 105/105 regresiones visuales (142917146327), Scope Lock PASS (142917146823), disponibilidad y smoke PASS (142917147501). No inferir SHA servido ni certificación integral de ruta.
- Se agrega cobertura de cinco permisos de mantenimiento por separado, con cuatro rutas por perfil, y de los ocho endpoints por catálogo sin permiso o sesión. Seis nuevos recorridos por grupo (24 previstos). Los actores no administrativos se crean sólo en el MySQL descartable del runner QA; se verifican códigos y conteos de permisos y se conserva el gate fail-closed.
- Impacto limitado a pruebas y documentación de QA; sin cambio de aplicación, API/DTO, esquema, datos servidos, permisos canónicos, secretos, automatizaciones ni infraestructura. Se conservan las pruebas anteriores. Revisión estática de contratos y cambios; ejecución local integral no disponible, CI causal pendiente. Rollback por revert del changeset.
- Quedan pendientes resultado causal del RBAC individual, reconciliación de dependencias de selección/consumidores, accesibilidad de modales y equivalencia del runtime servido donde aplique. Sin cierre anticipado. Matriz 0/54 y 0/150, sin ampliar cohorte.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: reconciliar verde de catálogos y acreditar recuperación de mutaciones

- [CI 46714425906](https://github.com/solqaryn/Solqaryn/actions/runs/46714425906), [barrido 46714425924](https://github.com/solqaryn/Solqaryn/actions/runs/46714425924) y [certificación viva 46714426026](https://github.com/solqaryn/Solqaryn/actions/runs/46714426026) SUCCESS sobre b4c106b667e22e647de37c7dfea7e34607f3a898. Los cuatro grupos (jobs 142882481811, 142882482441, 142882482448, 142882482400) aprobaron 97/97 cada uno, 388/388 en total, incluyendo los 48 escenarios de lista, CRUD y vacío de las cuatro rutas y 4 escenarios conjuntos de denegación de lectura. Backend 2691/2691, sin omitidas (142882480922); catálogos 29/29 unitarias y 105/105 regresiones visuales (142882480314); Scope Lock PASS (142882481100); disponibilidad y aislamiento del entorno servido PASS (142882480351), sin inferir identidad del SHA servido.
- Se conserva código de aplicación, API/DTO, contratos, persistencia, roles y configuración. Cuatro nuevos recorridos Playwright por grupo y un quinto conjunto de uso poblado cubren los rechazos de PUT, PATCH desactivar/activar y DELETE, estados de procesamiento, notificación, preservación de datos y recuperación autenticada. Se comprueba reutilización legítima de nombres en A/B, denegación de registros ajenos y regla real de reactivación de modelos. Sólo respuestas de error inyectadas; éxitos y persistencia reales.
- Se revisa alcance de los cuatro consumidores y la evidencia previa de CI; no se reducen aserciones. Prueba local completa no disponible; nuevos gates causales pendientes. Sin despliegue, migración ni cambios IAM. Rollback por revert de prueba/documentación. Matriz binaria y cohorte de 54 intactas; no contabilizar rutas no certificadas. Pendientes concretos: resultado causal de los nuevos recorridos y dependencias aplicables.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: cerrar brechas de vacío real y acceso denegado en catálogos

- [CI 46709226134](https://github.com/solqaryn/Solqaryn/actions/runs/46709226134), [barrido 46709226168](https://github.com/solqaryn/Solqaryn/actions/runs/46709226168), [Oracle EF10 46709226282](https://github.com/solqaryn/Solqaryn/actions/runs/46709226282) y [certificación viva 46709226292](https://github.com/solqaryn/Solqaryn/actions/runs/46709226292): SUCCESS sobre 0eb101d46ec110691f31fab297711c50859ccbb8. Barrido 92/92 por grupo (368/368, jobs 142863799513, 142863799196, 142863799259, 142863798744), cuatro catálogos 16/16 recorridos de cierre, 2691/2691 backend sin omitidas (142863798887), 28/28 unitarias de catálogos y 105/105 visuales (142863798974), Scope Lock (142863798436), esquema solo lectura (142863798317) y disponibilidad (142863799187). El rechazo de duplicado se acredita por API directa y PUT de navegador, conservación de ambos registros y edición válida; no se atribuye retrospectivamente una causa no registrada al fallo anterior.
- Corrección de UI compartida: recuperación explícita cuando no hay marcas activas, rechazo de registros inactivos en el endpoint de activos, validación contextual del orden y nombre/estado accesible del botón durante guardado. No se cambia API/DTO, persistencia, seguridad, dependencias ni arquitectura.
- Cobertura adicional: cuatro escenarios aislados con vacío real no filtrado, creación rechazada HTTP 503 antes de escritura y recuperación auténtica, límites de identificadores, API de activos, teclado y geometría del editor en los 16 anchos. Quinto escenario de usuario sin Ver para las cuatro rutas, con API 403 y guard de navegación real. Fixtures de empresas 3 a 6 y actor restringido exclusivamente en MySQL efímero bajo gate existente, sin modificar el lector ni los roles servidos. Regresión unitaria de respuesta obsoleta y dependencia de marca inválida/vacía.
- Se documenta [inventario y evidencia causal](docs/evidencias/QA_UI_01_CIERRE_CATALOGOS_2026-12-01.md). Se preserva toda prueba anterior, sin disminuir aserciones ni relajar gates. Pruebas locales completas no disponibles; CI causal pendiente. Rollback por revert del changeset; fixtures descartables. No certificar anticipadamente, no desplegar ni migrar. Matriz: 0/54 prioritarias y 0/150 certificadas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corrección dirigida del rechazo de duplicados de catálogos

- [CI 46704711591](https://github.com/solqaryn/Solqaryn/actions/runs/46704711591) SUCCESS (26/26 unitarias de catálogos; 105/105 regresiones visuales; Scope Lock PASS). [Certificación viva 46704711121](https://github.com/solqaryn/Solqaryn/actions/runs/46704711121) SUCCESS de disponibilidad, no de SHA servido. [Barrido 46704711635](https://github.com/solqaryn/Solqaryn/actions/runs/46704711635) FAILURE: 361/368 aprobadas y siete fallos; colores 1/4, tallas 1/4, marcas 3/4, modelos 4/4 en los nuevos recorridos. Jobs 142847539772 (3 fallos), 142847540379 (2), 142847540320 (2), 142847540130 (92/92). El PUT de duplicado devolvió HTTP exitoso cuando se exigía rechazo. Los logs no incluyen el cuerpo enviado ni acreditan si se incumplió la regla del servidor o se envió otro valor.
- Se corrige la inconsistencia verificable de captura del formulario después del diálogo de confirmación: reinicio limpio al editar, snapshot previo mostrado al propietario del registro y prohibición de enviar modificaciones posteriores sin reconfirmar. Se preservan las validaciones de API, permisos, contexto y persistencia. No se modifica el servidor ni los índices sin una causa demostrada.
- Se refuerzan los cuatro recorridos causales compartidos: lectura exacta del otro registro, rechazo de PUT directo, comprobación del nombre en el diálogo y cuerpo de PUT desde navegador, HTTP 400/409 con motivo de duplicado y conservación de ambos registros; edición válida posterior. Se añaden dos unitarias del editor y tres del contrato de servicio, sin quitar pruebas ni tolerar éxito en duplicados.
- Los logs anteriores no permiten atribuir concluyentemente el fallo a la sincronización del editor. El nuevo test permite discriminar API y UI con datos descartables; no se presume corregido hasta CI. Scope exclusivamente QA; sin migraciones, cambio de API/DTO, IAM, secretos ni despliegue. Rollback por revert; pruebas locales completas no disponibles. La aprobación previa de modelos y demás escenarios se conserva como evidencia y requiere únicamente regresión causal del consumidor compartido. QA-UI-01: 0/150 certificadas, 54 prioritarias pendientes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: aceptación integral binaria y cierre prioritario de cuatro catálogos

- Orden del propietario: cero crédito por acreditaciones parciales. Matriz preserva evidencias y fija cohorte prioritaria de 54; 0/150 rutas certificadas integralmente. Evidencia causal 2d293b21: CI 46699319022, barrido 46699318887 (352/352) y certificación viva 46699318733 SUCCESS; suite de consulta documental 4/4.
- Componente compartido de Colores/Tallas/Marcas/Modelos: nombre recortado y orden int validados, rechazo de envoltorios no exitosos y respuestas incoherentes, protección de acciones concurrentes, comprobación del contexto/permiso y recarga real de lista tras cambios. Conserva endpoints y reglas de servidor. Vacío de marcas activas se diferencia de error de carga.
- Pruebas: cuatro recorridos nuevos por grupo de navegador, CRUD por UI y lectura persistida, confirmación/cancelación, duplicados reales, orden/conteos, filtros de estado, usuario lector real, denegaciones de escritura y empresa ajena, ausencia de sesión y recuperación de marcas dependientes; regresión unitaria del componente compartido. Se amplía sólo el fixture descartable de lector con cuatro permisos de lectura verificados, no roles servidos. Mantener pruebas existentes. No se elimina ni reduce ningún control.
- Pendiente resultado causal y reconciliación final de estados/dependencias aplicables. No desplegar ni migrar hasta cumplir controles. Impacto: frontend de cuatro rutas, fixture y documentación QA; API, DTO, datos servidos, esquema, secretos y entornos ajenos intactos; rollback por revert. Sin ejecución local completa: CI requerido.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: estados de lectura de cotizaciones, pedidos y devoluciones de clientes

- Se amplía el alcance dirigido a tres detalles de Ventas con API acreditada en ae2437e5. FeedbackStateComponent conserva estados accesibles, error contextual y recuperación; identificadores válidos y respuesta con identidad/estructura mínimas; cancelación de lectura anterior y al destruir.
- El mecanismo documental genérico ya utilizado en Compras se traslada a shared sin alterar su cuerpo y conserva los exports originales por alias; evita acoplar Ventas a Compras. Se preservan todas las aserciones y se incluye explícitamente su suite unitaria (cuatro pruebas) en QA CI, que no constaba en la selección anterior.
- Se protege la concurrencia de acciones y el cambio de parámetro, revalida permisos después de diálogos, exige Crear además de Confirmar al convertir cotización conforme al controlador y mantiene el total esperado en facturación. Una respuesta incierta exige reconsultar antes de repetir, sin reenvío automático. Se conservan contratos API, estados y reglas comerciales, persistencia, RBAC servidor, migraciones, dependencias y entornos.
- Tres pruebas E2E nuevas por grupo: carga, 503, rechazo del envoltorio, respuesta incompleta, recuperación autenticada con detalle poblado, 404 real, identificador inválido, ausencia de escrituras y geometría. La evidencia previa de Compras conserva su SHA causal; requiere regresión del traslado equivalente. Resultados CI pendientes: no certificar los nuevos estados ni las acciones UI no ejercitadas. Revert del changeset restaura los componentes y selección de pruebas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: acreditar lectura de tres detalles de proveedor

- 34d7401, CI 46694244057, barrido 46694244199 y certificación viva 46694244242 SUCCESS. Cuatro grupos 85/85 (340/340), detalles 12/12, backend 2688/2688 y regresión visual 105/105. Scope Lock PASS. Se comprueba que la suite unitaria nueva no figura en los includes explícitos del CI; no se declara aprobada y requiere ejecución causal.
- Matriz 150 únicas: 22 certificadas en alcance limitado, 32 acreditadas y 96 pendientes de estados UI. Certificación de lectura específica publicada, cierre integral no emitido. Cambios exclusivamente documentales, equivalencia causal por diff; rollback por revert documental. No relanzar gates aprobados por cambios documentales.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: estados internos de tres detalles documentales de proveedor

- Tras certificar el alcance ampliado 4+8+10, se cubren las rutas de detalle de facturas, devoluciones y notas de crédito de proveedor; sus API ya disponen de evidencia causal. Se conserva el diseño institucional existente y se utiliza FeedbackStateComponent para estados accesibles, reintento y retorno.
- Las tres consultas validan identificador int, identidad de respuesta y contrato mínimo del detalle, cancelan lecturas anteriores y al destruir, separan 403/404 de indisponibilidad y eliminan datos previos. Al cambiar de parámetro se impide que resultados de una acción anterior sobrescriban el nuevo detalle; se bloquea repetición simultánea y se pide consultar el resultado si la respuesta es incierta. No se modifica API, RBAC, persistencia, migración, lógica contable ni efectos comerciales.
- Se añaden cuatro pruebas unitarias de consulta y tres escenarios Playwright por grupo: carga, 503, rechazo de envoltorio, respuesta incompleta, recuperación con API autenticada, 404 real, identificador inválido sin consulta ni escritura y geometría. Conservadas todas las pruebas anteriores. Resultado causal pendiente; no certificar las tres rutas hasta CI verde. Revert del changeset restaura los tres detalles y sus pruebas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: certificar ampliación 4+8+10 y reconciliar evidencias de subrutas

- En ae2437e5, CI 46689241061, certificación viva 46689241301 y Chromium 46689240918 SUCCESS. Cuatro jobs 82/82 (328/328), cierre residual compras/ventas/devolución 12/12, backend 2688/2688, Scope Lock PASS, barrido anterior cancelado. Cierre de las correcciones comprobadas, sin declarar cobertura integral.
- Actualizadas 22 filas de certificación limitada y registradas 24 referencias de pruebas API en subrutas pendientes de estados UI. Recuento de las 150 filas únicas: 22/29/99; todas con residual. Ensayo V10 y restauración exacta previamente aprobados, sin aplicación servida; autorización específica y verificación de vigencia pendientes.
- Changeset documental exclusivamente QA. Equivalencia causal: no se cambia aplicación, pruebas, migraciones, workflows, datos, configuración, seguridad ni infraestructura; rollback por revert documental. No relanzar gates verdes equivalentes por este cierre.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: comparar el cobro a la precisión real de persistencia

- Barrido 46685392997, SHA fd07a7ca: jobs 142777844181 y 142777844252 registran 81/82 cada uno. El cobro con UUID y los rechazos previos pasan; falla la igualdad de fechaPago entre el alta (.NET, siete decimales y Z) y la repetición (MySQL, seis decimales sin marcador). El snapshot de FacturaPago confirma datetime(6); FacturaService registra UTC y devuelve el agregado.
- Corrección exclusiva del escenario de cierre residual de ventas: comparar el alta con lectura real a precisión de microsegundos, sin omitir ningún otro campo y sin aceptar offsets arbitrarios. Repetición, recuperación y lectura final deben coincidir exactamente con la lectura persistida, incluidos saldo y total pagado. Conservar UUID, rechazo inválido, RBAC, aislamiento A/B y todas las aserciones restantes.
- Comprobadas las dos fechas de los logs, relleno de decimales, detección de diferencia de un microsegundo y rechazo de offset en la transformación aislada. CI causal pendiente. El formato UTC sin marcador de la lectura se documenta como diferencia de serialización observada; no se modifica contrato servido, API, esquema, datos, seguridad ni dependencias.
- Por orden del propietario, se reemplaza exclusivamente el barrido defectuoso mediante su concurrencia QA existente (cancel-in-progress); los demás gates ya aprobados no se relanzan manualmente. Los disparadores de push preexistentes pueden iniciar sus controles automáticos. No certificar hasta resultado causal. Revert del changeset restaura el test.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corregir clave UUID del cobro en cierre residual de ventas

- Evidencia causal: barrido 46676383382 en 9330ee52, cuatro grupos con 81/82 cada uno (324/328), único escenario repetido: POST /facturas/{id}/pagos HTTP 400. Preparación Chromium, API, MySQL y Scope Lock aprobados; compilación 46676383164 SUCCESS.
- Causa comprobada en código: FacturaService.HashClave exige Guid.TryParseExact en formato D y no vacío; el fixture usaba la etiqueta comercial seguida de -PAGO. Se genera UUID real como en la interfaz, sin modificar el contrato de cobro ni la aplicación.
- La prueba conserva todas las aserciones existentes y añade rechazo de clave inválida y acceso sin permiso/empresa ajena sin mutación, registro auténtico, repetición con la misma clave, recuperación y lectura persistida sin doble cobro. Sólo datos desechables, sin proveedor de pagos externo. No se modifica API, DTO de producción, RBAC, esquema, dependencias, workflows, entornos ni secretos.
- Los gates existentes disparados por el commit aportarán evidencia causal; no relanzar manualmente ejecuciones verdes no afectadas. No declarar certificado el escenario ni cerrar QA-UI-01 hasta comprobar la nueva ejecución. Rollback mediante revert del changeset; no hay cambio de datos servidos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA: estabilizar instalación de Chromium en los dos gates afectados

- El frontend del run 46673932393, job 142736433207, falló exclusivamente en instalación de dependencias de Chromium: código APT 100 por descargas de fuentes desde Ubuntu 26.04 (`ubuntu-latest`). Backend e higiene/scope del mismo SHA aprobaron; también aprobaron MySQL A/B, checkout persistente, galerías V8, Oracle EF10 y certificación viva.
- Los dos workflows que preparan Chromium comparten un script con reintentos acotados, tiempos de espera y error de actualización estricto; se emplea el CLI ya instalado por npm ci, sin descargas de versiones implícitas, cambios de dependencias ni relajación de firmas/TLS. Se fija Ubuntu 24.04 LTS sólo en los jobs de navegador afectados para evitar deriva de imagen. No se garantiza disponibilidad de la red.
- El barrido 46673932310 aún estaba activo y sus registros de navegador no estaban disponibles para lectura. Por solicitud del propietario, su reemplazo usa la concurrencia QA preexistente con cancel-in-progress; no se modifican sus pruebas ni se presume un resultado funcional. Se preservan las ejecuciones verdes y no se relanza el ensayo V10 ni los otros workflows aprobados por esta intervención.
- Validación previa del script: bash -n y simulación de recuperación al segundo intento y fallo cerrado al tercero, sin red; la validación real de instalación queda a cargo de CI causal. Revert del changeset restaura la preparación anterior. Sin cambios de API, persistencia, RBAC, secretos, aplicación o infraestructura servida.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corregir fallos causales del barrido ampliado

- Barrido 46670138655: dos grupos bloqueados por APT y dos con 78/82. Corrige 404 de Solicitudes, aislamiento privado de Crédito cliente con filtro, lock y escritura, Idempotency-Key de orden/recepción y TotalEsperado de facturación. Pruebas de regresión y reintentos acotados de dependencias; preserva todas las aserciones de seguridad y pruebas anteriores.
- Ensayo V10 46670138639 aprobado sobre respaldo restaurado (142 tablas, 118->119 marcadores, datos preservados, escrituras originales 0); compilación 46670351513 aprobada. No se repite el respaldo ni se aplica V10 a la base servida. Nuevo CI causal necesario por cambios funcionales; reversible mediante revert de este changeset, sin migración.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA: relanzamiento causal de compilación e higiene

- Incorpora los archivos del ensayo V10 y el barrido a las rutas de disparo de QA CI, porque Higiene y scope comprueba el árbol completo. No altera jobs ni controles. En `c4985a0d` ya aprobaron el guard del ensayo V10 y tres grupos del barrido; las ejecuciones completas siguen pendientes. Se conserva la equivalencia funcional entre ambos SHA: sólo cambia el filtro de disparo de QA CI y esta nota.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corrección de nomenclatura rechazada por Scope Lock

- Los jobs de alcance, cuatro grupos del barrido y ensayo V10 de `c9c4cc59` fallaron por un término inglés coincidente con una identidad retirada en comentarios y marcadores del nuevo ensayo. Se sustituye por nomenclatura de conteos de propietarios en los dos archivos causales. El validador y los controles de entorno, datos, seguridad, migración y pruebas quedan intactos.
- El barrido incluye ambos archivos V10 entre sus dependencias de disparo, porque su guard valida el árbol completo. Se relanza en el SHA correctivo; no se reutiliza una corrida fallida del SHA anterior. No se han ejecutado aún las nuevas pruebas funcionales ni el respaldo.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: completar pruebas residuales 4+8+10 y preparar ensayo V10

- Amplía pruebas descartables de los 12 listados con operaciones de solicitudes, centros de costo, cotizaciones/pedidos, documentos de compra, devoluciones, evaluación idempotente, saldos, Kardex y cuentas por pagar; cinco familias de formularios con acceso directo A/B, dependencias de galerías vacías y crédito desde UI.
- Ensayo V10 específico, basado en el mecanismo QA de respaldo cifrado y restauración exacta ya aprobado: origen V9 read-only, MySQL local descartable, migración EF exacta, preservación de filas/metadatos, propietario determinista y conteos agregados sin PII. No modifica Aiven ni despliega.
- Se mantienen pendientes explícitos de efectos transaccionales no demostrados y aplicación servida; nuevas pruebas pendientes de CI. No cambia código funcional, DTO, permisos, migraciones, dependencias ni arquitectura.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: certificación documental de correcciones V8/V10 y alcance 4+8+10

- Verificados 316/316 Chromium (46651161847, intento 2, SHA 72bca517), cierre 4+8 4/4, formularios 20/20 por familia, MySQL A/B 8/8; regresión V8 42/42 (46662370217), backend 2686/2686, Scope Lock, frontend, Oracle en alcance de lectura y disponibilidad QA aprobados sobre d7be96c4.
- Certificación limitada al alcance probado en CI descartable. Equivalencia: d7be96c4 sólo modificó fixture V8 y dos documentos. Actualizadas 22 filas y registros de evidencia. No se certifican operaciones no ejercitadas ni V10 servida; conservados respaldo/ensayo/aplicación autorizada/despliegue como pendientes operativos y QA-UI-01 integral abierto.
- Changeset exclusivamente documental en qa; no altera código, migraciones, pruebas, workflows, configuración, infraestructura ni datos. No requiere repetir pruebas causales equivalentes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corregir regresión del fixture V8 por dependencia V10

- SHA 72bca517: 8/10 workflows SUCCESS. Barrido 46651161847: tres grupos con 79/79 cada uno (237/237, incluido cierre 4+8); job 142655413756 de 412–480 px no ejecutó Chromium por fallo de red APT al descargar fonts-ipafont-gothic. Reintento exclusivo de ese job en el mismo SHA; no se cambian dependencias ni se repiten manualmente los grupos aprobados.
- Galería V8 46651161795/job 142655413194: 41/42. La reconstrucción descartable pre-V8 intentó eliminar UX_Sucursales_EmpresaId_Id mientras la nueva FK FK_CentrosCosto_SucursalOwner aún dependía del índice. Verificar V10 y tablas vacías, desmontar únicamente su FK en el fixture, ejecutar migración EF V8 exacta, reponer FK con DDL canónico V10 y verificar ambos esquemas antes de las pruebas existentes. Se añade rechazo físico de un centro de costo con sucursal ajena (MySQL 1452 y nombre exacto de FK). No se alteran runtime, migraciones, permisos, controles, workflows, dependencias ni datos servidos; revert del commit sólo de pruebas/documentación si necesario.
- Alcance exclusivamente qa. El resultado de los dos reintentos/correcciones permanece pendiente; V10 sigue sin autorización de aplicación servida ni ensayo de respaldo aprobado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: reconciliar 4+8+10 y corregir propiedad de Centros de costo

- Se registra el resultado causal de b0104b60 (312/316 Chromium): único fallo reproducido en cuatro grupos, conteo de Centros de costo de empresa B. Se acreditan los escenarios efectivamente aprobados sin declarar el cierre integral. Las diez altas/ediciones completan las pruebas reales por familia.
- V10 incorpora propiedad por empresa en los cuatro tipos, filtro y escrituras privadas fail-closed, clave de código normalizada por propietario y FK física de sucursal/empresa. Preserva registros históricos, asigna únicamente por relación de sucursal existente y deja el resto sin propietario visible en HTTP. Actualiza snapshot, bootstrap y pruebas de regresión.
- CI del nuevo SHA pendiente. V10 no se aplica a una base servida ni se autoriza despliegue: requiere backup, ensayo exacto sobre copia restaurada, reconciliación de históricos y aprobación expresa. Alcance exclusivo qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: alcance de documentos de compra y cuentas por pagar

- Se aplica un filtro de empresa verificada en Facturas, Devoluciones, Notas de crédito y Evaluaciones de proveedor, y Cuentas por pagar. Heredan autoridad de la orden, recepción o factura de origen según corresponda. No se usa el encabezado de empresa ni la autoridad pública como permisos y no se altera el esquema.
- Se mantienen las comprobaciones reales A/B de los cuatro grupos de Chromium. El centro sin sucursal queda separado: necesita propiedad explícita y una migración revisada sobre copia antes de aplicarse a una base servida. Este commit no acredita certificación integral.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: delimitar devoluciones de clientes por empresa

- La consulta, el conteo y los dos bloqueos transaccionales de devoluciones verifican la empresa autorizada de la venta, incluso para un administrador; se conserva el alcance por usuario para los demás roles. No cambia el esquema ni se modifica el conjunto de permisos.
- Se conserva el cierre de 4+8 en MySQL descartable y se separa el diagnóstico de consulta, conteo y filas vacías sin publicar registros ni identificadores. El resultado deberá comprobarse sobre el SHA publicado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: corregir paginador y petición de Sucursales

- Sobre 995e7c0, Chromium reprodujo en los cuatro grupos la superposición del área táctil del paginador de Centros de costo y el HTTP 400 de lectura de Sucursales con un tamaño de página fuera del contrato. Se limita el área auxiliar al botón real, manteniendo su tamaño navegable, y se usa el tamaño de página válido en la prueba de Sucursales.
- El cierre de 4+8 registra la etapa fallida por ruta sin exponer registros. Se mantienen aserciones, permisos, contratos, esquema y workflows. Certificación pendiente de evidencia causal completa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA: reparar el cierre 4+8 y validar diez formularios

- En el run 46570040720, las cuatro variantes del cierre devolvieron HTTP 400 al generar Cuentas por pagar; se conserva el Kind UTC al leer las fechas de emisión y vencimiento de columnas DATETIME, sin modificar el esquema o relajar validaciones de entrada.
- Con Centros de costo poblado, el barrido ahora acciona el combobox real del paginador, no la flecha decorativa cubierta por su área táctil. Se preservan pruebas de apertura y geometría. El cierre lee el total real del contrato de esta ruta.
- Las correcciones y las pruebas de persistencia de los diez formularios necesitan CI exacta. No se declara certificación ni se cambia configuración de QA, esquema, secretos o datos de instalaciones servidas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: persistencia y permisos de diez formularios

- Chromium materializa alta y edición de clientes, proveedores, categorías, sucursales y tipos de cliente con la API auténtica y MySQL desechable. Comprueba persistencia, permisos del lector y visibilidad por empresa. Conservar solo la acreditación de los escenarios ejecutados.
- No cambia código de aplicación, contratos, esquema, datos de instalaciones servidas o configuración de workflows.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: preparación del cierre 4+8

- Se prepara una corrida con MySQL descartable, dos empresas y una identidad de lectura, datos persistidos y operaciones reales de QA. Se documentan las brechas por ruta y el diseño pendiente de Centros de costo. No se declara certificación ni se cambia código del runtime, esquema o workflow.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: fixtures de categoría con contrato real

- Dos pruebas de galería fallaron en el job 142363984907 de a66e58d porque la lectura simulada omitía el indicador de éxito de la API. Se tipifican los fixtures positivos y se mantienen las verificaciones de selección, guardado y navegación.
- Nuevos negativos cubren respuesta rechazada y datos incompletos con ID correcto: no hay petición de guardado ni actualización de galería. No cambia código de la aplicación, permisos, esquema o workflows.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: aislamiento A/B de paginación comercial

- En MySQL descartable, la prueba de Cotizaciones y Pedidos de venta comprueba que cada empresa recibe su propia página y conteo. No cambia API, permisos, esquema ni workflows. Evidencia pendiente del SHA publicado; no equivale a certificación integral.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: cinco familias de formularios (diez rutas)

- Clientes, proveedores, categorías, sucursales y tipos de cliente: la edición conserva el bloqueo de guardado ante fallos de lectura o respuestas incompletas. Los formularios comunican la carga y el error sin tocar contratos, permisos ni datos.
- Chromium: altas con validación local y descarte sin escritura; en edición, fallos de transporte y lógicos, datos incompletos con ID correcto, edición bloqueada y recuperación desde la API auténtica del runner. El guardado, los permisos y los catálogos dependientes requieren evidencia propia; no se declaran certificados. Reversión con revert en QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: consultas de Kardex y cuentas por pagar

- Las consultas paginadas cancelan la lectura anterior, limpian datos obsoletos y no muestran estado vacío ante un fallo. Cuentas por pagar ofrece reintento en el listado. El alcance no incluye errores de catálogos ni operaciones contables o de inventario.
- Pruebas Chromium con recuperación autenticada y comprobación de geometría. Sin cambios de contratos, permisos, datos o infraestructura. Reversión con revert en QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: evaluaciones y devoluciones de clientes

- Listados de evaluaciones de proveedor y devoluciones de cliente: las solicitudes anteriores se cancelan y una respuesta rechazada o inválida ya no se interpreta como vacío ni deja datos obsoletos.
- Pruebas dirigidas Chromium de carga, error y recuperación autenticada. Sin cambios de contratos, permisos, datos o infraestructura. Reversión con revert en QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01: cuatro listados comerciales

- Facturas, devoluciones y notas de crédito de proveedor y pedidos de venta: cancelar la lectura anterior al recargar o salir; distinguir fallos de transporte, respuestas rechazadas y paginación inválida del vacío legítimo.
- Chromium comprueba carga, error, reintentos y recuperación con API autenticada, estado observado y contención horizontal. Cobertura pendiente de CI exacta. No se cambian contratos, permisos, workflows, datos ni infraestructura. Reversión con revert en QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01 punto 1: reconciliar cuatro superficies de consulta

- Cuentas por cobrar, Solicitudes de compra, Centros de costo y Cotizaciones: estados dirigidos en Chromium con errores de transporte, rechazo y payload inválido inyectados sólo en el GET local, sin reemplazar recuperación autenticada. Se comprueba la salida real devuelta por la API, con filas o vacío según los datos del runner. El estado contrario y los catálogos que no se ejerciten permanecen pendientes.
- Solicitudes invalida la consulta anterior ante un rango inválido. Solicitudes, Centros de costo y Cotizaciones rechazan paginación malformada y limpian el contenido anterior; Cotizaciones cancela solicitudes al recargar o salir. Sin cambios de contratos backend, permisos, datos, workflows ni infraestructura. Rollback mediante revert QA.
- Cuatro rutas con pruebas incorporadas, pendientes de CI exacta. No se declara cierre de las rutas ni del punto 1.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 — QA-UI-01 punto 1: acreditar séptima tanda e iniciar Cuentas por cobrar

- En `e62b8f03`, los runs QA 46557288413, 46557288426 y 46557288484 concluyeron SUCCESS. Los jobs 142335455269/142335455010/142335456027/142335455460 registraron 51/51 cada uno (204/204 total) y verificaron Órdenes, Recepciones y el catálogo de proveedores (12/12 escenarios dirigidos). Resultado acotado: 29 rutas y 120 escenarios dirigidos acumulados. Quedan 121 rutas por reconciliar integralmente.
- Cuentas por cobrar: cancelar consultas previas y al destruir, retirar métricas anteriores durante carga y rechazar resultados con formato inválido en lugar de mostrarlos como vacío. Agregar regresión de concurrencia, carga, vacío, rechazo y recuperación en el spec ya incluido por CI. Sin cambios de API, permisos, datos, infraestructura ni dependencias. Rollback mediante revert del cambio en QA.
- Evidencia de esta corrección pendiente de CI y de prueba de navegador dirigida; QA-UI-01 permanece parcial.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 punto 1: acreditar sexta tanda e incorporar estados de órdenes y recepciones

- Sexta tanda acreditada en alcance probado sobre 3f69eb14: 46553888151, 46553888058 y 46553888107 SUCCESS; Scope Lock y Vercel SUCCESS. Los cuatro jobs 142323940971/142323941157/142323941235/142323941246 registran 48/48 cada uno (192/192 total), incluidas Auditoría, Plan de cuentas y Períodos (12/12). La recuperación móvil de Auditoría cumple la tolerancia geométrica original y el control de scroll horizontal. No individualizar una causa no probada; queda acreditado el resultado correctivo. 27 rutas y 108 escenarios dirigidos acumulados.
- Séptima intervención: listados de Órdenes y Recepciones de compra, contrato paginado válido, separación de error/vacío/carga, cancelación de consulta obsoleta y al destruir, limpieza de datos/totales, rango de fechas y paginación protegidos; catálogo independiente de proveedores en Órdenes con estados y recuperación sin invalidar el listado. Tres casos de navegador por grupo (12 escenarios previstos) con API real autenticada tras fallos controlados de GET; vacío filtrado real de ambos listados, catálogo vacío en unidad y recuperación de proveedores reales en navegador. Regresiones unitarias en CI existente. Sin alterar formularios, detalle, mutaciones, contratos, permisos, datos ni infraestructura. Pendiente evidencia causal: 2 rutas en validación, 121 por reconciliar. Conservar pendientes de detalles y dependencias no ejercitadas.
- Scope QA manual. SKREF-03 consultada en origen/pin autorizado; no ejecutar herramientas externas. La adición a CI sólo incluye dos archivos de pruebas unitarias; no modifica ni reduce gates. Reusar feedback institucional y autenticación del runner desechable. Rollback mediante revert QA. No declarar cierre integral del punto 1.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 punto 1: corregir desbordamiento residual en recuperación de Auditoría

- Evidencia de 274ab557: 46551272699 y 46551272591 SUCCESS, Scope Lock y Vercel SUCCESS. 46551272574 registra 191/192, único fallo en bitácora del grupo 320–390 (job 142314973195); los 15 fallos previos de Períodos están resueltos. Los controles visibles del paginador cumplen contención; al recuperar datos el documento mide 348px para viewport 320px y el host de Auditoría aparece en x=-16. El diagnóstico anterior no individualiza la causa por usar coordenadas del viewport desplazado y truncar los primeros resultados. Hipótesis verificable: etiqueta flotante extensa y sufijo en filtro activo, más área táctil auxiliar del paginador. Separar botón y campo mediante grid minmax, abreviar etiqueta y conservar criterios en mat-hint, contener infix/subscript, ocultar sólo wrapper de tabla de escritorio ya invisible en móvil y ajustar área táctil auxiliar sin reducir el control nativo. Acreditar ancho y scroll horizontal inicial, filtro rellenado, datos recuperados y vacío real; diagnóstico ordenado por extremo absoluto del documento, sin registrar datos de usuario. Mantener tolerancia 2px y pruebas de API real. No lanzar manualmente otros trabajos ni reejecutar el SHA anterior; los gates existentes pueden iniciarse automáticamente con el nuevo commit.
- Alcance: sólo bitácora de Auditoría, sus controles en móvil, prueba dirigida y continuidad del punto 1. No modificar API/DTO, permisos, datos, dependencias, workflows, servicios ni arquitectura. Guía SKREF-03 consultada en origen/pin autorizado; no se ejecutan herramientas externas. No declarar causa individual acreditada ni cierre integral hasta resultado causal; 24 rutas acreditadas, 3 en validación y 123 por reconciliar. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 punto 1: reparar regresión de Períodos y recuperación móvil de Auditoría

- Evidencia de 1f9765e9: Scope Lock, backend, certificación viva y Vercel aprobados; 46548583074 registra 90/105 pruebas visuales (15 fallos de estado vacío de Períodos: fixture interceptaba `/periodos-contables` en vez de `/api/periodos-contables`); 46548583081 registra 191/192 pruebas (11/12 escenarios de la sexta tanda: Plan de cuentas 4/4, Períodos 4/4 y Auditoría 3/4; a 320px la recuperación de bitácora desborda 28px frente a tolerancia 2px). Reparación dirigida: corregir URL de fixture y acreditar respuesta 200 vacía, contener tarjetas, etiquetas y paginador de Auditoría y reportes integrados a 480px o menos sin ocultar datos; añadir comprobación de controles visibles y diagnóstico geométrico sin datos de usuario. Elemento causal del desbordamiento aún no individualizado en los logs; validar el ajuste sobre el SHA nuevo. No rebajar aserciones ni repetir manualmente ejecuciones aprobadas.
- Alcance exclusivo QA manual: estilos de la vista Auditoría y sus reportes integrados acotados a pantallas pequeñas, prueba de vacío de Períodos y comprobación de geometría de recuperación. Sin cambios a API, DTO, permisos, persistencia, dependencias, workflows ni infraestructura. Reutilizar controles y tokens existentes; SKREF-03 consultada en origen/pin, no ejecutar herramientas externas. Mantener acreditación dirigida de 24 rutas previas, 3 en validación y 123 por reconciliar. Pendiente evidencia causal sobre nuevo SHA y confirmación del resultado. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: acreditar navegación y quinta tanda; sexta tanda contable y auditoría

- HEAD e3d2621d: runs 46545749635, 46545749562 y 46545749557 SUCCESS, Scope Lock PASS, Vercel SUCCESS, 180/180 pruebas Playwright. Navegación 40/40 (54 enlaces, historial y recarga); resueltos cuatro fallos anteriores. No más cambios en el menú; falta confirmación de sesión particular desplegada. Quinta tanda de estados 28/28; 24 rutas acreditadas en alcance probado y 96 escenarios acumulados. Tablas pobladas Clientes/Productos 8/8 acreditadas en el mismo run; no ampliar subpunto 2.
- Sexta tanda exclusiva subpunto 1: bitácora de Auditoría, Plan de cuentas, Períodos contables. Cancelación de lectura previa y al destruir, limpieza de filas/totales/detalle obsoletos, validación de envelopes y árbol, estados institucionales con recuperación; proteger edición de cuentas durante carga/error y conservar filtros. Error de consulta separado del de operación. No cambiar API/DTO, RBAC, migraciones, datos persistentes, dependencias ni infraestructura. SKREF-03 consultada en origen/pin; no ejecutar herramienta externa ni importar reglas ajenas.
- Doce escenarios previstos de navegador, cuatro grupos; 503, rechazo HTTP 200, estructura inválida y recuperación real autenticada. Auditoría y períodos: comprobar vacío filtrado real. Plan: comprobar árbol o vacío según respuesta real; no atribuir cobertura de vacío real si sólo hay árbol inicial. Los reportes administrativos integrados conservan su cobertura residual. Regresión unitaria de períodos. Pendiente resultado causal y reconciliación del resto; 24 rutas acreditadas en alcance probado, 3 en validación y 123 por reconciliar. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: corregir selección activa tras historial y transferencias

- Evidencia causal 56e46131: 46543015294 y 46543015426 SUCCESS; Vercel SUCCESS. Scope Lock y preparación local aprobados en los cuatro jobs de 46543015281. Cada job 44/45 pruebas: 176/180 total. Fallo en historia de Catálogo (tres grupos, aserción 1059) y estado activo de Transferencias (grupo grande, aserción 1021). No inferir un fallo de autorización o de carga de módulo a partir del estado visual. La hipótesis dirigida es desincronización entre la copia de ruta en el menú y la navegación completada, con riesgo adicional de una persistencia tardía que modifique la pantalla.
- Derivar ruta activa de la señal lastSuccessfulNavigation de Angular Router, conservar apertura manual sólo para la misma ruta y limpiar al navegar a otra. Impedir que la persistencia de filtros navegue a una pantalla distinta incluso después de terminar una navegación; conservar sesión y parámetros de la pantalla activa. No modificar rutas registradas, permisos, guards, API/DTO, backend, datos, dependencias ni infraestructura.
- Acreditar ambos fallos con títulos específicos y URL final; añadir prueba unitaria del Router real y regresión de persistencia tardía. Conservar todas las aserciones originales, los 54 enlaces y los gates. No reejecutar manualmente workflows aprobados. El push de una corrección de frontend activa los workflows existentes por rutas; no cambiar ni desactivar su configuración para simular reejecución selectiva. Pendiente evidencia causal de la corrección. Rollback por revert de QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: restaurar Scope Lock y proteger la selección de módulos

- Incidente causal 6668cf63: 46541784157 (cuatro grupos) y 46541784210 (higiene) rechazaron dos nombres de iconos en la configuración del menú por el patrón de identidad retirada. Sustituir por iconos de la familia existente; sin modificar verificador, reglas de scope, skills, workflows ni allowlists. Compilación de frontend, prueba de registro de rutas/permisos y backend ya aprobados en dicho SHA; validar de nuevo el cambio.
- El shell cerraba el panel ante cualquier NavigationEnd/NavigationSkipped, incluidos cambios de parámetros de filtros. Cerrar sólo al cambiar de pantalla o seleccionar explícitamente el enlace actual; los encabezados y filtros no deben cerrar el panel ni quitar foco. Evitar que persistencia de filtros repita URL idéntica o sustituya navegación en curso hacia otro módulo, manteniendo el estado de sesión. No alterar permisos, API/DTO, backend, migraciones, datos ni infraestructura.
- Regresiones unitarias de cierre del panel, navegación omitida y protección de navegación pendiente; mantener los 54 enlaces y los 40 escenarios de navegación autenticada ya incorporados. Revisar identidad de los archivos corregidos con los mismos patrones del verificador. Pendiente CI causal y sesión desplegada; no certificar por compilación. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: reparación de CI y navegación institucional desplegable

- Scope Lock QA sobre 95257b22 SUCCESS. Run 46539260019: backend/higiene aprobados, regresión visual 4 fallos y 101 aprobadas en modales de Ventas/Compras a 1280/390. Fixture paginado omitía `totalPages`, requerido por PagedResult y validación de la quinta tanda. Completar exclusivamente ese contrato de prueba; no relajar validación ni aserciones.
- Menú: títulos estáticos y cierre móvil en cualquier clic impedían una interacción de acordeón. Reemplazar por botones nativos con aria-expanded/aria-controls, grupo único, selección de ruta y subrutas (incluye facturas/trazabilidad), apertura/cierre manual y sincronización tras navegación, recarga e historial. Eliminar cierre móvil por clic indiscriminado; conservar cierre tras navegación completada y enlace actual. Mantener paleta institucional y foco visible, sin dependencias nuevas. Recuperar 14 enlaces de módulos existentes (54 en total): /tipo-clientes, /facturas-proveedor, /notas-credito-proveedor, /evaluaciones-proveedor, /cotizaciones, /preparaciones-pedido-venta, /devoluciones-clientes, /notas-credito-cliente, /cuentas-por-cobrar, /inventario/existencias, /cuentas-bancarias, /asientos-contables, /cuentas-por-pagar, /centros-costo. Cada enlace conserva módulo/acción de su guard; Centro de reportes accesible sólo a perfiles con alguna de las facultades que su propio contenedor ya reconoce. No cambiar guards, RBAC, endpoints, API, DTO, datos ni infraestructura.
- Contrastar inventario de enlaces con Router efectivo y permisos en unit test existente, y probar todos los enlaces por clic autenticado real en cada grupo de anchos del runner desechable (40 escenarios previstos). Ajustar prueba previa de Reservas al acordeón. SKREF-03 consultada en origen/pin, herramienta externa no ejecutada. Pendiente CI y validación desplegada; rollback mediante revert QA. No cerrar punto 1 por este cambio.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: quinta tanda de estados internos operativos

- HEAD QA 0e1cde8a: runs 46536798488, 46536798574 y 46536798546 SUCCESS, Scope Lock QA aprobado, Vercel QA SUCCESS. Instrucción vigente: trabajar sólo subpunto 1; no ampliar el 2 ni declarar cierre integral.
- Ventas, Compras, Roles, Transferencias, Conteos, Ajustes y Existencias: rechazar respuestas no exitosas o paginación inválida, ocultar filas y total previos, cancelar suscripciones superpuestas y al destruir, separar error/vacío/carga con reintento institucional y preservar filtros. Conteos: catálogo de almacenes con carga, rechazo y recuperación independientes. No modificar contratos, permisos, datos, migraciones, dependencias, integraciones ni infraestructura. Reutilización de feedback vigente; consulta SKREF-03 en origen/pin autorizado, sin ejecutar herramientas externas.
- Nuevas pruebas E2E dirigidas sobre base desechable QA, siete escenarios por grupo (28 previstos), 503, rechazo y contrato inválido en listados operativos, recuperación real autenticada de registros y vacío filtrado real, ausencia de escrituras desde navegador y geometría. Roles reutiliza prueba de listado local. Pendiente resultado causal y reconciliación de estados dependientes; 17 rutas acreditadas en alcance previo, 7 en validación, 126 por reconciliar. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: evidencia cuarta tanda e inicio de tablas pobladas

- Evidencia causal de 593fd5be: runs 46520167986, 46520167983 y 46520167942 SUCCESS, Scope Lock QA aprobado, logs 32/32 nuevos escenarios y 104/104 pruebas Playwright, Vercel QA SUCCESS. Matriz de estados actualizada: 17 rutas acreditadas en alcance probado (68 escenarios), 133 por reconciliar. El subpunto 1 no se declara cerrado ni se trasladan sus pendientes.
- Por autorización del propietario, iniciar subpunto 2 sin cerrar subpunto 1: dos casos E2E nuevos en los cuatro grupos de anchos, clientes y productos, 12 registros únicos por caso mediante API real y gate desechable ya existente. Acreditar lectura persistida, contenido de filas, paginación local/remota, orden, tamaño 25, CSV completo filtrado de clientes, scroll y ausencia de mutaciones desde navegador. Sin nuevos permisos, migraciones, infraestructura, API/DTO, dependencias ni código de producción. La semilla se limita a MySQL desechable del runner; no se toca Aiven ni QA desplegado. Pendiente ejecución causal. Matriz específica de tablas para conservar el resto del alcance. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: cuarta tanda de estados internos de catálogos

- Evidencia causal de 04a82a15: runs 46517067288, 46517067292 y 46517067298 SUCCESS, Scope Lock QA aprobado, logs 8/8 escenarios nuevos y 72/72 pruebas Playwright, Vercel QA SUCCESS. Mantener subpunto de estados internos PARCIAL.
- Clasificaciones, descuentos, impuestos, métodos de pago y catálogo compartido colores/tallas/marcas/modelos: rechazar envelopes inválidos, limpiar datos previos, cancelar consultas, separar vacío de error y conservar búsqueda al reintentar. Reutilizar feedback institucional, etiquetar tablas, distinguir vacío filtrado y real. Marcas del editor de modelos: recuperación independiente y bloqueo de guardado mientras el catálogo no esté disponible; preservar selección y RBAC. Sin cambios en API, DTO, datos persistidos, dependencias, infraestructura o autorización.
- Ocho escenarios por grupo (32 adicionales) en QA desechable, fallos GET controlados, recuperación API autenticada real, sin escrituras desde navegador, vacío real y geometría. Pruebas unitarias para catálogo compartido y marcas del editor. Cobertura poblada no inferida cuando el catálogo real no tiene filas. Matriz por ruta de estados dirigida publicada; reconciliar evidencia restante antes de cerrar el punto 1. Rollback mediante revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: tercera tanda de estados internos

- Evidencia causal de f70540e1: runs 46510426300, 46510426333 y 46510426218 SUCCESS, Scope Lock QA aprobado, logs 12/12 escenarios nuevos y 64/64 pruebas Playwright, Vercel QA SUCCESS. No cerrar QA-UI-01 ni el subpunto completo.
- Clientes: distinguir carga/rechazo/error/vacío, limpiar resultados y exportables, conservar navegación/filtros, evitar métricas engañosas y cancelar consultas. Catálogo de clasificaciones con reintento independiente, fallback existente únicamente derivado de los clientes vigentes y fallo explícito. Productos: validar paginación y envelope, ocultar resultados obsoletos, recuperar filtros, distinguir fallos de catálogos y cancelar modelos de marca anterior; no alterar permisos, contratos, operaciones de escritura, arquitectura, datos ni infraestructura.
- Ampliar E2E local autenticado en CI desechable con dos escenarios por grupo (8 adicionales), 503/rechazo, recuperación API real sin escrituras, pruebas unitarias de clientes y productos. Pendiente CI, validación desplegada causal de la nueva tanda y estados de catálogos administrativos y otros componentes. Rollback por revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: segunda tanda de estados internos

- Evidencia causal de 4986a140: runs 46504824073, 46504824168 y 46504824390 SUCCESS; Scope Lock propio de QA aprobado, logs Playwright 16/16 estados nuevos y 52/52 pruebas de los cuatro grupos. Se conserva QA-UI-01 PARCIAL.
- Proveedores/categorías: no interpretar rechazo o contrato inválido como vacío, cancelar consultas superpuestas/al destruir, limpiar filas anteriores, preservar filtro y distinguir vacío filtrado. Reutilizar FeedbackStateComponent con reintento. Sucursales: validar paginación y catálogo de empresas, impedir paginación en error, cancelar consultas, conservar selección y reintentar catálogo por separado. Sin modificar endpoints, DTO, operaciones de escritura, permisos, IAM, datos, dependencias ni infraestructura.
- Ampliar pruebas locales autenticadas en CI desechable: tres escenarios por grupo (12 adicionales), 503, success=false, contrato inválido para listas locales, recuperación real y ausencia de escrituras, fixtures persistidos y geometría; regresiones unitarias de sucursales incluidas en QA CI. No simular éxito ni tenant. Pendiente resultados del nuevo SHA; clientes/productos y demás estados pendientes. Rollback mediante revert en QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: retomar cobertura residual y corregir estados internos de consulta

- Propietario exige cerrar QA-UI-01 íntegramente antes de continuar; dictamen histórico limitado se conserva, registro general PARCIAL y cuatro áreas residuales explícitas, sin trasladar pendientes. Gates de 40654713 (46501212150, 46501212096, 46501212189) SUCCESS; no repetir certificación anterior ni intervenir QA-UI-02.
- Estados internos: almacenes/ubicaciones leían data sin verificar success ni paginación válida; reservas conservaba filas/total tras rechazo y permitía eventos de paginación en error; asientos confundía rechazo/transportes con ausencia de datos. Limpiar resultados al iniciar, distinguir carga/error/resultado vacío, validar contratos, mostrar fallo recuperable, impedir paginación obsoleta, estado accesible; asientos reutiliza FeedbackStateComponent con botón de reintento. Pruebas unitarias dirigidas en suites existentes y 4 pruebas Playwright por grupo (16 escenarios nuevos): GET local exacto con 503 retenido, 200 success=false, recuperación real mismo filtro/tenant, geometría y cero escrituras del recurso. No simular login, permisos, éxito ni datos reales. No cambiar API/DTO, backend, base de datos, dependencias, IAM/RBAC, infraestructura, skills ni automatizaciones. Impacto frontend de cuatro listados y sus consumidores; revisión y gates existentes, rollback revert QA. Pendiente resultado, demás estados internos y otras áreas residuales.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 certificado en alcance ejercitado; inicio QA-UI-02 contraste de tema

- Certificación causal QA-UI-01: run 46499888573/job 142134692687 SUCCESS sobre 0edc8d59; scope/readiness/login/tenant A/B, 24/24 comprobaciones de acceso de seis listados/catálogos, 6/6 recorridos LIVE en 390/1280, QA_UI01_LIVE_AUTH y revocación doble PASS. Render personal LIVE f224e7cc y Vercel personal READY 0edc8d59, equivalencia runtime verificada. Certificado de cinco subpuntos en docs/evidencias/QA_UI_01_CERTIFICACION_2026-11-30.md; remanente de cobertura no ejercitada conserva seguimiento, sin presentar certificación universal. No repetir pruebas ya acreditadas salvo regresión.
- QA-UI-02: ColorContrastService.ensureReadable conserva texto solicitado y fallback existente cuando alcanzan AA; si ambos fallan, evaluar neutros 0–255 y elegir el mayor contraste mínimo sin alterar fondos de empresa. Caso negro/blanco admite gris común AA, antes omitido por paleta de tres candidatos. Algunas combinaciones no admiten un único neutro AA: no declarar garantía universal, conservar auditoría de superficies/contextos. Regresiones de ThemeApplierService: tema mixto, preservación de colores válidos e invalidez, máximo mínimo sin solución AA. Impacto frontend tokens semánticos y consumidores de tema; sin cambios API/DTO, backend, datos, IAM/RBAC, migraciones, dependencias, infraestructura o arquitectura. Ejecutar CI visual/unitario y barrido causal; no certificar QA-UI-02 antes de resultados. Rollback por revert QA. DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: sincronización LIVE y reejecución autenticada causal

- Gates f224e7cc 46495321990, 46495321991, 46495321960, 46495322126 y 46495322031 SUCCESS; 2685/2685 backend, 36/36 Playwright, 16 anchos, 416 fuentes sin hallazgos, respaldos V6/V9 exactos 142/118, IAM y datos originales preservados. Equivalencia backend/runtime con 70c7fa17 para MySQL 7/7, V4 y Oracle. Render personal QA dep-dc6t4mm7bikc739c8f00 LIVE, Vercel personal QA dpl_F7HcFMwuJiKgrMSPiWJCyncnzXnj READY, ambos f224e7cc exacto y qa. No se requiere nuevo despliegue ni migración.
- Rearmar probe único con padre f224e7cc, attempt=1, scope, diff y gates exactos. Mantener rechazo A/B, cruzado y anónimo, agregar catálogos físicos de lectura vacíos, exigir evidencia explícita de seis recorridos de navegador y login, diagnóstico por etapa sin secretos, revocación independiente. Dos identidades temporales y cero escrituras comerciales; no cambiar código runtime, API/DTO, RBAC canónico, migraciones, dependencias, secretos, infraestructura, skills, automatizaciones DEV ni MAIN. No certificar antes de resultado. Rollback por revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: actualizar auditoría de selector inmutable y ensayos V6/V9

- Acreditar resultados 70c7fa17: CI 46478117836 2685/2685, MySQL A/B 46478117968 7/7, V4 46478117895 142 tablas/118 migraciones, filas exactas, fuente sin writes y no reaplicación; Oracle y disponibilidad SUCCESS. Barrido 46478118080: 12/12 recorridos auténticos aprobados; 16 pruebas de barrido fallaron por seleccionar AlmacenId correctamente inmutable en edición de ubicación. Verificar su bloqueo y abrir selector padre específico con teclado, panel asociado, opción raíz, geometría, copy y cierre; mantener resto de pruebas. V9 46478117871 falló por precondición histórica de 117 entradas; V6 46478117958 CANCELLED sin jobs, conserva baseline obsoleto. Reusar contrato de backup/restauración V4 comprobado para ambos, estricta selección de tuplas autorizadas y marcadores, grants y definer originales, conteos exactos, cifrado, checksums; preservar ensayo exacto local con captura/verify y SQL histórico sólo para baseline previo; si ya aplicada, verificar modelo, SQL exacto sin ejecutarlo y contrato integral read-only de la copia actual. Artefacto V9 preaplicación sólo modo histórico, serialización QA y limpieza intactas. Sin cambio runtime, API/DTO, dependencias, datos/esquema, IAM/RBAC, secretos, skills, automatizaciones, infraestructura o DEV/MAIN. Rollback revert QA; pendientes nuevos gates y autenticación desplegada.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: reparar regresiones causales de respaldo, transferencias y ubicaciones

- Revisar los ocho gates de 961909e6: 46474429214 falló por manifiesto histórico 138 tablas desfasado frente a V9 certificado 142/118; 46474428905 compiló y falló en cuatro de 2683 pruebas; 46474429157 falló en una de siete pruebas. Ajustar sólo los contratos causales: tuplas de esquema aprobadas y metadatos fuente read-only, conteos por tabla del dump, hashes, restore exacto, referencia V8 local 8.4.11 y definer original V9 con huella de cuenta fuente; live conserva comparación CURRENT_USER(), no se reaplica DDL. Casos negativos de topología y parser ampliados. Completar fixtures N16 con sucursal requerida y alinear total/listado/detalle de transferencias con almacenes visibles sin ignorar filtros. EF ya rechaza mutación de AlmacenId por clave alterna; test exige ese rechazo exacto y preservación de datos; servicio y UI impiden cambiar almacén existente (también sin hijas), mantiene edición de otros campos, nuevos test servicio y navegador. Consumidores inventario, persistencia EF, UX de ubicación y CI backup; no se cambian API/DTO, tablas/índices, migraciones, reglas RBAC, dependencias, secretos ni arquitectura. Pruebas causales y revisión del diff antes de despliegue; pendientes nuevos resultados y live autenticado. Rollback por revert QA, DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: corregir aislamiento físico detectado en validación desplegada

- Run 46473268670 (c0ec915c), job 142040530253: scope, readiness, login y contexto A/B aprobados; GET almacenes HTTP 200 incumplió página vacía del tenant sintético y abortó antes de navegador. Logs no incluyen filas; revocación y verificación independiente PASS. Revisión causal: Almacen/UbicacionAlmacen sólo tenían soft-delete, sin alcance tenant. Añadir filtros nombrados por jerarquía canónica Sucursal.EmpresaId, preservar soft-delete, restringir lectura de sucursal en contexto autorizado y ciclo por tenant; conservar constraint global de código de almacén con verificación booleana. Blindar escrituras físicas por owner persistido y destino con autoridad privada, incluyendo objetos detached y rechazo sync HTTP. Añadir regresión A/B en memoria y MySQL desechable; diagnóstico live no revela filas ni relaja aislamiento. No se cambia API/DTO, columnas, índices, migraciones, RBAC, dependencias, secretos ni infraestructura. Impacto: consultas físicas y consumidores de inventario/galería/reportes, escrituras maestras, frontend vía API existente; prueba causal y barrido proporcional antes de despliegue, rollback por revert QA. Pendientes gates, Render personal y nuevo live; DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: identidad LIVE resuelta y prueba autenticada dirigida

- Propietario confirmó workspace SOLQARYN de cuenta personal Render. Servicio QA srv-dc3390c0916s73fi7q30, rama qa, deploy dep-dc6g4a4ipgvc73crr1u0 LIVE en a0c6c86b; comparación con 81f06102 sin cambios backend/render.yaml/gobierno. Vercel QA dpl_FWdnUUyTwRVxLJMzMhCq6CVWYqhU READY en 81f06102, equivalente al SHA causal 2237f6f3.
- Preparar ejecución QA única acotada al padre 81f06102, no programada ni parte de runtime DEV: navegador auténtico 390/1280, búsqueda/limpieza, vacío, fechas invertidas, RBAC y rechazo cruzado/anónimo. Dos identidades temporales con grants existentes de lectura, revocación independiente, conservar identidad inactiva por auditoría. No escribir registros comerciales ni modificar datos preexistentes. Guardas exactas, equivalencia causal y sintaxis antes de ejecutar. Pendiente resultado y alcance restante. Sin cambios de aplicación, contratos, migraciones, dependencias, gobierno, skills, DEV/MAIN ni infraestructura. Rollback por revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: consolidación causal de validación funcional y preparación del cierre

- Evidencia del SHA `2237f6f355f94d99fc67547770aef22bbf8b42c3`: compilación/scope 46466216274, barrido 46466216154 y certificación viva 46466216215 SUCCESS; cuatro jobs con 9/9 pruebas cada uno, incluidos 12/12 recorridos funcionales reales de almacenes, ubicaciones y reservas, 49/49 registros de manifiesto por grupo, 416 fuentes y cero hallazgos. Vercel personal QA dpl_8kPj2aZua2kWGFYaxsnjob8JLShq READY y rama/SHA exactos. La certificación viva es disponibilidad y aislamiento, no sustituye navegador autenticado desplegado.
- Consolidación causal en docs/evidencias/QA_UI_01_CONSOLIDACION_CAUSAL_2026-11-30.md; conservar subpuntos 4 y 5 abiertos por alcance no acreditado. La consulta Render del servicio QA srv-dc3390c0916s73fi7q30 fue rechazada por discrepancia de workspace: se requiere confirmación del propietario de workspace SOLQARYN tea-dc32ubgm7kps73cvkoi0 en cuenta personal. No reintentar ni iniciar pruebas desplegadas que dependan de dicho recurso antes de esa confirmación. Sólo documentación; sin cambios a frontend, backend, API/DTO, dependencias, migraciones, datos, RBAC, secretos, workflows, infraestructura, skills o automatizaciones. Rollback por revert QA. DEV/MAIN intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 subpunto 4: corregir interacción de paginador en prueba auténtica

- Run 46462060550 (SHA `ecb3ef39f5d8387ee9e0dace625bd930d93b0fc2`): Scope Lock, compilación y API/MySQL desechable aprobados en los cuatro grupos; 32/36 pruebas Playwright aprobadas (24 del barrido, cuatro de ubicaciones, cuatro de reservas). Los cuatro recorridos de almacenes alcanzaron cambio de tamaño de página pero fallaron por idéntica interceptación de la flecha interna del select por `.mat-mdc-paginator-touch-target`, con timeout de clic y respuesta. Corregir exclusivamente el recorrido fallido: foco y apertura mediante Enter del combobox accesible del paginador, comprobación de panel asociado y opción 25, selección mediante clic real, espera conjunta de respuesta API con página 1 y tamaño 25, verificación de registro persistido, cierre y selección visible; mantener resto de verificaciones. No se altera código de aplicación, API/DTO, RBAC, migraciones, datos desplegados, dependencias, infraestructura ni workflows. No se usa force, mock, salto de pruebas o extensión de timeout. El nuevo CI debe acreditar la corrección; no certificar por anticipado. Rollback por revert QA. DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: cierre acotado de interacciones e inicio de validación funcional real

- Subpunto 3 certificado en el alcance de las correcciones y regresiones ejercitadas sobre `c55fb70f79ba5dfa25f97ac7231a8e48c070a689`: compilación/scope 46457817297, barrido 46457817382 y disponibilidad/aislamiento 46457817419 SUCCESS; Vercel personal QA `dpl_7yD7azP8VA2LfFpn1JjFUFDUE2Vf` READY para rama y SHA exactos. Las interacciones no ejercitadas permanecen en validación funcional integral.
- Subpunto 4: ampliar la configuración Playwright de QA existente con un spec de recorridos auténticos contra API local y MySQL desechable del runner, utilizando identidad de fixtures persistidos y login real. Ejercitar alta de almacén, confirmación cancelada/aceptada, lectura persistida, edición cancelada, búsqueda, estado vacío, recuperación, paginación, dependencia almacén/padre y validación de fechas de reservas. Un ancho por grupo adicional a la matriz completa existente. Sin mocks, escritura en QA desplegado, cambios de API/DTO, migraciones, dependencias, reglas RBAC, infraestructura ni automatizaciones DEV. Pruebas nuevas pendientes de evidencia causal; no certificar subpunto 4 ni estados no ejercitados. Rollback por revert QA. DEV/MAIN y skills intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 subpunto 3: consolidación y filtros físicos/contables

- Primera corrección acreditada en `924ce8c2cf4ec7320d9aff91a912d5934ce574b4`: Scope Lock y compilación 46454579017, barrido integral 46454578843 y disponibilidad/aislamiento 46454578802 SUCCESS. CI registra 105 pruebas visuales aprobadas y regresión de reservas aprobada; Vercel personal QA `dpl_DFqbNPmrxb3wXFacoVu7NPeBjizi` READY para rama qa y SHA exacto. No equivale a ejecución de todas las interacciones autenticadas desplegadas.
- Segunda corrección: listados Angular de almacenes, ubicaciones y asientos cancelan consultas previas y al destruir el componente; catálogo de padres de ubicación cancela la solicitud previa y al restablecer filtros, verifica almacén vigente y descarta padre que ya no pertenece a opciones válidas. Eliminar supresión de búsqueda repetida tras restablecer filtros. Añadir cuatro regresiones unitarias de orden de respuesta, selección dependiente, limpieza y destrucción, incorporar spec nuevo en CI QA. Consumidores: filtros y listados físicos/contables; sin modificación de contratos API/DTO, persistencia, migraciones, transacciones, reglas RBAC, integraciones, secretos ni arquitectura. Rollback por revert QA. No certificar esta ampliación hasta resultados del nuevo SHA; DEV/MAIN, skills y runtime de automatizaciones DEV intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: cierre acotado de redacción e inicio de correcciones de interacción

- Subpunto 2 certificado en el alcance de las fuentes, plantillas y estados renderizados ejercitados sobre `0b6b31b124492e00cea201dfea7f84d8e0e02599`: 416 fuentes, cero hallazgos en cada grupo, 16 anchos, 49/49 registros de prueba y 24 pruebas Playwright aprobadas (46450914509); compilación y scope 46450914599, disponibilidad y aislamiento 46450914656 SUCCESS. Vercel QA `dpl_BoFZyPzqhUtJ32FeECkcRv3MiMT8` READY, rama qa y SHA exacto, cuenta personal. No acredita estados internos no ejercitados ni nueva navegación autenticada desplegada; conservar validación funcional integral pendiente.
- Subpunto 3: revisar controlador compartido de acciones y listado de reservas de inventario. Revalidar autorización tras el resultado de diálogo; antes se verificaba contexto pero no permiso de la acción. Cancelar lectura anterior al aplicar, limpiar, paginar o rechazar fechas inválidas y al destruir el listado; cancelar también lectura anterior del catálogo al reintentar. Ocultar paginador durante carga/error para impedir interacciones con resultados obsoletos. Añadir regresiones unitarias de cierre, permiso, contexto, doble apertura, orden de respuesta, filtros inválidos y destrucción; incluir únicamente el nuevo spec en CI QA existente. Sin cambios de API/DTO, dependencias, migraciones, transacciones, reglas RBAC del backend, credenciales ni infraestructura. Pendientes CI nuevo SHA y comprobaciones funcionales de modales/filtros/acciones; no cerrar subpunto 3. Rollback por revert QA. DEV/MAIN, skills y runtime de automatizaciones DEV intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 subpunto 2: corrección causal del barrido de redacción

- En `9da60817`, Scope Lock y compilación/pruebas 46447399890 y certificación viva 46447400036 aprobados; barrido 46447399881 fallido en los cuatro grupos. Revisados los cuatro logs: la expresión `planes?` no detectaba el singular «plan», y cuatro rutas de alta/edición de almacenes y ubicaciones exponían identificadores ERP-N1.3/N1.4. Corregir el patrón sin desactivar reglas, ampliar casos positivos y conservar los negativos; sustituir referencias internas por orientación funcional sin prometer funciones inexistentes ni modificar stock. Componente: frontend Angular y auditoría Playwright; sin API/DTO, dependencias, datos, migraciones, transacciones, RBAC, integraciones, secretos, workflows ni infraestructura. Pruebas dirigidas del detector y regresión de la matriz en nuevo SHA requeridas; no certificar hasta evidencia causal y verificación QA desplegada. Rollback por revert en qa. DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01 subpunto 2: redacción específica de interfaces

- Barrido dirigido de 412 fuentes HTML/TypeScript en frontend/src/app (73 HTML, 143 componentes .component.ts, 131 otros TS y 65 modelos). Eliminar 38 ocurrencias de redacción técnica/provisional en ocho archivos: SKU de productos/variantes, propiedad de sucursal, configuración de empresa, suscripción, WhatsApp Business y emisión fiscal. Retirar referencia a N6.7 sin prometer funcionalidad inexistente; conservar JSON válido, seguridad, restricciones fiscales y estado del proveedor, datos, códigos internos, roles y permisos. El motivo histórico de costeo se conserva intacto y su traducción comercial sigue probada; no ocultar avisos de demostración ni estados legítimos. Incorporar detector de vocabulario interno de alta precisión en literales/plantillas y texto/atributos renderizados en la matriz QA existente, incluidas opciones abiertas ya ejercitadas, sin persistir contenido de usuario. Revisión de alcance: no API/DTO, dependencias, migraciones, transacciones, configuración de servicios ni cambios de arquitectura. Pruebas y despliegue frontend QA pendientes de evidencia; no certificar todavía el subpunto 2 ni iniciar el 3. Rollback por revert QA. DEV/MAIN, skills y automatizaciones intactos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: cierre del barrido integral de interfaces

- Certificado el barrido de navegación, carga estable y geometría del SHA `e27f0607d51f2b223596aa477343a337cf5a8f40`: 150 entradas (149 pantallas y entrada), 16 anchos, 2.400/2.400 escenarios, 49/49 fixtures. Runs 46425533362 y 46425533453 SUCCESS; 46425533401 intento 2 SUCCESS en los cuatro grupos, recuperado fallo externo de descarga APT sin cambios de código. Scope Lock PASS en QA. No certifica estados internos no ejercitados, flujo real de tienda ni QA-UI-01 completo. Siguiente subpunto autorizado: redacción de interfaz; demás controles permanecen pendientes. Solo documentación, equivalencia funcional con SHA acreditado. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-30 — QA-UI-01: auditoría detallada de interfaces, estado cargado e identidad de rutas

- Alcance del propietario: primer subpunto de QA-UI-01, todas las pantallas. Inventario efectivo existente: 149 pantallas y una navegación de entrada, 16 anchos. Evidencia anterior 46354067260 no prueba todos los estados internos; el barrido medía tras el encabezado y podía omitir contenido tardío. Acreditar las siete rutas administrativas parametrizadas restantes mediante detalle autenticado, IDs exactos de cliente, variante y existencia, y lecturas de semillas de usuario/rol/impuesto. Fallar si falta identidad. Esperar solicitudes API locales e indicadores visibles de carga; medir otra vez geometría/desborde después de interacciones existentes y conservar conteos de controles/estados sin datos personales. Diferenciar explícitamente tienda preview de datos autenticados; no interpretar conteos ni preview como certificación de estados vacío/error/poblado no ejercitados o despliegue vivo. Pendiente resultado causal y revisión de defectos; no se cierra QA-UI-01 ni se abre el siguiente subpunto. Solo E2E QA y bitácora; sin cambios runtime, API, permisos, datos persistentes, infraestructura, skills, automatizaciones, DEV o MAIN. Reversión por revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 14: certificación integral y cierre de limpieza

- Consolidar gates aprobados, 238 consultas y 13 escenarios de 46357282025, tres escenarios restantes y 12/12 pasos de 46358509130 SUCCESS. Readback de invariancia del correctivo, revocación/cierre de ambos intentos y artefacto 15349416616 acreditados. Render LIVE a0c6c86b, Vercel READY e98c444c con código equivalente. Punto 14 CERTIFICADO, bloque 9–14 cerrado en alcance ensayado. Cambios documentales únicamente, sin repetir gates ni modificar runtime, datos, infraestructura, skills, MAIN o DEV.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 14: corregir búsqueda y sincronización de tres escenarios visuales

- Run 46357282025: 238 consultas de fuente, catálogos A/B, RBAC, fechas/paginación y limpieza PASS; 13/16 casos visuales PASS. A sucursales y A/B almacenes fallaron en RECORD. Se usa filtro real por nombre, respuesta paginada autenticada, ID y fila exactos, timeout explícito y etapas separadas; únicamente tres casos correctivos con readback y revocación. Sin cambios de runtime ni datos ajenos, infraestructura, otras ramas o skills. No se declara certificación integral sin resultado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 14: acreditar CI/despliegue y preparar prueba viva

- SHA a0c6c86bc4dae2b224d0ea25cb87c8fe02bcdc6e: gates SUCCESS y Render/Vercel QA LIVE/READY. Prueba viva A/B de historial, fuentes, permisos, paginación, fechas y navegador real, sólo fixtures sintéticos con revocación/cierre, sin cambios runtime, DDL, otras ramas o servicios. Cierre integral sujeto al resultado real.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 14: fixture MySQL de almacenes

- Run 46354067247: 11 aprobadas, 1 fallida por código HC duplicado en UX_Almacenes_Codigo_Activo. Se distingue el código del almacén por empresa en el fixture descartable. Se conservan las restricciones, coincidencias comerciales y todas las aserciones A/B. Sin cambios en runtime, esquema, API, permisos o despliegue. Validación causal pendiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 14: corregir referencia de variante en devolución

- Gates 46353868610 y 46353868616 detectaron CS1061 en la línea de devolución de cliente: el parámetro de la subconsulta ocultaba la línea origen. Se usa parámetro distinto, manteniendo la igualdad de FK exacta; se explicitan nombres de filtros temporales. Scope Lock inicial PASS. No cambios fuera de QA, ni esquema, ni datos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: implementar historial comercial por registro (punto 14)

- Consulta privada, 8 tipos y 26 fuentes; permiso de registro y fuente, tenant, relaciones acreditadas, fecha/ID, paginación, proyección sin duplicados, UI institucional y pruebas unitarias/SQL MySQL/navegador. No DDL, datos de negocio, almacenamiento, MAIN/DEV ni skills. Cierre sujeto a evidencia causal y prueba real QA.
MAPA_ARQUITECTURA: ACTUALIZADO (ruta/servicio/repository/UI; capas sin cambio).

## 2026-11-29 — QA: cerrar evaluación de galerías de otros registros físicos (punto 13)

- Inventario del SHA 3a00afb887e859ddfdae8ec0e1b61c7c26f6ed78: 111 archivos de entidades, 48 directorios funcionales, 96 archivos de controladores y 12 rutas fuente; revisar candidatos, finalidad, propiedad, permisos y ciclo de vida. Insumos cubiertos por Productos; lotes/series tienen trazabilidad pero no requisito fotográfico acreditado; Caja no acredita el contrato empresarial e integración física necesarios; sin módulos dedicados de activos fijos, vehículos o equipos identificados. Punto 13 EVALUACIÓN CERRADA, sin nuevas galerías justificadas; informe y matriz actualizados. Preservar 9–12, punto 14, runtime, DDL, datos, permisos, servicios, MAIN/DEV, skills y automatizaciones. No repetir gates funcionales sin cambio causal.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: certificación integral de galerías 10–12

- Run 46351226823/job 141624980197 SUCCESS sobre f8afe18188e989475ab51e4864dfe50f74985d87; seis escenarios reales con CERTIFICATE y PERSISTED PASS, Scope Lock, equivalencia, reconciliación histórica, limpieza y revocación PASS. Artefacto 15346835995. Render personal QA LIVE 6e7930ad y Vercel personal QA READY f8afe181 verificados; consolidar evidencia causal V9, API/Cloudinary A/B y documentación, cerrar exclusivamente puntos 10–12. Sin nuevos gates, DDL, datos, código, configuración, servicios, skills, automatizaciones ni cambios fuera de qa.
MAPA_ARQUITECTURA: SIN_CAMBIO (actualización de estado e inventario existente).

## 2026-11-29 — QA: separar evidencia privada, layout y seis escenarios V9 10–12

- Run 46350489921/job 141622648961: LIST_ROW y carga real de dos fotografías PASS; fallo GALLERY_LAYOUT agrupado sin causa individual acreditada. Sustituir medición agregada por auditoría de solicitudes y respuestas completas, IDs exactos, SHA-256 de bytes privados frente a blobs renderizados, autoridad/tenant, no redirecciones, conteo de escrituras y layout por etapas. CDN ajeno sólo si coincide exactamente con imagen de branding/avatar institucional, nunca con ID o ruta de galería; conservar rechazo de peticiones no autorizadas. Autoprueba pura de clasificación y autoridad, seis procesos independientes con readback causal y cierre conjunto fail-closed. Reconciliar también fixtures del último intento. No cambiar runtime, infraestructura, migraciones, otros entornos ni skills; sólo CI visual fallido, certificación pendiente de resultado vivo y atestación de despliegue. Rollback por revert QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: corregir búsqueda y fila real de certificación visual V9 10–12

- Run 46349305165/job 141618877244: Scope Lock, equivalencia, readiness, preflight A/B, persistencia y limpieza PASS; fallo ALMACENES_A_FAIL_LIST_ROW con HTTP 200 y cero filas coincidentes. El navegador no utilizaba la búsqueda paginada institucional. Usar controles reales de los tres listados, esperar respuesta filtrada, acreditar HTTP/QA/tenancy/ID/nombre y localizar fila por DOM de tabla y acción exacta; preservar edición, guardado, recarga, consulta, aislamiento y limpieza. Reconciliar ambos intentos fallidos en modo read-only, mantener anclajes causales y lanzar únicamente workflow visual V9. Sin cambio de runtime, infraestructura, permisos, migraciones, otras ramas ni skills. Certificación pendiente de evidencia viva; rollback mediante revert del changeset QA.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: corregir apertura de navegador V9 con navegación institucional y diagnóstico por control

- Run 46348438252: infraestructura/readiness, login, alta/siembra y limpieza PASS; fallo agregado ALMACENES_A_FAIL_OPEN, causa específica no acreditada por el log previo. Evitar recarga inmediata post-login en escritorio, acreditar menú, listado real y fila exacta; mantener edición directa móvil, comprobar modal/formulario/galería por separado, cerrar por acción institucional. Añadir preflight de listados, readback histórico sin mutaciones y diagnóstico seguro. Sólo gate visual fallido; no cambiar runtime, arquitectura, migración, otros entornos ni repetir gates verdes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: certificar reconciliación V9 y ejecutar cierre visual 10–12

- Reconciliación 46347250364 SUCCESS, ocho fixtures cerrados y cuatro fotos retiradas; readback histórico definitivo PASS. Render y alias Vercel QA comprobados. API/Cloudinary A/B, CI y barrido previos conservados; añadir sólo navegador desplegado en seis escenarios con fotos sintéticas, guardado, recarga, consulta privada y limpieza. Certificación integral pendiente del resultado real, sin repetir gates ni cambiar runtime.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: recuperar exclusivamente tres fixtures históricos V9

- Run 46346064398 funcional SUCCESS, readback histórico FAIL (tres registros, cuatro fotos B). Barrido 46345666201 SUCCESS. Preservar evidencia A/B de los tres módulos y no repetir uploads. Recuperación única por API y scopes sintéticos mínimos, padres temporalmente restaurados, retiro versionado y auditoría, baja lógica y cierre de autoridad en finally/always. Guardias de identidad/estado, journal privado y prueba local del contrato. Sin reactivar cuentas originales, sin raw destroy ni cambios al runtime, migración, otros tenants o entornos. Readback final pendiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: corregir lectura privada de log causal V9 y proteger recuperación TLS

- Run 46345666183 falló tras Scope Lock porque gh api rechazó ANSI en el log histórico; prueba viva omitida. Recuperación a archivo privado con allow-escape-sequences acotado al endpoint histórico, parser exacto y self-test, sin imprimir contenido. Verificar causalidad de ambos fallos; corregir descarte de socket sin reset de estado HTTP y probar reintentos GET/no replay de PUT. Readback de fixtures anteriores en sesión SQL read-only; no certificar limpieza aún. Sólo gate V9 fallido, barrido en curso intacto.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: corregir barrido V9 y corte de transporte en prueba real

- Fallos 46344543473 (503 por flag V9 ausente en API descartable) y 46344764827 (TLS reset 104, limpieza sintética pendiente). Habilitar sólo el proceso aislado; recuperación de conexión antes del envío, GET acotado, limpieza por Render y readback; conservar almacenes A/B aprobado y continuar ubicaciones/proveedores. Readback de fixtures previos, sin reactivar autoridades ni repetir gates verdes. Resultados pendientes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: iniciar certificación desplegada V9 API/Cloudinary A/B

- Render QA dep-dc6ecb6i0phs738n0f7g LIVE para 6e7930ada1815a6d863cade7a5b5519743da5748; cinco gates de ese backend SUCCESS. Scope de adc4374274512f25bd9b2989a72a114837fb6a9f aprobado. Añade prueba one-shot exclusivamente QA con fixtures sintéticos A/B, permisos por módulo, cinco imágenes privadas, denegaciones, persistencia y auditoría, retiro y revocación. No altera runtime, migración, IAM real ni otros entornos. Resultado pendiente; UI sigue en sus gates separados.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: aprobar CI API de galerías y conectar interfaz institucional 10–12

- Cinco gates del SHA 6e7930ada1815a6d863cade7a5b5519743da5748 SUCCESS. V9 aplicada y documentada; activación API solicitada sólo en Render personal QA (deploy dep-dc6ecb6i0phs738n0f7g), pendiente de LIVE y Cloudinary real.
- Componente y cliente compartidos para almacenes, ubicaciones y proveedores, edición y consulta, contexto/ruta cerrados, blobs privados, cinco fotos, portada/orden/retiro y guardado separado. Pruebas unitarias por tipo y seis escenarios Playwright de escritorio/móvil con mock; CI pendiente. No tocar sucursales ni otros entornos.
MAPA_ARQUITECTURA: ACTUALIZADO (consumidores frontend de rutas existentes; mismas capas).

## 2026-11-29 — QA: certificar V9 real e incorporar integración API privada de registros

- Aplicación V9 46342084051 SUCCESS; respaldo 15343100313 descargado/verificado, 142 tablas/118 migraciones, nueve triggers y datos/IAM preservados. Certificado en docs/evidencias/QA_GALERIAS_REGISTROS_V9_APLICACION_CERTIFICACION_2026-11-29.md; no repetir DDL. Reapertura Render QA solicitada sobre árbol causal.
- Tres controladores con rutas fijas, base común, RBAC por módulo/empresa, flag fail-closed, composición DI privada y regresiones HTTP por tipo. Auditoría Oracle valida delta exacto V9 sin relajar fingerprints históricos. CI pendiente; API no activada, sin tráfico Cloudinary real ni cambios a UI, datos o infraestructura restante.
MAPA_ARQUITECTURA: ACTUALIZADO (nuevas rutas API y consumidores futuros, mismas capas).

## 2026-11-29 — QA: corregir formato real de SHOW GRANTS de V9 y acreditar controles negativos

- Run 46341457499 falló antes de DDL; mantenimiento y Scope Lock PASS. La fuente QA de aislamiento prueba representación del schema con comillas dobles, omitida por parser previo. Reconocer únicamente scope QA exacto, conservar USAGE global, bloquear delegación/scope ajeno/roles no acreditados. Añadir self-test y prueba MySQL real local (normal/ANSI_QUOTES y TRIGGER ausente); conservar todos los controles de backup, paridad y SQL. Reintento único sobre padre causal; no IAM real ni otros entornos, no cambiar código de aplicación ni V9. Diagnóstico de fallo DDL limitado a códigos seguros. No certificar hasta readback.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: corregir interpretación exacta de grants V9

- Run 46340587296 falló antes de DDL; mantenimiento PASS y Render LIVE. Parser directo admite esquema QA con underscore escapado y comprueba revocaciones; pruebas offline y diagnóstico de privilegios faltantes; hash SHOW GRANTS raw coherente. Nueva aplicación única exige fallo causal con DDL omitido y todas las precondiciones originales. Sin modificación IAM, backend, frontend ni otros entornos; aplicación aún pendiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: certificar ensayo EF V9 y autorizar aplicación única 10–12

- SHA e1723b8e690667b5e71f219d77f5cc2d88fe5462, seis gates causales SUCCESS, respaldo 15340972815 y ensayo 46338358136 certificados. SQL SHA256 7b896e6d8109ab6f48db61782c22f3c32cd558d706b4ab1b06cb4f0e0452296a. Se registra aplicación única QA con gates, mantenimiento, grants, respaldo fresco descargable y verificación exacta pre/post. Sin DDL acreditado aún, sin activar API/UI; no modificar otros entornos ni IAM. Recuperación por respaldo en caso de DDL parcial; no Down destructivo.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: registrar migración Oracle V9 y preparar ensayo exacto de galerías 10–12

- Cinco gates del SHA 96756c681b869d3decea6af0506c0168720ff97a SUCCESS; Scope Lock 141577162796 PASS. Se incorpora V9 con las sentencias ya probadas, sin nuevas entidades rastreadas EF ni cambio de snapshot. Prueba MySQL ejecuta EF real, bootstrap fresh admite delta de tres tablas y adopción genérica rechaza V9 pendiente.
- Nuevo ensayo QA con backup cifrado, restore local exacto, huellas de datos/esquema, verificación de las tres tablas y nueve triggers, historia 117→118 y SQL exacto. CI y ensayo pendientes; no aplicar Aiven ni activar API/UI. Down bloqueado por preservación de metadata; recuperación por respaldo explícito. Sin cambios en Sucursales, permisos, DEV, MAIN, Skills, automatizaciones o infraestructura.
MAPA_ARQUITECTURA: SIN_CAMBIO (extensión física versionada, sin activar runtime).

## 2026-11-29 — QA: repositorio común y contrato físico candidato V9 para galerías (10–12)

- CI 46332875653 y live 46332875644 SUCCESS sobre 18f1212ed8c4a3f4b1b7f0037c86f1fc47272964; 2641 backend y 93 browser PASS, incluida corrección de navegación móvil. Scope Lock vigente.
- Repositorio privado común parametrizado con lock de propietario transitivo, versión, transición y auditoría estricta. Contrato físico candidato: tres tablas, FKs, unicidad, CHECK y triggers de propiedad/reasignación; conservar traslados dentro de empresa y rechazar transferencia entre empresas con galería. Tres casos MySQL descartables, workflow dirigido independiente; no usar secretos ni Aiven. No registrar V9/DI hasta acreditar resultados; no cambiar modelo EF, API, UI, CRUD, permisos, Sucursales, DEV/MAIN, datos, infraestructura o automatizaciones. Revert ordinario antes de activación. Diseño del runtime activo sin cambio; revisión de DDL y ensayo exacto pendientes.
MAPA_ARQUITECTURA: SIN_CAMBIO (contrato candidato, sin activación).

## 2026-11-29 — QA: corregir comprobación del menú móvil oculto

- SHA 8cd95868f94bc48b15f8a7ca59e71bdaa7a9739d, backend 2641/2641 (14 casos nuevos de almacenamiento incluidos), Scope Lock PASS, Oracle 46331907676, barrido 46331907562 y live 46331907477 SUCCESS. Run 46331907481/job 141563444722: 92 PASS, único fallo de navegador 390 px en catalogos-navegacion.spec.ts:26 (dos intentos), tras aprobar URL y encabezado de Métodos de pago. El shell oculta el menú móvil tras clic/navegación; locator por rol no encuentra enlaces ocultos.
- Corregir exclusivamente prueba: confirmar cierre y ocultación, reabrir por toggle real, validar enlace visible y aria-current, cerrar por botón y comprobar cierre; conservar todas las aserciones de negocio, seguridad y no flaky. No modificar frontend de aplicación, permisos, backend, schema, datos, Cloudinary, Render, Vercel, DEV/MAIN, Skills o automatizaciones. CI pendiente. No declarar resuelta la intermitencia del usuario; transporte privado probado sólo mediante fixtures. Revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: almacenamiento privado común 10–12 y regresión de navegación de catálogos

- Gates 46329873159/46329873178/46329873183/46329873171 SUCCESS, SHA bfef0cf9db062eb660f6a30b832863f8160f6214. Reglas de aplicación aprobadas, no certificar nuevas galerías operativas. Adaptador Cloudinary autenticado para clave tipo/id, sanitización, firma SHA-256, límites, rechazo de respuesta ajena y redirect, retiro confirmado; transporte sintético y pruebas A/B/tipo, sin registrar DI ni acceder a proveedor real. Sucursales intacta.
- Se acredita que AlmacénService y UbicacionAlmacenService permiten cambiar padres; V9 debe preservar movimientos válidos y prevenir transferencia de fotos entre tenants. No aplicar DDL ni alterar CRUD sin ensayo. Propietario confirma que alta de Categorías funciona nuevamente; consulta logs Render no disponible (503). Añadir dos pruebas de alta sin fotos y navegación repetida por enlaces reales hacia Métodos de pago, Descuentos e Impuestos, 1280/390, sin alterar frontend ni permisos. Causa intermitente abierta. CI causal pendiente. Documentar diseño futuro de galerías conforme al estándar existente. Sin DEV/MAIN, datos, secretos, infraestructura, Skills ni automatizaciones DEV. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO (adaptador no registrado).

## 2026-11-29 — QA: base común de galerías privadas de Almacenes, Ubicaciones y Proveedores (10–12)

- Propietario acreditado en código: Almacén→Sucursal, Ubicación→Almacén→Sucursal, Proveedor por EmpresaId shadow V1. Clave cerrada tipo/id, DTO/puertos, servicio común de reglas y adaptador EF de pertenencia de sólo lectura con AuthorizedEmpresaId explícito. Preservar versión, cinco fotos, 15 MiB, compensación, commit incierto y retiro post-confirmación; tests dirigidos de aplicación incluidos. Sin DI/EF del estado, endpoints, migraciones, UI ni cambios en Sucursales. Adaptadores de persistencia/storage y pruebas relacionales pendientes, no confundir mocks con certificación real.
- Plan 10–14 documentado, evaluación de otros registros e historial separado; no ampliar permisos ni inventar contratos. Skill QA coincidente, Scope Lock causal 46328213248 y HEAD documental equivalente. Referencias SKREF-06 consultada, SKREF-11 no registrada ACTIVE en QA; no sustituir. Sin DEV/MAIN, datos, infraestructura ni automatizaciones. CI pendiente; rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO (runtime; nuevos contratos sin registro).

## 2026-11-29 — QA: cierre documental de estandarización visual de galerías (7/7)

- SHA causal 2ef5ef3625192efd8ec66958f3f4ef4b64f520e9: runs 46328213248, 46328213272 y 46328213206 SUCCESS intento 1; 91/91 Playwright, 12/12 dirigidas, Scope Lock y auditorías aprobados, barrido en 16 resoluciones y live QA PASS. ZIP artefacto 15337370464 descargado y SHA-256 verificado 7fa1d87a593727034da66c87e291103324c52d2ab75ab018238de7f67ae8696b; 26 capturas inspeccionadas (13 por resolución). Fotografías sintéticas de un píxel: sin afirmar fidelidad de fotos reales. Readback Vercel personal dpl_4rHdfouKWkFEXE5hK4D4Lzt4WRuC READY SHA exacto, Render personal dep-dc6ang4ipgvc73cbg21g LIVE 8208d88d; comparación sin cambios backend ni configuración de despliegue. No repetir pruebas por cambio documental equivalente.
- Puntos 6 (alcance visual) y 7 cerrados en docs/evidencias/QA_ESTANDAR_VISUAL_GALERIAS_2026-11-29.md y PROJECT_INDEX.md; puntos 1–5 conservan evidencia causal. No confundir pruebas simuladas con persistencia autenticada de todos los módulos, ni este cierre con QA-FN-05 completo. Changeset exclusivamente documental, sin cambios de aplicación, dependencias, datos, RBAC, infraestructura, Skills, DEV, MAIN o automatizaciones. Revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: homologar galería de variantes y probar miniaturas consumidoras

- Run 46326960801 SUCCESS, 85/85 Playwright sin flaky incluidas seis pruebas de galerías, Scope Lock y frontend/backend PASS; live 46326960788 SUCCESS sobre 8b4f4cda8f1f4bbe308c40b3e2cd758ba1b15ea0. Inspección de consumidores Compras/Ventas (lista, detalle y editor) y Kardex: comparten ProductoImagenComponent, no requieren galerías nuevas.
- Variantes: aplicar mixins institucionales ya existentes al editor, miniaturas cuadradas, contador de específicas, tarjeta de carga integrada y acciones de 44 px; conservar distinción respaldo/propia, autorización de exportar, límite de cinco, estado técnico, callbacks y servicios. Sin cambios TS de aplicación, API, datos, RBAC, migraciones ni dependencias. SKREF-03 origen/pin autorizado y craft-floor consultados; no ejecutar launcher externo; SKREF-10 no consta en registro QA. Pruebas de variante reforzadas y seis pruebas de consumidores 1280/390 con medios sintéticos (válido/ausente/error), cancelación sin guardar y no desbordamiento. Mantener CI y fail-on-flaky-tests. Revisión visual de capturas, paridad Vercel QA y cierre pendientes. Revert ordinario en qa. Sin DEV/MAIN, Render, Aiven ni automatizaciones DEV.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: certificar estándar visual de Sucursales e iniciar revisión de galerías restantes

- 46326077732/job 141545064449 SUCCESS intento 1 sobre 9dc319b4171f264e5229c53928137eadea510a68; QA96_CAUSAL_GATES, UI_ORDER/SAVE/READONLY A/B, QA96_OPERATIONS_AB, QA96_FIXTURES_REVOKED y QA96_LIVE_CERTIFICATE PASS; artefacto 15335868233. Readback Vercel personal dpl_37JAsLxjrYafv6h1iaW7MuadXf3h READY SHA exacto, Render personal dep-dc6ang4ipgvc73cbg21g LIVE 8208d88d; equivalencia frontend/backend acreditada. Punto 5 CERTIFICADO, sin repetir live de Sucursales ni migraciones.
- Punto 6: inspección de componentes y contratos, seis pruebas dirigidas de Categorías, Productos y variantes en 1280/390 con API y medios sintéticos; se integra en regresión QA existente con control flaky intacto. Pruebas sin datos reales ni secretos, sin cambios de código de aplicación, API/DTO, RBAC, almacenamiento, servicios, DEV/MAIN, Skills o automatizaciones DEV. Diferencia de patrón en variantes y revisión de consumidores pendientes. Referencias nuevas no requeridas: no se modifica UI de aplicación; SKREF-10 no consta ACTIVE en registro QA, no se sustituye. CI pendiente y cierre general pendiente; revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: recuperar inicio de la validación desplegada de galerías

- Run 46325783142/job 141544115777 FAILURE en Set up job: GitHub rechazó la referencia truncada de actions/setup-node; no se ejecutaron checkout, Scope Lock ni pruebas, ni se crearon fixtures. Restaurar el SHA completo 949feb2413d6458794dcd2491c4babbbce0c15c1, idéntico al pin aprobado por QA CI 46324909208. Revisar los tres pins completos de Actions frente al CI aprobado.
- Reanclar la ejecución única a HEAD 90ec3f1dff41bc383ee6adc2ba5405a7a395325d conservando paridad con el SHA causal ca4f6f5ca08dd6bf3b98666d662e4527b10b3c14, Scope Lock obligatorio antes de credenciales y todas las pruebas A/B/privacidad/limpieza. Equivalencia de aplicación y gobernanza acreditada por comparación de commits; no se certifica el nuevo SHA hasta el gate real. Sin modificar el verificador, código de aplicación, datos, infraestructura, DEV/MAIN ni automatizaciones DEV. Reversión por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: iniciar validación desplegada del estándar visual de sucursales

- CI 46324909208 SUCCESS (79/79, cero flaky) y live 46324909239 SUCCESS sobre ca4f6f5ca08dd6bf3b98666d662e4527b10b3c14. Scope Lock QA aprobado. Vercel personal dpl_3CsFFvQLRPmZZZwqNRuTK41M48DP READY con ese SHA y alias QA; Render personal dep-dc6ang4ipgvc73cbg21g LIVE 8208d88d251b497b5135e3266dc41a4d080d8dc0, backend/render.yaml equivalentes por diff. Sin despliegue backend ni DDL.
- Reanclar una única ejecución del verificador 9.6 a la revisión causal de QA. Conservar gates históricos/actuales, identidad, autenticación A/B, privacidad, auditoría y limpieza. Añadir orden renderizado, tarjeta de carga y visor real de solo lectura, selección, blobs, ausencia de mutaciones y capturas de galerías sintéticas. Actions fijadas a pins ya usados en QA CI. Sin cambios de código productivo, API, datos comerciales, servicios, migraciones, DEV/MAIN, Skills ni automatizaciones DEV. Prueba desplegada pendiente de resultado y readback; restantes módulos y cierre pendientes. Reversión por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: estabilizar regresión visual de galería de sucursal

- Run 46322674811/job 141534216227: 78 PASS y 1 flaky a 390 px. Traza del artefacto 15335111466 acredita PUT HTTP 200 con `Orden=e:aaaa…` y `n:0` frente a respuesta simulada con `bbbb…`/`cccc…`; el componente rechaza correctamente la discrepancia. La segunda acción posicional se ejecutó antes de observar el nuevo orden renderizado.
- Corrección exclusiva de `sucursales-galeria.spec.ts`: comprobar identidad blob y nuevo orden tras cambiar portada y verificar la identidad conservada tras quitar. Se preservan mensaje de éxito, payload, aislamiento, pruebas de 1280/390 y `--fail-on-flaky-tests`; sin esperas fijas, reintentos adicionales ni cambios de aplicación, backend, infraestructura, datos, DEV/MAIN, Skills o automatizaciones. Regresión causal pendiente. Reversión por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: primera entrega del estándar visual de galerías según Productos

- Extraer estilos de edición de Productos a `frontend/src/styles/_gallery-standard.scss`; adoptar en sucursales y categorías, tarjetas cuadradas, portada, contador, carga integrada, acciones y responsive. Sucursales: galería al inicio del formulario, vista de consulta con imagen principal/miniaturas, modo soloLectura fail-closed incluso con Editar. Componente visual puro y plantilla optativa en consulta institucional; categorías conserva su fuente. Sin alterar API, blobs/tenancy/RBAC, V8, datos ni operaciones certificadas.
- Regresión unitaria y navegador QA 1280/390 para miniatura única, lectura privada sin mutaciones y selección; consulta sin galería conserva modal. Documentación [estándar visual](./docs/evidencias/QA_ESTANDAR_VISUAL_GALERIAS_2026-11-29.md). SKREF-03 original/pin consultado, sin ejecución de externos ni dependencias nuevas. No afirmar pruebas aprobadas antes de resultados. Sólo frontend/documentación, no DEV/MAIN, skills ni automatizaciones. Reversión por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: cierre definitivo punto 9, galerías privadas de sucursales

- Run 46320195901/job 141526277420 SUCCESS sobre 48e60b0f23e6b40fd4047a6f45d373c11a5b7271, 11 pasos PASS; QA96_LIVE_CERTIFICATE=PASS, QA96_OPERATIONS_AB=PASS, QA96_FIXTURES_REVOKED=PASS. Pruebas reales de cinco fotografías en dos empresas, autorización, aislamiento A/B, orden/portada, concurrencia optimista, bytes privados/rechazo CDN sin firma, persistencia, retirada, auditoría, navegador escritorio/móvil y limpieza acreditadas. Artefacto visual 15333757134; Render personal LIVE 8208d88d y Vercel personal READY 48e60b0f, equivalencia de aplicación acreditada. 9.1–9.6 CERTIFICADAS. [Certificado definitivo](./docs/evidencias/QA_GALERIAS_SUCURSALES_CERTIFICACION_FINAL_2026-11-29.md).
- Actualizar índice y registro de implementación; mejora estética institucional solicitada según Productos separada y no implementada. No se afirma verificación administrativa independiente de objetos ni se repiten migraciones/fixtures. Changeset exclusivamente documental; sin cambios de aplicación, datos, servicios, IAM, DEV/MAIN, Skills o automatizaciones. Reversión documental por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: regresiones correctivas aprobadas y recertificación desplegada

- SHA c62e5ef35aca84eb1c45c119799bc5a92ec37eec: compilación/pruebas intento 2 (46287322290), galería V8 (46287322305), barrido integral (46287322358) y certificación viva (46287322301) SUCCESS. Auditor Oracle correctivo 46291543085 SUCCESS sobre 8208d88d251b497b5135e3266dc41a4d080d8dc0, historial 117 y baseline preservado. Diff c62e5ef3→8208d88d limitado al auditor y bitácora; código backend/frontend equivalente. Scope Lock y gobernanza QA acreditados.
- Render personal QA dep-dc6ang4ipgvc73cbg21g solicitado sobre 8208d88d251b497b5135e3266dc41a4d080d8dc0; Vercel personal dpl_279AviAt71T4VAjKEJkbr68Q7uef READY sobre ese SHA. Se reancla la ejecución única de 9.6 a la versión correctiva y se exigen cinco gates causales, equivalencia, V8 aplicada y el fallo previo. Se conserva toda la cobertura funcional, privacidad y limpieza; sólo diagnóstico categórico de error de escritura sin valores sensibles. No repetir DDL ni cambiar flags, servicios ajenos, DEV/MAIN, skills o automatizaciones. Cierre definitivo pendiente de LIVE y prueba real aprobada; rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: fijar parche MySQL de referencia Oracle

- 46287322290 intento 2 SUCCESS (único job visual relanzado). Auditor 46288429716/job 141426271718 abortó en QA_V8_REFERENCE_PATCH_MISMATCH: etiqueta flotante mysql:8.4 resolvió un parche distinto al exigido 8.4.11. Se fija mysql:8.4.11 para el servicio descartable, conservando el guard exacto y la auditoría remota read-only. No hubo DDL ni cambios de aplicación. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: reparar sintaxis YAML del auditor V8

- Run 46288366151, SHA c9186efab2b223e427511ba81540551d94408ab3: fallo de validación del workflow antes de crear jobs; no hubo ejecución ni escrituras. Reconstrucción del YAML desde la versión previa y el paso local de canonicalización, eliminando interpolación accidental del sufijo durante generación; se conserva íntegro el auditor y el SQL de solo lectura, sin cambios de aplicación. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: reconciliar auditor Oracle con V8 aplicada

- SHA c62e5ef35aca84eb1c45c119799bc5a92ec37eec: backend Release y parser multipart real aprobados (46287322290/backend); persistencia 46287322305, barrido 46287322358 y certificación viva 46287322301 SUCCESS. Frontend job 141422802410 registra 78 PASS + 1 flaky (galería móvil; timeout esperando confirmación, aprobado al retry); se relanza únicamente ese job sobre el mismo SHA, sin desactivar el control flaky ni modificar frontend. Oracle 46287322324/job 141422802057 falla Unexpected migration history en verificador V4, que no reconoce V8 ya aplicada mediante 46285289924 SUCCESS.
- Se conserva la auditoría íntegra V1–V7 y baseline. Se incorpora exclusivamente el delta V8 condicionado a marcador causal y verificación exacta de tabla, columnas, índices, FKs, CHECK e integridad de propiedad. Canonicalización de CHECK en MySQL 8.4.11 descartable sin credenciales Aiven; SQL remoto de solo lectura. Sólo se excluye de huellas históricas la tabla V8 y el índice propietario previamente comprobados. No se modifica V8 ni datos, aplicación, frontend, seguridad, infraestructura, DEV/MAIN, skills o automatizaciones. Revalidar Oracle y frontend antes de desplegar el controlador corregido. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: corregir límite multipart de galería privada

- Run 46286967802/job 141421702582, SHA b01eb4416488ffd40186b2c6d798962e05612075: Scope Lock, autenticación A/B, alta/lectura de sucursales, permisos, rechazo anónimo/foráneo y de seis fotos/archivo inválido aprobados hasta UPLOAD_FIVE_A (HTTP 400). Limpieza: dos sucursales sintéticas dadas de baja, QA96_FIXTURES_REVOKED=PASS; no se acreditan fotos cargadas ni 9.6 completa. Prefijo qasd014711822.
- Defecto identificado: RequestFormLimits.ValueCountLimit=8 incompatible con Version + 5 Orden + 5 Archivos = 11 secciones. El parser ASP.NET Core 10 FormFeature cuenta cada sección antes de distinguir campo/archivo (fuente oficial dotnet/aspnetcore v10.0.0, src/Http/Http/src/Features/FormFeature.cs). Se ajusta únicamente el límite del controlador de sucursales a 1 + 2*MaxImagenes; permanecen máximo cinco fotos, límites de bytes, sanitización, RBAC, tenant y V8. Regresión con multipart y FormFeature real para cinco y seis secciones de archivo; conserva pruebas de servicio/storage. CI causal obligatorio antes de desplegar Render personal QA y reanclar el live 9.6; no repetir DDL. Sin cambios de frontend, otras rutas, configuración, datos, arquitectura, DEV/MAIN, Skills o automatizaciones. Rollback mediante revert ordinario en qa y redeploy autorizado si procede.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.6: iniciar certificación funcional real de galerías de sucursales

- Base b163e803961d8931acd359fcf7eccec028013804; 9.5 certificada; Render personal dep-dc65fbvf3r2c7390of6g LIVE y Vercel personal dpl_5w67Dx477rtqTLGNx2Q4gLEPocEy READY, paridad funcional acreditada. Workflow dirigido Python/Chromium sobre QA real: V8, roles/empresas/sucursales sintéticas, GET/PUT/stream, A/B, lectura sin edición, portada/orden, cinco fotos y archivo inválido, referencias/versión obsoletas rechazadas, metadatos sin locators, descarga privada no-store/nosniff, sondeo CDN sin firma del cloud QA documentado, retirada confirmada por adaptador y API, auditoría, modal escritorio y ruta móvil, guardado independiente/rehidratación. Capturas acotadas a galería sintética; no traces, credenciales ni tokens.
- Retiro mediante API de la propia sucursal antes de baja lógica; revocación de fixtures en finally y conservación de auditoría/marcas ante fallo. Sin DDL, registros de clientes, otras galerías, código de aplicación, infraestructura, DEV/MAIN, skills ni automatizaciones. No repetir escrituras inciertas; diagnóstico por prefijo único. No se acredita borrado independiente mediante Admin API ni privacidad de rutas no ensayadas. Certificación documental pendiente de resultado causal.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.5: cierre de migración segura y sincronización de galerías de sucursales

- Run 46286281157/job 141419541415 SUCCESS, 7/7 pasos sobre d4dfec3669ab113663ce8aae6cd363b859e1c546; Scope Lock y evidencia causal de V8 aplicada, readiness, mantenimiento OFF, proxy QA, storefront/noindex y rechazo anónimo aprobados (QA95_SYNC_SMOKE=PASS). Render personal dep-dc65fbvf3r2c7390of6g LIVE sobre 8db9b8a9; Vercel personal dpl_E7mbJ7JAEnSZxQ5DQFaKeqHTWjda READY sobre d4dfec3669ab113663ce8aae6cd363b859e1c546, equivalencia de backend/frontend comprobada. 9.5 CERTIFICADA en migración, configuración desplegada y disponibilidad. [Certificado](./docs/evidencias/QA_GALERIAS_SUCURSALES_DESPLIEGUE_CERTIFICACION_2026-11-29.md).
- 9.6 sigue pendiente: acceso autenticado efectivo, A/B, flujo visual y almacenamiento privado real; no confundir 401 con habilitación autenticada. No repetir DDL ni reabrir QA-FN-05 ni cerrar el requisito funcional general de sucursales. Changeset exclusivamente documental, sin cambios de código, datos, servicios, IAM, DEV/MAIN, Skills o automatizaciones. Reversión documental por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.5: certificar aplicación V8 y solicitar activación en Render personal

- Run 46285289924/job 141416436226 SUCCESS exacto 8db9b8a9e6c30828ec7d7a51ac27b306e302aaa5; QA_V8_LIVE_MIGRATION=PASS, historial 117, tablas 139, datos/esquema/IAM preservados. Respaldo fresco recuperable 15319193705 (digest 208042d22888c4e94fc07355c0720b0f240348aa235e50f5602540aa15313da9); ensayo 46283583728 SUCCESS. 9.5.1 y 9.5.2 certificados. [Certificado](./docs/evidencias/QA_GALERIAS_SUCURSALES_APLICACION_V8_CERTIFICACION_2026-11-29.md).
- Render personal QA aceptó exclusivamente SucursalGaleria__Enabled=true y Maintenance__Enabled=false; deploy dep-dc65fbvf3r2c7390of6g en compilación, SHA causal. Vercel personal READY dpl_DmPKvcijaKrohTuQ1wpLJmeZAPmK sobre ese SHA. Workflow de sincronización de solo lectura, scope y evidencia causal, readiness, rechazo anónimo de galería, proxy QA, login/storefront/noindex. Sin nuevos DDL, escrituras comerciales, fixtures ni cambios de código, IAM, Cloudinary, DEV/MAIN, skills o automatizaciones. Estado de activación efectivo, smoke y certificación funcional real pendientes.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.5: corregir exclusivamente descarga verificable del respaldo V8

- Run 46284704828/job 141414580334, SHA 8eea8f3cd7c85786bb59744185dacc3a7afe9401: Scope Lock y mantenimiento efectivo PASS; respaldo fresco, restore 138/116, ensayo EF V8 139/117, CHECK, datos/IAM y publicación del artefacto 15319332691 aprobados. Falló actions/download-artifact@v4: No artifacts found for ID: 15319332691, pese a que el artefacto figura no expirado con digest sha256:52570b77593bc2f2d139db2c6387f00977580140e1bd2038ed66cc7c28753264. Paso de DDL remoto SKIPPED; no se emitió QA_V8_SOURCE_DDL_STARTED, QA_ORIGINAL_DB_WRITES=0.
- Se reemplaza únicamente la descarga interna por REST GitHub autenticado con token actions:read, ID exacto, metadata causal (run/SHA/rama/digest), reintentos limitados, hash SHA256 del ZIP, miembros esperados y comparación de los seis archivos con el respaldo/SQL local. No se omite verificación de recuperación. Reanclaje de intento único al padre fallido, previa evidencia de DDL omitido; se mantienen mantenimiento, respaldo fresco, ensayo, SQL certificado, paridad/IAM, guard de sesiones y verificación antes/después. Sin cambios de migración, aplicación, datos, flags, servicios, DEV/MAIN, Skills ni automatizaciones. Rollback por revert ordinario en qa; si falla DDL, conservar mantenimiento y respaldo, no reintentar a ciegas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA 9.5: ensayo V8 aprobado y aplicación única autorizada

- Run 46283583728 SUCCESS, SHA 0aaa452b676023f177fe4abff08f34621989f39a, Scope Lock, respaldo y restore exacto 138 tablas/116 migraciones, V8 local 139/117, CHECK canónico, propiedad y datos preservados; artefacto 15319525640 digest verificado. Propietario autoriza aplicar V8, activar galería y desplegar QA personal.
- Se prepara aplicación de intento único anclada al padre, mantenimiento institucional obligatorio, respaldo fresco cifrado publicado y revalidado, ensayo exacto con SHA256 certificado, paridad de filas/esquema/IAM y ausencia de sesiones antes/después. DDL únicamente V8 existente; si falla conservar mantenimiento y respaldo; no Down destructivo ni reintento ciego. Recuperación por restauración verificada bajo autorización si procede. Activación sólo después del marcador QA_V8_LIVE_MIGRATION=PASS. No cambios de aplicación, DEV/MAIN, skills ni automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.5: corregir comparación CHECK del ensayo V8

- Run 46283035529/job 141409295748, SHA 95078916731c7ca7fa2251f94731e614276feac4: Scope Lock, respaldo cifrado, restauración de 138 tablas con historial 116, huella IAM de origen, cero escrituras remotas y aplicación EF V8 local aprobados hasta el verificador de CHECK (RuntimeError: V8 CHECK differs). Los controles anteriores al CHECK incluyen preservación de datos/esquema, historial 117, columnas, índices y FKs.
- Se sustituye sólo la comparación textual manual por comparación exacta de metadatos MySQL contra una restricción independiente con la expresión íntegra esperada, materializada en una tabla de referencia local descartable. Ambas deben estar ENFORCED; se exige limpieza y ausencia de drift posterior; se conserva diagnóstico de metadatos si difieren. No cambia V8 original, workflow, controles de seguridad, datos, IAM, flags ni servicios; DEV/MAIN, Skills y automatizaciones intactos. Certificación pendiente de la nueva ejecución. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.5: preparar respaldo cifrado y ensayo exacto V8

- Base b431772b8b8c1799e6a80ba9fb87f9409064b15f, 9.4 certificada técnicamente; Scope Lock y CI causal conservados por equivalencia documental. Se agrega workflow exclusivo de QA, con binding Aiven QA 8.4.11, respaldo transaccional cifrado y hashes, manifiesto de filas, restore aislado y EF Oracle exacto V7→V8. Verificador local exige historial 116→117, tablas 138→139, huellas de filas y esquema histórico sin cambios, índice y FK compuesta de dueño, CHECK y cero backfill. Comprueba grants del usuario de origen antes/después del respaldo mediante lecturas; sin DDL remoto.
- Artefacto cifrado por 14 días, sin volcar plaintext ni credenciales. Este ensayo no autoriza aplicación real, que requiere resultado causal, respaldo fresco/recuperable, mantenimiento, paridad de datos/IAM, autorización específica y plan de recuperación. Sin cambios de código de aplicación, migración original, flags, Render/Vercel, Aiven, Cloudinary, Skills, DEV/MAIN ni automatizaciones. Rollback de este changeset por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.4: certificación técnica UI/API

- SHA causal 3fe18426634746f9b9712ac2ec985e4fd73ef9ab; barrido 46281942803 SUCCESS, cuatro jobs y Scope Lock exacto aprobados. Los cuatro gates restantes del SHA 2f8d151e constan SUCCESS; equivalencia del código, pruebas y migraciones acreditada por diff exclusivamente de workflow de barrido y bitácora. Se certifica 9.4 técnica, no activación desplegada ni almacenamiento Cloudinary real.
- [Certificado](./docs/evidencias/QA_GALERIAS_SUCURSALES_UI_API_CERTIFICACION_2026-11-29.md); implementación e índice actualizados. Siguiente 9.5, respaldo y ensayo exacto antes de aplicación segura; no se cierra requisito general ni se reabre QA-FN-05. Sin cambios de código, servicios, datos, Skills, DEV/MAIN o automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.4: corrección exclusiva del barrido integral

- Base 2f8d151e06b81bbed799f6ad2bea4239eed3c0a1; run 46280800372: cuatro jobs fallidos (141402281255, 141402281523, 141402281633, 141402281656) tras Scope Lock aprobado, bootstrap fresh y readiness. Los 16 casos fallan por HTTP 503 en la misma ruta de edición de sucursal, debido al flag de galería deshabilitado en la API local. Los runs 46280800349, 46280800364, 46280800357 y 46280800388 constan SUCCESS sobre esa base.
- Cambio exclusivo de .github/workflows/qa-responsive-audit.yml: tras bootstrap local V8, configurar SucursalGaleria__Enabled=true y Cloudinary__EnvironmentPrefix=solqaryn_qa sólo en el proceso API del runner, con verificación de credenciales ficticias existentes. La lectura de galerías vacías consulta MySQL descartable y no llama al proveedor. Se conserva el Scope Lock, la matriz íntegra y los controles HTTP/console/geometry. No se altera código de aplicación, API/DTO, esquema, auth, RBAC, secretos, flags desplegados, Render/Vercel/Aiven/Cloudinary, Skills, DEV/MAIN, otras galerías ni automatizaciones. No se ha certificado el nuevo resultado; rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.4: interfaz y API privada de galerías de sucursales

- Base cc8983e0d01057710fbfaaafcb94bb3e88e3387b; Scope Lock causal 3e006d01 por equivalencia documental; 9.3 técnico conservado y barrido 46279346452 con cuatro jobs aprobados. Se agrega controlador exclusivo con GET/PUT multipart/GET blob, permisos Sucursales Ver/Editar y coincidencia de empresa de ruta con autoridad, membresía revalidada, no-store/no-sniff, límite multipart y DI privada. Flag ausente/false, exige prefijo QA; no se activa ni contacta tabla nueva/Cloudinary mientras está deshabilitado.
- UI institucional exclusiva de sucursales, modal/ruta, galería de registro persistido, guardado independiente, máximo cinco fotos, 15 MiB originales y optimización WebP 800 px/750 KiB, portada, orden, retirada, blobs autenticados y revocación, control de contexto y error sin retry de escritura. No se añade galería a otros módulos ni cambia CRUD. Se agregan tests de controlador, Angular y Chromium móvil/escritorio; se incorporan únicamente las pruebas nuevas al CI existente. Certificación causal pendiente. [Evidencia de desarrollo](./docs/evidencias/QA_GALERIAS_SUCURSALES_IMPLEMENTACION_2026-11-29.md).
- Se conserva V8 sin aplicar, sin cambios de datos, secretos, esquema vivo, infraestructura, Skills, DEV/MAIN o automatizaciones. No se activa ni despliega manualmente Render; Vercel puede construir automáticamente y el frontend tolera ruta ausente. Índice actualizado, arquitectura de capas sin cambio, rollback por revert en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.3: persistencia V8 y almacenamiento privado, certificación técnica en CI

- SHA causal 3e006d0159029b732fa386feda77ea22e18a944f; Scope Lock QA exacto, 2587/2587 backend, 32/32 dirigidas de sucursales, 77/77 Chromium, cero fallos y omitidas en pruebas backend/dirigidas. Recuperadas las nueve pruebas SQLite. MySQL V8 descartable, propiedad A/B, concurrencia, auditoría, retiro y contrato de storage simulado aprobados. MySQL y migración originales intactos. Se comprueban los runs 46279346420, 46279346467, 46279346437, 46279346446, 46279346501 y 46279346423 SUCCESS. Run 46279346452 in_progress al registrar el cierre técnico; el barrido anterior 46278267216 consta con todos sus jobs SUCCESS. El diff correctivo no toca frontend ni rutas. Su resultado final no sustituye las pruebas dirigidas de persistencia.
- [Certificado técnico 9.3](./docs/evidencias/QA_GALERIAS_SUCURSALES_PERSISTENCIA_V8_CERTIFICACION_2026-11-29.md). Vercel personal READY 3e006d01, Render personal LIVE en versión anterior. Se acredita sólo el desarrollo y pruebas de persistencia/contrato, no V8 aplicada, privacidad efectiva Cloudinary ni flujo desplegado; estos controles son obligatorios en 9.5/9.6. Siguiente etapa 9.4, no iniciada aquí. No se retira requisito general de galerías ni se reabre QA-FN-05.
- Changeset documental exclusivo: comprobante, evidencia de implementación, índice y bitácora. No se cambia código, pruebas, workflows, base, infraestructura, otros módulos, Skills, DEV/MAIN o automatizaciones. Rollback por revert en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.3: corrección exclusiva de compatibilidad SQLite

- Run 46278267397, job 141394364941, SHA 9a7d5263b249be34a643ed37613bc59e9c08c8cd: compilación y auditoría aprobadas; 2577 pruebas aprobadas, 9 fallidas, cero omitidas. Las nueve fallaron al crear el esquema SQLite por ausencia de JSON_LENGTH. Scope Lock exacto aprobado en job 141394364837.
- Se configura únicamente el CHECK de SucursalGaleria para el proveedor SQLite (length, json_valid, json_type array, json_array_length y CASE seguro); se mantienen versión de 32 caracteres, máximo 5 fotos y 50 retiros, forma y JSON válido. MySQL conserva su CHECK, snapshot y migración V8 intactos. Prueba relacional SQLite nueva: creación de esquema, límites exactos, rechazo por CHECK de nueve estados inválidos y preservación de fila. No se cambian los tests previamente fallidos ni se relajan restricciones.
- No se modifica API/DTO, RBAC/tenancy, datos, esquema vivo, proveedor real, workflows, infraestructura ni otras galerías. Los triggers existentes de qa pueden lanzar regresiones automáticamente por la publicación; no se relanzan manualmente controles aprobados. Pendiente el resultado causal del nuevo commit; no se certifica anticipadamente. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9.3: persistencia V8 y almacenamiento privado de sucursales

- Base a284b9441c531d14788feead872d8ab689505cb3; Scope Lock exacto y CI 2578/2578 revalidados. Se agregan V8, tabla y FK compuesta de propiedad, snapshot, índice del padre, bootstrap descartable, repositorio con lock/transacción/versión/auditoría y adaptador Cloudinary authenticated con prefijo QA, sanitización y descarga acotada. No se activan DI ni endpoints. Se mantienen el filtro exclusivo de autoridad privada y el bloqueo de mutaciones EF directas; no se alteran consumidores ni galerías ajenos.
- [Diseño y estado del punto 9](./docs/evidencias/QA_GALERIAS_SUCURSALES_IMPLEMENTACION_2026-11-29.md). Se agregan pruebas dirigidas de migración V8 MySQL descartable, bloqueo A/B, concurrencia y auditoría atómica, transporte simulado, sanitización 15 MiB y workflow limitado a qa con servicio MySQL local sin secretos. CI causales pendientes; no se declara certificación. Ninguna migración, almacenamiento real, dato, configuración, automatización, Skill, DEV ni MAIN se modifica. Rollback preactivación por revert; una futura migración aplicada exige respaldo verificado, no Down destructivo. Mapa de componentes en PROJECT_INDEX actualizado. Sin cambio de capas o arquitectura principal.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA punto 9: contrato y reglas de aplicación de galerías de sucursales

- Base fbd6ce66, sólo QA. Diagnóstico: la sucursal tiene CRUD tenant-aware pero no galería; las fotos de categorías son públicas. Se incorpora el estado SucursalGaleria, DTO, puertos de persistencia/almacenamiento privado, servicio y pruebas específicas, máximo cinco, versión, portada/orden, 15 MiB y denegación de dueño ajeno/ausente/eliminado. Respuesta sin locators públicos, descarga por ID vigente, marcas de retiro y compensación segura (no borrar objetos con commit incierto).
- El repositorio deberá guardar versión y auditoría estricta en transacción y comprobar propietario de nuevo; el adaptador deberá comprobar entrega privada real. No se registra DI, endpoint, mapping EF, migración ni UI en esta etapa. Se añade únicamente el prevalidado específico a ImagenValidationHelper, sin alterar los límites existentes. Pruebas dirigidas incluidas en el CI general, sin afirmar ejecución o aprobación. [Diseño, límites y pasos pendientes](./docs/evidencias/QA_GALERIAS_SUCURSALES_IMPLEMENTACION_2026-11-29.md); mapa de componentes actualizado en PROJECT_INDEX.md. No cambia arquitectura de runtime.
- Exclusivo punto 9: no se modifica registro de pendientes ni QA-FN-05 cerrado, ninguna otra galería, workflows, datos, esquema, infraestructura, DEV, MAIN, Skills o automatizaciones. Sin despliegue manual. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: CERTIFICADO Y CERRADO — cierre documental definitivo (punto 2)

- El propietario autoriza el cierre documental exclusivo de QA-FN-05. Se consolidan certificados 1.1 y 1.2 (alternativa A expresamente aceptada), cobertura histórica y límites, sin afirmar una nueva ejecución ni certificar pasarela externa auténtica; tarjeta continúa deshabilitada.
- HEAD examinado 59bb459cee9fa83fa51d8b0857cbc21c85afbcf4; Skill y stack verificados, 049c11c8 ancestro con cinco archivos documentales, Scope Lock por equivalencia. Siete jobs técnicos SUCCESS revalidados: 2556/2556 backend, 77/77 Chromium, esquema V7 historial 116 y cero escrituras, disponibilidad, preflight y recorrido MySQL; cobros ERP 46256563257 y recorrido integral 46261570384 con marcadores terminales PASS. Render personal LIVE 85752167, Vercel personal READY 59bb459c; continuidad funcional comprobada.
- [Certificado general definitivo](./docs/evidencias/QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md). Se retira únicamente QA-FN-05 y su sección residual de [registro activo QA](./docs/QA_UI_CONTINUIDAD_2026-11-25.md); 10 → 9 IDs activos, otros nueve literalmente intactos, requisitos de galerías operativas e historial comercial preservados. Se actualiza la referencia al orden operativo, sin iniciar otros puntos. Bitácora histórica y comprobantes anteriores conservados.
- Sólo tres documentos modificados/agregados. Sin nuevos cobros, migraciones o despliegues manuales; sin cambios de código, pruebas, esquema, datos, infraestructura, Skills, workflows, automatizaciones, DEV o MAIN. Rollback por revert ordinario en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 punto 1.2: CERTIFICADO Y CERRADO, alternativa A autorizada

- El propietario acepta expresamente la cobertura existente de cobro ERP y proveedor simulado, dejando fuera la pasarela externa. Se revisa diseño y desarrollo vigente: el contrato simulado y el bloqueo seguro ya están implementados; no se requieren nuevos cambios funcionales para el alcance aprobado. Tarjeta externa permanece deshabilitada, sin certificar sandbox auténtico.
- HEAD examinado 9c73b681167926b5a30d445c5c26dcc8b1c8f0e9; Skill y versiones verificadas, 049c11c8 ancestro con cinco archivos sólo documentales, Scope Lock por equivalencia. Logs revalidados: 46263109640 backend 2556/2556, Chromium 77/77, tarjeta fail-closed; 46256563257 cobros ERP PASS y 46261570384 recorrido integral PASS. Render personal LIVE 85752167, Vercel personal READY 9c73b681 y continuidad funcional acreditada. No se afirma nueva ejecución ni prueba externa.
- [Certificación definitiva del punto 1.2](./docs/evidencias/QA_FN_05_PROVEEDOR_PAGOS_COBERTURA_2026-11-29.md#7-certificación-definitiva-del-punto-12--alternativa-a-autorizada). Sólo comprobante y bitácora; no se modifica registro general, código, pruebas, base, workflows, Skills, infraestructura, DEV/MAIN ni automatizaciones. Punto 2 permanece pendiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 punto 1.2: cobertura simulada acreditada y sandbox externo delimitado

- HEAD QA f9f0857816e5c859814b80ee101fd568fe3879fa; comparación con 049c11c8 exclusivamente documental, Scope Lock causal y versiones verificados. Se revisan ocho casos N78D de proveedor simulado y un caso de alcance multiempresa, filtro no Integration y log global 2556/2556 sin omitidas, lint de seguridad y caso explícito de tarjeta deshabilitada dentro de 77/77 Chromium; seguridad de canal móvil/escritorio acreditada en sus marcadores históricos. No se afirma extracción del TRX individual ni nueva ejecución.
- provider-test es un mock, no sandbox real; endpointCheckoutTarjeta=null, allowlist vacía y composición DI sin adaptador concreto. Render personal LIVE 85752167 y Vercel personal READY f9f08578 con equivalencia funcional. Cobertura técnica y delimitación acreditadas; sandbox externo no certificado. Cierre 1.2 condicionado a aceptación explícita de exclusión o selección/autorización de sandbox y prueba real, sin cargos.
- [Comprobante del punto 1.2](./docs/evidencias/QA_FN_05_PROVEEDOR_PAGOS_COBERTURA_2026-11-29.md). No se cierra QA-FN-05 general, no se reabre 1.1 ni se modifica registro activo, código, esquema, workflows, secretos, infraestructura, datos, Skills, DEV/MAIN o automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 punto 1.1: consolidación causal de evidencias CERTIFICADA

- HEAD examinado 56ddad521c41de5a3fdc0225577a5d08ff145a89; 14 filas de evidencia funcional con logs y estados de jobs comprobados, ancestros y diferencias revisados, y puente de regresiones de propiedad MySQL, fiscalidad, checkout y cobro. Se distingue evidencia histórica de equivalencia exacta; no se afirma repetición viva de escenarios antiguos en el HEAD.
- SHA técnico 049c11c866c4ff7f9113957d8697960505ef743a: siete jobs SUCCESS, 2556/2556 backend, 77/77 Chromium, auditoría física V7 con 116 migraciones y cero escrituras, integración MySQL, disponibilidad y preflight aprobados; job comercial único SKIPPED esperado. Scope Lock comprobado por equivalencia diferencial de tres documentos, sin nueva ejecución integral. Render personal LIVE 85752167 y Vercel personal READY 56ddad52; equivalencia de aplicación acreditada.
- [Comprobante del punto 1.1](./docs/evidencias/QA_FN_05_CONSOLIDACION_CAUSAL_2026-11-29.md). Se certifica exclusivamente la consolidación, no QA-FN-05 general ni proveedor externo (1.2) o cierre documental general (2). No se altera registro activo, código, esquema, pruebas, infraestructura, Skills, DEV/MAIN ni automatizaciones. Sin operaciones comerciales nuevas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA: alineación documental de AGENTS.md con la intervención manual autorizada

- Se retiran de AGENTS.md las declaraciones operativas del modelo VAEP/TASKS_ONLY, las diez tareas Primary/Supervisor, sus horarios, leases y autoridades de planificación retiradas. AGENTS.md declara BRANCH=qa y OPERATION_MODE=QA_MANUAL_OWNER conforme a la Skill QA vigente; separa QA manual de DEV automatizado, mantiene PROJECT_SCOPE_LOCK=STRICT, autorización, seguridad, trazabilidad y cierre por evidencia causal.
- Base QA 33cb901f14f8a1de753cc8a5582b5b66831a3cc4; Skill QA cotejada con la instalada, arquitectura y versiones de stack verificadas. Scope causal anterior 049c11c866c4ff7f9113957d8697960505ef743a, run 46263109640/job 141346988717 SUCCESS con SHA y marcador comprobados en log; sólo dos archivos documentales cambiaron desde ese SHA. Esta revisión es exclusivamente documental; la comprobación del nuevo HEAD se mantiene como control, sin declarar un nuevo gate ejecutado.
- No se altera el validador ni se eliminan sus archivos obligatorios; no se modifica la Skill, otros contratos de gobernanza, código, datos, workflows, automatizaciones, Render, Vercel, DEV ni MAIN. No se añade una referencia a scripts de automatización. Rollback: revertir este changeset en qa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: certificación definitiva del mantenimiento Node.js 24 de GitHub Actions

- SHA 049c11c866c4ff7f9113957d8697960505ef743a: runs 46263109640, 46263109658, 46263109627 y 46263109625 SUCCESS, siete jobs y todos sus pasos aprobados, cero advertencias Node20 en los siete logs. Run 46263109628 SKIPPED esperado por condición de intento único. Scope Lock, 2556 pruebas backend, 77 pruebas Chromium, integración MySQL descartable y cinco artefactos aprobados; cuatro acciones oficiales fijadas por SHA y 17 referencias actualizadas.
- Aiven Oracle EF10 V6/V7, historial 116, QA_DATABASE_WRITES=0 en auditoría de esquema; empresa pública 1 conserva un pedido, una venta, una factura y dos pagos. Campos V7, índice único y CHECK verificados. Render LIVE y Vercel READY con equivalencia funcional. Certificación integral original vigente. Advertencias previas CS8604/CS0108/CS0618/EF1002 fuera de alcance, documentadas sin afirmar ausencia de riesgo.
- Mantenimiento certificado y cerrado exclusivamente en los cinco workflows del recorrido; sin repetir cobros ni cambios funcionales, DDL, infraestructura, DEV/MAIN, Skills o automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_NODE24_ACTIONS_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: mantenimiento preventivo del runtime de GitHub Actions

- Se corrige la advertencia Node20 del run 46261570384 mediante 17 referencias en cinco workflows causales QA: checkout v7.0.1, setup-node v7.1.0, setup-dotnet v6.1.0 y upload-artifact v7.0.2, fijados por SHA verificado; los cuatro action.yml declaran node24. Se conserva el stack, los parámetros y la totalidad de gates y controles.
- La prueba comercial de intento único conserva su condición histórica y no se repite. Se relanzan sólo los controles técnicos, de disponibilidad y esquema que corresponden a los workflows modificados. Sin cambios de aplicación, esquema, datos comerciales, infraestructura, DEV/MAIN, Skills o automatizaciones. Certificación de mantenimiento pendiente de CI. [Detalle](./docs/evidencias/QA_FN_05_NODE24_ACTIONS_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: certificación definitiva checkout, pedido, factura y cobro ERP

- Run 46261570384/job 141342224036, SHA 47c8db86c1f6f86cd2e7751de8a5af86fc90fd78: SUCCESS, 11/11 pasos aprobados, preflight físico 33 tablas/212 columnas y 113 sentencias preparadas sin ejecución. Marcador QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS a 12:27:14 UTC. Pedido 6, venta 8, factura 8; HNL 244.25 pagados en dos cobros, saldo cero, reserva consumida, existencias 6, un movimiento financiero y dos auditorías de cobro. Replays, recuperación en Chromium, concurrencia, aislamiento y revocación con readback posterior aprobados.
- Etapas 6 y 7 certificadas; 7/7 cerradas exclusivamente para este recorrido. Render LIVE y Vercel READY, equivalencia funcional confirmada. Se preserva la operación sintética autorizada, sin nuevos documentos ni cargos. Cierre documental sin cambios de aplicación, DDL, infraestructura, DEV/MAIN, skills o automatizaciones. [Certificado definitivo](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_CERTIFICACION_DEFINITIVA_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: separar sesión de lectura y compilador SQL sin ejecución

- Run 46261153015/job 141340915930: evidencia causal y 33 tablas/212 columnas aprobadas; MySQL 1792/25006 al preparar UPDATE dentro de sesión READ ONLY, etapa de escrituras omitida. Separación de sesión de compilación con protocolo cerrado PREPARE/DEALLOCATE y sin EXECUTE; el resto del preflight conserva READ ONLY. Pruebas locales aisladas 10/10 y regresión del colector completo en CI.
- Conserva pedido 6, controles funcionales, evidencia causal, seguridad y retención de documentos; sin cambios de aplicación, DDL, infraestructura, DEV/MAIN, Skills ni automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: corregir descarga causal y separar preflight de solo lectura

- Run 46260611922/job 141339183980: Scope Lock aprobado, fallo de GH CLI por secuencias de terminal sin opción requerida; etapa de escritura omitida. Corrección puntual de descarga a archivo, 11/11 filtros históricos comprobados contra logs reales y control causal del nuevo fallo.
- Paso independiente de preflight en modo solo lectura MySQL y salida antes de escrituras, revalidación previa a reanudar el pedido 6. No duplicar documentos ni flexibilizar aserciones. Sin cambios de aplicación, migraciones, infraestructura, DEV/MAIN, Skills ni automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: corregir consulta de reanudación y validar contrato SQL completo

- Run 46259760794/job 141336511408: MySQL 1054/42S22 antes de escrituras. El snapshot Oracle EF10 y entidades canónicas confirman que Clientes no tiene Eliminado; se mantiene Activo y todo el control de identidad. No es una migración pendiente.
- Se verifican 33 tablas y 212 referencias de columnas contra snapshot y esquema físico, se añade PREPARE/DEALLOCATE de las plantillas SQL sin EXECUTE y diagnóstico seguro de línea/columna. Reanudación de pedido 6 sólo si toda la evidencia de intentos anteriores y preflight pasa. No se crean pedidos adicionales ni se altera cobertura. Sin cambios de aplicación, DDL, infraestructura, DEV/MAIN, Skills o automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: corregir prueba desplegada y reanudar pedido 6

- Run 46259230051/job 141334832339: checkout y persistencia reales aprobados, método de pago creado; TypeError por colisión de nombre de función con variable de bucle. IAM anterior revocado. Se corrige la colisión, se añade verificación AST y se reanuda exclusivamente el pedido original 6/prefijo qaint3e9b2922ea, con controles de lectura previa y sin crear un nuevo pedido ni método de pago.
- Actores temporales nuevos, catálogos propios exactos, evidencia causal y guard de intento único. Se conserva cobertura de factura, cobros y auditoría; sin cambios de aplicación, esquema, infraestructura, DEV/MAIN, Skills ni automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: ensayo desplegado integral autorizado

- Se interpreta la respuesta del propietario a la solicitud de autorización como aprobación limitada a la empresa pública 1 de QA, una operación sintética, sin cargos externos y con retención contable/auditoría. Preflight fail-closed y prueba causal sobre SHA técnico 34c778a8, intento único anclado a f8d135412c7aee6297ce58423f332a4e8bc13be8.
- Se publica workflow específico y scripts de prueba real: API pública, reserva ERP, navegador de facturación, recuperación del cobro parcial y liquidación concurrente de la misma factura, controles A/B y lectura física independiente. Roles temporales sin administración; desactivación exacta de accesos y catálogos sintéticos, preservación de documentos. Sin modificar fuentes funcionales, DDL, infraestructura, DEV/MAIN, Skills o automatizaciones. Pendiente resultado y certificación. [Plan y alcance](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 checkout a cobro ERP: certificación técnica y preflight

- SHA 34c778a85b39bd884b5c202f0dbb5b3bf0cab2a3: cuatro runs 46258127485, 46258127555, 46258127450, 46258127605 SUCCESS; siete jobs aprobados. Integración MySQL real descartable: total L 244.25, dos pagos, saldo cero, existencias 6, aislamiento PASS. Preflight desplegado aprobado sin escrituras; empresa pública 1 sin documentos comerciales al momento de la lectura. Oracle EF10 V7 y checkout aprobados, historial 116.
- Etapas 4 y 5 certificadas; etapa 6 pendiente de autorización específica de empresa de ensayo para retención de documentos sintéticos, etapa 7 pendiente. Sin modificación de aplicación, infraestructura, esquema, DEV/MAIN, Skills o automatizaciones. [Evidencia](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: corrección puntual del Scope Lock de integración

- Revisados los logs de los cuatro jobs fallidos del commit db208d6f. Causa común confirmada en el mensaje final de QaCheckoutPedidoCobroIntegralMySqlTests.cs (línea 344): terminología inglesa retirada del dominio de inventario. Se reemplaza por `existencias`; verificación estática de los patrones vigentes en el archivo corregido, sin modificar el control de identidad ni reducir cobertura.
- Certificación viva 46257850755 aprobada. Se relanzan los gates causales mediante push exclusivo a qa; certificación integral pendiente de resultados reales. Sin cambios funcionales, DDL, infraestructura, DEV/MAIN, skills ni automatizaciones. [Evidencia y alcance](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md).
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05: recorrido integral checkout a cobro ERP, validación inicial

- Autorizado exclusivamente este alcance QA manual. Se analizan los certificados separados checkout/fiscal/10/12 y se detecta la brecha causal: cotización o venta directa en las pruebas de conversión/cobros, no el mismo pedido público. Se agrega prueba integral con controlador checkout, servicios/repositorios reales y MySQL descartable, confirmación/reserva, factura con snapshot histórico, abono/replay y pago completo, aislamiento y readback financiero/inventario/auditoría.
- Preflight QA desplegado sólo lectura: readiness y proxy, identidad Aiven, V7 e identificación del propietario público configurado. No escribir en ese tenant hasta acreditar autorización específica de aislamiento/retención de documentos sintéticos; no modificar identidad pública ni borrar histórico comercial. Sin cargos externos.
- [Diseño y criterios de cierre](./docs/evidencias/QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md). Pendiente resultado del gate técnico, preflight y prueba integral desplegada. No se modifica código funcional, esquema, infraestructura, DEV/MAIN, Skills o automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 punto 12: CERTIFICADO Y CERRADO (etapas 6 y 7)

- Run 46256563257/job 141326398738, intento 1, SUCCESS 10/10 pasos, sin omisiones, SHA 9eff53ca175edba5c4b581d54d97b72e95928677, rama qa. Scope Lock, equivalencia funcional, Node 24.21.0/npm 11.19.0, Chromium y evidencia causal de sincronización aprobados. Marcador QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS a las 11:21:45 UTC.
- Prueba real A/B de concurrencia, replay, conflictos de claves, recuperación del navegador tras pérdida de respuesta, abonos iguales legítimos, saldo obsoleto, factura pagada, sobrepago, anulación, permisos, aislamiento y auditoría aprobados. Readback físico Aiven: A factura 6, 5 filas/4 activas, L 200 abonados y saldo L 100; B factura 7, 1 fila activa, L 100 abonados y saldo L 200; auditoría preservada y accesos de fixtures revocados.
- Render personal LIVE dep-dc5r9hd6e07s73br1e20 sobre 85752167; Vercel personal READY dpl_HqdnwxFnCdw885s9wAv6TgxvXL5H sobre 9eff53ca. Equivalencia funcional con 8b75118a acreditada; sin cambios en aplicación, DDL o configuración de infraestructura. Se cierra exclusivamente punto 12 (7/7), no todo QA-FN-05. [Certificado definitivo](./docs/evidencias/QA_FN_05_PUNTO_12_COBROS_CERTIFICACION_DEFINITIVA_2026-11-29.md). DEV, MAIN, Skills y automatizaciones intactas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-29 — QA-FN-05 punto 12, etapa 6: corrección de toolchain del navegador

- Run 46230280763/job 141244325369 falló en preinstall antes de iniciar la prueba real (paso 7 skipped): Node 24.22.3/npm 11.19.1 frente a 24.21.0/11.19.0. Scope Lock y evidencia causal de sincronización aprobados. No hubo escrituras de fixtures en ese intento.
- Se fija Node 24.21.0, npm 11.19.0 con comprobación explícita, instalación reproducible y arranque headless de Chromium previo a operaciones. Nuevo intento único anclado al padre exacto 4cf11a1cefb67a33ffc3a615df86dd0e4d6d0892 y evidencia de omisión del intento anterior. Se conserva la prueba íntegra, el SHA de Render, el ambiente QA y la equivalencia de código y scripts. Render personal LIVE sobre 85752167; Vercel personal READY sobre 4cf11a1c (cambios no funcionales). Pendiente marcador QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS, readback y certificación.
- Sin cambios de aplicación, esquema, permisos, infraestructura, DEV/MAIN, Skills ni automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12, etapa 5: sincronización Render/Vercel CERTIFICADA

- Run 46228274509/job 141238121760 SUCCESS, 7/7 pasos aprobados sobre 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. Readiness, mantenimiento OFF, rechazo anónimo, proxy QA, login, tienda y noindex aprobados. Render personal dep-dc5r9hd6e07s73br1e20 LIVE y Vercel personal dpl_2ruU5ZKq5rrHpQUhHhqf6CqBDNPZ READY sobre el mismo SHA; equivalencia funcional con 8b75118a87fdce3e4a63782e73b3ef1c7244b64b. [Certificado etapa 5](./docs/evidencias/QA_FN_05_PUNTO_12_SINCRONIZACION_CERTIFICACION_2026-11-28.md).
- Etapa 6 autorizada: prueba real dirigida de cobros internos sobre dos empresas sintéticas nuevas, tres usuarios aislados, dos facturas de L 300. Concurrencia HTTP efectiva con misma clave (proxy y backend), conflicto por monto/referencia/observación, clave ausente/inválida, recuperación, operador sin permiso y A/B. Navegador real: respuesta perdida después de la confirmación efectiva, reload y recuperación de la misma clave sin segundo alta. Abonos de igual importe legítimos, carrera de saldo obsoleto, cierre concurrente, replay de factura pagada y cobro anulado. Readback SQL independiente de saldos, claves, movimientos y auditoría por identidad; revocación de accesos y conservación de evidencia. Sin proveedor externo ni mutaciones de facturas anteriores.
- Workflow de un solo intento ligado al padre exacto; no repetir escrituras tras fallo sin diagnóstico. Pendiente QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS y acreditación de SHA desplegado posterior. No se modifica código de aplicación, migraciones, Render, Vercel, DEV/MAIN, Skills ni automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12, etapa 4: aplicación segura V7 CERTIFICADA

- Run 46227082070/job 141234461779 SUCCESS sobre 56951d00bc4947404b1842a565391815fdc05ae4; 21/21 pasos aprobados, sin omisiones. Mantenimiento efectivo, respaldo fresco cifrado, restore 138 tablas, SQL exacto 1ebea29a2da4676d035aa2605c1fb28a312fed0fe2f9943aa4e0d33237f21bdc, ensayo y paridad previos aprobados. Artefacto recuperable 15295454933, no expirado, SHA-256 ZIP 7c6d508b9ddf87b4c4a7659ab2a1ac20f3a20216486c44433a421b76985270d3, descargado y contrastado en CI.
- DDL V7 aplicado una sola vez en Aiven QA MySQL 8.4.11. Historial 115→116, dos columnas nullable, índice único y CHECK acreditados; datos históricos, IAM y demás esquema preservados. QA_COBROS_V7_SOURCE_AFTER=PASS; QA_FACTURA_PAGO_SCHEMA=PASS; QA_COBROS_V7_LIVE_MIGRATION=PASS. [Certificado etapa 4](./docs/evidencias/QA_FN_05_PUNTO_12_APLICACION_V7_CERTIFICACION_2026-11-28.md).
- Siguiente etapa autorizada: sincronización exclusivamente QA de Render y Vercel. Se incorpora un control de disponibilidad y reapertura sin cobros ni mutaciones comerciales, ligado al SHA causal de V7 y al padre exacto. No se toca código funcional, esquema, DEV/MAIN, Skills o automatizaciones. No se declara etapa 5 aprobada antes de readiness, proxy y SHA vivo acreditados.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12, etapa 4: mantenimiento desplegado y nueva aplicación única V7

- El propietario confirma Render en verde; lectura del servicio QA personal verifica dep-dc5qvl6c6qcc73a3jmng LIVE sobre 2a70d689b2c323de32224d4df7cc9e8f60d28bbc, Auto-Deploy Off. Configuración Maintenance__Enabled=true solicitada en intervención anterior; migraciones automáticas desactivadas por contrato Staging. No se declara mantenimiento efectivo hasta verificar HTTP 503 institucional.
- Run 46223807026 SUCCESS únicamente de preflight V6, con marcador QA_COBROS_V7_APPLY_BLOCKED_MAINTENANCE_OFF y pasos de respaldo/DDL omitidos. No hubo escrituras por esa ejecución. Se reancla el procedimiento al padre exacto 2a70d689b2c323de32224d4df7cc9e8f60d28bbc, intento único, y se verifica HTTP 503 también antes de las consultas largas. Ausencia de mantenimiento termina ahora en fallo explícito, no verde con omisión.
- Siete gates causales de 8b75118a aprobados y artefacto previo 15283717993 no expirado, digest verificado. Se mantienen sin cambios respaldo fresco cifrado, restauración, SQL de hash ensayado, paridad del origen, ausencia de sesiones concurrentes, DDL único y readback posterior. No se modifica ninguna migración, modelo, IAM o aplicación; no se levanta mantenimiento ni se toca Vercel hasta obtener QA_COBROS_V7_LIVE_MIGRATION=PASS. Sin intervención en DEV, MAIN, Skills o automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12, etapa 4: aplicación segura V7 autorizada y preflight condicionado

- Autorización del propietario para aplicar exclusivamente 20261128211500_QaFacturaPagoIdempotenciaV7 en Aiven QA, no para sincronizar despliegues todavía. HEAD previo 04a3df213367be5705422afbb13c8a4f9fbee12a, equivalencia documental con siete gates SUCCESS del SHA 8b75118a87fdce3e4a63782e73b3ef1c7244b64b, ensayo V7 y artefacto 15283717993 verificados.
- Nuevo procedimiento de un solo intento ligado al padre exacto y Environment QA. Valida Scope Lock, gates, esquema vivo V6 y evidencia del ensayo. Render QA se observó LIVE sobre 0a44f4ec, mantenimiento desactivado. Si no existe respuesta 503 de mantenimiento institucional, preflight informa bloqueo explícito y omite todos los pasos de respaldo/aplicación; no equivale a migración aprobada.
- Con mantenimiento real: respaldo fresco cifrado y restore exacto, publicación y descarga del artefacto recuperable, comparación del SQL con SHA256 ensayado 1ebea29a2da4676d035aa2605c1fb28a312fed0fe2f9943aa4e0d33237f21bdc, ensayo EF V7 local, huellas de todas las tablas y esquema origen/copia, ausencia de otras sesiones, hash de grants del usuario QA, aplicación única y readback completo. Si falla, preservar respaldo y mantenimiento, no reintentar DDL ni ejecutar Down/restore destructivo sin diagnóstico y autorización.
- No se cambian modelo, permisos, infraestructura Aiven compartida, Render/Vercel, DEV/MAIN, Skills ni automatizaciones. Pendiente evidencia explícita QA_COBROS_V7_LIVE_MIGRATION=PASS; preflight verde sin ese marcador no certifica la etapa.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12, etapa 3: ensayo correctivo del respaldo V7 CERTIFICADO

- Run 46195824532/job 141136663250 SUCCESS sobre 8b75118a87fdce3e4a63782e73b3ef1c7244b64b; Scope Lock aprobado. Aiven QA MySQL 8.4.11, respaldo AES-256, hashes comprobados durante CI, restauración exacta de 138 tablas; migración V7 local de 115 a 116 registros de historial. Par válido aceptado, inválido rechazado, rollback comprobado, datos históricos y esquema ajeno a V7 preservados; QA_ORIGINAL_DB_WRITES=0.
- Artefacto cifrado 15283717993 activo, expira 2026-12-05T22:21:34Z. SHA-256 del ZIP b320324bf505df0b75c9640772708adface79aba1dbf23e47cef6907b7ed065d coincidente entre carga y metadatos GitHub. SQL ensayado 1ebea29a2da4676d035aa2605c1fb28a312fed0fe2f9943aa4e0d33237f21bdc. Cierre verifica logs/metadatos, no descarga ni descifra nuevamente el respaldo.
- [Certificado de etapa 3](./docs/evidencias/QA_FN_05_PUNTO_12_ENSAYO_RESPALDO_V7_CERTIFICACION_2026-11-28.md). Siguiente etapa separada: aplicación segura V7 en Aiven QA con autorización específica, respaldo fresco y plan de recuperación verificado. No se ejecutan DDL, despliegues ni pruebas reales de cobros. Sin cambios funcionales, DEV/MAIN, Skills o automatizaciones.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12: validación correctiva CI CERTIFICADA (etapa, no cierre operativo)

- Evidencia causal del SHA `8b75118a87fdce3e4a63782e73b3ef1c7244b64b` en QA: siete workflows SUCCESS, sin fallos: CI 46195824535; cobros MySQL 46195824600; barrido integral 46195824538; ensayo V7 46195824532; regresión V4 46195824614; esquema Oracle 46195824510; certificación viva 46195824525. Scope Lock QA aprobado (job 141136663840). Backend 2556/2556 sin fallos ni omitidas; frontend lint/compilación/regresiones aprobados; barrido cuatro matrices de cuatro resoluciones y 20 tests Playwright aprobados; prueba MySQL dirigida 1/1 (replay, concurrencia, rollback, aislamiento y regresión de devolución/nota de crédito).
- Se cierra exclusivamente la validación de los tres fallos del changeset anterior: barrido HTTP 500/409, ensayo V7 SQL 1449 y regresión V4 contra esquema aplicado. V4 verificada sin reaplicar; V7 muestra QA_COBROS_V7_EXACT_REHEARSAL=PASS, historial local 116, datos históricos/IAM/esquema preservados y cero escrituras en origen. Artifact cifrado 15283717993 disponible según log de upload; revisión específica de recuperación y preparación del siguiente paso se mantiene separada. No se autoriza ni se ejecuta DDL sobre Aiven por esta anotación.
- El punto 12 permanece abierto para aplicación segura de V7, sincronización de Render/Vercel QA, prueba autenticada real desplegada y certificación definitiva. Este changeset es exclusivamente documental, preserva todo el código, migraciones, workflows, secretos, Skills y automatizaciones; sin acciones en DEV, MAIN ni servicios externos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12: corrección causal de tres gates

- Evidencia: commit 1edbd7ea; CI y MySQL cobros aprobados. Barrido 4/4 matrices con POST devoluciones-clientes 500 y notas-credito-cliente 409. La lectura general de FacturaRepository había cambiado a no-tracking, separando un grafo que consumidores transaccionales añaden por navegación. Se restituye tracking para consumidores y se trasladan auditorías de anulación/cambio de estado a la misma transacción bloqueada, evitando la prelectura que impediría adquirir el agregado nuevo. Prueba MySQL de ambos consumidores reales, sin recrear venta/factura, y auditoría de anulación.
- V7: respaldo, restauración, modelo EF y ALTER pasaron; escritura de prueba falló SQL 1449 por identidad DEFINER no presente en la copia. Reconstituir únicamente identidades ausentes observadas de los triggers UPDATE de FacturaPagos, con cuenta local bloqueada y permisos limitados a la copia. Se mantienen triggers y DEFINER intactos, se prueban par válido/inválido, rollback y huellas de todas las tablas. No se toca IAM de Aiven ni se aplica V7 al origen.
- V4 histórico: el workflow exigía 112 registros de migración, pero QA ya tiene 115 y V4 aplicada. Se verifica snapshot inmutable con parser validado; con marcador V4 presente se valida contrato completo V1-V4 y deltas conocidos en copia, sin DDL; si se restaura baseline V3 exacta, conserva ensayo V4 original. No confundir regresión aplicada con nueva migración. Pendientes resultados de gates correctivos; sin certificación ni despliegues todavía.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 12: prevención de cobros duplicados (desarrollo y gates)

- Alcance exclusivo QA: cobro ERP de factura, sin alterar DEV/MAIN, automatizaciones ni certificaciones previas. Identidad UUID por solicitud, hash persistente y huella de datos; replay sin nuevo pago ni nueva auditoría, conflicto con datos diferentes, saldo esperado opcional para concurrencia desde la pantalla. Bloqueo transaccional venta → factura antes de leer saldo, incluyendo anulación y cambio de estado. Auditoría estricta en la misma transacción.
- V7 aditiva para FacturaPagos (dos columnas nullable, índice único por factura/clave y restricción de pareja). Históricos sin mutación. Snapshot Oracle, bootstrap y auditoría física ajustados. Sin aplicación en Aiven hasta respaldo, restore, ensayo exacto y gates aprobados.
- UI conserva únicamente UUID en sessionStorage, bloquea backend incompatible, recupera cobro pendiente y no crea otra clave hasta confirmar. Pruebas unitarias, integración MySQL descartable y consumidores actualizados. Workflow de ensayo V7 restaura el respaldo en loopback, compara huellas de datos/esquema y verifica índice/constraint. Pendiente resultado CI, aplicación segura, despliegue QA y certificación real; no se declara certificado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: conversión de pedido a factura CERTIFICADA

- Run 46190056752/job 141118572936 SUCCESS sobre d983c73feb79f358f4c24bea5543e92215407578: 25 marcadores históricos verificados, esquema físico aprobado, 23/23 comprobaciones físicas PASS y QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS. Conversión real previa 46188526476 desde navegador autenticado; pedido 5, venta 5, factura 5 vinculados; HNL 200.00 total y saldo, cero pagos, reserva 2 consumida, existencias 8 a 6, Kardex y movimiento pendiente únicos, aislamiento A/B y revocación IAM acreditados.
- Render LIVE 0a44f4ec66a9db97609203b8f5896e5697e3dc04, Vercel READY c8499a43, equivalencia funcional comprobada antes y después. Cinco gates causales aprobados. Recuperación íntegramente de lectura; no se duplicaron documentos ni se modificaron datos, esquema o código funcional.
- Certificado: [QA-FN-05 punto 10](./docs/evidencias/QA_FN_05_PUNTO_10_PEDIDO_FACTURA_CERTIFICACION_2026-11-28.md). Cierre exclusivo de este control, sin intervención en DEV, MAIN, Skills, automatizaciones ni punto 12.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: corregir lectura segura de evidencia histórica

- Run 46189830613/job 141117862817: Scope Lock aprobado; GitHub CLI rechazó la descarga del log histórico por secuencias de control de terminal antes de conectar a Aiven. El mensaje exige la opción explícita de lectura. No hubo nuevas escrituras ni documentos.
- Descarga autenticada con la opción documentada por el propio error, exclusivamente a fichero temporal eliminado por trap; nunca imprime el log crudo. Valida 25 marcadores únicos en orden, con timestamp y coincidencia exacta del mensaje, no comandos mostrados por el runner. Autoprueba de evidencia válida, ausente, duplicada, desordenada y comando en lugar de resultado. Los 25 marcadores se contrastaron contra el log real del job 141113780352.
- Revisión de persistencia contra entidades y configuraciones EF, propiedad empresarial V1/V2/V4 y distribuidor de líneas de factura. La recuperación conserva todas las consultas en transacciones READ ONLY, verifica esquema y vínculo anterior y registra el resultado de todos los controles independientes antes de decidir éxito/fallo; no omite ningún control ni declara éxito parcial.
- No cambia aplicación, infraestructura, esquema, permisos, Skills, DEV, MAIN ni punto 12. Pendiente resultado físico y certificación.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: recuperación física de conversión ya realizada

- Run 46188526476/job 141113780352: Scope Lock, preparación, conexión QA, login A/B, confirmación/reserva, facturación real Chromium, lectura de pedido/factura, replay, aislamiento y revocación IAM PASS. Falló la primera consulta SQL posterior: MySQL 1054 / 42S22, total calculado no persistido en PedidosVenta.
- Revisa todos los controles posteriores contra el modelo EF: total de pedido derivado del detalle, estados numéricos de pedido/reserva y estados textuales de venta/factura/Kardex/movimiento financiero. Centraliza la comprobación física y amplía cardinalidad de detalles, salida única y saldo sin pagos. No cambia código funcional.
- Recuperación de solo lectura de los documentos sintéticos anteriores: exige ventana UTC, pareja de empresas, roles, actores, correlación de cotización y vínculo único pedido/venta/factura. Comprueba tipos y columnas físicos y ejecuta únicamente SELECT en transacciones READ ONLY. No genera otra factura ni cobros, no modifica permisos/datos/esquema, DEV/MAIN ni punto 12.
- Cierre condicionado al marcador QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS de recuperación y atestación de despliegues.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: corrección del Scope Lock de la prueba desplegada

- Run 46188098152, job 141112448507: falló exclusivamente el Scope Lock por terminología inglesa retirada en una etiqueta diagnóstica del script. La fase de ejecución funcional quedó omitida; no se conectó a Aiven ni se crearon fixtures.
- Sustituye únicamente la etiqueta por terminología canónica en español y fija el disparador de ejecución única al padre exacto 432818a5c94931007cd6d6c6d2c78d3d793c86ec. Conserva el Scope Lock sin excepciones, los cinco gates causales, SHA desplegado, permisos, comprobaciones físicas, revocación y restricciones QA. No modifica aplicación, esquema, Skills, DEV, MAIN ni otros puntos.
- Pendiente nueva ejecución real y evidencia explícita QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: prueba real desplegada de conversión (pendiente de resultado)

- Render LIVE dep-dc5jod0u01pc7390t7u0 y Vercel READY dpl_6UYGzKueaRNmWSk3D48iA6LiV7N9 sobre 0a44f4ec66a9db97609203b8f5896e5697e3dc04; cinco gates exactos 46186678756, 46186678776, 46186678866, 46186678792 y 46186678745 aprobados.
- Prueba dirigida de ejecución única: empresa y usuarios sintéticos aislados A/B, pedido originado en cotización, confirmación/reserva, emisión desde Chromium real sin mocks ni cobros, replay, rechazo de total incorrecto y acceso cruzado, comprobación SQL del vínculo pedido/venta/factura, saldo íntegro, stock y Kardex. Revoca exclusivamente IAM sintético y desactiva empresas, preservando documentos de ensayo para auditoría. Snapshot fiscal histórico/rollback concurrente acreditados por integración MySQL descartable, no se repite el checkout del punto 8.
- Solo CI y evidencia, sin cambios de código funcional, esquema, DEV/MAIN, punto 12 ni cobros. Pendiente marcador QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS y atestación de despliegues posterior.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 10: integración pedido a factura (candidata a certificación)

- Añade POST /pedidos-venta/{id}/facturar con autorización efectiva de Ventas, Facturación e Inventario, y acción de detalle con método previsto, confirmación explícita y enlace a la factura. Bloquea el pedido y su reserva física; crea venta, factura y cuenta pendiente dentro de la transacción existente, consume stock reservado una sola vez y registra Kardex/auditoría. Replay por reserva única y total/método concordantes; no registra pago.
- Conserva snapshot fiscal checkout (descuentos por línea e impuestos del documento), moneda/identidad tenant y envío; para cotización aceptada no se aumenta el total acordado. Pedidos históricos sin snapshot fiscal, variantes con trazabilidad específica o importes no representables requieren revisión antes de emitir. No inventa identificadores de promoción que no fueron persistidos. Distribución fiscal de factura conserva el contrato canónico de prorrateo del ERP. Bloquea cancelación/reversión separada que dejaría inconsistentes factura/reserva/stock. Sin nueva migración ni intervención en prevención de cobros duplicados del punto 12.
- Pruebas dirigidas: MySQL descartable A/B con fiscalidad histórica, cambio de tasa, rollback por auditoría, reintento concurrente, reserva física y ausencia de pagos; unitarias de conciliación y navegador de permisos/acción. Pendiente evidencia de CI, despliegue y prueba operativa real en QA; no declarar certificado hasta obtenerla.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 8: descuentos e impuestos certificados

- Run 46185189673/job 141103405788 SUCCESS con QA_CHECKOUT_FISCAL_LIVE_CERTIFICATE=PASS, persistencia real del borrador 4 y lectura ERP A/B. Verifica descuento público 20.00, subtotal 180.00, impuesto adicional 27.00, incluido 18.18, envío 37.25 y total 244.25. Tras cambiar tasa sintética, nueva cotización 253.25, snapshot histórico idéntico y cotización obsoleta rechazada. IAM, pedido y catálogo fiscal sintético retirados, FK preservadas y empresa de ensayo eliminada.
- Cinco gates exactos del código 041cff08 aprobados. Render LIVE 041cff08, Vercel READY 32ca8b82, equivalencia funcional y readiness QA HTTP 200. Cierre técnico y operativo del punto 8 en [certificado](docs/evidencias/QA_FN_05_PUNTO_08_FISCAL_CHECKOUT_CERTIFICACION_2026-11-28.md). Sin migraciones ni cambios funcionales en este cierre. Exenciones particulares requieren cotización personalizada; puntos 10 y 12 permanecen pendientes, sin intervención DEV/MAIN.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 8: prueba fiscal real desplegada

- Cinco gates exactos de 041cff088b9855ddfbb3384d90e3cde6975a4ba0 aprobados: 46183476176, 46183476118, 46183476103, 46183476102 y 46183476098. Render dep-dc5j6nm1egvs73c5642g LIVE y Vercel dpl_7aKuCfad6wXs5nhF2PEoocJGf9vg READY, ambos sobre ese SHA. Readiness QA HTTP 200, database connected, no-store.
- Publica una prueba de alcance exclusivo QA, de ejecución única, contra la API real a través de Vercel. Datos sintéticos identificados: promoción 10%, impuesto adicional 15%, incluido 10%, contraste B, persistencia fiscal del borrador, rechazo de total manipulado y resumen obsoleto, lectura ERP A/B, conservación del snapshot tras cambiar exclusivamente el impuesto sintético y limpieza por FK. Falla cerrado si existen reglas activas del comercio que impidan una expectativa independiente; no desactiva reglas preexistentes. Sin DDL, cobro, factura, reserva ni confirmación.
- Certificación operativa pendiente del resultado explícito QA_CHECKOUT_FISCAL_LIVE_CERTIFICATE=PASS y verificación externa de versiones después de la prueba. Sin cambios de código funcional, DEV ni MAIN.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05 punto 8: fiscalidad del checkout público (candidato)

- Reutiliza cálculo tributario canónico con bases exactas por producto antes/después de promociones públicas. No duplica descuentos, no grava el envío adicional; impuesto incluido informativo e impuesto adicional sumado. Revalida huella SHA-256 y total del resumen antes de crear. No confía en importes del navegador ni concede exenciones no verificadas.
- Snapshot fiscal versionado dentro del JSON V6 del checkout, campos de entrega conservados, sin DDL ni recálculo de pedidos históricos. Replay histórico conserva fingerprint si las nuevas aserciones son nulas. Desglose en checkout, recibo, WhatsApp y ERP. Cuenta con exención aplicable requiere cotización personalizada. Borrador no consume descuentos, confirma, factura, reserva ni cobra.
- Regresiones dirigidas de cálculo, snapshot, MySQL con reglas A/B, cambio de impuesto posterior, importes manipulados y navegador. Pendiente CI exacto y certificación desplegada; no se declara cerrado por publicar. QA exclusivamente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA FN-05: certificación del checkout comercial durable

- Run 46182209196 SUCCESS: QA_ORDER_CATALOG_CLEANUP=PASS inactive_audit_company=0 y QA_ORDER_FAILED_RUN_CLEANUP_RECOVERY=PASS. Cinco controles del checkout comercial cerrados: ensayo, V6 única, sincronización funcional, pedido real y cierre. Run 46181529540 acreditó borrador ID 3, importes, idempotencia, seguridad A/B y lectura ERP; pedido y fixtures retirados. Render LIVE 88dc7c09, Vercel READY 8c68033e, equivalencia funcional y readiness proxy QA HTTP 200 con DB connected.
- Evidencia: `docs/evidencias/QA_FN_05_CHECKOUT_PEDIDO_CERTIFICACION_2026-11-28.md`. Certificación acotada al pedido durable; no certifica cobro de tarjeta, factura, reserva, confirmación, recorrido real completo de navegador ni totalidad de QA-FN-05. Cierre documental exclusivo QA. Sin nuevas migraciones, pedidos, cambios de infraestructura ni código funcional.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA FN-05 recuperacion: integridad del script correctivo

- Corrige el ensamblado textual de la expresion regular de identidad y verifica que existe una sola ruta de recuperacion, una sola ruta funcional original y un solo bloque de limpieza. El gate exige HEAD vivo exacto antes de iniciar recuperacion; mantiene alcance, evidencia anterior, proteccion FK y no recrea pedidos.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA FN-05 pedido real: corregir exclusivamente limpieza de fixtures

- Run 46181529540 sobre eb3a0429d26f2e523b73818df9ac3a1352a3a512: Scope Lock, readiness Render/proxy, cotizacion, pedido real ID 3, persistencia, idempotencia, recibo, ERP A/B, stock y ausencia de efectos enlazados PASS; revocacion/eliminacion IAM y borrado de borrador/cliente PASS. Fallo posterior MySQL 1451/23000 en limpieza conjunta del catalogo sintetico. No repetir pedido ni migracion.
- Recuperacion unica del run fallido: identidad por ventana UTC de creacion, dos auditorias de login exactas y grafo/fingerprint sintetico completo. Catalogo FK vivo por restriccion compuesta, diagnosticos sin valores sensibles, eliminacion solo de IDs identificados en orden dependiente con guardas para todas las FK incluidas cascadas, sin deshabilitarlas. Si una auditoria exige conservar la empresa sintetica, desactivarla y preservar auditoria; cualquier otra referencia no reconocida bloquea certificacion. El procedimiento normal usa la misma limpieza y registra el prefijo no secreto. Se conserva el codigo funcional desplegado. Pendiente resultado del gate correctivo y verificacion de despliegues.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA FN-05 pedido real desplegado: prueba dirigida

- Aplicacion V6 certificada: run 46179506984, marcador 115, 138 tablas y datos/IAM preservados. Render dep-dc5ik0ajnfac73dbhl9g LIVE y Vercel dpl_As5mzy84pg15YihKFg1FAyv8skJy READY sobre 88dc7c095fd63474dfbbe5e7b5ad9d269b8ba5b4; mantenimiento retirado, health/ready via proxy HTTP 200 y binding QA verificado.
- Se publica prueba unica del pedido invitado real por proxy QA, cotizacion, aserciones monetarias, idempotencia, recibo y acceso ERP A/B con autoridades temporales solo lectura. Se exige persistencia fisica, ausencia de efectos enlazados y limpieza exacta de fixtures (se preservan registros de auditoria). No confirma, cobra, factura, reserva ni ejecuta DDL. Pendiente resultado de CI y verificacion externa de SHA desplegado. No se modifica el codigo funcional ni DEV/MAIN.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA checkout: ensayo certificado y aplicacion unica de migracion existente

- Run 46178800298 SUCCESS en 3d97f31a24c03b22b5e4feeccadcd42a8fc75822: cliente MySQL real, respaldo cifrado, restauracion exacta de 138 tablas, datos e IAM preservados, modelo EF sin cambios pendientes, historial 115 en copia. Cero escrituras en origen. Certificado el ensayo.
- Por autorizacion expresa del propietario, aplicar solo 20261128183000_QaCheckoutPedidoV6 en Aiven QA. No se crea otra migracion ni otra implementacion. Procedimiento de una sola ejecucion, padre exacto, gates causales comprobados, mantenimiento obligatorio, nuevo respaldo cifrado recuperable, restore y comparacion SHA256 con el SQL ensayado, huellas exactas origen/restore antes y despues, ausencia de sesiones concurrentes y auditoria de esquema compatible con el marcador. Si falla, mantener mantenimiento y respaldo para diagnostico; no reintentar DDL ni efectuar rollback destructivo. No se solicita sincronizar los despliegues ni probar checkout vivo en este paso.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA checkout: corregir reconocimiento de sentencias del respaldo

- Run 46177508922: Scope Lock y self-test aprobados; dump generado, pero el manifiesto falló en `Invalid single-row dump statement` antes de restaurar. Se elimina la suposición de un formato literal de VALUES y de un terminador en la misma línea. El manifiesto cuenta cabeceras INSERT de la sección exacta (una por fila por --skip-extended-insert); el cliente MySQL valida la sintaxis al restaurar y los conteos exactos de las 138 tablas permanecen obligatorios. Diagnóstico no muestra datos de filas.
- Regresión de formatos, destino incorrecto, dump truncado, y nuevo ensayo con el mysqldump real del runner sobre dos bases locales desechables: columnas generadas, texto con saltos/comillas, binarios, tabla vacía y comparación exacta de los valores restaurados. Sólo después se lee el respaldo QA. Se mantienen hashes de respaldo, huellas de filas/esquema, IAM, restricciones y migración EF original. Sin cambios en API, frontend, datos vivos ni despliegue manual. Sin migración adicional.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA checkout: ensayo del respaldo consistente
- GitHub 46176353879 falló en QA_RESTORE_ROWCOUNT_MISMATCH antes de EF. El control anterior comparaba el dump transaccional con conteos posteriores del origen vivo, que no comparten snapshot. Se conserva el único ensayo de checkout y la misma migración pendiente: manifiesto de las 138 tablas desde el SQL exacto, hash del respaldo y manifiesto, hash del plaintext descifrado, restauración real y conteos locales contra el snapshot. Se mantienen todas las huellas de datos/esquema, IAM, pruebas y guardas. Sin DDL en Aiven y sin migraciones nuevas. Pendiente resultado del ensayo.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA checkout: contrato público sin login obligatorio
- Validador MVP actualizado para verificar que la persistencia no exige cuenta, sesión administrativa ni guardas de login; el servicio de cuenta sólo transporta una sesión opcional. Se mantiene compra invitada.

## 2026-11-28 — QA FN-05 checkout persistente: evidencia dirigida y ensayo V6
- Prueba MySQL aislada de pedido, replay, divergencia de importes y acceso A/B; E2E de registro antes de WhatsApp y recuperación desde servidor. Ensayo V6 en copia restaurada con huellas de datos y esquema, sin escrituras en Aiven. Bootstrap nuevo verifica las columnas y restricción antes de registrar V6. Pendiente ejecución y certificación; no desplegado.

## 2026-11-28 — QA-FN-05: conectar interfaz checkout al pedido durable

- La ruta WhatsApp real prepara sin escribir; la acción explícita Registrar pedido envía referencias, cobertura, datos de contacto y aserciones monetarias al endpoint de pedido. Sólo tras confirmación ERP se expone el enlace WhatsApp con referencia ERP real. Demo conserva recibo efímero. El carrito se vacía al salir hacia el pedido, no ante fallo.
- Acceso de invitado y clave de reintento se conservan sólo en sessionStorage, sin datos de contacto en claro ni clave en URL. Ruta erp-ID consulta API autorizada y no simula estado; perfil autenticado puede recuperar su pedido. Tarjeta conserva configuración fail-closed; no se integra cobro, factura o reserva. Se requiere CI, V6 y certificación desplegada.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: persistencia del pedido de checkout (backend candidato)

- Se reutiliza PedidoVenta en borrador, sin reserva, factura, cobro ni modificación de inventario. Cliente autenticado por sesión propia o invitado nuevo sin vincular por correo. Revalidación de catálogo, promoción, cantidad y envío; los importes enviados sólo son aserciones de la cotización visual. V6 agrega cuatro columnas nullable y CHECK atómico a PedidosVenta; mantiene V4/V5, relaciones, datos e índices. Idempotencia tenant-first existente con clave derivada de 256 bits y fingerprint, transacción única con cliente invitado y rechazo de payload distinto.
- Nuevo POST/GET tienda/cuenta/pedidos/checkout; autoridad de escritura limitada al grafo exacto de altas, sin otorgar permisos administrativos. Consulta de invitado sólo con prueba de posesión; sin PII en respuesta ni credencial en URL. DTO ERP conserva snapshot de entrega, subtotal y envío. No se ha aplicado V6 ni desplegado; exigir CI, ensayo de copia y prueba viva antes de cerrar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: recuperación del Scope Lock del ensayo vivo

- Run 46169508679 detenido antes de fixtures por terminología inglesa retirada en comentarios/etiquetas del nuevo probe. Sustituir sólo dicha terminología, conservar invariantes y pin del runtime 0d8d8957, relanzar con nuevo padre exacto. No se modifica el Scope Lock ni el código funcional.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: V5 aplicada; verificación comercial desplegada

- 46167876969 SUCCESS sobre 0d8d8957: respaldo cifrado recuperable, 138 tablas, historial 114, CHECK 1..5, datos e IAM preservados. Artefacto recuperable 15272700827. No repetir V5. Mantenimiento QA solicitado OFF una vez certificado.
- Pruebas vivas de ERP A/B y cotización pública sobre runtime 0d8d8957 (equivalencia exacta de backend/frontend con cinco gates aprobados); exigir marcador V5, estado convertido persistido, replays de cotización, fiscalidad, cobros, reversión, stock físico cero/ausencia de fuente, denegaciones A/B. Sólo fixtures sintéticos, sin cobros externos. No equivale a integración checkout-pedido ni idempotencia de abonos internos; ambas siguen abiertas. Sin cambios de runtime, arquitectura, DEV o PROD.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: V5 aplicación única con recuperación y evidencia causal

- SHA e3ef243d: CI 2.549/2.549, barrido integral, Oracle read-only, smoke y ensayo exacto V5 aprobados (46166000244, 46166000158, 46166000191, 46166000134, 46166000275). El ensayo restauró 138 tablas y preservó datos, IAM y demás restricciones; estado 5 permitido, 0/6 rechazados. Aiven aún tiene V4/113 registros.
- Aplicación única sólo en QA y con mantenimiento confirmado, respaldo cifrado recuperable, restore nuevo, huellas exactas de datos y estructura, cinco gates del SHA padre, compare-and-swap de HEAD, cero sesiones concurrentes y verificación posterior. No se modifica modelo, RBAC, arquitectura, DEV, MAIN ni PROD. Si falla, mantener mantenimiento y recuperación; no reintentar DDL a ciegas.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: preparar migración de reconciliación de estado de cotización

- Run 46165777340 confirmó CHECK físico 0..4, una cotización en estado 3 con fechas coherentes y cero estados fuera del modelo. Modelo/snapshot Oracle ya exigen 1..5. V5 reemplaza el CHECK por uno enforced 1..5 en un único ALTER; no cambia estados históricos, FKs, RBAC, API, ni esquema de propiedad. Down deliberadamente no reinterpreta estados; recuperación mediante respaldo verificado.
- Ensayo exacto EF sólo en copia local restaurada: compara huellas de todas las filas, columnas, índices, FKs, demás checks y triggers; comprueba 5 permitido y 0/6 rechazados con rollback de prueba. Fuente QA sólo lectura. Auditor V4 conserva su evidencia y distingue V5 pendiente/aplicada. No se ha aplicado V5 a Aiven.
- Run 46165681382: corregir los dos fixtures que no devolvían existencia autoritativa; conservar el contrato y sus verificaciones de variante exacta, oferta y stock cero. Sin reducir controles.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: diagnóstico físico ERP sin escritura

- Contrastar las restricciones reales de cotizaciones, pedidos, facturas y cobros con sus modelos y los conteos agregados de estados antes de proponer DDL. Solo SELECT sobre QA, transacciones READ ONLY, sin datos personales, sin modificaciones de esquema ni migraciones. Identidad, versión y marcador V4 obligatorios.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: corregir contratos de checkout y stock fail-closed

- Run 46162593563: fase 9 y control transversal consultaban el controlador previo a la extracción. Comprobar delegación efectiva, servicio de checkout y catálogo público, sin retirar invariantes de precio, promoción ni stock.
- Checkout de variante: ausencia de resumen autoritativo o stock cero impide continuar; no utilizar cantidad denormalizada. Pruebas explícitas de ausencia de fuente, stock cero, alias físicos y agrupación. Sin cambios de API, esquema, autenticación, RBAC ni dependencias. Revert ordinario como rollback.
- Run 46162593499 y logs Render: conversión de cotización falla en CK_Cotizaciones_Estado; requiere reconciliación del DDL real con el modelo Oracle y ensayo antes de aplicar cualquier cambio de base. No certificado.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: corregir harness ERP y verificadores de extracción

- Run 46162271835: fixture fiscal persistido; rechazo del allowlist de verificación SELECT para Clientes. Añadir exclusivamente Clientes y Cotizaciones, conservando comprobación de propietario; relanzar probe sobre runtime desplegado 1c933a47, no atribuir la evidencia a HEAD.
- Run 46162340256: adaptar las comprobaciones estáticas de fase 4 y 6 al read path y servicio de checkout realmente ejecutados, verificando delegación y los mismos controles de disponibilidad, stock, precio, cobertura y vigencia. Sin relajar invariantes ni tocar UI.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: cálculo fiscal compartido para checkout

- Extraer validación de carrito, variante, stock, promoción y tarifa a servicio de aplicación reutilizable; mantener ruta pública y contrato JSON, incluyendo regresión de alias físicos. Precio base, categoría y tarifa canónica internos no proceden del cliente ni se serializan.
- Incorporar modo explícito CalcularVentaTiendaAsync: envío adicional a precio de productos, base fiscal y descuentos sin prorrateo de envío, sin rol administrativo ni descuentos sujetos a aprobación; conservar modo legacy de venta existente. Requiere cliente y tarifa vigentes. Pruebas comparativas de importes al centavo y tarifa ausente.
- Preparación para persistencia del pedido con snapshot y cobro ERP; aún no crea un pedido ni una factura desde checkout. No cambia esquema ni realiza cargos. QA exclusivamente; rollback por revert ordinario.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: corregir fixture comercial de identidad fiscal

- Run 46161984414: error MySQL 1364 al crear ConfigEmpresas sintética; el modelo Oracle exige CorreoConfigurado no nullable sin valor por defecto. Se incluye 0 explícito y se comprueba previamente el conjunto de columnas obligatorias de las tres tablas de fixture, sin ocultar errores ni modificar datos existentes. Revocación del intento anterior confirmada.
- Relanzar únicamente prueba ERP autenticada A/B contra runtime 1c933a47. Auditoría Oracle V4 run 46161686251 y compilación/barrido b426f3fe SUCCESS. No hay cambio de esquema ni runtime.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: prueba auténtica de cotización y cobro interno ERP

- Certificación de documentos comerciales con empresas, tipos de cliente, clientes e identidad fiscal sintéticos A/B. Conversión persistida/replay, aislamiento de cotizaciones y pedidos, factura con RTN y moneda propios, cobro parcial, saldo completo, actualización Venta/MovimientoFinanciero, anulación conservando histórico, rechazo cruzado y por RBAC. Revocación de fixtures obligatoria. No cargo externo ni pago real.
- Workflow dedicado usa runtime Render 1c933a47 certificado; equivalencia causal de archivos fiscales/ERP y lista exacta de diferencias de checkout/pago online b426f3fe. No repetir prueba bancaria ni DDL. Esta evidencia no sustituye el vínculo checkout→pedido→venta ni un proveedor de tarjeta real.
- MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: cierre bancario A/B y auditoría posterior a V4

- Run 46161142966 SUCCESS / job 141028500676: QA_BF_BANCOS_CERTIFICATE=PASS; depósitos autenticados A/B (401 resuelto), transferencias y ajustes idempotentes, reaperturas con historial preservado, rechazo cruzado y por RBAC, revocación de fixtures confirmada. Render QA dep-dc5fbd8u01pc738ieneg LIVE sin mantenimiento. Cuatro puntos (incluida aplicación V4 run 46155392630) cerrados con evidencia causal.
- Run 46161442700: fallo por auditor V3 que esperaba historial 112 después de V4 aplicada. Añadir auditor V4 exacto de sólo lectura, 113 entradas, normalización exclusivamente de FKs/índices autorizados V4, comprobación completa de V1–V3, ocho propietarios, 17 relaciones y dos claves V4; contrastar manifiesto con C# y preservar fingerprints base. No modificar DDL, migraciones previas, datos ni el auditor histórico V3.
- Checkout/cobro integral continúa abierto; gates del commit b426f3fe pendientes. Scope QA exclusivo. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA-FN-05: endurecer checkout y límite empresarial de cobros

- Checkout valida la identidad física final (producto/variante), acumula alias, aplica stock total y máximo de unidades, rechaza precio inconsistente y devuelve una sola línea canónica. Regresiones de alias válidos y sobreventa.
- Inicio de pago online exige que la empresa solicitada coincida con el permiso empresarial ya acreditado, rechaza replay con factura/monto/moneda/proveedor distintos y precisión monetaria superior a dos decimales. Lock stripes acotados eliminan la carrera de eliminación de semáforos; se conserva la restricción única de MySQL. Pruebas del límite RBAC y conflictos.
- Sin migraciones ni cambios de UI/configuración, sin llamadas a proveedor real ni cargos. Impacto API, servicios, consumidores de checkout y pagos; rollback por revert ordinario. El pedido persistido desde checkout, relación con venta/factura, envío/impuestos y conciliación de pago con proveedor real siguen pendientes de integración; no certificar el recorrido completo por estos cambios.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: V4 aplicada y certificación bancaria desplegada en ejecución

- Run 46155392630 / job 141010808727 SUCCESS: QA_V4_LIVE_MIGRATION=PASS, restauración de 138 tablas con filas exactas, V4 sobre ocho tablas y 17 relaciones, preservación histórica e IAM, historial 112→113. Artefacto cifrado recuperable 15267678108 verificado y no expirado. V4 aplicada y cerrada; no repetir DDL.
- Render personal QA dep-dc5efch5efls73f7jf7g LIVE y Vercel dpl_5URinu3nUKyR1M7ZJM5rhfKqt2QH READY sobre 1c933a47; se solicitó retirar mantenimiento mediante dep-dc5fbd8u01pc738ieneg. La prueba A/B espera tráfico operativo (401 anónimo esperado, no 503) antes de fixtures, comprueba V4, autenticación, transferencia, ajustes y reapertura, y revoca identidades sintéticas. No declarar pruebas desplegadas aprobadas hasta resultados.
- Scope exclusivamente QA; no cambios de DEV ni skills. Checkout/ERP permanece pendiente.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: aplicación única V4 y prearmado de certificación bancaria

- HEAD causal c3bb43b245852f1e04092c7a6f525ca09e44b314: seis gates SUCCESS (46153385655, 46153385642, 46153385653, 46153385697, 46153385759, 46153385698), 2.537 unitarias + 6 integración, ensayo exacto V4 sobre 138 tablas preservadas. Render QA sigue en 7676febf; Vercel QA READY sobre HEAD causal.
- Solicitud expresa del propietario: aplicar V4 exclusivamente a solqaryn_qa. One-shot con mantenimiento HTTP 503 real, ningún cambio a DEV/MAIN ni mantenimiento del servicio Aiven compartido, backup fresco cifrado (PBKDF2 600000, clave existente de al menos 32 caracteres), restauración verificada, ensayo exacto, comprobación de todas las huellas históricas/IAM y cero sesiones concurrentes. Recuperación: conservar artefacto cifrado 14 días, mantener mantenimiento ante fallo y no repetir DDL ni restaurar destructivamente sin diagnóstico y autorización específica. No declarar aplicado hasta evidencia.
- Ampliar prueba autenticada A/B para reapertura autorizada, rechazo cruzado y sin permiso, preservación de movimientos/matches y rechazo de duplicados. Se ejecutará sólo tras verificar V4 y SHA LIVE en Render, no contra runtime anterior.
- Checkout/cobro aún abierto; no simular pagos ni introducir un proveedor ficticio.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: reparar materialización del snapshot V4

- Jobs 141001834865, 141001835012, 141001835066 y 141001835109 fallaron antes del barrido, con la misma excepción EF al crear el índice PedidoVenta.EmpresaId sin declarar previamente el tipo shadow. La misma causa bloqueó el ensayo V4 (141001740209) y las seis pruebas MySQL (141002260713). Compilación y pruebas previas SUCCESS (46152424751).
- Integrar las ocho declaraciones shadow V4 y sus índices en los bloques iniciales de entidades, antes de referencias; conservar columnas, restricciones, FKs y migración original. Añadir regresión de materialización del snapshot Oracle sin conexión, para detectar este defecto en pruebas unitarias.
- No se relajan controles ni se aplica migración a QA; los gates causales deben aprobar el nuevo SHA.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: causa de HTTP 401 bancario y ensayo V4

- Run 46152019567 acreditó autenticación, provisión sintética, alta de cuenta y revocación; depósito A devolvió 401. JWT emite claim id (sub es nombre de usuario); ambas controladoras bancarias consumían NameIdentifier. Usar exclusivamente id de identidad autenticada y conservar RBAC/tenant; actualizar regresiones de identidad inválida, ausente y no autenticada.
- Agregar regresión MySQL A/B de cotización/pedido, clave idempotente compartida por empresas, rechazo cruzado e identidad fiscal tenant. Incorporar migración exacta V4 al gate Oracle y ensayo de respaldo cifrado sobre copia loopback, con huellas históricas y esquema/relaciones. Ninguna escritura del ensayo sobre Aiven QA. No afirmar cierre ni desplegar hasta resultados.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: reapertura bancaria, identidad fiscal y propiedad de documentos comerciales

- Reapertura explícita de la última conciliación completada, conservando movimientos y observaciones de la versión histórica; serialización por cuenta y rechazo de otra conciliación activa. Regresión del agregado.
- Emisión de factura y presentación de su marca desde Empresa/ConfigEmpresa autorizada, sin importar identidad ni contactos globales. Se conserva el snapshot fiscal histórico.
- V4 aditiva para cotizaciones, pedidos, reservas y preparaciones: propiedad nullable histórica sin inferencia, filtros y validación de escritura, FKs compuestas, idempotencia de pedido y numeración de reserva por empresa. El endpoint de conversión ahora delega al servicio transaccional de pedidos y exige permiso Crear además del Confirmar existente.
- Migración V4 no aplicada: exige gates de compilación, modelo Oracle, ensayo con respaldo QA e integridad A/B antes del único despliegue. Checkout público y cobro integral todavía no certificados. No hay cambios en DEV, MAIN, credenciales ni Skills.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: corrección de fixture bancaria y cobertura de transferencias/ajustes

- Run 46149839595: Scope Lock y fiscal A/B SUCCESS; bancos falló antes de crear cuentas por ausencia de banco activo. Proveer institución claramente sintética, única y revocada al finalizar sólo si el catálogo QA carece de banco activo. Conservar datos históricos y no modificar bancos preexistentes. No sustituye alta real de instituciones.
- Ampliar las comprobaciones físicas A/B para transferencia de dos partidas, replay/conflicto, rechazo cruzado y ajuste idempotente; relanzar sólo bancos contra runtime 7676febf, preservando equivalencia de código y los cinco gates causales. Reapertura, integración comercial e identidad fiscal siguen abiertas. Sin cambio de runtime, esquema ni despliegue; no afirmar certificado hasta resultado causal.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: pruebas autenticadas dirigidas de bancos y fiscal

- Se incorpora prueba secuencial de bancos y fiscal A/B sobre runtime 7676febf. Fixtures únicos, revocación al finalizar, conservación de documentos/ledger, sin pagos ni mensajes externos. Bancos: cuentas, depósitos idempotentes, importación/replay, coincidencias cruzadas/propias, cierre y registro de retiro/comisión/interés. Fiscal: promociones diferenciadas A/B, impuestos de compra y venta, precio autorizado, rechazo de referencias cruzadas, snapshots e historial persistidos, reintentos y edición posterior de reglas, factura interna vinculada. No afirma cobertura de reapertura, transferencias, ajustes, identidad legal de factura, UI bancaria, pasarela de pago ni checkout; permanecen abiertos. No se certifica por publicar pruebas.
- Defectos de integración pendientes de intervención: la reapertura bancaria llama Anular sobre Completada (prohibido por el agregado); checkout público sólo cotiza sin persistir pedido y Cotizaciones/PedidosVenta no figuran en la propiedad comercial V1–V3; VentaService.Confirmar usa identidad global EmpresaConfiguracion para cabecera de factura en lugar de Empresa/ConfigEmpresa tenant. No abrir escritura pública ni relajar alcance para certificar. Sin cambios de runtime o esquema en este changeset.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: cierre de galerías y conteos A/B; avance bancario

- CIERRE QA-FN-05 de los hallazgos 1, 3 y 4: 46148606964 SUCCESS, HEAD fb71af95, jobs 140990003477 (galería A) y 140990003135 (conteos A/B), con Scope Lock y equivalencia de runtime PASS; B previamente SUCCESS en 46148255441/job 140988945744. Runtime 34dc85f4 en Render LIVE dep-dc5d2m6c6qcc738kp8kg y Vercel READY HxY3Rk9qXJkrLyE5wNYZ3H6iSeTm; diff de runtime vacío y cuatro gates causales SUCCESS.
- Galerías A/B: original exacto 15 MiB y rechazo +1 byte API/UI, hidratación, multipart real WebP de 562 bytes, HTTP 200, imagen persistida, readback MySQL y revocación. Acuses DELETED Render A: API 5D8FE492CAAB97CCD5F4FC50B79E49865345D88C77C7E74CB1C4FF6115918BCA a las 13:15:35 UTC; UI 819DC7E85E9B19F3A373F5DBDA95EF64F773192472A95503816CDFC642AE51D5 a las 13:15:55 UTC. B: API 52613B72F5187D70D6B74EC5E25D640BDE730D11139AB6D5780650EF5177F4A8 y UI 3DAAF515040D0EE04C54CA1D6C0B1BBF33E4A91F147E55ACC00CE694A4727B9A, 13:12:32/55 UTC. Operaciones base A/B certificadas en 46086662617. Retirar los hallazgos del registro activo.
- Conteos: alta/edición/listado/detalle A/B, rechazo de referencias ajenas y operador sin permiso, inicio idempotente con igualdad física, cierre incompleto HTTP 400 sin mutación, captura individual/lote, rechazo lote cruzado, cierre/aprobación, ajuste borrador idempotente A, diferencia cero B, cancelación y rechazo de cancelación aprobada, stock inalterado, auditoría y revocación PASS. Mantener QA-FN-03 para flujos no cubiertos; no afirmar confirmación de ajuste ni mutación de stock por esta prueba.
- Se publica la corrección bancaria preparada en 6f70dfae, junto a su regresión real MySQL. No se declaran aprobadas sus nuevas pruebas antes de la ejecución causal. Permanecen conciliaciones/movimientos, aplicación fiscal, checkout/pedido/cobro y QA-PERF-AUTH (capacidad concurrente, no certificada por ejecución serial).

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: materialización del agregado de conciliación bancaria

- Corrección acotada en repositorio: cargar movimientos y matches persistidos para lecturas operativas y paginadas, conservar filtros empresariales, incluir Borrador/EnProceso y rechazar múltiples conciliaciones activas sin seleccionar arbitrariamente. Regresión MySQL en contextos nuevos A/B, saldos, lectura del periodo y ambigüedad con rollback. Sin cambios de contrato, esquema, permisos o arquitectura.
- Pendientes: ejecutar CI causal y prueba funcional QA de importación, coincidencias, cierre/reapertura, ajustes y consistencia de operaciones bancarias. La reapertura actualmente intenta anular un periodo completado, prohibido por el agregado; no modificar esa semántica contable en este changeset. No certificar por inspección.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: certificación residual B y corrección de higiene

- Job 140988945744 de 46148255441 SUCCESS sobre runtime 34dc85f4: original PNG exacto 15 MiB y rechazo +1 byte por API y navegador, hidratación, multipart real WebP 562 bytes, HTTP 200, una imagen persistida y readback MySQL. Limpieza y revocación PASS. Render devolvió CLOUDINARY_DELETE_RECEIPT DELETED para las dos referencias hash del job (API 52613B72F5187D70D6B74EC5E25D640BDE730D11139AB6D5780650EF5177F4A8 y UI 3DAAF515040D0EE04C54CA1D6C0B1BBF33E4A91F147E55ACC00CE694A4727B9A) a las 13:12:32 y 13:12:55 UTC. B queda certificado en este alcance; A sigue pendiente.
- Ejecución 46148527624: el job A pasó Scope Lock, pero git diff --check rechazó un espacio final introducido en la nueva entrada del changelog. Se retira exactamente ese espacio y se mantiene el preflight completo. Relanzamiento serial exclusivo de A y conteos; no se repite B ni se cambia runtime. La causa de rendimiento concurrente continúa abierta.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: aislar certificaciones funcionales de saturación concurrente

- Cuatro gates de 34dc85f4 SUCCESS (46147483039, 46147483121, 46147483056, 46147483089); 2535/2535 pruebas backend; Vercel READY HxY3Rk9qXJkrLyE5wNYZ3H6iSeTm y Render LIVE dep-dc5d2m6c6qcc738kp8kg, SHA exacto. Scope Lock y esquema aprobados.
- Ejecución 46148255441: los jobs gallery-a, conteos fallaron al autenticar. Render registró tres AuthController.Login 200 de 29701,5 / 27800,9 / 31875,8 ms a las 13:11:54 UTC; proxy con timeout 30000 ms devolvió 502. Se conserva el presupuesto de timeout y la autenticación; se fija max-parallel: 1 y se relanzan únicamente los jobs cuyo fallo fue comprobado. No se reejecutan los gates generales aprobados, no se cambian servicios ni esquema. Incidencia de capacidad QA-PERF-AUTH abierta, sin atribuir la causa interna a BCrypt sin medición. No se certifican operaciones que no llegaron a ejecutarse.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: certificación residual separada por empresa y rechazo transaccional

- Se retoma el commit 34dc85f4, con Scope Lock y regresión de hidratación/guardado de galerías aprobados. El workflow residual fija este SHA y comprueba sus cuatro ejecuciones causales SUCCESS y equivalencia del runtime antes de abrir fixtures.
- Se separan las pruebas de galería A y B en jobs independientes para que una incidencia no oculte la evidencia de la otra empresa. Se espera GET real de galería, versión física, nombre de categoría e input habilitado antes de seleccionar. Se mantiene prueba del original exacto y +1 byte, optimización, multipart, lectura persistida y referencia hash para acuse Cloudinary. Los conteos conservan pruebas cruzadas A/B y exigen HTTP 400 en cierre incompleto/cancelación prohibida y cabecera sin mutar. No se certifica por anticipado.
- Se conserva evidencia anterior del acuse DELETED de A e idempotencia física A; el cierre definitivo depende de los resultados de los nuevos recorridos y sus acuses. Sólo fixtures QA; sin cambio de runtime, esquema, dependencias, arquitectura, autoridades o automatizaciones.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: corrección causal de cierre de conteo y guardado de galería

- Ejecución 46146904827: idempotencia física A aprobada; cierre incompleto devolvió 500. Render confirmó InvalidOperationException de ConteoInventario.Cerrar, sin persistencia de cierre. Application traduce exclusivamente las reglas del agregado durante transiciones/captura a BusinessRuleException; middleware existente devuelve 400. Pruebas de contrato HTTP, aprobación/cancelación inválidas, ausencia de persistencia y propagación de errores de repositorio.
- Galería A: frontera API y selección de originales en UI aprobadas; guardado HTTP 200 con FormData sin selección acreditada y UPDATE de Version sin imágenes. El formulario permitía seleccionar mediante input oculto antes de hidratación y la prueba no esperaba habilitación de la carga. Se bloquea el input y el handler mientras carga, conserva selección/version durante la escritura y valida respuesta completa antes de cerrar. Pruebas de hidratación diferida y respuesta incompleta. La hipótesis de carrera debe verificarse en la nueva certificación real; no se afirma causa exclusiva sin evidencia.
- Cloudinary: acuse DELETED correlacionado con el hash emitido por job 140984844056 a las 12:56:16 UTC, recurso sintético A. Render LIVE cf3b75c8, Scope Lock y gates generales previos aprobados. No se declara borrado físico A/B ni cierre integral. Sin cambios de schema, contrato HTTP público, rutas, roles, dependencias o arquitectura. El workflow dirigido debe relanzarse tras CI y despliegues del nuevo SHA.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: diagnóstico causal de certificación residual y verificación de acuses

- Ejecución 46145919035: job 140981847436 acredita API frontera exacta y +1 byte A, selección navegador A; falla guardado UI. Render registra actualización de versión de galería sin carga acreditada. Se evita interceptar multipart del mismo origen en Chromium, se observa FormData real sin alterar payload y se exigen respuesta, cabeceras, tamaño, imagen persistida y lectura DB. Se añaden marcadores de etapa sanitizados; la causa de transporte deberá confirmarse con la nueva ejecución. No se relajan aserciones.
- Job 140981847235 acredita altas/edición/listado/detalle, RBAC y aislamiento A/B e inicio A; falla comparación textual de fecha. Se exige precisión física datetime(6), lectura SQL previa/posterior idéntica (fecha, actor, actualización y estado), equivalencia UTC de GET/reintento y primera respuesta dentro de un microsegundo. No se certifica mutación o idempotencia por un HTTP 200.
- SHA cf3b75c8: cuatro gates generales SUCCESS (46146006802, 46146006839, 46146006755, 46146006753), Scope Lock PASS, Vercel QA SUCCESS; se solicitó Render QA dep-dc5csg4ipgvc73bt5jvg. Se registran referencias hash de imágenes sintéticas para correlación independiente del acuse CLOUDINARY_DELETE_RECEIPT DELETED. No se certifica borrado por ausencia lógica. Sin cambios de runtime, esquema, permisos o arquitectura en esta intervención de pruebas.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-28 — QA: despliegue causal y pruebas residuales dirigidas

- GitHub QA `1d0a81c937c57d1846cab3b9c1a59e91e76cdf42`: cinco Quality Gates SUCCESS (46112132394, 46112132356, 46112132405, 46112132326, 46112132330), Scope Lock aprobado, 77/77 regresiones visuales y 5/5 integración MySQL. Vercel QA READY CwVvJyDysxAY4DN47ZgNSr178Cdu y Render QA personal LIVE dep-dc5clbou01pc73899tm0 el 2026-11-28T12:38:31Z, SHA exacto. No se cambió esquema ni configuración.
- Se incorpora workflow residual específico: originales PNG válidos de 15 MiB y +1 byte por API directa y navegador A/B, optimización multipart y persistencia; conteos A/B con fixtures propios, listado/detalle/edición, estados, captura individual y lote, accesos cruzados, ajuste borrador idempotente, auditoría y stock inalterado. Revocación de autoridades sintéticas; se conserva historial. No se certifica por publicar pruebas. El borrado físico Cloudinary permanece abierto (DestroyAsync no comprobaba resultado). No se repiten modales ni gates generales sin cambio causal.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: certificación causal de modales y galerías; bloqueo empresarial de conteos

- Certificado `0c01a0b91840116dc422d445e3238cb988b400e5`: 46086662625 (77/77 visuales, higiene y backend), 46086662622, 46086662624 y 46086662617 SUCCESS. Vercel personal QA READY `LMnwjP3zAqAW3ytKSv6av1wigEL4`, alias QA y SHA confirmados; Render personal LIVE `dep-dc4qgl3l550s73abc590`, SHA `dea277293408751b1b49416a8164e1392e80a483` comprobado antes y después. Job 140797707168: modales de envío A móvil/B escritorio, payload específico/predeterminado exacto HTTP 200, CRUD, historial, cancelación, protección, operador y selector cruzado, revocación PASS. Retirado hallazgo QA-UI-01 de costos de envío.
- Job 140800692445: QA_GALLERY_OPERATIONS_AB y QA_GALLERY_LIVE_CERTIFICATE PASS; cinco imágenes, sexta/archivo inválido rechazados, reordenamiento, versión, persistencia, locators QA por empresa, referencias cruzadas, auditoría, retirada lógica y limpieza/revocación. El propio log marca QA_GALLERY_PHYSICAL_DELETE_NOT_CERTIFIED; se retiran sólo las operaciones acreditadas. Límite individual de 15 MiB del commit padre pendiente de CI/Render y pruebas causales; eliminación física permanece pendiente.
- Inventario: ConteoInventarioRepository exige autoridad privada empresarial verificada para bloqueo HTTP, sin fallback a autoridad de lectura/pública; consulta SQL parametrizada incluye EmpresaId e Id y utiliza índice propietario V3 existente antes de FOR UPDATE. Contextos offline explícitos conservan su contrato. EF query filters, claves, RBAC y esquema sin cambios. Integración MySQL desechable V3 añade detalles propios, consulta/bloqueo A/B bajo contención de la fila extranjera, ausencia de autorización, permiso sólo lectura/público, transacción requerida y rechazo de escritura de variante ajena por aplicación y FK. Pendiente CI, Render y recorrido autenticado completo; no certificar por el diff. Sin cambio de infraestructura ni migraciones.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: coherencia del límite individual de galerías de categorías

- Límite exclusivo de categorías: 15 MiB por original y 15 MiB agregados por solicitud, margen multipart existente de 16 MiB. Se añade contrato explícito tenant-aware para carga de galerías, sin fallback al contrato genérico. Productos y perfiles conservan su límite de 10 MiB.
- Sanitización mantiene firma, extensión/MIME, dimensión 4096 y 16 megapíxeles, lectura acotada al máximo real y recodificación. Sólo para galerías, se reduce a 800 px antes de Cloudinary, en coherencia con la transformación existente; se mantiene el aislamiento por carpeta de empresa/entorno y la optimización del navegador. No se cambian esquema, API pública, permisos ni dependencias.
- Regresiones dirigidas: PNG válido de 15 MiB con metadata saneada, rechazo de un byte adicional, 10 MiB de productos preservados, reducción proporcional exclusiva de galería y llamada al contrato tenant-aware específico. Certificación de compilación, Render y pruebas vivas pendiente. La eliminación física de storage es otra intervención; no se acredita con este cambio.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: desacoplar simulación de tarifas de la serialización HTML

- Evidencia `3d8fa34`: 46038630927/46038631193/46038630924 SUCCESS; Vercel QA READY, alias confirmado en el despliegue equivalente `b0cc65cf`. Run 46038873000/job 140641174152: preflight PASS, autenticaciones A/B, alta/tabla/detalle/edición/estados A PASS, fallo `SHIP_SIMULATE_SPECIFIC_NATIVE_FORM_A` antes del POST, revocación PASS. No demuestra un fallo del resolver ni fuga empresarial; galerías omitidas.
- El simulador toma los cinco valores desde las referencias explícitas de sus controles, valida el formulario reactivo y conserva las guardas de empresa activa, generación de consulta y ciclo institucional. Se elimina la dependencia de FormData sólo en el simulador; el editor aprobado no cambia. Regresión reproduce una ciudad visible sin serialización por nombre y sin evento input. En vivo se exige marcador de contrato, modal listo, alta con cuerpo y respuesta exactos, payload y tarifa específica/general correctos y pertenencia empresarial. No se reduce la cobertura funcional.
- Workflow dirigido usa el SHA del propio cambio, espera de forma acotada los tres gates generales ya disparados y el status Vercel del SHA exacto, mantiene equivalencia de backend y entorno QA. Galerías sólo después de modales A/B. Sin cambios de API, datos, seguridad, esquema ni cuentas; rollback por revertir el changeset. Cierre funcional pendiente de evidencia causal.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: ejecutar certificación dirigida sólo después de los gates causales

- Corrección `3d8fa34a564bb10e36115f3e48c5243599aaa9ef` publicada. Scope Lock aprobado, Vercel personal READY `5H35aWotSzhG8KXucB9MJiGk5v2H` con alias QA. Certificación viva general 46038630924 SUCCESS; compilación/pruebas 46038630927 y rutas 46038631193 aún en ejecución al registrar evidencia.
- Workflow de modales/galerías reanclado al SHA causal: consulta de sólo lectura y espera acotada de los tres runs exactos, aborto si cualquier resultado no es success, comprobación de equivalencia de código y despliegue, sin relanzar gates generales. Prueba real A/B de formularios con captura nativa y diagnóstico seguro; galerías sólo si ambos recorridos aprueban. No se altera código de aplicación, RBAC, datos ni otros entornos. Pendiente resultado; no cerrar sin evidencia.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: captura nativa del formulario institucional de tarifas

- Run 46038088429, job 140638534346: Scope Lock/equivalencia PASS, alta, tabla, detalle, edición, desactivación y activación A PASS; HTTP 200 en simulación específica, fallo en comparación del request con la ciudad introducida (`SHIP_SIMULATE_SPECIFIC_REQUEST_A`); revocación PASS. Galerías no ejecutadas. No se acredita todavía fallo de resolución ni fuga empresarial.
- Guardado y simulación toman los valores actuales de los controles nativos nombrados del formulario enviado y sincronizan el modelo reactivo antes de validar. El contrato de empresa verificada, validaciones, modal institucional y API se conservan. Campos/controles ausentes impiden la operación. Pruebas visuales reproducen autofill sin evento input en monto y ciudad; diagnóstico vivo distingue formulario, payload ausente/vacío/distinto/JSON inválido, sin imprimir datos. Corrección pendiente de compilación y certificación viva. Sin cambios de backend, datos, infraestructura o permisos.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: reanclar certificación viva de modales y galerías al frontend aprobado

- QA manual autorizada. `1bebff6e03ab325551c0f5e9726a971ed84d516a`: gates 46034010499/46034010450/46034010434 SUCCESS, Scope Lock PASS, 77 pruebas visuales aprobadas (modales 1280/390/320), Vercel personal READY y alias QA asociado. Render personal LIVE `dea277293408751b1b49416a8164e1392e80a483`; diff backend/render vacío.
- Corregido workflow residual que fijaba el padre y la evidencia anterior: referencia al frontend causal, comprobación de equivalencia, status Vercel, SHA Render, Scope Lock; prueba autenticada móvil A y escritorio B por cambio causal de ambos formularios, y sólo después galerías. Los scripts mantienen los controles de identidad QA, RBAC, persistencia, cancelación y revocación.
- Galerías: verificación del PublicId y URL persistidos bajo el prefijo QA de la empresa, retirada lógica comprobada, limpieza independiente de todos los fixtures incluso si uno falla. Borrado físico Cloudinary y límite individual de entrada pendientes; las imágenes públicas de categorías no equivalen a archivos privados. No se cambia aplicación, esquema, secretos ni entornos ajenos. Cierre pendiente de evidencia de ejecución y atestación de deployments posterior.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: estabilizar formularios institucionales de costos de envío

- Evidencia: 46032724646 (simulación B) y 46033343350 (edición B) fallaron; revocación de fixtures correcta. Render QA mostró actualización de auditoría sin cambio observado de monto. No se acredita aún la causa definitiva ni una fuga empresarial.
- Alta/edición y simulación: un solo formulario nativo contiene título, cuerpo y acciones; controles y submit habilitados después de afterOpened, con referencia al modal vigente. Cambios de cobertura invalidan resultados y respuestas anteriores. No se modifica API, permisos, esquema ni reglas tarifarias.
- Regresión visual en tres viewports ahora exige escritura del monto decimal, consulta con dos coberturas, contenido exacto del request y cancelación sin mutación. Prueba viva distingue entrada, HTTP, request y respuesta de edición. Cierre condicionado a CI, Vercel y nueva certificación funcional A/B; galerías siguen pendientes.

## 2026-11-27 — QA: aislar el fallo de simulación de envío en escritorio B

- Run 46032724646, job 140620325518: recorrido móvil A completo PASS; escritorio B pasó alta, tabla, detalle, edición, desactivación y activación, falló `SHIP_SIMULATE_B` con `ASSERTION_OR_RUNTIME`. Revocación de fixtures PASS; galerías omitidas por dependencia. El marcador original no identifica todavía tarifa específica frente a predeterminada ni prueba una fuga empresarial.
- Se conserva evidencia A, se repite exclusivamente escritorio B con referencias A de igual cobertura creadas por API. Se comprueba cuerpo, HTTP, entorno, ID, nombre, monto, presentación y selección específica/predeterminada por separado. Ante un fallo de simulación se contrasta la selección del servidor con persistencia y pertenencia B antes de revocar fixtures, sin imprimir datos de usuario. Galerías se ejecuta sólo si B aprueba. No se modifica la lógica comercial ni se relajan aserciones; diagnóstico causal pendiente.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: certificación causal de modales y galerías A/B

- Confirmados 46030826299, 46030826280 y 46030826511 SUCCESS para `c269caf7a8f95abc637bc37c4ae3ebb550faac78`, Scope Lock aprobado, Vercel personal QA READY para ese SHA y Render personal QA LIVE para `dea277293408751b1b49416a8164e1392e80a483`. Regresión visual institucional aprobada; queda ejecución autenticada dirigida.
- Nuevo gate secuencial de pruebas vivas: modales de envío primero y galería de categorías después, sólo sobre QA, usando identidades sintéticas independientes, verificación de la versión causal, permisos, rechazo A/B y limpieza de fixtures. Galerías: alta, cinco PNG válidos, lectura, orden persistido, versión obsoleta, seis fotos y contenido inválido rechazados, referencias ajenas, retirada, auditoría y revocación de accesos. No se cambia la aplicación ni se aplica migración; la retirada lógica no acredita por sí sola el borrado físico de Cloudinary. Certificación pendiente de resultados y atestación posterior de despliegues.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: modal institucional de costos de envío y nuevos requisitos de trazabilidad

- Render personal QA LIVE `dep-dc4qgl3l550s73abc590` y Vercel personal QA READY `dpl_A7uLF3hV6ngfbFEVv6ShzddPGc6k`, SHA `dea277293408751b1b49416a8164e1392e80a483`; cuatro gates 46027530182/46027530517/46027530252/46027530434 success. Límite de 15 MB publicado; operación real de galerías sigue pendiente.
- Costos de envío: crear/editar, simulador e historial usan `modalInstitucional`, cabecera y pie Material, cuerpo con scroll interno, cierre explícito y foco restaurado. Activación/desactivación y eliminación requieren confirmación; guardas de contexto y duplicación, errores del editor dentro del modal, respuestas tardías de simulación/historial descartadas. Se conserva API, permisos, tabla y semántica comercial. Regresión Playwright 1280/390/320 y adaptación de selectores vivos; ejecución y despliegue por certificar.
- Requisitos del propietario registrados en pendientes QA: galerías selectivas de instalaciones/registros físicos e historial comercial por entidad, sin duplicar auditoría ni documentos. No se implementan ni certifican en este changeset.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: límite de 15 MB para galerías de categorías

- Orden expresa del propietario: sólo `qa`. El selector admite originales JPG/PNG/WebP de hasta 15 MiB por foto; se mantiene la optimización de 750 KiB por foto (máximo cinco) para atravesar el proxy existente. El contrato agregado de la galería en API pasa de 4 a 15 MiB; multipart de 16 MiB con margen para metadatos. La validación profunda compartida conserva su límite por archivo de 10 MiB y sus controles de contenido; el navegador transmite imágenes optimizadas. No se amplían otros módulos, no cambian permisos, esquema ni cuentas de infraestructura.
- Regresiones dirigidas: frontera de 15 MiB agregados, rechazo de un byte adicional antes de subir/persistir, validación de originales y presupuesto optimizado. QA CI incorpora prueba frontend. Certificación de ejecución y despliegue pendiente; no se retira QA-FN-05 ni la operación viva de galerías.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: cierre funcional vivo de checkout y administración de envíos

- Run 46022223048 SHA 180fe8ed81d816278a24087ee73a436244e0e0eb, success 2/2, jobs 140584469500 checkout escritorio y 140585814172 envíos A/B. Scope Lock y esquema V3 exacto aprobados en ambos: 29 propietarias + galería, 52 relaciones, 12 claves, 10 triggers, historial 112. Readiness Render/proxy aprobado. Móvil ya acreditado por checkpoints del job 140574278095, run 46019247592. Escritorio: bootstrap, vacío, hidratación, cero, pago, sin cobertura, restablecimiento, totales, geometría y canal seguro; 10 HTTP 200 en contexto/validación; QA_V3_CHECKOUT_DESKTOP_CERTIFICATE=PASS, QA_V3_CHECKOUT_BROWSER_REAL_QUOTE=PASS, QA_CHECKOUT_FIXTURES_REMOVED=PASS. Stock no mutado comprobado. WhatsApp no configurado, tarjeta deshabilitada; no se certifica pedido/cobro ERP.
- Envíos: QA_V3_UI_SHIPPING_AB=PASS, QA_V3_SHIPPING_UI_DEFAULT_CERTIFICATE=PASS y QA_V3_SHIPPING_DEFAULT_AB=PASS: móvil A/escritorio B, login, estado vacío, tabla, creación, detalle nombre/monto, política modal, edición, desactivar/activar, simulación, historial, cancelar eliminación, eliminar lógicamente; predeterminada persistida única activa A=0 y B=37.25, fallback, protección de desactivar/eliminar, integridad, operador y encabezado ajeno rechazados; QA_FN05_ENVIO_FIXTURES_REVOKED=PASS. Empresas de prueba aisladas, no se alteraron tarifas comerciales reales.
- Render personal workspace SOLQARYN dep-dc4ocp8u01pc73eq2tlg LIVE 77ca9b08b971566218d3a705d69a8f30bdeec9ab; Vercel personal solqaryn_qa dpl_5jAQ6cGHc4gbV7eX6nV56RrpE6aK READY 180fe8ed81d816278a24087ee73a436244e0e0eb, alias solqarynqa-nu.vercel.app verificado. Diff de runtime vacío (sólo QA/CI/docs). Retirados checkout visual, envíos y predeterminada, readiness/despliegue y reintentos del registro activo; permanecen dependencias funcionales y pedido/cobro ERP. Se conserva certificado de nueve catálogos del job 140568205262. No repetir pruebas aprobadas ni DDL. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: evidencia móvil y corrección dirigida de escritorio/detalle

- Run 46019247592, e4add6fdcc0258bda4225889df993d546fd19e9b: job 140574278095 certificó checkpoints móviles completos (cotización real cero/pago/sin cobertura/restablecimiento y seguridad de canal), escritorio hasta sin cobertura; timeout CHECKOUT_RESTORE_PAID_API_DESKTOP, sin estado HTTP por el predicado anterior. Job 140577266327 acreditó login A/B/operador, tabla/creación A y apertura de detalle; EXPECTATION en SHIP_DETAIL_CONTENT_A. Esquema exacto V3 y limpieza/revocación aprobados. Se conserva el certificado de catálogos job 140568205262; no repetir.
- Causa comprobada en el arnés: locator has con selector anidado del propio diálogo no puede resolver dt dentro de cada div. Locator relativo, comprobaciones separadas de título, solo lectura, nombre y monto; política de cierre intacta. Se exige tabla refrescada tras eliminar y protección UI de predeterminada. Checkout: prepararCheckout solicita primero productos/contexto, luego checkout/validar; la espera sólo de HTTP 200 ocultaba el estado del primer POST y posibles errores del segundo. No hay registros de la solicitud en las consultas Render/Vercel; no se atribuye el timeout a BD ni se afirma 429. Diagnóstico por respuesta y requestfailed sanitizado, espera de ambos POST, un reintento sólo si HTTP 429 observado respetando ventana y sin eludir limitador. Ejecuta únicamente escritorio (móvil ya acreditado) y envío A/B; no cambia runtime, DTO, RBAC, datos ni esquema.
- Vercel personal dpl_9MLZfbAmx3DVcEd5FzBq2qbk3K2o READY, alias QA verificado, SHA e4add6fdcc0258bda4225889df993d546fd19e9b equivalente a runtime 77ca9b08b971566218d3a705d69a8f30bdeec9ab. Registro actualizado sin declarar aprobación de retry. WhatsApp no configurado; integración persistida ERP y dependencias operativas siguen abiertas. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: CRUD V3 certificado y corrección causal de dos pruebas visuales

- Revisado run 46016571272 SHA 11089e1a84715dbdc83dcaca8522dc0eb8cac148: job 140568205262 success, QA_V3_CATALOG_CRUD_AB=PASS, QA_V3_CATALOG_LIVE_CERTIFICATE=PASS, QA_FN05_ENVIO_FIXTURES_REVOKED=PASS; nueve catálogos, CRUD, estados, eliminación lógica y controles A/B, relaciones fiscales/comerciales, membresía de pagos lectura sin escritura. Se retira este alcance del registro activo y no se repite el job.
- Fallos 140565110297 CHECKOUT_BOOTSTRAP_MOBILE y 140565972919 SHIP_DETAIL_A; ambos acreditan esquema V3, readiness Render/proxy, limpieza; envíos también acreditó login A/B/operador y tabla móvil. El log anterior sólo registra etapa, no aserción exacta. Se identifican dos contradicciones del arnés con el código: TiendaIdentidadPublicaDto no incluye id, StorefrontIdentidadService conserva id base 0; modalInstitucional fuerza disableClose:true, ConsultaRegistroDialog expone Cerrar. Se corrigen las expectativas sin cambiar DTO/API, permisos, UI ni base de datos; se comprueba contenido exacto, Escape no cierra y botón Cerrar sí; se añaden checkpoints y categoría de fallo sanitizada. Se conserva aislamiento y limpieza.
- Render personal dep-dc4ocp8u01pc73eq2tlg LIVE 77ca9b08b971566218d3a705d69a8f30bdeec9ab; Vercel personal dpl_AXdryE1ugZMVprRnfLTUWfFfVE7d READY 11089e1a84715dbdc83dcaca8522dc0eb8cac148, alias QA verificado. Diff de runtime vacío entre ambos. Nuevo workflow dirigido sólo a los dos jobs fallidos; conserva preflight de seguridad/esquema antes de fixtures. Sin nuevo DDL ni despliegue manual. Integración persistida checkout-pedido/cobro ERP sigue pendiente, no se inventa aprobación. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: cierre físico V3 y validación funcional dirigida

- QA manual autorizado; commit causal 77ca9b08b971566218d3a705d69a8f30bdeec9ab. Se verificó GitHub Actions 46002652072 (respaldo recuperable 15198239259, restore 138 tablas, historial 111 a 112, 29 propietarias + galería, 52 relaciones, 12 claves naturales, 10 triggers, todas las filas históricas/IAM preservadas, cero sesiones concurrentes antes de DDL) y 46002652115 (auditoría independiente exacta, cero escrituras). No repetir DDL.
- Render personal workspace SOLQARYN servicio srv-dc3390c0916s73fi7q30, dep-dc4ocp8u01pc73eq2tlg LIVE sin mantenimiento solicitado; Vercel personal solqaryn_qa dpl_2FPNhbZ24HAwkQrBxuwEjThwK9kR READY, dominio QA previamente verificado, ambos SHA 77ca9b08b971566218d3a705d69a8f30bdeec9ab. Scope Lock aprobado en la aplicación y auditoría. Sin cambios runtime ni infraestructura.
- Cierre documental del alcance físico: Categorias, Marcas, Modelos, Colores, Tallas, TipoClientes, MetodosPago, CategoriasGalerias, Descuentos, DescuentoCategorias, DescuentoClientes, DescuentoProductos, DescuentoRoles, HistorialUsoDescuentos, VentaDescuentos, Impuestos, ImpuestoCategorias, ImpuestoClientes, ImpuestoOperaciones, ImpuestoProductos, ImpuestoProveedores, HistorialAplicacionImpuestos, VentaImpuestos, CompraImpuestos, ConteosInventario, ConteoInventarioDetalles, MatchesConciliacion, CuentasBancarias, ConciliacionesBancarias y MovimientosEstadoCuenta.
- Se añade workflow causal de certificación V3 en entorno vivo: navegador Chromium móvil/escritorio con API real, cotización y totales, invalidación por cobertura, envío gratuito/costo, fallback y canal externo no ejecutado; administración de tarifas y predeterminada A/B, cancelación y borrado lógico, permisos, auditoría y revocación; CRUD A/B de nueve catálogos, vínculos y lectura de pagos por membresía sin ampliar escritura. Fixtures exclusivos del run y sin secretos en logs. Pruebas publicadas no equivalen a aprobadas.
- Brecha funcional comprobada: TiendaController expone checkout/validar, no creación de pedido ERP; StorefrontPedidoService conserva recibo sessionStorage; configuración de tarjeta tiene endpoint null y allowlist vacía. Mantener pendiente integración de pedido/cobro ERP, sin activar pagos/mensajes ni proveedor externo por inferencia. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: preparar aplicación única V3 autorizada

- Propietario autoriza explícitamente aplicación y despliegue exclusivos de QA en workspace SOLQARYN personal. Render servicio srv-dc3390c0916s73fi7q30, repo y rama qa, autoDeploy=no, LIVE previo 7ef2a818. HEAD documental 22616299 equivalente a 0eac4c71 certificado. Sin cambios al runtime ni a las migraciones EF.
- Workflow nuevo one-shot ligado al padre exacto, cinco ejecuciones causales verdes, Scope Lock, binding Aiven QA exacto, mantenimiento 503 real antes de respaldo y DDL, backup cifrado verificable y publicado, restore local y ensayo EF V3 exacto con modelo sin drift, comparación de datos e IAM de todas las tablas y cero otras sesiones visibles antes de aplicar, preservación posterior y esquema exacto V1/V2/V3. Se mantiene auditoría V1/V2 existente y se añade rama V3 que normaliza sólo el delta autorizado. Plan de recuperación: no reintento automático de DDL, retener backup y mantener bloqueo de tráfico hasta diagnóstico/recuperación; no colapsar propietarios ni borrar datos.
- El estado de migración y despliegue permanece pendiente de evidencia; no se certifica por publicar workflow. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: certificación causal de catálogo de pagos, fixtures, rutas e aislamiento V3

- HEAD causal 0eac4c71c4001bae79e57f0f764d9c148c00d22f, QA exclusivamente. Cinco ejecuciones SUCCESS: barrido 45998425303, CI 45998425291, propiedad comercial MySQL A/B 45998425272, Oracle EF10 lectura 45998425295, certificación viva 45998425276. Scope Lock aprobado job 140503600416; stack Angular 22.2.1/Zone 0.16.3, .NET 10, EF 10.0.12/Oracle 10.0.9 verificado. Backend 2516/2516, 0 fallos, 0 omitidas (140503600538); MySQL integración 5/5, 0 fallos, 0 omitidas y snapshot EF sin drift (140503599767). Incluye nuevos casos de filtro de membresía sólo lectura, rechazo de autoridad de escritura, empresa ajena, cabecera inválida, método/usuario no autorizado, aislamiento A/B y ausencia de scope.
- Barrido 150 rutas x 16 viewports: jobs 140503599944 (320/360/375/390), 140503600400 (412/414/430/480), 140503600391 (768/1024/1280/1440), 140503600504 (1920/2048/2400/2560), cada uno 5/5 pruebas (cuatro recorridos completos y catálogo), retries=0, 42/42 fixtures acreditados; en los cuatro logs catalogue count=5, sameId=1, matchingCode=1, matchingName=1, activeTypes=["boolean"], activeTrue=5, exactMatch=1, QA_PAYMENT_METHOD_IDENTITY=PASS. La aserción final exige PASS en cada ruta sin FAIL ni NOT_RUN. Certificados autorización del catálogo de pagos, selector de factura, dependencias comerciales, preparación independiente de costeo y barrido local. No equivale a probar el cobro real o todas las mutaciones de todas las pantallas.
- Oracle job 140503599464 acredita Aiven QA 8.4.11, V2 (31 tablas, 53 FK compuestas, 15 claves naturales, 3 claves V2, baseline preservada, cero escrituras). Ensayo V3 45943025718/job 140321384393: restore 138 tablas, historial 111, filas exactas; V3 EF 29 tablas + galería, 52 relaciones, 12 claves naturales, 10 triggers, historial 112, histórico preservado, cero escrituras en origen. Comparación de 3a02d834 a 0eac4c71: sin cambios de migración, modelo físico o manifest; CI confirma sin drift. No hay artefacto de respaldo persistente en el run de ensayo; obtener respaldo fresco recuperable antes de aplicación.
- Vercel, conexión personal: proyecto solqaryn_qa, prj_BIjoIFQz2oSHCosjj7lcc5blck9E, deployment dpl_Wce6quBjkpxVdYCjVLLxP5WqVT26 READY, SHA causal, rama qa, Node 24.x. Smoke 140503600004: QA_AVAILABILITY_AND_DB_PROBE=PASS y DEPLOYED_SHA_VERIFICATION=REQUIRED_SEPARATELY. Render personal devuelve dos workspaces (My Workspace y SOLQARYN), exige confirmación explícita y no devuelve un workspace seleccionado. No se selecciona otro entorno ni se inicia migración/deploy con este bloqueo. Backend LIVE anterior es última evidencia histórica, no verificación nueva. V3 física, backend LIVE y cierre funcional integral siguen pendientes.
- Actualizado registro activo para retirar hallazgos certificados y preservar exclusivamente alcance pendiente. Cambio documental, sin modificar runtime, workflows, permisos, datos, infraestructura, DEV ni MAIN. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: corregir autoridad de lectura del catálogo de pagos V3

- Evidencia de 12254931: CI 45997027916 y smoke 45997027889 SUCCESS; Scope Lock job 140498881007. Barrido 45997027884: los cuatro grupos registran catálogo activo count=0 tras POST y GET por ID válidos. Causa en código: MetodosPagoController.GetActivos no materializa empresa autorizada, a diferencia de GetById/Create con RequierePermiso; QaCommercialOwnershipModel.Scope<MetodoPago> excluye correctamente todas las filas sin autoridad. Las 24/42 fixtures restantes y selectores vacíos de recepciones/devoluciones derivan del bloqueo comercial; costeo devuelve 400 porque confirmación de venta no inicializó configuración activa.
- Reparación runtime API/Infrastructure: filtro GET de membresía vigente y contexto de lectura separado, limitado a los dos lookups operativos de métodos/bancos. Verificar header estricto o membresía única, comprobar pertenencia real y liberar marcador al terminar. No conceder permiso administrativo ni escritura, no sustituir JWT/RBAC de operaciones financieras, no modificar filtro EF de propiedad ni aceptar cabecera como autoridad. Pruebas del filtro (operador, empresa ajena/ausente, cabecera inválida, verbo/usuario no autorizados) y regresión MySQL A/B del repositorio real con marcador sólo lectura, ausencia de scope y rechazo de escritura. Mantener fixture exacto de método y controles de navegador; inicializar configuración legacy de costeo en MySQL desechable por API canónica y comprobar su ID en política.
- Cambio localizado a lookup autenticado y ámbito de lectura, sin cambios de DTO, migraciones, modelo físico, datos activos, grants, dependencias o topología. Requiere nueva evidencia de backend, A/B y barrido del SHA causal, además de gates automáticos existentes. Si alguno falla no certificar ni aplicar V3. Revertir por commit normal si procede, sin reescritura de historia. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: corregir fixture de pagos y acreditar identidad del catálogo

- HEAD b187e2c5: compilación/pruebas 45995549982 y smoke vivo 45995549631 SUCCESS; Scope Lock propio aprobado job 140493922838. Barrido 45995549350 falla en 16/16 por «Falta método de pago empresarial acreditado» en /facturas/1/pagos. Los cuatro logs imprimen GET /metodos-pago/activos HTTP 200, fixture no acreditado y 42/42 rutas preparadas: el nombre se asignaba antes de la lectura de verificación y se reutilizaba tras el fallo. Esto es un defecto de la preparación, no evidencia de una carrera de animación.
- Crear un método exclusivo con código/nombre únicos por API autenticada, dentro de MySQL desechable QA; validar respuesta de creación, lectura individual persistida y exactamente una coincidencia de ID/código/nombre/activo booleano en catálogo. Sólo entonces publicar identidad y usar código para ventas/compras; factura de pago exige snapshot de nombre y saldo positivo. Transportar identidad tipada en manifest de la ruta de pago; browser verifica la misma identidad y opción, conservando controles de apertura, geometría, errores y cierre. Diagnósticos limitados a tipos, conteos y coincidencias; sin headers, respuestas completas ni secretos.
- No se ha observado el payload previo que incumplió el contrato; la corrección elimina el uso de estado parcialmente inicializado y ambigüedad de nombre/legacy, no presume corregida una eventual discrepancia de API hasta ejecutar CI. Sin modificaciones de runtime, API/DTO, EF, RBAC, datos activos ni despliegues; no cambiar workflows, 150 rutas ni 16 viewports. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA: barrido de pagos de factura, readiness y evidencia del navegador

- HEAD 4ac02ff3: compilación/pruebas 45993880249 y smoke vivo 45993880242 SUCCESS; Scope Lock propio de QA aprobado en job 140488278258. El único fallo impreso en cada uno de los 16 viewports de 45993880266 es el panel de método de pago de /facturas/1/pagos; no es limpieza, build ni readiness general. La corrección anterior de tipo cliente y modales ya no aparece como fallo.
- La habilitación del select no acredita opciones renderizadas: el componente usa carga asíncrona de métodos y bancos, normaliza el valor y también puede dejar el control habilitado tras catálogo vacío/error. El E2E ahora espera y comprueba las dos respuestas reales del navegador, el método activo del fixture, el valor renderizado, la interacción con el trigger y la relación aria-expanded/aria-controls con el panel. Conserva opción persistida, geometría, cierre y errores fatales. La hipótesis de carrera de render requiere validación causal; no se declara resuelta la ruta hasta nueva evidencia.
- Sólo E2E/documentación, sin API/DTO, dependencias, migraciones, IAM, secretos, datos activos, runtime ni configuración de despliegue. No sleeps, retries, mocks, exclusiones ni reducción de las 150 rutas y 16 viewports. QA exclusivamente; workflows que se activan automáticamente por paths conservan su configuración. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-27 — QA-FN-05: ensayo EF V3 aprobado; reparar fixtures y sincronización E2E

- Evidencia de 3a02d834: 45943025718/job 140321384393 SUCCESS (restore 138 tablas, 111 migraciones; V3 exacta ensayada, 29 tablas propietarias + galería, 52 FKs, 12 claves naturales, 10 triggers, historial 112, datos históricos preservados, cero escrituras en origen). 45943025729/job 140321384431 SUCCESS (5/5 MySQL y modelo/snapshot EF). Backend 2506/2506 y Scope Lock SUCCESS en 45943025726/jobs 140321384592 y 140321384625. Oracle EF10 y smoke vivo 45943025747/45943025798 SUCCESS sobre esquema/runtime anterior, no certificación desplegada V3.
- Dos workflows rojos investigados mediante logs y artefactos 15173701779 (matriz de rutas) y 15173444115 (trace de modal). Barrido: 404 en tipo cliente ID 1, registro legado no acreditado por empresa; la fixture crea y relee un tipo editable por API autenticada. Factura/pagos: flecha del select visible antes de que el catálogo asíncrono habilite el combobox; exigir control de registro, habilitación y opción del método activo persistido; mantener mediciones geométricas y todos los fallos. Modal Nueva venta: el siguiente click sucede aproximadamente 30 ms después de Cancelar, antes de afterClosed; esperar desmontaje del diálogo y desbloqueo de acción, también en confirmaciones anidadas. Sin sleeps, retries nuevos, exclusiones ni supresión de errores. Conservar 150 rutas y 16 viewports. Añadir motivo al fallo impreso. Las etapas de limpieza no causaron los fallos.
- Alcance exclusivo de pruebas E2E y documentación; sin cambios de runtime, API/DTO, capas, modelo EF, migraciones, IAM, secretos, registros activos, frontend productivo ni configuración Render/Vercel. Revalidar los dos gates afectados; preservar evidencias aprobadas por equivalencia. MAPA_ARQUITECTURA: SIN_CAMBIO. V3 definitiva y despliegue pendientes de aprobación causal.

## 2026-11-26 — QA-FN-05: reparar gates V3 y arranque fiscal sin debilitar aislamiento

- Gobernanza manual QA sincronizada en 08c7e5c8, Scope Lock propio SUCCESS 45942798382. No cambios DEV/MAIN. Fallos 45940652987 NETSDK1004 (NuGet restore explícito), 45940652920 dos aserciones obsoletas de índices (ahora verifican unicidad por empresa y preservación de claves de almacén), 45940652935 readiness (seed fiscal global incompatible con guard de escrituras HTTP sin empresa). Seed fiscal sólo en contexto interno offline, por empresa activa persistida, con bloqueo transaccional y sin alterar/recrear decisiones fiscales existentes; nuevas pruebas de separación A/B y rechazo del contexto HTTP. Bootstrap restringido a QA loopback provisiona empresa sintética y catálogos antes de arrancar API; diagnóstico PID/readiness sin secretos. Se amplía gate MySQL a regresión de seed fiscal. No modificación de esquema V3 candidato ni de registros de QA activo, IAM, API/DTO o frontend. Los nuevos gates deben aprobar antes de aplicar V3 con respaldo verificable y desplegar Render QA. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA: sincronizar gobernanza manual autorizada por el propietario

- Se incorpora en QA la versión instalada de la Skill que separa QA_MANUAL_OWNER de DEV_AUTOMATION; referencia arquitectónica alineada con Angular 22.2.1/.NET 10/EF 10.0.12/Oracle 10.0.9 reales. Autorización explícita en conversación para QA exclusivamente. Se conserva Scope Lock sin modificaciones y se añade un gate dirigido de identidad/stack propio de QA. Se conserva registro/allowlist QA sin ampliar fuentes; DEV, MAIN, runtime de automatizaciones, IAM, código funcional, esquema y despliegues intactos. Pendiente resultado del gate de sincronización. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA-FN-05: cotización viva aprobada e integración candidata EF V3

- Run 45939713972/job 140310970218 SUCCESS sobre Render personal LIVE `7ef2a818` y proxy Vercel QA: cotización cero/pagada/sin cobertura, importes servidor, producto/variante ajenos y stock, fixtures retirados. No pedido/cobro ni cambios a registros comerciales existentes. Retirado ese control del registro.
- Implementación candidata EF V3 basada en ensayo 45938932953: 26 tablas originales + galería y tres dependencias necesarias de cadena bancaria, 52 FKs compuestas incl. galería, 12 claves naturales, filtros nominales, guard de escritura y relación polimórfica de impuestos, guard de almacén en conteo y movimientos de sucursal, provisión explícita de catálogos canónicos por empresa sin modificar legado, migración EF y snapshot, pruebas MySQL causales. Sin cambio API/DTO/frontend, IAM, DEV/MAIN o infraestructura. No aplicada a MySQL QA ni desplegada: CI y ensayo exacto pendientes. No declarar cierre integral. MAPA_ARQUITECTURA: SIN_CAMBIO de capas; extensión de persistencia dentro del contrato existente.

## 2026-11-26 — QA-FN-05: ensayo físico V3 acreditado y certificación pública dirigida

- Run 45938932953/job 140308486206 SUCCESS: 138 tablas/111 migraciones restauradas, 48 reglas de borrado revisadas, 26 tablas + galería, 49 FKs propuestas, 11 claves únicas, preservación de datos, A/B de descuentos/impuestos/galería y desvinculación de categoría sin perder owner. Cero escrituras al origen durante ensayo. No acredita todavía integración EF/aplicación ni migración en vivo. Nuevo gate checkout exclusivamente QA, sin cambios funcionales: autoridad pública existente inequívoca, productos/variantes/existencia/tarifas sintéticos efímeros con prefijo único, cotizaciones 0/37.25, fallback o ausencia, importes no confiados al cliente, referencias cruzadas y stock; limpieza en finally; no altera registros existentes, IAM, configuración pública, órdenes o pagos. Resultado vivo pendiente. Sin cambio DEV/MAIN, infraestructura ni arquitectura.

## 2026-11-26 — QA-FN-05 V3: corregir reglas de borrado del ensayo residual

- Run 45938083314/job 140305818010 FAILURE exclusivamente en preflight de FK Productos→Categorias: SET NULL legítimo en la FK simple. Scope QA, MySQL 8.4.11, backup cifrado, restauración 138 tablas/111 migraciones y verificación V2 PASS; cero escrituras al origen. Se revisan las 48 reglas del manifiesto, incluidas las cinco FK opcionales Productos→catálogos: conservar FK simple original y crear FK compuesta de tenant con RESTRICT, nunca SET NULL sobre EmpresaId; mantener CASCADE/RESTRICT revisados en las demás. Verificar acciones originales UPDATE/DELETE, reglas compuestas, rechazo A/B, borrado lógico y desvinculación opcional explícita conservando propietario. Nuevo ensayo causal sólo en restauración desechable; no altera backend activo, datos históricos, permisos, DEV/MAIN ni infraestructura. Cierre integral y migración V3 real pendientes. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA-FN-05: cierre parcial del CRUD autenticado de tarifas

- GitHub Actions 45937765762/job 140304821910 SUCCESS: scope propio de QA, equivalencia causal de Render `7ef2a818`, esquema V2 31 tablas/53 FKs, readiness Render/proxy, login A/B/operador, CRUD, cobertura ausente, tarifa cero, lecturas/escrituras cruzadas, historial, soft delete y revocación completa de las autoridades sintéticas PASS. Render LIVE verificado por API personal después del run. Se conservaron los registros de auditoría y las identidades de prueba desactivadas; no se cambió IAM existente. QA exclusivamente; sin nueva migración, deploy o cambios DEV/MAIN. Prueba viva de predeterminado e interfaz y checkout público aún pendientes. Ensayo físico residual V3 45938083314 en curso. Actualizado registro oficial sin declarar cierre integral. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA-FN-05: ensayo fisico candidato V3 sobre copia restaurada

- Alcance exclusivo QA. Manifest residual de 26 tablas con columna nueva, una galeria conservada con referencia verificada nullable para legado, 48 relaciones compuestas adicionales y 11 claves naturales por empresa. Ensayo sobre respaldo transaccional cifrado restaurado en MySQL loopback desechable, conservacion de hashes de columnas originales, IAM, conteos y FKs, casos SQL A/B de galeria, descuento e impuesto. No aplica DDL al origen ni crea marcador EF. Los controles de aplicacion, filtros, referencias polimorficas, provisiones de catalogos, snapshot y nueva migracion permanecen pendientes. Evidencia causal pendiente; sin cambios de runtime, DEV, MAIN ni infraestructura. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA-FN-05: prueba viva dirigida de tarifas

- Autorizacion expresa exclusiva QA del propietario. Render personal LIVE 7ef2a818; Vercel personal READY 4b5bf096 (equivalencia de codigo funcional). Nuevo gate ejecuta Scope Lock propio de QA, verifica equivalencia de fuentes desplegadas, esquema V2 y CRUD/aislamiento A/B de envios con identidades sinteticas y revocacion en finally. Sin cambio de runtime, migraciones, DEV, MAIN, infraestructura o IAM existente. Resultado pendiente hasta logs y verificacion Render posterior; no declara cierre de checkout publico ni propiedad residual. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-11-26 — QA-FN-05: evidencia de checkout y alcance residual posterior a V2

- Checkout 4b5bf096: backend Release 2505/2505, 0 fallos/omitidas (45901564836 job 140188323253); MySQL A/B público/privado y EF snapshot PASS (45901564759 job 140188323100); verificador físico V2 PASS 31 tablas/53 FKs y 0 escrituras (45901564812 job 140188322773). Corrección estática ae78ccc6: lint PASS, regresiones visuales todavía en ejecución. Frontend Vercel READY 4b5bf096; Render QA todavía LIVE 54ece720, bloqueo de confirmación workspace. No declarar certificación viva de tarifas o checkout.
- Registro residual conserva las 22 candidatas originales pendientes tras las cuatro V2; 6 catálogos, 7 descuento, 9 impuesto. Añade clasificación explícita de MetodosPago (4 filas, mutación por RBAC empresarial), CategoriasGalerias (una relación legacy sin propietario), ConteosInventario/Detalles y MatchesConciliacion como dependencias adicionales. Se constató bypass IgnoreQueryFilters sin nombre en cuatro catálogos; pendiente corrección conjunta con propiedad/guardas y ensayo. No se alteran esquemas ni filas, IAM, DEV/MAIN, infraestructura o Tasks. Scope Lock DEV 86c4ec13 SUCCESS. Actualización documental exclusiva QA; no repetir CI por este registro.

## 2026-11-26 — QA-FN-05: alineación de la salvaguarda estática del checkout

- Run 45901564836 job 140188322975 FALLÓ exclusivamente en lint estático Fase 6 por literal de llamada previa sin cobertura; TypeScript y controles anteriores PASS. Se exige ahora la llamada tipada con referencias + cobertura, invalidación al editar, distinción tarifa nula/cero, coherencia de subtotal + costo y vencimiento UTC; se conservan todas las restricciones previas. Los escenarios de envío faltante/cambio y total no cero se etiquetan QA visual para que el gate existente los ejecute realmente. Sin modificación funcional del checkout, backend, esquema o infraestructura; CI causal frontend pendiente. Scope Lock DEV 86c4ec13 job 140176890384 SUCCESS.

## 2026-11-26 — QA-FN-05: cotización pública de envíos

- Checkout público consume CostoEnvioService.ResolverAsync con contexto de tienda verificado por middleware y fecha UTC del servidor. Entrada sólo cobertura, no importe, ID, tenant o fecha arbitraria; salida importe nullable (sin tarifa no equivale a cero), nombre y total. Vencimiento limitado por vigencia de tarifa. UI consulta cobertura, invalida la cotización cuando cambia, impide continuar sin tarifa válida, distingue subtotal y total e incluye costo en WhatsApp y recibo sin guardar ubicación. Proveedor de pago configurado recibe cobertura sin habilitar nuevos cobros; no crea pedido ni reserva ERP. Se mantienen pendientes certificación de proveedor real, integración transaccional y despliegue.
- Regresiones backend (cobertura, monto cero o positivo, vigencia), aislamiento público A/B MySQL con denegación de escritura y exclusión legacy/ajena, E2E de importes y recibo. Requiere CI causal. No cambia esquema, migraciones aplicadas, datos, IAM ni infraestructura. Scope Lock DEV 86c4ec13 job 140176890384 SUCCESS; referencias SKREF-10/11 originales consultadas. Rollback por revert del changeset sin tocar V2. QA exclusivamente.

## 2026-11-26 — QA-FN-05: certificación física V2 y verificador de esquema vigente

- Run 45897167191 job 140173823374 SUCCESS: QA_COMMERCIAL_V2_LIVE_MIGRATION, IAM_IDENTICAL y ROWS_PRESERVED PASS; 31 tablas, 53 FKs compuestas, 15 claves naturales, 3 únicas V2, 111 migraciones; respaldo cifrado/restore verificado. Seis gates exactos 9f521e7f SUCCESS (45896589305, 45896589376, 45896589396, 45896589314, 45896589320, 45896589342). V1 histórico sólo manual (1f55e887). Gate de solo lectura selecciona verificador exacto V2 cuando existe su marcador; preserva V1 y baseline como estados históricos, sin relajar huellas ni modificar migraciones. ApplyMigrationsOnStartup sigue false.
- Render QA servicio srv-dc3390c0916s73fi7q30, workspace SOLQARYN tea-dc32ubgm7kps73cvkoi0, rama QA, autoDeploy no, LIVE 54ece720; requiere confirmación explícita de workspace para despliegue. Vercel QA READY 1f55e887. Sin cambios en aplicación, datos, esquema, DEV/MAIN, roles ni Tasks. Scope Lock DEV 86c4ec13 job 140176890384 SUCCESS. QA-FN-05 abierto; quedan las operaciones y estructuras residuales indicadas en el registro. Rollback por revert de este ajuste documental/CI, sin Down ni reejecución V2.

## 2026-11-26 — QA-FN-05: gestión de tarifas existente completada para certificación

- La ruta /costos-envio ya existía; se incorpora al menú Facturación y contrato de navegación bajo Facturacion.Administrar. Nuevo GET costos-envio/administracion evita utilizar una API legacy sin aislamiento: no habilita altas o cambios hasta recibir listado de la autoridad nueva. Formulario sin monto fijo, cobertura, fecha/hora local convertida a UTC, monto, prioridad, estados, detalle, filtros, simulación, historial paginado, avisos de ausencia de predeterminado y scroll propio de tabla. Respuestas no se aplican si cambia empresa verificada. No se modifica el cálculo comercial ni se configura una tarifa real por inferencia.
- V2 preparada con índices de soporte FK de KPI antes de sustituir las claves únicas. Rehearsal aislado desde backup cifrado de QA, verificación de IAM/filas, snapshot, prueba A/B MySQL y normalización exacta de topología; gates todavía pendientes. V1 y ApplyMigrationsOnStartup=false intactos. Checkout público actual sólo valida catálogo/subtotal: integración de cotización y flujo de pedidos aún pendiente, no declarada resuelta. Catálogos, impuestos/descuentos, métodos de pago y galería continúan pendientes. Cambio QA autorizado, sin migración viva ni deploy manual todavía.

## 2026-11-26 — QA-FN-05 residual, fase de propiedad V2 y autoridad de tarifas

- Preflight 45892541537 SUCCESS, 26 candidatas sin EmpresaId (una tarifa legacy sin propietario); no se reabre V1. Nueva migración V2 20261126211000 para CostosEnvio, DashboardKpiConfiguraciones, MovimientosFinancieros y RevisionesFinancieras: cuatro columnas nullable, cuatro claves de owner, tres unicidades por empresa, cinco FKs compuestas para referencias de tarifa y fuentes financieras. Contrato V1 inmutable; sin atribución, borrado, cambio de IAM ni DML histórico. La galería existente y los catálogos con semillas/relaciones requieren fase separada y revisión de propietarios. No habilitar startup migrations; Render QA sigue manual.
- CostosEnvioController delega toda operación a servicio existente: cobertura, vigencia, prioridad, importe, resolución y CRUD, serialización por empresa, unicidad física del predeterminado, auditoría estricta en transacción y consultas bajo scope. Se conserva cálculo de venta y snapshots de factura, sin cambiar fórmulas. Predeterminado de cobertura general y no se permite retirar el actual sin reemplazo; tarifas históricas sin owner no se heredan. El menú y checkout serán abordados con su evidencia causal, sin duplicar el componente.
- Alcance transversal: modelo EF, snapshot Oracle, contrato físico fresco, pruebas/rehearsal requeridos; no se ha aplicado V2 en QA ni desplegado Render. Rollback: revert de aplicación antes de aplicar y respaldo cifrado verificado después; no Down que colapse unicidad. Scope Lock DEV d74287e0fca554bb4af2ead624f2497a3c55f250 job 140167841066 SUCCESS, referencias SKREF-10/11 originales consultadas. QA exclusivamente; sin modificaciones DEV/MAIN, usuarios ni Tasks.

## 2026-11-26 — QA-FN-05 residual: inventario físico previo a expansión de propiedad

- Preflight nuevo, no repetición de V1: lista fija de catálogos, reglas/historial de impuestos y descuentos, KPI, fuentes financieras, configuración, suscripciones e IAM (metadatos solamente); descubre tablas dependientes por FKs y cuantifica referencias de hijos con propietario a padres sin owner compatible. Lee sólo conteos, nombres de columnas/índices y restricciones; no extrae valores de filas. Sesiones MySQL READ ONLY, TLS, identidad exacta QA y baseline 110/V1 exigidos, sin DDL/DML, no atribuye registros ni ejecuta migración. MetodosPago, identidades, roles, permisos, planes y membresías requieren clasificación distinta de propiedad, no asumir propiedad por aparecer en inventario. Resultado del inventario no equivale a certificación funcional.
- Commit de aplicación causal anterior 19af145d conserva sus gates; workflow nuevo sólo se activa por su fichero, sin relanzar gates independientes. Scope Lock DEV fff9a9c67f8e1d774606302e4a65606cbf01af43 job 140156354697 SUCCESS. No modifica aplicación, esquema, DEV/MAIN, infraestructura, usuarios o automatizaciones. QA-FN-05 sigue abierto; rollback documental/CI por revert.

## 2026-11-26 — QA-FN-05 residual: autoridad de identidad compartida y divulgación en dashboard

- Revisión exacta QA 0ca56cd1: RequierePermisoAttribute marca empresa autorizada después de validar grants; UsuarioScopeService.ObtenerActualAsync ignoraba esa autoridad y proyectaba Usuario.RolId. DashboardService/KPI y repositorios de compras/ventas consumen dicha proyección. En contexto previamente autorizado, utilizar exclusivamente membresía vigente; ante revocación o mismatch devolver null, nunca fallback. Compatibilidad informativa sin marcador intacta, JWT/grants/datos sin cambios.
- Dashboard.Ver entregaba costo de adquisición en DTO de alertas y variantes pese a ocultar valoraciones agregadas al operador. Aplicar la misma convención de restricción 0m sólo a costos de la alerta; conservar precio, cantidad, DTO y entidad. Nuevos casos de identidad compartida A/B, cabecera discordante, revocación, contexto inexistente, costos admin/operador y ausencia de llamadas financieras admin en operador. CI pendiente, sin certificar.
- Bloqueos residuales: V1 no incluye categorías/marcas/modelos/colores/tallas/tipos de cliente, impuestos/descuentos, DashboardKpiConfiguraciones ni MovimientosFinancieros/RevisionesFinancieras. Repositorios de catálogo consultan por ID sin owner y algunos omiten todos los filtros. DEV contempla estas tablas en CommercialTenantRemainingModules/OwnershipGraphExpand/TaxDiscountExpand; QA requiere expansión aditiva separada, revisión de consumidores, claves y relaciones y ensayo sobre copia. No inferir propiedad ni certificar saldos globales. Sin cambios de esquema, datos, permisos, frontend, contratos HTTP ni DEV/MAIN; rollback por revert. Scope Lock exacto DEV fff9a9c67f8e1d774606302e4a65606cbf01af43 job 140156354697 SUCCESS; SKREF-11 original/pin consultado. Impacto transversal exige CI causal. QA-FN-05 abierto.

## 2026-11-26 — QA-FN-05: certificación desplegada y cierre documental del alcance probado

- Run [45889767338 / job 140149235603](https://github.com/solqaryn/Solqaryn/actions/runs/45889767338/job/140149235603), SHA 269edac18224b6df9e17d0c2f6b6ee12c4e95536, rama qa, SUCCESS (20:19:37 UTC). Se inspeccionaron logs y pasos: regresión Chromium PASS; 27 tablas, 48 FKs compuestas, 15 claves naturales, baseline preservado; 18 exportaciones API A/B de usuarios/roles/auditoría CSV/XLSX/PDF y denegaciones cruzadas; 6/6 archivos reales descargados e inspeccionados; recorridos autenticados A escritorio 1440 y B móvil 390, dashboard/productos/clientes/proveedores/usuarios/roles/permisos/auditoría/configuración/reportes. AUDIT_TAB_B, AUDIT_CONTENT_B, AUDIT_OVERFLOW_B, REPORTS_B, PLATFORM_READONLY, OPERATOR_REPORT_MENU_DENIED y AUTHENTICATED_ROUTES PASS. Autoridad global API, CRUD de empresa fixture, denegaciones tenant/operador/anónimo, identidad/tema públicos inmutados, revocación y limpieza PASS. Marcadores terminales FINAL_RUNTIME, FINAL_REVOKE, FINAL_CLEANUP y FINAL_REPORT_PLATFORM_UI PASS. Se cierra el fallo de navegación anterior y la certificación de los escenarios definidos; sin datos ni credenciales en este registro.
- Atestación posterior con conexiones personales: Vercel solqaryn_qa dpl_CfDysNotFq2nk18LA9wBLAU8N4Lb READY, alias solqarynqa-nu.vercel.app, SHA 17a6a4295530f0f5b16626c77daa680952edc766; Render QA dep-dc48ppbl550s738hjq70 LIVE SHA 54ece72064137f9e47307a3e5873285c7fc97355. Comparación Git de ambos con 269edac1: únicamente arnés/workflow/documentos QA, sin diferencias de aplicación. CI 45885943600 SUCCESS, job 140136672757 2499/2499 pruebas no integración, 0 fallos/omitidas y NuGet directo/transitivo sin vulnerabilidades conocidas; job 140136673042 npm audit general y producción 0 vulnerabilidades, lint/build/regresiones SUCCESS. Otros gates 45885493893, 45885493733, 45885943624, 45885943692 y 45883190610 SUCCESS; no se repiten.
- Evidencia acumulada previa: 45883190610 verifica causalmente marcadores administrativos 45872602673 (restablecimiento propio, nuevo JWT, contraseña anterior rechazada, denegaciones sin grant, ajena y compartida, auditoría, limpieza; el fallo posterior de creación de producto no invalida esos marcadores), comercio 45878868796 y numeraciones/suscripciones/dashboard 45879941637. Conserva alcance de casos probados, no acredita estados o acciones adicionales. Preflight final conserva cuarentena: Productos 1 legacy sin propietario, ProductoVariantes 1, Clientes 1; ninguna atribución ni mutación de filas legacy.
- Se retiran exclusivamente del registro activo los hallazgos acreditados, incluido el cierre documental de los cuatro controles solicitados. Se mantiene QA-FN-05 residual para estados/acciones/perfiles explícitamente no ejercitados y el resto del registro intacto. No se afirma cierre integral de la plataforma. Scope Lock DEV exacto 0db5c3d13d68fb0c865372b53fdcf7494986c5bb job 140145178706 SUCCESS; Skill canónica y versiones coinciden. Cambio documental exclusivo QA; sin cambios a aplicación, API, datos, secretos, infraestructura, DEV, MAIN ni automatizaciones. Rollback documental por revert de este commit; no requiere nuevo CI de aplicación.

## 2026-11-26 — QA-FN-05: regresión reproducida de paginación y escenarios independientes

- Run 45888152368 job 140143915756: 18 exportaciones API y 6/6 archivos descargados inspeccionados PASS; escritorio y roles móvil PASS; fallo localizado AUDIT_TAB_B. Regresión aislada Chromium real del arnés: un clic y centro recortado no bastan; nuevo helper con paginación progresiva, punto visible hit-tested, clic físico y selección ARIA verificada. Escenarios controlados anterior/fallo, progresivo, centro recortado con paginador agotado, inaccesible fail-closed y escritorio PASS; blob local verificado ced055896c1d4a7e4195855c71d5a39f58748fe9. No equivale a PASS del sistema desplegado.
- Separar A/B, plataforma y operador para obtener evidencia independiente incluso ante fallo móvil; código de razón saneado; cualquier fallo conserva exit code no cero; contenido de archivos y revocación/limpieza siguen obligatorios. Scope Lock DEV 0db5c3d13d68fb0c865372b53fdcf7494986c5bb job 140145178706 SUCCESS; skill y versiones coinciden. Sin cambio en runtime, API, MySQL, permisos ni automatizaciones. Cierre pendiente run exacto y atestación de despliegues. Rollback: revertir este changeset QA.

## 2026-11-26 — QA-FN-05: corrección dirigida del recorrido autenticado y evidencia de archivos

- Run 45886681601: 18 exportaciones API A/B y autoridad global PASS, seis descargas Chromium PASS; fallo posterior en navegador etiquetado erróneamente como DOWNLOAD_B_PDF. Hipótesis causal: pestaña Material recortada por paginación móvil; la prueba usa paginador real sin clic forzado, valida selección, tablas propias/ajenas y scroll local por panel. Etapas de roles, auditoría, plataforma y operador diferenciadas.
- Inspección de los seis archivos aun si falla una etapa posterior; cualquier archivo ausente/inválido o fallo UI sigue siendo fatal. No se publican contenidos, PII ni secretos. Sin cambio de aplicación, esquema, RBAC, despliegue ni DEV/MAIN; workflow dirigido con SHA de runtime previamente certificado 54ece72064137f9e47307a3e5873285c7fc97355. Cierre pendiente del nuevo run y atestación de despliegues. Rollback: revertir exclusivamente este changeset QA.

## 2026-11-26 — QA-FN-05: certificación real de exportaciones, plataforma y navegador

- Backend 2499/2499 PASS run 45885943600 job 140136672757 y esquema Oracle read-only 45885943692 PASS. Runtime 54ece72064137f9e47307a3e5873285c7fc97355; Render QA dep-dc48ppbl550s738hjq70. Se conserva auditoría autenticada ya aprobada run 45883190610.
- Probe dirigido comprueba tres tipos de reportes en CSV/XLSX/PDF A/B, integridad y contenido de archivos, denegaciones cruzadas, operador y anónimo. Catálogo de plataforma append-only de cinco permisos canónicos, sin modificar grants anteriores. Prueba de autoridad global con identidad desechable, CRUD de empresa de prueba, revocación y lectura separada; no escribe identidad ni tema global. Navegador real desktop/móvil, login, rutas de administración y catálogos, configuración y descargas; evidencia de contenido sin publicar PII, capturas, tokens ni archivos. Limpieza acotada a fixtures.
- Sin cambios de aplicación, migraciones ni automatizaciones. Ejecución condicionada a atestación externa del SHA desplegado. Scope Lock DEV 6dd92a5c06f2a0e85f9faf4ba6a6257721d86abe job 140136683840 PASS. Referencias originales SKREF-10/11 consultadas. Cierre pendiente de evidencia causal y comprobación posterior de despliegues.

## 2026-11-26 — QA-FN-05: regresión histórica de autoridad de empresas

- Run 45885493703 job 140135048384: Release compila, 2493/2497 pruebas PASS; cuatro fallos N61G esperaban CONFIGURACION empresarial en mutaciones de directorio raíz. Nuevo contrato requiere CONFIGURACIONPLATAFORMA y gate explícito de plataforma; no modificar runtime ni conceder permisos.
- Se conserva prueba fail-closed y se amplía a ocho casos: lecturas tenant, dos lecturas plataforma y cuatro mutaciones plataforma; exige módulo, acción, ámbito, autorización y ausencia de acceso anónimo. Validación pendiente CI del nuevo SHA; exportaciones reales y UI pendientes de despliegue.
- Scope QA exclusivo; DEV 80303459e87747d83c8f4d5195fe0311702fd980, job 140131696626 PASS. Sin cambios a backend productivo, frontend, esquema, usuarios, roles, secretos, DEV, MAIN ni automatizaciones. Rollback por revert.

## 2026-11-26 — QA-FN-05: separar identidad global y administración raíz del tenant

- Backend de reportes 2482/2482 PASS, Release y NuGet aprobados run 45884648305 job 140132331070; la validación viva de reportes sigue pendiente.
- Nuevo permiso ConfiguracionPlataforma con catálogo separado, sin grants ni asignaciones automáticas, autorización sólo por UsuarioRolesPlataforma activo y permiso explícito de ámbito Plataforma. Seed empresarial conserva matriz empresarial y no concede grants cruzados; catálogo de plataforma se registra solamente en inicialización autorizada. No se cambian grants originales, roles ni usuarios.
- Legacy identidad/logo/tema: escrituras globales requieren gate de plataforma; GET privado global también. Lecturas públicas de login y colores sin cambios. Directorio empresarial sólo devuelve empresa autorizada, GET ajeno 404; administración raíz crea/edita/activa/desactiva/lista por autoridad global independiente. Auditoría genérica distingue marca de plataforma de marca empresarial.
- Configuración UI: capacidades verificadas por API antes de mostrar controles globales, tarjetas tenant conservadas, raíz usa rutas plataforma. Regresiones de autoridad, catálogo sin elevación, directorio y contrato de rutas. Pendientes CI, Render, Vercel, prueba viva con identidad temporal y recorridos UI. Sin migración física ni cambios de automatizaciones.
- Scope QA exclusivo; Scope Lock DEV 80303459e87747d83c8f4d5195fe0311702fd980 job 140131696626 PASS. Cambios DEV concurrentes no trasladados. Rollback por revert.

## 2026-11-26 — QA-FN-05: ajustar fixture PDF a autoridad efectiva

- Run 45884147779 job 140130555350: 2481/2482; regresiones nuevas de reportes aprobadas. Prueba histórica N58DExportPdfServiceTests generaba PDF sin contexto autorizado y ahora recibe rechazo correcto. Fixture incorpora exclusivamente marca interna de tenant autorizado; conserva las aserciones de PDF real y formato inválido. Sin modificar runtime ni relajar controles. Pendiente rerun del nuevo SHA. Scope Lock DEV 80303459e87747d83c8f4d5195fe0311702fd980 job 140131696626 PASS; cambios concurrentes DEV no trasladados a QA.

## 2026-11-26 — QA-FN-05: cierre auditoría viva y aislamiento reportes administrativos

- Run 45883190610 job 140127330537 SUCCESS: auditoría A/B, operador 403, anónimo 401, registros reales por propietario/ámbito, filtros/paginación, rechazo cruzado y limpieza PASS. Render dep-dc48c46q1p3s73d7nq30 LIVE 242628b6, Vercel 71c2027f READY. CI 2480/2480, auditoría NuGet, barrido, propiedad comercial y Oracle read-only aprobados.
- Reportes administrativos: controlador exige administrador de membresía vigente; servicio filtra usuarios por membresías, rol efectivo, catálogo/grants de empresa y registros de auditoría antes de materializar, incluyendo exportaciones. Guard frontend exige administrador efectivo en ruta auditoría. Pruebas regresivas de no contexto, roles/usuarios compartidos e inactivos, exclusión cruzada/legacy/plataforma y CSV. Pendiente CI y prueba viva de reportes. No alterar datos originales, migraciones ni dependencias.
- QA solamente, Scope Lock DEV 434137171eb94cd9cde4521d01b31c4d55ca868c job 140120558850 PASS. Configuración global y recorridos autenticados de interfaz aún pendientes. Rollback por revert.

## 2026-11-26 — QA-FN-05: prueba viva de auditoría empresarial dirigida

- Backend 242628b6b502f8ab79858fb43801448a5daa917f: compilación Release, auditoría NuGet y 2480/2480 pruebas aprobadas (45882381618 job 140124619338), Render dep-dc48c46q1p3s73d7nq30 LIVE. Probe dedicado a auditoría: conserva operador B con grant explícito para demostrar 403, crea identidad administrativa B adicional exclusiva del run, autentica A/B, genera eventos reales mediante PUT de configuración tenant y verifica dueño, ámbito, origen, filtro cruzado y paginación. Limpieza conserva auditoría y revoca/retira identidades propias; sin alterar usuario/roles existentes.
- El gate verifica exactamente el diff de cuatro archivos de auditoría, CI del SHA desplegado, y logs anteriores de IAM, comercio, secuencias, suscripciones y dashboard. Full sigue disponible. No repetir mutaciones ya certificadas; no declarar cierre hasta resultado y comprobación externa de Render. Reportes administrativos y configuración global permanecen separados y requieren remediación real.
- QA solamente; Scope Lock DEV 434137171eb94cd9cde4521d01b31c4d55ca868c job 140120558850 PASS; sin cambios de aplicación, migraciones, dependencias, DEV, MAIN ni automatizaciones. Rollback por revert.

## 2026-11-26 — QA-FN-05: autorización y propiedad de auditoría

- Run 45879941637 job 140116448932: numeraciones/suscripciones/límites/dashboard A/B y limpieza PASS, auditoría B 403 por rol no administrativo. Inspección adicional: AuditoriaController usaba claim de administrador; AuditoriaRepository consultaba sin EmpresaId; AuditoriaService genérico no atribuía el tenant.
- API: exige rol administrativo efectivo de membresía en empresa marcada por gate RBAC, no claim global. Infrastructure: exige contexto autorizado y filtra EmpresaId + ámbito Empresa antes de contar/paginar; no incluye legacy o plataforma. Application: registra propiedad/ámbito/origen exclusivamente desde autoridad verificada; no toma header bruto. Conserva logging sin tenant para eventos no atribuidos. No cambia DTO, rutas, interfaces públicas existentes, datos históricos ni esquema.
- Regresiones dirigidas: administrador efectivo, operador y ausencia de membresía/gate, cabecera discordante, conteo/paginación A/B, registros legacy/plataforma y atribución de nueva auditoría. Pendiente CI y prueba viva; no declarar cierre ni modificar permisos del propietario.
- Scope QA autorizado. DEV 434137171eb94cd9cde4521d01b31c4d55ca868c Scope Lock job 140120558850 PASS, SKREF-11 original/pin consultado para límite de confianza. Sin merge DEV/MAIN, migraciones, dependencias o automatizaciones. Rollback por revert y redespliegue QA.

## 2026-11-26 — QA-FN-05: normalización de metadata del fixture

- Revisión estática del preflight: EXTRA vacío debe proyectarse como NONE para conservar exactamente cuatro columnas TSV incluso después de strip() del cliente SQL. Sin ello la última fila podría perder su tabulador final. Se corrige antes de las mutaciones de prueba; sólo cambia script de QA, no código de aplicación. Ejecución serializada, no repetir los cuatro gates aprobados. Scope exacto DEV 2ec240a9c4845d35b5b5f84bdcb8adf58d7c98cb sin cambios.

## 2026-11-26 — QA-FN-05: reanudación de numeraciones y suscripciones

- Run 45878868796 job 140112796616 PASS parciales: productos A/B y variantes, edición propia, rechazo 404 exacto ajeno con readback idéntico, clientes/proveedores A/B CRUD y duplicados, configuración tenant A/B, revocación y limpieza. Falla preparación de secuencias y plan, no endpoints. Migraciones N66C/N69C exigen FechaActualizacion NOT NULL sin default en SecuenciasDocumento y Planes; el fixture omitía ambas.
- Se corrigen INSERT con ambas fechas UTC, SucursalId NULL explícito, metadatos de columnas obligatorias, código MySQL/SQLSTATE sin exponer stderr ni secretos, readback de fixture y limpieza. Se añaden denegaciones inversas A/B y readback de contadores y suscripciones. Sin cambiar API, DTO, RBAC, esquema ni modo estricto.
- Reanudación dirigida sólo con verificación de run previo, SHA de runtime a3a730750920f56e0d4250b3d5a223f57da24c90, diff sin cambios de aplicación, marcadores de controles y limpieza. Modo full sigue disponible. No repetir rutas, compilación ni tests ya aprobados; no nuevo Render requerido.
- Scope exclusivo QA autorizado; DEV 2ec240a9c4845d35b5b5f84bdcb8adf58d7c98cb Scope Lock job 140105587189 PASS; sin cambios DEV/MAIN ni automatizaciones. Rollback por revert de este changeset. Configuración global y UI autenticada siguen pendientes; no certificar por ejecución incompleta.

## 2026-11-26 — QA-FN-05: certificacion desplegada de edicion comercial

- QA commit a3a730750920f56e0d4250b3d5a223f57da24c90: higiene, compilacion Release, inventario de dependencias sin vulnerabilidades y 2478/2478 pruebas no integracion PASS (run 45878040200 job 140110019656); esquema Oracle EF10 read-only PASS (45878040379).
- Render personal dep-dc47set6e07s73eeajl0 LIVE, finalizado 18:48:03Z; Vercel personal dpl_WPAbjzopqdv8wnAoBjJmvUbstKpJ READY, ambos en a3a730750920f56e0d4250b3d5a223f57da24c90. Confirmar mismo runtime al finalizar. No se modifica infraestructura ni base.
- Probe reanuda comercio sobre runtime nuevo: mismo payload PUT valido sobre producto propio, 404 exacto sobre ajeno en A/B y readback completo antes/despues sin cambios. Producto eliminado no editable. Mantiene todos los controles posteriores. Conserva evidencia administrativa 45872602673 solo con diff de aplicacion limitado al controlador de productos y CI backend aprobado; guard verifica el SHA exacto. Pendiente resultado HTTP integral y UI.
- QA solamente; sin cambios DEV, MAIN, secretos ni automatizaciones. Scope Lock DEV 2ec240a9c4845d35b5b5f84bdcb8adf58d7c98cb job 140105587189 PASS. Rollback por revert del probe/workflow.

## 2026-11-26 — QA-FN-05: edición de producto fuera del contexto empresarial

- Run 45876501311 job 140104801368: esquema 27 tablas/48 FKs/15 claves, Render/proxy, creación A/B, lectura/listado propio y denegación de lectura ajena A PASS; PUT ajeno HTTP 400. Revocación y limpieza PASS.
- Causa: ProductosController.Update consultaba GetByProductoIdAsync, que lanza BusinessRuleException al no encontrar el producto filtrado por tenant. Se consulta primero IProductoService.GetByIdAsync dentro de la transacción; 404 uniforme para ajeno/inexistente/eliminado, sin consultar variantes ni escribir. Se conserva RBAC, filtro comercial, transacción, DTO, sincronización de variantes y semántica de errores de negocio.
- Regresiones ProductoEdicionTenantTests: null filtrado => 404 sin invocar variantes/escrituras; producto visible => orden correcto y edición/sincronización original. QA CI debe aprobar antes de nuevo Render. Se mantienen las expectativas HTTP 403/404 del probe A/B; no aceptar 400.
- Impacto acotado a API de productos PUT y pruebas/docs. Sin migración, cambios de esquema, credenciales, frontend, contratos nuevos, infraestructura ni automatizaciones. Sin traslado DEV/MAIN. Scope Lock DEV 2ec240a9c4845d35b5b5f84bdcb8adf58d7c98cb job 140105587189 PASS. Rollback por revert y redespliegue QA. No declarar cierre antes de evidencia desplegada y UI.

## 2026-11-26 — QA-FN-05: disponibilidad tras arranque en frio

- Run 45876040049 job 140103242995: evidencia administrativa previa y esquema fisico exacto PASS; fallo HTTP 502 del proxy en health/ready antes de crear fixtures. Render registro arranque 18:29:12Z, inicializacion del modelo EF y HTTP 503 de readiness a 18:29:36Z. No se ejecutaron operaciones comerciales.
- Se verifica readiness directo Render primero y despues proxy QA, con presupuesto acotado y reintentos exclusivamente de GET health ante 502/503/504 o transporte. Exige status ready, database connected y cabecera QA del proxy; no reintenta mutaciones, no modifica plan Render ni timeouts de la aplicacion, no reduce controles de aislamiento.
- QA solamente; rollback por revert. Sin cambios DEV, MAIN, secretos, infraestructura o datos preexistentes. Scope Lock DEV f16a7da60c646f06f522a32acfd5472924398133 job 140104116336 PASS. Cierre pendiente de prueba comercial y navegador.

## 2026-11-26 — QA-FN-05: correccion de lectura de evidencia CI

- Run 45875913795 job 140102815831 fallo antes de iniciar el preflight de la base o la API: gh api rechazo secuencias de escape ANSI en logs. Se permite su lectura solamente hacia archivo privado temporal, se verifican marcadores exactos, se elimina el archivo y se emite comprobacion. No se imprime contenido ni se ejecuta como codigo. Conserva el gate y el SHA previo.
- QA exclusivamente. Sin cambios de aplicacion, dependencias, datos, infraestructura, DEV ni MAIN. Reanudar prueba comercial con multipart del commit 413754d7; pendiente evidencia real. Rollback por revert.

## 2026-11-26 — QA-FN-05: reanudacion dirigida del recorrido comercial

- Run 45872602673 job 140091567686: preflight fisico exacto, proxy/Render ready, usuarios, roles, membresias, matrices, denegaciones, password y auditoria aprobados; revocacion/limpieza PASS. Primer fallo: productos CREATE A HTTP 400.
- El probe usaba urlencoded; Angular usa FormData multipart, proxy puede serializar body objeto como JSON. Se corrige el probe para usar multipart con nombres y campos canónicos y diagnóstico seguro de campos de validación sin valores. Hipótesis causal pendiente de nueva prueba; no se relaja API ni RBAC.
- Se corrige aserción de eliminación lógica de Clientes/Proveedores (historial inactivo y excluido de activos); Productos exige eliminado y 404. Se reanuda únicamente comercio/configuración/numeración/suscripciones con evidencia previa de administración verificable sobre idéntico código desplegado. Sin cambio de app, datos de negocio preexistentes, secretos, DEV, MAIN o infraestructura. Scope Lock DEV 6af070cc8a31b13623f27ce80efd8ee3f0f2ac41 job 140094833665 PASS. Rollback por revert del test/workflow.
- Cierre QA-FN-05 pendiente de ejecución comercial y recorridos autenticados de interfaz.

## 2026-11-26 — QA-FN-05: certificacion autenticada post-migracion

- Migracion real aprobada (45869741846): QA_COMMERCIAL_LIVE_MIGRATION, IAM_IDENTICAL y ROWS_PRESERVED PASS; 27 tablas, 48 relaciones compuestas, 15 claves naturales, 110 migraciones. Sin borrado de datos preexistentes.
- Render personal dep-dc475mc9v7es73e2q030 LIVE y Vercel personal dpl_4T6YatKZpTuQc4BnHTSivxRBAocq READY en 9c7ecc45cd72795212361a509f73c1890c53f934. Se conservan configuracion, proxy y despliegue manual.
- Se amplia el probe HTTP A/B para registros comerciales creados por API, relaciones y propiedad en MySQL, permisos negativos, configuracion por empresa, numeraciones independientes no fiscales, plan de prueba, idempotencia, limites, dashboard y auditoria. Solo empresas, plan, roles y registros temporales del run; revocacion y limpieza acotadas, preservando auditoria. El guard exige migracion fisica certificada y equivalencia de codigo desplegado.
- Scope Lock DEV ae2064c430034d225fe24a782ad13a87cc1cf891 job 140085390956 PASS. QA unicamente; sin modificaciones en backend/frontend/DEV/MAIN ni automatizaciones. No declarar cierre hasta evidencia HTTP y recorridos pendientes.

## 2026-11-26 — QA-FN-05: aplicacion autorizada de migracion comercial
- Seis gates del SHA f22b5afe03634a909910ad8121a4ab653ddb4e13 aprobados (45868066642, 45868066681, 45868066782, 45868066639, 45868066649, 45868066733); backend 2476/2476, auditoria NuGet sin avisos, ensayo con 138 tablas y 109 migraciones, identidad intacta y contrato fisico exacto.
- Autorizacion expresa del propietario para escribir exclusivamente MySQL QA. Workflow de una sola ejecucion, padre exacto, HEAD vivo, artefacto cifrado, nueva restauracion, comparacion de identidad y filas, aplicacion del mismo SQL ensayado, verificacion fisica posterior. Sin DELETE, cambios IAM, secretos, DEV, MAIN ni promocion.
- El nuevo workflow no modifica backend ni frontend. Scope Lock DEV 10b3187121329da9e039e0ae44b0e4ab5fc3ff4b job 140077481936 PASS. Despliegue Render QA manual queda condicionado al resultado real de la aplicacion; no se afirma cierre antes de evidencia viva.

## 2026-11-26 — QA-FN-05: reparacion causal DDL MySQL y auditoria NuGet

- QA exclusivamente, desde b8696f246dc8fcbadd423c1aa3673adeec6fb95a; Scope Lock DEV 4cf22a6ba3bd649383f5bf989c3d3e100d81e651, job 140073769460, frescura y nueve pruebas negativas PASS.
- DDL explicito MySQL para EmpresaUnicidad STORED NOT NULL COALESCE(EmpresaId,0); fresh bootstrap normaliza solo tablas vacias si el proveedor genera una definicion distinta. Verificadores C# y Python comprueban tipo, expresion, almacenamiento, indices y FKs. Se preservan los filtros, escritura autorizada, datos de identidad y esquema anterior.
- N16, N21, N22, N23 prueban unicidad empresarial y ausencia de unicidad global residual; prueba MySQL añade colision de codigo de barras en la misma empresa. Ensayo cifrado restaura los proyectos NuGet antes de EF.
- Pkcs 10.0.13 y MySqlConnector 2.6.2 ya presentes en los proyectos activos; se añade gate NuGet de dependencias directas y transitivas con evidencia JSON y fallo ante avisos de seguridad. Sin cambio de proveedor, framework, API, DTO, secretos, DEV ni MAIN. No se reactivan componentes retirados.
- Validacion pendiente del SHA publicado: CI QA, MySQL A/B, barrido de rutas, ensayo local del respaldo y certificado fisico. Sin escritura en base viva ni despliegue manual. Rollback de codigo por revert; si se aplica DDL real, restaurar respaldo QA verificado.

## 2026-11-26 — QA-FN-05: dependencias causales de CI
- Los controles de QA se disparan ante cambios del certificador comercial; ensayo y certificación física también ante cambios del workflow de propiedad comercial. Permite verificar el SHA corregido sin repetir ejecuciones del SHA anterior ni omitir las comprobaciones de alcance.

## 2026-11-26 — QA-FN-05: identidad del certificador físico
- Corregidos tres términos de los mensajes/comentarios de inventario del certificador; el control de identidad los interpretaba como denominación histórica. No se cambia ninguna comprobación SQL, migración, permiso ni política de seguridad.

## 2026-11-26 — QA-FN-05: ensayo de migración y certificado físico exacto

- Se incorpora ensayo causal sobre respaldo cifrado del QA real, restaurado sólo en MySQL local desechable: genera SQL EF, aplica a copia, compara huella de Usuarios/Roles/Permisos/grants/membresías y conteos completos de todas las tablas sin mostrar datos. Ningún paso modifica la fuente QA.
- Certificador read-only deriva los 27 propietarios, 48 FKs y 15 claves naturales del manifiesto C# inmutable, valida detalle de columnas/índices/FKs y reconstruye fingerprints previos excluyendo únicamente el delta aprobado. Conserva los controles de CategoriasGalerias, inventario y baseline. El gate original sigue íntegro antes de la migración.
- Scope Lock DEV 5d9ad8b77ef06099cff2cfe89659b5396fca75ee, job 140062173213, frescura y nueve casos negativos PASS. QA único ámbito de escritura. Sin cambio de DEV, MAIN ni automatizaciones. No se aplica todavía la migración al QA vivo ni se publica backend sin resultados de ensayo y CI.

## 2026-11-26 — QA-FN-05: implementación independiente de propiedad comercial

- Autorización explícita: QA exclusivamente; sin importar código, migraciones ni snapshot de DEV, sin modificar DEV/MAIN/automatizaciones. Los registros comerciales históricos son fixtures descartables según propietario; se elige conservarlos en cuarentena NULL, sin borrar usuarios/roles/permisos ni otros registros.
- Nueva migración y snapshot QA, 27 tablas, 48 relaciones compuestas, 15 claves de negocio aisladas. Se conserva unicidad del bucket legacy por columna computada. FK simple EmpresaId, índices únicos (EmpresaId,Id), referencia de variante triple (EmpresaId,ProductoId,Id). No DML sobre datos históricos.
- Filtros EF nombrados y verificación del dueño persistido/relaciones antes de escrituras, locks SQL con tenant, manejo de tienda/factura pública separado, bootstrap fresco y verificador físico. Prueba A/B dirigida MySQL con rechazo de lectura/escritura ajena, cuarentena y FK real; gate snapshot y generación SQL. Sin cambios a DTO, UI, secretos, proveedor o versiones. No se autoriza despliegue antes de resultado exact-SHA, restore de QA y comprobación del delta físico.
- Render QA dep-dc465lui0phs73990o60 del SHA 0e935ae240b1528cb4cf57626b0f1dcbafae4fac confirmado LIVE; sigue siendo el binario previo estable hasta certificar cambios nuevos. Scope Lock comprobado en DEV exacto y código canónico antes de publicar. QA-FN-05 permanece abierto.

## 2026-11-26 — QA-FN-05: gate de administración viva y preflight comercial

- Render QA deploy dep-dc45s5vlk1mc739nghi0 comprobado LIVE, exact-SHA c4abbcf60de611e80534e5c9094524aca763800e, antes de preparar el gate; el SHA 793fb7231d084d96df08a8f49e73424b0dfe3a5a con catálogo/paquetes/prueba de contraseña está todavía en CI y NO se considera desplegado. El gate nuevo declara SHA esperado y exige evidencia de Render externa antes/después; el checkout del workflow no se confunde con el binario vivo.
- Nuevo workflow causal QA exclusivo con credenciales del environment QA existentes, verifica identidad DB/nombre/usuario, TLS y proxy QA; preflight agregado de EmpresaId/filas/NULL en raíces y dependencias comerciales, sin PII, escrituras ni asignación de propiedad. Luego identidades/roles/membresías/grants efímeros de la ejecución únicamente, comprobaciones reales de usuarios/listados/paginación, roles, matrices, denegaciones A/B, proxy/Render directo, restablecimiento con/sin grant, rechazo contraseña anterior y login nuevo, protección identidad compartida, auditoría sin credenciales. En finally revoca acceso, elimina únicamente fixtures propios, conserva auditoría y empresas desactivadas referenciadas. No modifica identidades preexistentes.
- Verificación de gobierno vigente f144f7968082b6473c27a5bb216bfe7ec71758fc, Scope Lock 140043808278 SUCCESS y frescura canónica PASS. Sólo dos archivos de CI y changelog; sin cambios al runtime, esquema, otros servicios, automatizaciones, DEV ni MAIN. No repetir QA-CI-04 ni workflows generales manualmente. El preflight agregado no certifica aislamiento comercial. Resultados pendientes al publicar.

## 2026-11-26 — QA-FN-05: prueba de restablecimiento, catálogo de permisos y dependencias

- Render QA personal workspace SOLQARYN, servicio srv-dc3390c0916s73fi7q30, rama qa/repo canónicos: deploy dep-dc45s5vlk1mc739nghi0 del SHA c4abbcf60de611e80534e5c9094524aca763800e comprobado LIVE. Sin cambios de variables, configuración ni otros servicios. El smoke anterior no equivale a recorrido autenticado exact-SHA.
- Catálogo Permiso es definición global sin EmpresaId; lectura empresarial conserva DTO/rutas, limita a Ambito Empresa y cuenta sólo roles propios/plantillas empresariales no eliminadas. Siete mutadores legacy HTTP se deniegan fail-closed en el plano tenant (la UI ya especifica consulta de solo lectura). Se conserva servicio global interno para seeds, no se abre ruta de plataforma sin autoridad verificada. RBAC relacional exige coincidencia del ámbito del rol/grant y proyección de permisos efectivos tenant excluye plataforma. Sin modificaciones de modelo, esquema, frontend ni JWT.
- Pruebas específicas en MySQL desechable: contraseña anterior inicia sesión, sin grant RestablecerContrasena no cambia hash/auditoría; con grant real rechaza contraseña idéntica y cuentas ajenas/compartidas (incluida membresía inactiva), persiste nuevo BCrypt, anterior no autentica y nueva genera JWT real; auditoría empresarial sin credenciales. Catálogo A/B con conteos distintos, plantilla compartida, rechazo de detalle plataforma y siete mutadores, grant de ámbito cruzado no autoriza, cabecera sin gate se rechaza. Se usa el gate dirigido existente, sin relanzar SHA anteriores.
- Dependencias: únicamente referencias ya presentes en DEV f144f7968082b6473c27a5bb216bfe7ec71758fc: System.Security.Cryptography.Pkcs 10.0.13 (Infrastructure, reemplaza transitiva 10.0.0 con NU1902/NU1903) y MySqlConnector 2.6.2 (tests solamente, reemplaza 2.3.7). Oracle MySql.EntityFrameworkCore 10.0.9 y EF Core 10.0.12 intactos; verificación de restore/auditoría y CI pendiente, no declarar avisos resueltos antes de logs.
- Gobernanza exact-DEV f144f7968082b6473c27a5bb216bfe7ec71758fc: Scope Lock 140043808278 SUCCESS, nueve negativos de frescura PASS, Skill canónica/stack coinciden; SKREF-11 original pin 49f948faa9258a0c61caceaf225e179651397431 consultada para separación de límites de confianza. Scope exclusivamente QA, cambios API/Application/Infrastructure y pruebas/CI; no se promueven migraciones comerciales ni se modifican DEV, MAIN, automatizaciones, secretos, datos reales o infraestructura. Rollback por revert. QA-FN-05 permanece parcial hasta pruebas y operación autenticada causal, propiedad comercial y los restantes estados.

## 2026-11-26 — QA-FN-05: evidencia CI de administración empresarial y cierre parcial

- HEAD causal QA 67126ff85781b1f778e73ddb4bb2e0618ba6306e: cinco workflows completados SUCCESS (administración dirigida 45856854897, compilación/pruebas 45856854870, barrido 45856854982, viva 45856854891, esquema 45856854901). Job 140037386203: 16/16 PASS, 0 fallos/omitidas, QA_FN05_ROLE_ADMINISTRATION=PASS; TRX artefacto 15136058268. Backend job 140037386250: 2476/2476 PASS, 0 fallos/omitidas. Frontend 140037387038: 72 Playwright PASS; barrido 140037387004/7496/7536/7579: cinco pruebas PASS por grupo, 16 anchos, fixtures locales, inventario 149 pantallas y 2 redirecciones. No se relanzan pruebas aprobadas.
- Inspección de aserciones: listado/búsqueda/paginación, rol efectivo de membresía, alta y edición exclusiva, bloqueo/desbloqueo, estado y eliminación, protección de identidad A/B y plataforma, reactivación y auditoría transaccional en casos probados; edición, activación/desactivación y eliminación lógica/física de roles propios, rechazo ajeno y protección del último administrador en casos probados. No se ejercita NuevaPassword no vacía: sigue pendiente prueba efectiva de restablecimiento. No se amplía la evidencia a operaciones no cubiertas ni al plano desplegado.
- Viva 140037386497: QA_AVAILABILITY_AND_DB_PROBE=PASS, DEPLOYED_SHA_VERIFICATION=REQUIRED_SEPARATELY, AUTHENTICATED_FLOWS=NOT_TESTED. Esquema 140037386612: QA_ORACLE_SCHEMA_CERT=PASS, 137 tablas, 109 entradas de historia, MySQL 8.4.11, topología igual a baseline DEV certificado. Ello no acredita que el modelo de QA aplique aislamiento comercial ni justifica repetir migraciones. Pendientes: compatibilidad EF/propiedad comercial, catálogo de permisos, operaciones restantes y backend desplegado con A/B autenticado. Avisos NU1902/NU1903 de Pkcs 10.0.0 y MySqlConnector 2.3.7 siguen presentes.
- Gobernanza DEV fcdc9cfdff98f9d750ff79e06e5a32ca1fec2a23: Scope Lock job 140042003428 SUCCESS, frescura canónica y nueve negativos PASS; versiones de código contrastadas. Changeset exclusivamente documental sobre QA: registro activo y changelog, sin cambios de ejecución, rutas, datos, infraestructura ni automatizaciones; no se declara QA-FN-05 íntegramente cerrado. Rollback por revert documental.

## 2026-11-26 — QA-FN-05: identidad empresarial y regresión de mutaciones de roles

- Evidencia anterior exact-SHA b986bab5efcf442d23b713eedef6f0d7e51d59b5: cuatro workflows SUCCESS (45854562869, 45854562855, 45854563235, 45854562853); 5/5 pruebas dirigidas y 2476/2476 backend, sin fallos/omitidas. El barrido 45853442581 anterior se bloqueó por CS0535, no por geometría; se activará automáticamente en el nuevo SHA por cambio causal de API.
- Se introduce el contrato IUsuarioAdministracionEmpresaService y se conecta sólo a UsuariosController en QA. Las lecturas y paginación proyectan membresía/rol de empresa autorizada, nunca rol base global. Mutaciones revalidan actor, administrador vigente y grant en la transacción serializable. Alta crea identidad+membresía; edición, contraseña, estado, bloqueo y eliminación se limitan a identidad exclusiva (incluidas membresías inactivas al verificar exclusividad), sin autoridad de plataforma. Cambios de membresía sólo dentro de la empresa y no retiran la propia autoridad del actor; alta de identidad nueva crea su membresía, restauración sólo de una previa propia, sin incorporación arbitraria por ID de identidades ajenas. No hay nuevo flujo de invitaciones cross-tenant. Auditoría tenant explícita en misma transacción; sin contraseña ni hash.
- Se conservan rutas/DTO y consumidor legacy IUsuarioService interno; no se altera autenticación, modelo, migraciones ni frontend. Se actualizan los contratos de pruebas de controlador para el nuevo servicio y se agregan casos MySQL efímero de edición/eliminación de roles propios/ajenos y protección del último administrador, así como identidad A/B, paginación, identidad compartida/inactiva, alta y mutaciones propias, reactivación, auditoría y denegaciones. Gate dirigido conserva tests de roles y añade los de usuarios, sin repetir numeraciones.
- Gobernanza bcac39fa5c80f0f2325d57631c8d606f9eea9a59, Scope Lock 140028287948 SUCCESS, Skill canónica idéntica (sin frontmatter), versiones del código contrastadas; SKREF-11 original openai/skills@49f948faa9258a0c61caceaf225e179651397431 revisada sólo como guía de separación de autoridad. QA exclusiva; DEV/MAIN sin escritura, sin acceso a datos reales ni despliegue. Rollback por revert de código; nunca revertir datos de usuarios por inferencia.
- CI exact-SHA pendiente al publicar. No se certifican aislamiento comercial de productos/variantes, clientes/proveedores, catálogo global de permisos, auditoría/reportes completos, invitaciones de identidad compartida ni operación viva. Las migraciones DEV se relacionan con compras/ventas/inventario y requieren una unidad de promoción con revisión de esquema/backfill y datos históricos. No se atribuye propiedad por inferencia ni se modifica el alcance de los otros ocho pendientes.

## 2026-11-26 — QA-FN-05: reparar compilación de pruebas de administración de roles

- Causa comprobada en run 45853442760, job 140025511523, SHA b3dc114165fda32efa89ec76c7d48365e3b53719: dos CS0535 en TenantAwarePermisoService, doble de N65FTenantPermissionIsolationTests que no implementaba los nuevos métodos GetMatrizEmpresaAsync y UpdateMatrizEmpresaAsync de IPermisoService. La ausencia del TRX es consecuencia de la compilación fallida. El mismo error se confirma en job backend 140025510246 y barrido 140025510264; los cuatro grupos de barrido fallaron en preparación de API/MySQL, no se acreditan fallos de geometría. Certificación viva 45853442882 y esquema 45853442494 sí terminaron SUCCESS de ese SHA.
- Se completa exclusivamente el contrato del doble de prueba, con NotSupportedException en operaciones de matriz que no le corresponden. No se cambia la implementación runtime, no se agrega fallback a métodos globales, no se suprime ninguna prueba, ni se relaja ninguna aserción. Se añaden dos regresiones de controlador: uso del tenant autorizado y denegación de cabecera sin gate previo, verificando ausencia de invocaciones a servicios en ese caso. El workflow dirigido conserva su filtro y añade disparadores de los contratos y del doble dependiente.
- Gobernanza canónica DEV bcac39fa5c80f0f2325d57631c8d606f9eea9a59, Scope Lock 140028287948 SUCCESS y nueve negativos de frescura PASS; comparación con aa3d2215 demuestra que no cambió la Skill ni su arquitectura/toolchain. Cuerpo de Skill instalada coincide con la canónica (sin frontmatter); Angular 22.2.1, net10.0, EF 10.0.12 y Oracle 10.0.9 contrastados. DEV sólo lectura. Cambio exclusivamente QA, pruebas/trigger dirigido/documentación; sin cambios al esquema, datos, frontend, autenticación, permisos runtime, secretos, infraestructura, MAIN o automatizaciones. Rollback por revert.
- Se requiere resultado exact-SHA del gate roles y de regresiones causales. No se relanza el SHA defectuoso ni se solicitan manualmente gates aprobados. QA-FN-05 sigue abierto; no se certifican roles, matrices ni pendientes estructurales adicionales por esta reparación de compilación.

## 2026-11-26 — QA-FN-05: administración empresarial de roles y matrices

- Evidencia anterior exact-SHA 28b68976f79e4015f0170b43afa1e7ebfcdbcfa2: run 45850644535, job 140015780586, 40/40 PASS, 0 fallos/omitidas, MySQL 8.4.13 desechable; artefacto 15133043007. Los otros cuatro workflows QA del SHA terminaron SUCCESS. Scope Lock/frescura DEV aa3d2215d00db8b27c5dc4f872d7395e7826a657, job 139998283131: PASS, nueve negativos aprobados. Sin reejecutar los gates previos manualmente.
- Las nueve acciones de RolesController y las dos acciones de matriz de PermisosController pasan el tenant previamente autorizado al servicio. Consulta SQL de roles propia o plantilla empresarial de sistema; no expone roles ajenos, de plataforma ni legacy sin propietario inequívoco. Conteo de usuarios por membresía de la empresa. Crear y duplicar fijan EmpresaId; editar, activar, desactivar y eliminar exigen rol propio no de sistema. Se conserva protección del último administrador, ahora por membresías de la empresa, y se comprueban referencias de membresías antes de borrar.
- Matriz empresarial de lectura excluye grants de plataforma; mutación sólo de rol propio no de sistema y rechaza grants de plataforma antes de persistir. Se preservan contratos HTTP/DTO y rutas, sin migraciones, UI ni cambios de dependencias. Métodos legacy se conservan para consumidores internos no migrados, no se exponen por las acciones corregidas.
- Regresión dirigida nueva: aislamiento A/B, plantillas de sólo lectura, alta/duplicación con propiedad, matriz ajena/plataforma y consultas/count SQL en MySQL desechable. Workflow causal específico no repite numeraciones. CI todavía no acreditado al publicar. Rollback por revert del changeset.
- Pendientes no certificados: administración global de usuarios e identidades compartidas, catálogo global de permisos, propiedad comercial de productos/clientes/proveedores y catálogos dependientes; unicidad física legacy del nombre de rol sigue global y requiere migración separada si se cambia. No se atribuyen filas legacy por inferencia ni se despliega a QA mientras no se verifique el alcance. QA-FN-05 permanece abierto; DEV, MAIN, automatizaciones y otros ocho pendientes intactos.

## 2026-11-26 — QA-FN-05: numeraciones y membresías vinculadas al tenant autorizado

- Numeración: las dos acciones de SecuenciasDocumentoController comprueban la coincidencia entre empresa autorizada por el filtro y empresa recibida en query/body antes de acceder al servicio. La reserva conserva CAS/transacción y ahora persiste EmpresaId, AmbitoAutoridad y OrigenAutorizacion en su auditoría, usando el scope verificado (sin alterar el contador ni el formato). 
- Membresías: consulta de membresías devuelve sólo las de la empresa autorizada; alta exige coincidencia del body, cambio de rol vincula la ruta al gate y activación/desactivación verifica el grant exacto en la empresa autorizada, no en el rol global. UsuarioService rechaza roles de plataforma o pertenecientes a otra empresa al asignar, cambiar o activar una membresía. UsuarioScopeService rechaza también esos roles al resolver contextos efectivos; conserva roles de sistema/plantilla empresariales y roles propios.
- Regresiones dirigidas de denegación antes de persistencia, filtro de membresías, scope con roles propios/plantilla/ajenos/plataforma y auditoría de numeración. Workflow QA-FN-05 usa MySQL 8.4 exclusivamente desechable del runner para la prueba existente de 10 reservas concurrentes únicas/monotónicas y sus auditorías; sin secretos, DB empresarial ni datos productivos. No se cambia el contrato API, DTO, esquema o frontend. 
- Alcance parcial: siguen pendientes el aislamiento integral de usuarios/roles y matriz global legacy (listados, ownership de identidad compartida, mutaciones y templates), catálogos, dashboard, reportes, configuración y demás operaciones de QA-FN-05 no probadas. No se acredita cierre hasta pruebas y revisión. Otros ocho pendientes intactos. El CI estándar puede activarse automáticamente por cambios causales; no se relanzan manualmente gates ajenos. Gobernanza dev aa3d2215d00db8b27c5dc4f872d7395e7826a657 sólo lectura, Scope Lock 139998283131 aprobado; SKREF-11 pin ya consultado para este alcance.

## 2026-11-26 — QA-FN-05: vinculación estricta de tenant en configuración y suscripciones

- Alcance exclusivo qa. Se identificó una discrepancia causal: RequierePermiso autorizaba la empresa seleccionada por cabecera/membresía, mientras las acciones tenant de configuración y SaaS recibían otra empresa de la ruta; los servicios comprobaban membresía, no el mismo grant aplicado a la ruta. Un usuario con dos membresías y distintos permisos no debe trasladar un grant de una empresa a otra.
- Se incorpora un opt-in explícito VincularEmpresaRuta a RequierePermisoAttribute y se aplica únicamente a seis acciones de EmpresaConfiguracionController y cuatro de SuscripcionesSaaSController. La ruta debe coincidir con la empresa autorizable antes de resolver el permiso o invocar la acción. Se mantiene la verificación de membresía/grant existente, sin cambios de rutas, DTO, contratos HTTP, datos, migraciones, UI, dependencias ni consumidores no opt-in.
- Regresión N65FTenantPermissionIsolationTests: cuatro rutas distintas/inválidas/ausentes, ruta coincidente y diez verificaciones de atributos. No se declara PASS hasta CI exact-head. Las pruebas globales existentes pueden activarse automáticamente por sus filtros de cambios backend; no se relanzan manualmente.
- Revisión de límites de confianza según governance y SKREF-11 original openai/skills@49f948faa9258a0c61caceaf225e179651397431, skills/.curated/security-threat-model/SKILL.md (sólo principios de evidencia y separación de autoridad, sin instalar herramientas). Scope Lock/frescura dev aa3d2215d00db8b27c5dc4f872d7395e7826a657 job 139998283131 aprobados, dev sólo lectura. Se observó adicionalmente que consultas legacy de usuarios y roles no restringen registros por EmpresaId; requiere análisis de propiedad y regresión real antes de certificar el resto del punto. QA-FN-05 sigue abierto; otros IDs permanecen intactos.

## 2026-11-26 — QA-CI-04: cierre definitivo de integración y despliegue QA

- Última condición acreditada por lectura directa de la consola autenticada de Vercel y capturas aportadas por el propietario: [Environments del proyecto solqaryn_qa](https://vercel.com/solqaryn-platform/solqaryn_qa/settings/environments), Production → Branch Tracking qa, dominio primario solqarynqa-nu.vercel.app y dos adicionales; Preview → Branch Tracking Disabled, No custom domains; Development → Accessible via CLI; cero entornos personalizados contratados. Production es la denominación del entorno Vercel de este proyecto QA, no MAIN ni el entorno productivo de SOLQARYN.
- Confirmada ejecución del guard versionado `node scripts/vercel-ignore-build.mjs` en el log de build del deployment dpl_4wf5xSW8xpKp6LQwrnRSp9N8Cv2g (QA SHA 65378cb7, READY), coherente con `frontend/vercel.json` y la evidencia QA_BUILD_GUARD=PASS del run 45845929005. Las capturas de Build and Deployment muestran Ignored Build Step Overridden, raíz frontend y compilación concurrente bajo demanda desactivada. Los previews históricos anteriores a la corrección no se confunden con la configuración vigente.
- Se consolida la evidencia anterior: despliegues Vercel y Render del SHA funcional equivalente certificados, compilación/pruebas, esquema Oracle EF/MySQL, barrido integral 2400/2400, autenticación viva, RBAC, rechazo cross-tenant y limpieza aprobados. [Run 45845929005](https://github.com/solqaryn/Solqaryn/actions/runs/45845929005), job 139999457426: QA_CI_04_LIVE_AUTH=PASS, cero tenants temporales retenidos. La certificación dirigida no equivale a la de todos los recorridos empresariales pendientes.
- QA-CI-04 CERTIFICADO Y RETIRADO del registro activo. Quedan exactamente nueve identificadores sin cambios de alcance. Se conserva la evidencia histórica en CHANGELOG_AI y Git. No repetir pruebas aprobadas sin cambio causal.
- Cierre exclusivamente documental en qa, con autorización y evidencia aportadas por el propietario. Gobernanza canónica validada en lectura de dev exact-SHA aa3d2215d00db8b27c5dc4f872d7395e7826a657, Scope Lock job 139998283131 aprobado. Sin cambios de código, contratos, datos, permisos, secretos, configuración de proveedores, workflows, otras ramas o automatizaciones; sin solicitud de nuevos despliegues ni relanzamiento manual de Quality Gates.

## 2026-11-26 — QA-CI-04: certificación de cinco controles dirigidos aprobada

- Evidencia causal: [run 45845929005](https://github.com/solqaryn/Solqaryn/actions/runs/45845929005), intento 1, [job 139999457426](https://github.com/solqaryn/Solqaryn/actions/runs/45845929005/job/139999457426), rama qa, SHA 2bb1ae124a5bc8da8dc0cbbc9ef733f4aca0fc8f, conclusión success, finalizado 2026-11-26 15:08:20 UTC. Confirmación expresa del propietario recibida. Diferencia respecto de cf04c2ee limitada a workflow/script dirigido y dos documentos; sin cambios funcionales en frontend/backend.
- Guard de compilación del proyecto QA: CROSS_ENV_PROJECT_SKIP para dev y main, qa permitido, QA_BUILD_GUARD=PASS. Certifica la lógica ejecutada, no la lectura de configuración efectiva de previews del proveedor.
- Integración viva: QA_PROXY_READY, QA_LOGIN_A/B, QA_TENANT_A/B, QA_RENDER_DIRECT y QA_PROXY_RENDER_IDENTITY = PASS. Login real de dos identidades no administradoras, contexto y rol efectivos contrastados por API del alias QA y Render; no se extrapola a todos los recorridos de navegador.
- RBAC y aislamiento: QA_ANONYMOUS_TENANT, QA_ANONYMOUS_RESOURCE, QA_RBAC_ALLOWED, QA_RBAC_DENIED, QA_TENANT_DATA_ISOLATED, QA_CROSS_TENANT_A_B, QA_CROSS_TENANT_B_A, QA_CROSS_TENANT_RESOURCE = PASS. HTTP 401 sin autenticación, 200 con grant y pertenencia, 403 sin grant o pertenencia ajena; consulta de sucursales del tenant vacío sin datos ajenos. Alcance dirigido, no certificación integral de todos los módulos.
- Limpieza: QA_EPHEMERAL_IDENTITIES=PASS, QA_EPHEMERAL_REVOKE=PASS, QA_EPHEMERAL_CLEANUP=PASS, QA_INACTIVE_TENANTS_RETAINED_FOR_AUDIT=0, QA_CI_04_LIVE_AUTH=PASS. No quedaron empresas temporales retenidas ni accesos de prueba activos; se preservó auditoría.
- Se retiran del registro activo los cinco controles acreditados. QA-CI-04 queda abierto exclusivamente para readback de previews: GET del proyecto Vercel solqaryn_qa no expone la propiedad previewDeploymentsDisabled. Sin cambios de configuración ni nuevos despliegues solicitados. Se preservan los otros nueve IDs pendientes y el recorrido integral restante.
- Gobernanza DEV exclusivamente en lectura: Skill canónica, arquitectura, fuentes vigentes, versiones y Scope Lock exact-SHA aa3d2215d00db8b27c5dc4f872d7395e7826a657 aprobados. Cambios exclusivamente documentales en QA, sin modificaciones a runtime, contratos, datos, permisos, secretos, arquitectura, workflows ni automatizaciones. No se relanzan suites aprobadas.

## 2026-11-26 — QA-CI-04: control dirigido de integracion autenticada
- Vercel solqaryn_qa READY y Render Solqaryn LIVE en cf04c2ee, equivalente funcional a f99d2e32. Render dep-dc44e5gu01pc73ergbe0; Vercel dpl_EmUdnnQCLo5GTnRV3z6GdrEL5w54. Desfase de backend corregido. Proxy readiness HTTP 200, DB connected, X-Solqaryn-Environment QA; dashboard de administrador observado. Preview disable solicitado; readback pendiente.
- Se crea exclusivamente un workflow de QA para guard de build y prueba real de login, RBAC y tenant a traves del alias y Render. Usa dos identidades temporales no administradoras, cada una en empresa de prueba nueva y vacia; solo una recibe Sucursales.Ver. La conexion requiere DB y usuario QA exactos y TLS. Nunca actualiza cuentas, roles, empresas o datos comerciales existentes; contrasenas aleatorias sin registro, revocacion y limpieza obligatorias con preservacion de auditoria. Puede quedar una empresa de prueba desactivada si una FK de auditoria exige conservarla. No modifica codigo runtime ni otros workflows.
- Scope Lock y frescura exact-SHA dac64109ed6eec02c933a8914084a251bbb9922b aprobados (job 139995492740); solo lectura de gobernanza. No se repite el barrido integral. QA-CI-04 permanece abierto hasta resultado del control y readback de previews.

## 2026-11-26 — QA: certificación y retiro del barrido integral QA-UI-03
- Confirmación del propietario de GitHub Actions en verde y autorización de certificar. Rama exclusiva QA; SHA funcional `f99d2e32f4dce58211cd7488bddcb53f8fd4ce51`. [Barrido integral 45837402430](https://github.com/solqaryn/Solqaryn/actions/runs/45837402430): 4/4 jobs success; verificados los cuatro ZIP 15127312081, 15126552961, 15126797721 y 15127760412, sus 16 JSON exact-SHA, igualdad de catálogo de 150 rutas, unicidad de anchos y rutas, URL probada presente y 150 PASS en cada ancho (320/360/375/390/412/414/430/480/768/1024/1280/1440/1920/2048/2400/2560). Total 2400 PASS, 0 FAIL, 0 NOT_RUN; 41/41 rutas con registros verificados en cada grupo. Umbral de desborde 2 px y controles de navegación, HTTP/consola, geometría, selectores, superficie y codificación visible intactos. Los últimos 25 fallos y los 87 del ciclo previo quedan resueltos.
- [CI 45837402450](https://github.com/solqaryn/Solqaryn/actions/runs/45837402450) y [certificación viva 45837402626](https://github.com/solqaryn/Solqaryn/actions/runs/45837402626) success exact-SHA; la segunda acredita disponibilidad y probe de base, no alias/SHA ni operación autenticada integral. [Esquema Oracle 45832765770](https://github.com/solqaryn/Solqaryn/actions/runs/45832765770) success sobre 4de23eb7, sin cambios de backend posteriores hasta el SHA funcional.
- Se retira QA-UI-03 del registro activo `docs/QA_UI_CONTINUIDAD_2026-11-25.md`: matriz completa certificada, sin repetir hallazgos cerrados. Estados internos, tablas/filtros/paginación no ejercitados permanecen en QA-UI-01 y los QA-FN correspondientes; accesibilidad/temas no ejercitados en QA-UI-02; claridad contextual y traducciones restantes en QA-UI-04. El historial de avances 12→1498→1853→2051→2313→2375→2400 PASS permanece en Git y CHANGELOG_AI.
- Certificación parcial causal: QA-FN-01 envío/aprobación de orden y recepción confirmada y leída en MySQL local; QA-FN-02 venta confirmada, factura de venta vinculada, factura de proveedor registrada, consulta three-way match, registros de devoluciones y notas de crédito preparados por API; QA-FN-03 política de costeo promedio ponderado persistida y leída como vigente; QA-FN-05 onboarding de suscripción desechable, lectura vigente y consulta de límites. No equivalen a flujos completos de interfaz, perfiles múltiples, anulaciones, pagos, RBAC negativo, conciliación bancaria o operación en el QA desplegado. QA-FN-04/06 conservan operaciones no cubiertas; se retiran únicamente hallazgos de navegación/geometría acreditados. Resultado del registro: 1 ID cerrado (QA-UI-03), 10 IDs abiertos con alcance restante depurado.
- Scope Lock/frescura de skill acreditados en DEV `d06f78c03011dfe8533e61f789038cf1ba0e0311`, job 139975378970 (lectura obligatoria de gobernanza, ninguna escritura en DEV). Cambio exclusivamente documental del registro y CHANGELOG_AI en QA; ningún cambio de código, pruebas, workflows, datos, APIs, seguridad, infraestructura, automatizaciones ni MAIN. Equivalencia funcional por diff exclusivamente Markdown; rollback por revert. No se solicita una nueva ejecución de Quality Gates por este cierre documental.

## 2026-11-26 — QA: resolver las dos causas geométricas restantes
- Run 45832765785 exact-SHA 4de23eb7: 2375 PASS, 25 FAIL, 0 NOT_RUN de 2400 (150 rutas x 16 anchos), 41/41 fixtures. CI, certificación viva y esquema Oracle PASS. Artefactos 15123786543, 15123381196, 15123036507, 15124970477. Restan 8 compras/nueva, 8 ventas/nueva y 9 centro-reportes/rentabilidad. Se conservan las 62 reparaciones previas.
- Causa reproducida en Chromium mediante DOM/CSS aislado: la etiqueta flotante extensa de búsqueda comercial se dimensiona a 4/3 del notch de Material 22.2.1; el ancho de scroll resultante coincide en los ocho viewports móviles con los artefactos (351,404,424,444,473,476,497,564). Etiqueta breve y ayuda completa con subscript dinámico conservan criterios y condiciones de búsqueda. La reproducción aislada con etiqueta breve elimina el desborde en los ocho anchos.
- Rentabilidad: identificador semántico del contrato contiene una cadena larga sin separadores de palabra. Reproducción aislada con la cadena real confirma desborde de documento; overflow-wrap:anywhere en el párrafo permite saltos de línea y conserva texto, contrato y scroll interno de tabla. La reproducción no sustituye la validación autenticada de la aplicación.
- Scope Lock y frescura de skill DEV 172ff840 PASS (job 139960526694); SKREF-03/10 consultadas en origen/pin. Sólo tres superficies frontend y registro de cambios, exclusivamente QA. Sin cambios a pruebas, workflows, tolerancia, rutas, API, datos, seguridad, infraestructura, DEV/MAIN o automatizaciones. Rollback por revert. No cerrar IDs hasta evidencia exact-SHA.

## 2026-11-26 — QA: reparación focalizada de los 87 hallazgos del barrido
- Evidencia original exact-SHA 7587791b, run 45822192756, artefactos 15119075622/15118701943/15118084562/15118438869: 2313 PASS, 87 FAIL, 0 NOT_RUN de 2400. Distribución: configuración 16 HTTP 404; compras/ventas 24 interceptaciones de paginador; nuevas compra/venta 16 desbordes tras búsqueda; devoluciones 9, pedidos 5, rentabilidad 9 desbordes de documento; 8 discrepancias de serialización readonly. Los otros tres workflows de ese SHA aprobaron.
- Se prepara catálogo de plan sólo en bootstrap fresh del runner CI QA desechable, con guard de rama, base, host, TLS y entorno; onboarding por API autenticada e idempotente y lectura posterior de suscripción y límites. No se modifica el contrato de producción, roles, persistencia ni migraciones.
- Se limita el touch target del paginador a sus botones de navegación de 44px; se corrige ancho del autocomplete comercial con el pane medido por CDK y se verifica su geometría abierta, cierre y desborde posterior. Tablas afectadas mantienen scroll interno y su ancho se aísla del documento. Se contiene el nuevo estado de suscripción y filtros de rentabilidad. El precio de catálogo se comprueba por propiedad DOM readOnly, no editable y aria-readonly; no se retira ninguna aserción funcional.
- Scope Lock y frescura de Skill en DEV 82add500 PASS; referencias SKREF-03 y SKREF-10 en origen/pin, sin ejecutar scripts externos. Cambios exclusivos en QA, sin tocar DEV/MAIN, workflows, automatizaciones, infraestructura, seguridad o datos reales. Se conserva matriz 150 rutas x 16 anchos, tolerancia 2px, errores HTTP/consola y clic real. La nueva ejecución determinará la certificación; no se retira ningún ID oficial. Rollback por revert.

## 2026-11-26 — QA: reducir causas residuales del barrido integral
- CI 45819360563, smoke 45819360483 y esquema Oracle 45819360764 SUCCESS exact-SHA fa46310a. Esquema de solo lectura: MySQL 8.4.11, 137 tablas de aplicación. Barrido 45819360477: 2051 PASS, 349 FAIL, 0 NOT_RUN de 2400 en 9m57s; los cuatro grupos acreditan 35/35 fixtures. Artefactos 15118415796, 15118401128, 15118066672, 15116887856. Primer fallo: 108 HTTP/consola, 188 select/click, 44 geometría, 9 táctiles.
- Se registra IDevolucionProveedorRepository en composition root: controlador de nota de crédito lo requiere y no estaba registrado. Se usa API real para nota proveedor, nota cliente, devolución cliente y preparación de pedido confirmado independiente, conservando borradores. Sólo datos desechables y JWT/tenant del runner; no se materializa devolución ni se llama a proveedor de pago externo. Se verifica readback de identidad y valores. La suscripción ausente no se ignora ni se inventa.
- Busca SKU acreditado por interfaz en formularios de creación compra/venta, con motivo de exoneración explícito de retiro en mostrador para venta; prueba de apertura con flecha real, sin force ni omitir expectativas. Ajustes de posicionamiento de select en 320/360px, etiquetas decorativas, tracks de reportes, paginación, recepción, asignación y botones de dashboard. Mantiene 150 rutas, 16 anchos, tolerancia 2px y controles de interacción. Cambios transversales requieren regresión real; no se garantiza PASS hasta obtener matriz.
- Scope DEV faadb2d0 PASS y Skill freshness; SKREF-03/10 consultadas en origen/pin, sin scripts externos. Cambios sólo QA, no modificar permisos, migraciones, workflow, infraestructura, DEV/MAIN ni automatizaciones. Rollback por revert; no cerrar IDs.

## 2026-11-26 — QA: correcciones causales del barrido, preservando gate verde
- CI 45812476063 y smoke 45812476154 SUCCESS exact-SHA c4a2425b. Barrido 45812476040: 1853 PASS / 547 FAIL / 0 NOT_RUN, 2400 combinaciones, 9m30s. Artefactos 15114388027, 15114383719, 15113884169, 15113393365. Ejecución histórica 45807653570 concluida. No reintentar SHA antiguo.
- Corrige contrato de URL de períodos contables (controller api/periodos-contables) y digit-info inválido en detalle de cotización. Compra y venta: tracks móviles sin campos comprimidos y cambio de distribución a 1200px para contenido con sidebar; dashboard: enlaces táctiles de 44px. Select: CDK mide el mínimo del pane posicionado, no un hijo mayor que el pane; conserva mínimos, controles y tolerancia original; autocomplete intacto.
- Fixture venta de mostrador con exoneración y motivo válidos, sin alterar cálculo comercial. Recepción: carga rastreada de la orden existente exclusivamente al crear, evita que EF incorpore como Added el grafo previo; no altera saldo, idempotencia ni permisos. Política de costeo por PUT/GET real en BD desechable, después de documentos comerciales. Las causas de HTTP 400/409 requieren confirmación causal en nuevo runner; no se declaran aprobadas por inspección. Se mantienen los 547 hallazgos históricos y todos los checks; no se ocultan 404/500 ni clicks pendientes.
- Scope DEV 482c8dcc PASS y Skill freshness; SKREF-03/10 originales consultadas, sin ejecutar scripts externos. QA exclusiva; preservados contratos DTO, migraciones, auth, tenant, RBAC, arquitectura, workflows, DEV/MAIN y automatizaciones. Sin intervención manual en infraestructura. Regresión causal requerida por cambio runtime; rollback por revert. No se cierra ningún ID oficial.

## 2026-11-26 — QA: corregir ejecutor de barrido tras Quality Gate verde
- CI 45810586842 y smoke 45810586952 SUCCESS exact-SHA c1c53e16. Barrido 45810586850: 1498 PASS / 902 FAIL / 0 NOT_RUN de 2400; matrices 15112797913, 15113916465, 15113536513, 15114356137. Primer fallo: 384 fixtures (24 rutas), 267 HTTP/consola, 80 click, 70 apertura select, 71 geometría select, 11 desborde, 10 campos, 9 objetivos táctiles. El código de servicio normaliza SKU en mayúsculas y el fixture comparaba un sufijo minúsculo; se usa SKU canónico y readback de identidad, dimensión, cantidad y estado. Se preparan por API local catálogos, proveedor, ubicaciones, descuento, transferencias y reservas para las rutas con registros inexistentes. Descuento posterior a preparación comercial. Se preservan guard CI/qa/TLS, tenant, JWT, permisos y datos aislados.
- Aislamiento por página dentro del mismo contexto autenticado para evitar errores tardíos de la ruta anterior; identidad física bloqueada en edición de existencia se comprueba como deshabilitada y cerrada antes de probar el selector editable. No se omiten errores HTTP, ni se flexibilizan geometría o cobertura. Los fallos de la aplicación (incluidos 400/404/500, overlays y layout) permanecen visibles; requieren evidencia y correcciones causales posteriores. Sin cambios a la aplicación, backend, workflows, seguridad, infraestructura, DEV/MAIN o automatizaciones. Scope DEV d871876e PASS y Skill freshness; SKREF-10 consultada. CI del SHA nuevo obligatorio; rollback por revert. Ningún identificador oficial cerrado.

## 2026-11-26 — QA: corregir regresión de identidad en fixtures
- CI 45809675320 / barrido 45809675271 sobre 6f0ed945: Scope Lock rechazó dos usos de un identificador interno inglés coincidente con una identidad retirada. Se renombra exclusivamente la clave y su consumidor a `inventario`; se verifica ausencia de patrones prohibidos en el archivo candidato. Gate y lógica de fixtures intactos, sin excepciones ni cambios de permisos, datos, dependencias, rutas, workflows o arquitectura. Lint, backend, build y presupuesto CSS del SHA anterior PASS; nuevos runs causales requeridos. Gobernanza DEV 1bb252bb y Skill freshness PASS; SKREF-10 consultada. QA exclusiva; rollback por revert. No se certifica barrido ni se retiran pendientes.

## 2026-11-26 — QA: presupuesto CSS, rendimiento del barrido y registros reales
- Run 45808056785 sobre c5fed640: Lint y backend PASS; build Angular PASS, gate de presupuesto FAIL por 50 bytes de exceso en storefront-producto (16,05/16 kB). Se consolidan reglas repetidas de breadcrumbs sin eliminar target móvil de 44px ni cambiar presupuestos.
- Run 45760167294: duración 1h55m21s, cuatro jobs 3427/3474/3455/3458s; navegación 3243/3288/3258/3272s. Dos tandas por max-parallel=2 y un worker serial. Nuevo workflow QA: 4 grupos simultáneos, 2 workers independientes por grupo; misma BD desechable por job, fixtures una vez antes de workers, 150 rutas/16 anchos, mismo umbral 2px y sin reintentos. Se evita esperar encabezados ante HTTP/consola ya definitivos; fuentes con límite explícito. Cambios relevantes de runtime disparan matriz; concurrencia por rama cancela sólo auditorías obsoletas futuras. No se alteran otros workflows ni DEV/MAIN/Tasks.
- Fixtures QA-only con guard de CI/qa/loopback/MySQL TLS y JWT/tenant reales: producto/variante/almacén, compra/orden/recepción/factura/devolución, venta/factura, cotización/pedido, conteo/ajuste. Se verifica lectura persistida y usa ID devuelto; URL real junto a ruta canónica. Si un registro no se acredita, FAIL explícito, sin mocks ni fallback de ID. Sin pagos, correo, WhatsApp ni mutaciones fuera del runner. No se altera lógica comercial, RBAC, backend, DTO ni datos externos. Scope DEV 1bb252bb PASS exacto, plan canónico verificado; SKREF-03/05/10 consultadas. Conciliación three-way: título de página h1 y subencabezado h2 con estilo existente; fallo semántico confirmado en plantilla, sin cambio de contrato. CI y matriz del SHA nuevo requeridos, no se retiran identificadores pendientes. Rollback por revert.

## 2026-11-26 — QA: conservar mobile-first en corrección táctil
- Run 45807653607: TypeScript, lint-quality y escáner PASS; fase 2 rechazó la media query max-width introducida por f93469ce. Se corrigen únicamente los seis estilos nuevos: base móvil y expansión min-width 901px que restaura presentación de escritorio. Validadores, objetivos táctiles, rutas y resto de cambios intactos. Requiere CI causal; no implica certificación integral.

## 2026-11-26 — QA: reparar causas verificadas del barrido de navegador
- Run 45760167294, SHA 4beb6f2e: 4/4 grupos ejecutados y 4/4 FAIL. Matrices originales 15091568288, 15092136590, 15094852984, 15094952659: 12/2400 PASS, 2388 FAIL, 0 NOT_RUN. Primer fallo por combinación: 2010 diferencias de ancho 13/17 px, 176 encabezados de detalle, 132 CORS fuentes por cabecera global de Playwright, 70 otros desbordes y objetivos táctiles. CI funcional 45760167344 y smoke 45760167303 SUCCESS; no se alteran sus workflows ni contratos.
- Se retira extraHTTPHeaders global del config QA; se preserva login real, almacenamiento inicial del tenant solicitado, interceptor existente, bootstrap API/tenant y comprobación fail-closed de cabecera fuera de API local. Se espera carga tipográfica y registra diagnóstico geométrico sin rebajar umbral de 2 px. Se restringen tracks de grid y scroll al contenedor de Métodos de pago, Devoluciones a proveedor y Evaluaciones, y se permite envolver paginador de Pedidos. En Storefront solo se amplían objetivos táctiles móviles identificados. No se cambia lógica comercial, permisos, backend, migraciones, datos ni semántica contable.
- Pendiente: CI exact-SHA y matrices; no certificar causas de 13/17 px ni detalles sin datos hasta verificar. Scope canónico DEV 1bb252bb con Skill freshness PASS; SKREF-03,05,10 consultadas en origen/pin. QA exclusiva, rollback por revert. Sin cambios DEV/MAIN, automatizaciones ni servicios externos.

## 2026-11-25 — QA: certificar regresiones funcionales y reparar arranque Angular del barrido
- SHA `b92f8ee730bd3a7166d08cbf6d4f7562ad13d73f`, run 45758623542 SUCCESS: 132/132 unitarias dirigidas (15+3+4+17+5+3+41+35+9), 72/72 Chromium sin flaky, backend 2447/2447 no integrales (13 advertencias, 0 errores), inicial Angular 615,95 kB y presupuestos PASS. Artefactos 15089510063 backend, 15088824492 browser, 15088399527 stats. El diff hasta ce3f30a1 contiene sólo workflow de barrido y documentación, no cambios funcionales. Run 45758623593 smoke PASS, AUTHENTICATED_FLOWS=NOT_TESTED, DEPLOYED_SHA_VERIFICATION=REQUIRED_SEPARATELY.
- Se retiran del trabajo pendiente las regresiones acreditadas de QA-FN-02 (pagos 4/4: permiso, rechazo, moneda y confirmación; bancos 20/20: filtros, formulario, permiso, duplicación y respuestas fuera de orden); QA-FN-03 (existencias 2/2: variantes vigentes, ubicación ajena, autorización y envío duplicado); QA-FN-04 (asientos 5/5: balance, editor y rechazo); QA-FN-05 (numeraciones 4/4: ámbito, tenant, rechazo y reserva). No se acredita la ejecución real de pagos, conciliación, otras operaciones o todos los módulos por las unitarias. Se preservan los 11 identificadores amplios que todavía tienen trabajo.
- Run 45758941333 SHA ce3f30a1: los primeros dos grupos acreditan bootstrap Oracle TLS 137 tablas/0 pendientes y API readiness; fallaron luego por «Angular local no está disponible» (jobs 139704090351 y 139704090620). La salida del proceso Angular no se imprimió; causa interna exacta desconocida. Se reemplaza nohup ng serve por build development síncrono (conserva API localhost:5005), servicio estático loopback con fallback HTML exclusivamente, verificación del index exacto y readiness API, diagnóstico y cleanup. Config Playwright dedicada evita reescritura/mocks de otras suites, valida identidad y tenant real con bootstrap restringido a BD desechable. No se reducen rutas, resoluciones ni aserciones; nuevo resultado requerido. Sin modificaciones de frontend runtime, API/DTO, datos externos, RBAC, Vercel, DEV/MAIN o Tasks. Scope canónico dev 9a86e142 PASS y frescura 9/9 negativas. Rollback mediante revert.

## 2026-11-25 — QA: corregir autenticación MySQL del barrido local sin degradar TLS
- Run 45758623655, job 139703099588, SHA b92f8ee730bd3a7166d08cbf6d4f7562ad13d73f: el proveedor Oracle aceptó SslMode=Disabled pero rechazó la autenticación caching_sha2_password con «Retrieval of the RSA public key is not enabled for insecure connections». El servicio MySQL 8.4.13 declaró TLS disponible. Se exige SslMode=Required para el MySQL desechable de loopback, sin habilitar AllowPublicKeyRetrieval; control fail-closed de host, base y TLS. No hay cambios de autenticación del servidor, endpoints, frontend, datos ni configuración externa. No se declara aprobado hasta que el nuevo run alcance navegación. El CI funcional anterior se conserva (no se modifican sus paths). Gobernanza DEV 5cb53f77, gate y frescura PASS. Rollback por revert. Actualizado QA-UI-03 con ambos fallos causales y la reparación.

## 2026-11-25 — QA: reparar arranque auditoría y operaciones de finanzas, inventario y administración
- Run 45757865129 SHA 11fe94050f0d1195c14532ba9307f3408c387e2d: todas las etapas funcionales/visuales, compilación, presupuesto, higiene y backend PASS; gate visual fail-on-flaky-tests PASS. Las regresiones nuevas de recepción, períodos, cuenta/checkout y Costeo quedan acreditadas en el alcance dirigido, no en flujos completos. Run 45757865279 smoke PASS. Run 45757865355 4/4 grupos fallaron antes de navegación: Oracle MySQL ArgumentException Requested value 'None' was not found; se alinea SslMode=Disabled al workflow Oracle existente. Sin modificación de BD externa.
- Facturación: usar moneda real en resumen y checkout, verificar éxito y DTO antes de mutar, verificar Aplicar/Anular según controladores vigentes, no iniciar operaciones simultáneas, revalidar diálogo y filtro online. Bancos: cancelación de consulta previa, no guardar sin editor y permisos, no cambiar cuenta de conciliación durante operación. Inventario: secuencias de variante/ubicación, RBAC exacto y combinación vigente, evitar duplicación, preservar stock mínimo persistido. Asientos: no tratar rechazo como éxito, conservar editor y montos, validar montos finitos y permiso. Numeraciones: comparar tenant/ámbito consultado y respuesta, no reservar inactivas ni resultado de otra empresa, evitar falsa confirmación. Pruebas dirigidas incluidas en CI. No se alteran contratos, cálculo, backend, datos ni arquitectura; sólo frontend, workflows QA y documentación. Rollback por revert. Gate canónico DEV 5cb53f77 PASS, SKREF-10 pin vigente consultada. Pendiente validación del SHA nuevo. No se acreditan identificadores completos ni integración pública.

## 2026-11-25 — QA: certificar entrega anterior, compras/contabilidad y ejecutar auditoría aislada
- Evidencia del SHA 70fa2b237d323ceb73be466006af62ab73c5fbf9: CI 45755575602 SUCCESS, 87/87 unitarias (35/35 listados dirigidos: solicitudes 11, centros de costo determinista 6, a11y 5, servicio 7 y CxC 6), backend 2447/2447 no integrales, 13 warnings/0 errores. Inicial Angular 615,95 kB de 650; presupuestos PASS. Chromium 70 passed + 1 flaky (Costeo 390 px, opción Estándar desmontada del DOM; aprobó retry #1); artefacto 15088400362. No se acredita estabilidad del caso flaky. Run 45755575637 disponibilidad/BD PASS pero AUTHENTICATED_FLOWS=NOT_TESTED. Fondos/colores de Pagos con registros a 390/1440, 401 y saldos no positivos CxC, rechazos/cancelación de solicitudes y centros de costo acreditados con fixtures. Se retiran esas comprobaciones del trabajo restante, no los IDs amplios incompletos.
- Costeo: esperar panel único visible y cierre real del overlay entre selecciones; fail-on-flaky-tests en CI dirigido. No se suprime ninguna comprobación de interacción.
- Recepciones: cancelar consulta previa al cambiar orden, validar éxito y correspondencia del saldo con la selección, bloquear guardado no autorizado y no navegar ante rechazo; conservar cantidades. Regresiones dirigidas de carrera, rechazo y doble guardado. Órdenes: bloquear confirmaciones repetidas y revalidar permiso, estado, identidad y secuencia del detalle tras diálogo; cancelar sin falsa alerta. Períodos contables: no interpretar rechazo de listado, alta o cierre como éxito, conservar formulario/datos y revalidar permiso. Pruebas dirigidas nuevas; no se cambia contrato API, cálculo o transacción.
- Barrido: nuevo workflow QA exclusivamente, cuatro grupos de anchos, API local y MySQL 8.4 desechable por job con bootstrap fresh del repo, credenciales de prueba efímeras, sin conexión a datos QA/DEV/PROD. Reporta cada URL PASS/FAIL/NOT_RUN, no se detiene en primer fallo, comprueba ruta efectiva, geometría, superficies con token, errores HTTP y codificación. Artefactos sólo de matriz; no se publican tokens ni trazas de sesión. Los IDs de ejemplo sin fixtures válidos y fallos de login/arranque no certifican pantallas. Pendiente resultado real; no es certificación visual de estados internos ni despliegue público. No se crean Tasks ni se cambian ramas/BD externas. SKREF-10 pin vigente consultada; scope DEV 5cb53f77 PASS (9 negativas). Rollback por revert.

## 2026-11-25 — QA: aislar cierre de sesión Storefront y endurecer barrido responsive
- Cuenta pública: invalidación local antes de esperar logout, revisión de sesión para ignorar respuestas tardías de restore/login/logout; no borrar una sesión posterior por respuesta anterior. El panel cancela sus consultas al cerrar sesión, vacía datos y formularios, evita quitar favoritos duplicados y elimina claves de formularios al autenticar. Pruebas HTTP dirigidas de carreras y prueba de panel cancelado; no cambia autoridad de servidor ni almacenamiento de tokens, no se registran datos de clientes.
- Checkout: invalidar enlace preparado cuando cambian datos de contacto, exigir nueva preparación y bloquear nuevas acciones durante carga/procesamiento; conservar validación y contratos de precios, stock y pagos. Nueva regresión Chromium con API sintética, sin iniciar pago ni abrir WhatsApp real. Se incorpora la spec dirigida al gate QA existente.
- Barrido responsive: exige status HTTP y pathname efectivo (sólo la raíz redirige a login), contenido visible, contextos separados de invitado y autenticado, comprobar redirecciones tardías, aislar resoluciones independientes. No se declara barrido ejecutado ni se usa login real en esta entrega. SKREF-10 consultada en pin 6808966993bf2b2d455d9b6245e960a59a01b9a9. QA exclusivo, sin cambios de BD, backend, contratos, DEV, MAIN o Tasks. CI causal requerido; rollback por revert.

## 2026-11-25 — QA: cerrar brechas de compras, cuentas por cobrar, centros de costo y costeo
- Compras: comprobar permisos de Crear/Editar en query params y en guardado, exigir detalle borrador confirmado para edición, evitar guardado y confirmaciones duplicados, revalidar permiso/estado al confirmar, conservar detalle visible ante rechazo, cancelación sin mutación. Regresiones dirigidas de URL directa, detalle rechazado, guardado rechazado, envío rechazado, cancelación y confirmación concurrente. Sin modificar contratos API ni RBAC backend.
- Centros de costo: comprobar respuesta de activación/desactivación y eliminación, impedir operaciones simultáneas, mantener toggle en último estado confirmado, validar identificador de sucursal entero positivo y evitar guardado sin editor abierto. Suite determinista incorporada al CI; pruebas de rechazo/cancelación y validación. No se amplían permisos de Sucursales ni se modifica DTO.
- CxC: unitarias de sesión 401 tras datos previos, saldo cero/negativo y vencimientos; prueba Chromium del botón Pagos con factura simulada y tema custom a 390/1440 px. Costeo: guard de edición/envío en curso, no aceptar respuesta sin datos; prueba de selección de tres métodos y ayuda comercial sin mutaciones a 390/1440 px. No se alteran importes, historia ni política persistida.
- SKREF-10 en angular/angular@6808966993bf2b2d455d9b6245e960a59a01b9a9 consultada (SKILL.md y testing-fundamentals.md); se preserva infraestructura Angular/Zone.js existente. Scope QA exclusivo, DEV/MAIN/BD/automations intactos. CI exacto requerido; no se declara ninguna certificación integral ni se elimina identificador sin evidencia. Rollback mediante revert.

## 2026-11-25 — QA: certificación dirigida y limpieza de criterios ya acreditados
- Evidencia exacta de `f8ea35a311f36e45f9963d0c255079f56c0dc9dd`: run 45754213288 SUCCESS (tres jobs), run 45754212954 SUCCESS (smoke, disponibilidad/aislamiento/BD, AUTHENTICATED_FLOWS=NOT_TESTED y DEPLOYED_SHA_VERIFICATION=REQUIRED_SEPARATELY). 71/71 Chromium; 73/73 unitarias dirigidas (15+3+4+17+5+3+21+5); backend 2447/2447 no integrales, build 13 warnings y 0 errores. Lint, npm audits y presupuestos PASS, inicial 615,95 kB de 650 kB. Artefactos causales 15087262641 (browser), 15087087117 (stats), 15086723630 (backend). El run anterior 45753779236 canceló su etapa visual al ser sustituido; el nuevo run sí terminó.
- Auditoría de diff/scope: 14 archivos en el changeset funcional, sin modificación de backend, contratos API, RBAC, datos, DEV/MAIN. Scope y gate de frescura del DEV `a1bd12282b68e6c049baa178c6758bca83d7e1f9` PASS (9 self-tests negativos y arquitectura vigente). No se declara auditoría integral final por esta revisión de evidencia.
- QA-UI-02: 3/3 theme-applier (tokens, contraste de barra, respuesta tardía y rechazo) y dos escenarios de tema custom a 390/1440 px; superficies de órdenes, existencias, períodos y CxC comprobaron fondos exactos, barra, nombre y rol. Se acreditan estas correcciones; no se acredita visualmente cada tarjeta Material ni el botón de pagos poblado, ni todos los temas/estados.
- QA-UI-01/QA-UI-03: 5/5 prueba de router; 151 inscripciones, 149 pantallas y dos redirecciones; igualdad del catálogo de navegador (150 URLs incl. raíz), anchos únicos e inclusión de los 13 exigidos (16 totales), contratos RBAC declarados. Se retiran del scope pendiente las omisiones del catálogo. El workflow ejecuta siete specs Chromium filtradas por QA visual, NO `responsive-global.spec.ts`; falta barrido integral. Las superficies/productos/costeo dirigidos cubren los 13 anchos.
- QA-UI-04: costeo-presentacion 4/4, descripción de tres métodos, caso histórico exacto, motivos empresariales intactos y desconocidos. Navegador verifica presentación comercial y motivo empresarial con fixtures a 13 anchos; modales a 390/1440. Falta interacción de cambio y revisión general. La prueba determinista `centros-costo.component.spec.ts`, cuya expectativa de redacción se cambió, no se incluyó en el run; no se declara aprobada.
- QA-FN-01: solicitudes 5/5 incluyendo listado único, filtros, paginación, permisos y rechazo success=false del listado. Modales operativos de compras y superficies de órdenes/recepciones PASS; las ramas de rechazo de detalle/guardado/acciones no tienen prueba dirigida acreditada en ese run.
- QA-FN-02: CxC 4/4: saldo por moneda, enlaces condicionados, 403 y rechazo de carga; superficies vacías aprobadas. Falta 401, saldo no positivo, color botón poblado y recorrido real. QA-FN-04: centros de costo a11y 5/5 (incluye conservar formulario ante rechazo, sin anuncio de éxito) y servicio 7/7; el resto contable sigue pendiente. QA-FN-03/05/06: retirar de la descripción pendiente los casos dirigidos ya cubiertos por Chromium y unitarias, sin inferir paridad de flujos completos.
- QA-CI-04: Vercel status FAILURE por build-rate-limit para `f8ea35a3`; alias QA READY sirve `23dc28d1` (dpl_C473AXAFrnFieRKVZq8p93YUSWC2). No desplegado el SHA funcional certificado en CI. No modificar dev ni contratar planes sin nueva autorización. El registro se reescribe con trabajo restante; siguen 11 identificadores amplios porque no se ha acreditado el criterio de cierre completo de ninguno adicional. Los tres anteriores (QA-CI-02, QA-CI-05, QA-RT-01) permanecen retirados. Changeset exclusivamente documental, sin repetir CI del código equivalente.

## 2026-11-25 — QA: fondos empresariales y rechazos funcionales
- QA-UI-02: barra superior conserva fondoTarjetas/fondoPrincipal como tokens separados y usa el fondo propio configurado, con foreground calculado sobre barraSuperior. Tarjetas Material adoptan --color-surface; Pagos de CxC usa --color-button/--color-on-primary. ThemeApplier ignora respuestas rechazadas o fuera de orden y elimina overrides ausentes. Pruebas de servicio y dos recorridos de navegador con tema sintético comparan colores computados exactos. No se altera configuración persistida ni identidad pública.
- QA-UI-04/QA-FN-04: redacción de sucursal en Centros de costo; si la API rechaza guardado dentro de HTTP exitoso, conserva formulario y muestra error sin anuncio de éxito ni recarga. Prueba a11y dirigida, expectativa antigua adaptada. No se cambia el identificador o DTO.
- QA-FN-01: Solicitudes de compra valida success y data en listado, detalle, guardado y acciones; estado seguro, preservación de formulario/detalle y regresión del listado. No se modifica API, lógica contable, RBAC o datos. SKREF-10 Angular Developer consultada en pin 6808966993bf2b2d455d9b6245e960a59a01b9a9. CI nuevo requerido; no se declara cierre integral de pendientes. Rollback por revert; sólo QA.

## 2026-11-25 — QA: recuperación de deployment y corrección del catálogo responsive
- Vercel: alias canónico QA READY en 23dc28d1, deployment dpl_C473AXAFrnFieRKVZq8p93YUSWC2, rama qa y estado GitHub SUCCESS; variables personalizadas/ocultas 0/0. El bloqueo inmediato de cuota quedó superado. Causa de previews cruzadas identificada en script dev a1bd1228 (ID QA anterior y fail-open para desconocidos); fuera de alcance QA. Sin cambios en DEV, MAIN, datos, infraestructura, credenciales ni automatizaciones. QA-CI-04 sigue activo por aislamiento de builds y recorrido real autenticado.
- QA-UI-03: catálogo responsive compartido por Playwright y prueba del Router efectivo. Se agregan ofertas y cuenta de Storefront y anchos 414, 480, 1280, 1920, 2048, 2400 y 2560; se conservan 375, 412 y 430. La comparación previa a publicación con logs de Router de c65f078f verifica 150 URLs (149 pantallas + raíz), sin omisiones/extras y 16 anchos únicos. Se sustituye el escaneo regex de fuentes por igualdad de catálogo en el gate Angular existente. No se ejecutó todavía el nuevo CI ni el barrido autenticado; no se declara cierre integral. Cambio exclusivamente de pruebas y documentación, sin impacto runtime/API/DTO/RBAC/BD. Rollback por revert. SKREF-10 consultada en angular/angular@6808966993bf2b2d455d9b6245e960a59a01b9a9 (SKILL.md, router-testing.md, testing-fundamentals.md).

## 2026-11-25 — QA: certificación y cierre QA-RT-01
- Cerrado y retirado QA-RT-01 por evidencia exacta de `c65f078fcc0ded19b4de89abfeab7b3413aa7fa6`: run 45750880917 SUCCESS, gate de ausencia de los dos archivos y referencias residuales PASS, 5/5 pruebas de rutas (151 inscripciones únicas, 149 pantallas, 2 redirecciones; componente activo y guardas conservados), 19/19 pruebas dirigidas de listados, build, lint, presupuestos y 69/69 Chromium; backend Release y pruebas no integrales PASS. Árbol Git confirma que sólo queda la implementación activa de CxC. La retirada de la alternativa está autorizada; no se modifica endpoint, DTO, permisos, semántica contable ni datos. El recorrido autenticado pertenece a QA-CI-04/QA-FN-02 y no se declara aprobado por este cierre.
- QA-CI-04: run de certificación viva 45750880973 SUCCESS (disponibilidad, proxy QA, noindex, storefront y DB); la salida declara AUTHENTICATED_FLOWS=NOT_TESTED y requiere verificar SHA servido aparte. Cuenta personal Vercel autorizada, variables 0/0; alias canónico todavía en `464d0e02` READY, estado Vercel de `c65f078f` FAILURE por límite de compilaciones reportado en enlace de estado. Consulta exacta de deployment QA sin registros. Preview dev `a1bd1228` READY dentro del proyecto QA pese a omisión de ramas esperada: diagnóstico adicional, no se asume causa ni se manipulan aliases/configuración. Dashboard autenticado observado en una pestaña existente, no recorrido integral ni prueba exacta del nuevo SHA.
- Registro activo reduce 12 a 11 identificadores. Este changeset es exclusivamente documental; conserva equivalencia del código, configuración y pruebas con `c65f078f`. No se modifican DEV, MAIN, BD, infraestructura, secretos ni automatizaciones. No se fuerza despliegue o reinicio de cuota.

## 2026-11-25 — QA: cierre de dos pendientes CI y retirada de alternativa CxC
- Se retiran QA-CI-02 y QA-CI-05 del registro activo por evidencia causal de 464d0e02908a3205e3191b82e7a7871e9f4026df, run 45748241922 SUCCESS. Presupuestos de advertencia PASS sin modificar angular.json (16 kB por estilo de componente, 650 kB inicial; 615,27 kB inicial medido); prueba del aviso persistente de detalle en 13 anchos y regresión de galería aprobadas, 69/69 Chromium. No se inventa un tamaño exacto de estilo que Angular no imprime. Diagnóstico por archivo ejecutado, angular-stats-summary.json guardado y artefacto qa-angular-build-stats ID 15084422243 con dos archivos subido correctamente.
- Acceso Vercel QA recuperado mediante la cuenta personal autorizada del propietario. Alias canónico asociado a deployment dpl_2AChVTxyYWmPmT931yRRDYnaGRF5 READY, commit 464d0e02 y ref qa; inspección de variables sin descifrar devuelve cero personalizadas y cero ocultas. El contrato de binding por VERCEL_PROJECT_ID pasó CI; certificación viva 45748241886 SUCCESS. Se reduce QA-CI-04 a lo pendiente: recorrido autenticado y nueva verificación tras cambios pertinentes. No se alteran configuración, variables ni despliegues manualmente.
- Se eliminan exclusivamente frontend/src/app/features/finanzas/cuentas-por-cobrar/cuentas-por-cobrar.component.ts y cuentas-por-cobrar.routes.ts, por autorización expresa del propietario. La ruta activa en app.routes.ts y su contrato Facturacion/Ver, componente activo, FacturaService, permisos, endpoint, datos y semántica contable permanecen intactos. La ruta efectiva y pruebas dirigidas del componente activo pasaron en el SHA base; se incorpora gate de ausencia de archivos y referencias residuales (incluido servicio duplicado) antes de nueva compilación. QA-RT-01 permanece hasta CI causal del nuevo SHA. Se conserva la historia de Git y rollback por revert. SKREF-10 Angular Developer consultada en angular/angular@6808966993bf2b2d455d9b6245e960a59a01b9a9 (SKILL.md y define-routes.md).
- Inventario 151 inscripciones/149 pantallas/2 redirecciones confirmado, 69/69 navegador con fixtures; no equivale a auditoría autenticada de todas las rutas. No se modifica DEV, MAIN, API, datos, permisos, secretos ni automatizaciones.

## 2026-11-25 — QA: cierre del paquete inicial y continuidad de interfaces
- Cierre QA-CI-01: SHA a787c64c, run 45746351075 SUCCESS, tamaño inicial 615,27 kB (umbral 650 kB, máximo 750 kB), 20 aperturas de modales verificadas, pruebas unitarias y 68/68 Chromium. Reducción desde 992,23 kB; los presupuestos de angular.json permanecen intactos. Se retira el pendiente acreditado.
- QA-CI-02: la medición previa bajó de 18,04 a 16,32 kB (324 bytes de exceso). Se comparte una región viva persistente para avisos entre Inicio, Catálogo y Detalle, conservando el aviso visible, safe areas y espacio sobre compra móvil. Se eliminan 512 caracteres de estilos locales de detalle; la medición compilada y prueba de navegador del nuevo SHA quedan pendientes. Se incorpora prueba unitaria y regresión de aviso en 13 anchos. El validador conserva los contratos de accesibilidad.
- CI conserva evidencia directa del build y rechaza advertencias de presupuesto sin cambiar los límites de Angular. Se reutiliza analyze-angular-stats.mjs (stats.json/browser-stats.json), sin duplicar algoritmos; el baseline obtiene sus presupuestos del angular.json vigente, no de cifras históricas. Se distingue presupuesto verificado de desglose por entrada no disponible. No se certifican estadísticas inexistentes.
- Costeo: se explica promedio ponderado, FIFO y estándar según los métodos de la API; ayuda contextual antes de cambiar política, indicando que no se recalculan costos previos. Se conservan motivos históricos, DTO, servicios y registros. Nuevas pruebas de descripción de métodos.
- Cuentas por cobrar activa: se presentan saldos separados por moneda sin conversiones; enlaces de venta y pagos condicionados a permisos vigentes y pagos sólo con saldo positivo. Se preserva enlace a factura y endpoint de consulta. Errores 401/403 en español sin exponer datos; pruebas de permisos, monedas y contrato incorporadas a CI. El componente alternativo aún no se elimina: falta acreditar ausencia de consumidores y paridad real.
- Se añade inventario de rutas directamente desde Router.config al gate de QA (151 inscripciones esperadas, 149 pantallas y dos redirecciones), con permisos heredados, parámetros y metadata de módulo/acción. No acredita recorrido visual de las pantallas.
- Evidencia a787c64c: único estado Vercel solqaryn_qa SUCCESS, certificación de disponibilidad/BD 45746351070 SUCCESS. Inspección del SHA activo y variables de proyecto pendiente de acceso (403; autorización 404); no repetir sin nueva evidencia. No se modifican DEV, MAIN, API, datos, secretos ni recursos de infraestructura.

## 2026-11-25 — QA: presupuesto de frontend, aislamiento de builds y depuración de pendientes
- Evidencia anterior exacta 96f29f21: CI 45744000829 SUCCESS (68/68 Chromium, higiene, frontend, backend, rutas y listados), disponibilidad/BD 45744000883 SUCCESS. No acredita SHA desplegado ni flujos autenticados. Advertencias medidas: initial 742,95 kB frente a 650 kB, detalle de producto 18,04 kB frente a 16 kB.
- Se elimina la carga raíz de Material Dialog conservando los defaults en cada apertura; se protegen explícitamente las excepciones existentes del escáner, Finanzas y Recepciones. Nuevo control estático tipado sobre las aperturas de la aplicación y regresión de defaults. Se añade diagnóstico de estadísticas del build; budgets intactos.
- Se comparten pie de catálogo/detalle y selector de fuente de vista previa con sus variantes visuales, identidad, enlaces, foco y comportamiento originales; se elimina repetición de dimensiones de galería por breakpoint y regla sin consumidores. Pruebas de componentes y regresión pública ampliada, con espacio inferior de compra móvil preservado. Medición compilada y regresión pendientes del nuevo SHA.
- El propietario confirmó eliminación del proyecto Vercel redundante mediante capturas, conservando el ID autorizado y dominio QA. Ignore-build omite IDs explícitos desconocidos, mantiene el comportamiento sin ID y contratos por rama; runtime rechaza propiedades heredadas. Pruebas positivas y negativas del comando. No se modifican recursos, variables ni facturación de Vercel.
- Registro activo: se retiran las verificaciones ya completadas; la regresión exact-SHA y cobertura pendiente de QA-CI-03 se consolidan en QA-UI-03 y certificación final, sin perder criterios. Persisten medición de budgets, despliegue exacto, acceso autorizado y validación integral real. Sin cambios de DEV, MAIN, backend ni datos.

## 2026-11-25 — QA: listados de Solicitudes y Centros de costo
- Solicitudes de compra: superficie y filtros compartidos, tabla única con scroll local, acciones según estado/permiso, estado vacío contextual y paginación en español. Se mantienen editor, detalle y transiciones existentes; no se alteran servicios ni API.
- Centros de costo: filtros dentro de la superficie, listado paginado con total del servicio existente, búsqueda/reinicio, cancelación de lecturas anteriores, estado vacío/error, tabla y tema institucional. Se conservan las acciones y permisos.
- Se incorporan pruebas unitarias de los dos listados y contrato del servicio de centros de costo a QA CI. La regresión visual autenticada y las pruebas nuevas de navegador siguen pendientes; no se sustituye su evidencia por la unitaria.
- En 965bfab3 aprobaron las nuevas pruebas de rutas únicas/permisos, build de producción y backend. El fallo documental de scope se reparó en b03c4b3d; validar nuevo HEAD. Sin cambios en DEV, MAIN, contratos, datos ni infraestructura.

## 2026-11-25 — QA: restauración de higiene documental
- Se retiran menciones de identidad no vigente de la documentación activa, sin cambiar el validador ni sus patrones. Se conservan los enlaces causales a GitHub y el contrato autorizado. El control de scope detectó el defecto en run 45743625598 / 965bfab3.
- Comparación de configuración de rutas: 172 inscripciones anteriores, 151 actuales, cero duplicadas, misma primera coincidencia de cada URL; 149 rutas de pantalla, más dos redirecciones. Pendiente gate exact-SHA de Angular.

## 2026-11-25 — QA: registro único de rutas y continuidad de certificación
- Se eliminan expansiones redundantes de Transferencias y Facturas de proveedor, y la segunda inscripción de Cuentas por cobrar. Se preservan exactamente las primeras rutas efectivas, sus componentes, guards, metadata y lazy loading. No se elimina el componente alternativo hasta verificar paridad y consumidores.
- Se incorpora regresión de rutas efectivas, unicidad, permisos y componente activo de Cuentas por cobrar a QA CI. Sin cambios de servicios, API, datos, dependencias, DEV o MAIN.
- Evidencia previa 4a556cd6: CI 45742232482 SUCCESS, 68/68 Chromium, 52 escenarios de 13 anchos y 16 adicionales; Costeo 13/13; build inicial 743,24 kB; certificación de disponibilidad 45742232552 SUCCESS (no cubre autenticación ni SHA desplegado). Persiste aviso de 650 kB/SCSS de storefront.
- El contrato de entorno autoriza QA exclusivamente mediante prj_BIjoIFQz2oSHCosjj7lcc5blck9E. Los checks externos de Vercel reportan cuota; queda pendiente contrastar sus IDs y dependencias con el contrato vigente. Evidencia: estados de commit 4a556cd6 y 965bfab3. No se elimina ni modifica ningún proyecto Vercel.

## 2026-11-25 — QA: Costeo, superficies y matriz responsive de 13 anchos
- El motivo histórico exacto de la migración de costeo se presenta en español comercial sin modificar la persistencia ni motivos registrados por empresas. Se ajustan descripción, fechas visibles, superficies, filtros, tabla, scroll, paginación y detalle con tokens y controles existentes.
- Se amplía la suite de superficies a 52 escenarios sintéticos (13 anchos por 4 grupos) y se integran pruebas unitarias de paginación y presentación de Costeo al gate QA. Se conservan las regresiones anteriores. No es certificación autenticada integral.
- Evidencia previa: 046fbbcf, run 45741260378 SUCCESS, 25/25 Chromium y build inicial 743,24 kB; run 45741260357 SUCCESS. Persiste aviso de 650 kB y SCSS de storefront. Se actualiza registro de pendientes y se conserva el fallo de cuota de Vercel solqaryn_qa. Gobernanza STRICT exact-SHA verificada. Sin cambios de API, backend, datos, DEV o MAIN.

## 2026-11-25 — QA: restauración del presupuesto de compilación y paginación localizada
- Se retira MatPaginatorIntl del bootstrap y se localiza su proveedor compartido en 20 vistas paginadas. Se conservan las etiquetas, navegación, guardas y contratos; no se aumentan los límites de compilación.
- Se añade control estático contra importación eager del paginador y contra consumidores sin proveedor, más pruebas de las etiquetas y rangos. Verificación exact-SHA pendiente de CI. Scope Lock de DEV 3cb65287: run 45738293793, frescura y 9 negativos PASS.
- Se consolida el registro de continuidad QA: sólo pendientes y condiciones de aceptación, sin certificar correcciones todavía no probadas. No se modifica DEV, MAIN, backend ni datos.

## 2026-11-25 — QA: segunda revisión institucional de listados y textos
- Se extiende la tarjeta y scroll institucional a compras, existencias, períodos y cobros; se revisan bancos, asientos y estados financieros, sin modificar dominio.
- Paginación Material en español mediante proveedor compartido y microcopy sin jerga interna. Se añaden pruebas de nuevas superficies en tres resoluciones.
- Se corrige la aserción ambigua de Transferencias: espera POST y estado del resumen; conserva cancelación sin escritura, escritura única y permisos. Run anterior 20/22 con 2 fallos de Transferencias. Certificación nueva pendiente de CI y recorrido autenticado.

## 2026-11-25 — QA: filtros, superficies y reapertura de confirmaciones
- Se corrige la causa de la regresión de Productos: el estándar flex afecta sólo hijos directos, todos los filtros comparten fila adaptable y desaparece el contenedor vertical incompatible.
- Transferencias, Reservas, Conteos y Ajustes usan una tarjeta de listado con el token existente fondoTarjetas, filtros comunes, tabla y estado vacío contenido. Se elimina paginación de cero elementos en Transferencias. Se revisan textos de Productos, Almacenes, Ubicaciones, Kardex, Costeo y listados de inventario.
- La ejecución 45734701200 falló cinco escenarios por desmontaje del modal de confirmación durante la segunda pulsación. Los botones de transición respetan pendiente() y las pruebas esperan el cierre efectivo, reactivación y reapertura; no se omiten casos ni aserciones de escrituras/estado/permisos.
- Nueva regresión sintética en 1440/390/320 px de geometría de filtros y tarjeta/estado vacío, contraste de superficies y limpieza de filtros. Referencias fijadas SKREF-03, SKREF-06, SKREF-10 consultadas, sin ejecutar herramientas externas. Sin cambios backend/API/DB, DEV o MAIN. Certificación exact-SHA y visual autenticada pendientes.

## 2026-11-25 — QA: regresión de modales de inventario
- Pruebas sintéticas de transferencia, reserva y conteo en escritorio y móvil: abrir/cancelar, transición confirmada, actualización del listado y visibilidad por permisos. Se adaptan las expectativas históricas a confirmación Material y se mantienen las rutas directas.
- La tabla institucional centraliza scroll horizontal y ancho intrínseco.

## 2026-11-25 — QA: transferencia, reserva y conteo físico
- Se reutilizan los formularios, detalles y tablas existentes en modales XL desde sus listados. Se mantienen rutas directas y permisos; no se crea eliminación de documentos de stock cuando no existe operación de dominio.
- Confirmaciones con revalidación del tenant, permiso y estado, también para captura de conteo. Las solicitudes HTTP se cancelan al destruir el editor. No se modifican API, reglas de stock ni base de datos.

## 2026-11-25 — QA: coherencia del foco Material
- Se refuerza el color de la etiqueta activa en el estándar único, manteniendo excepciones para campos inválidos y deshabilitados. La prueba espera la transición de Material y comprueba el mismo color del borde, además de geometría y foco único. No se reduce la exigencia de la regresión.

## 2026-11-25 — QA: foco compuesto sin supresión de accesibilidad

- Se excluyen exclusivamente los inputs/selects administrados por Material del anillo nativo global, en vez de sobrescribir su outline. Se conserva el foco compuesto de Material y el indicador de contraste forzado, así como el foco de botones auxiliares. Corrección causal de lint-quality de la ejecución 45733523860, sin modificar ni exceptuar el gate. Pendiente verificación exact-SHA.

## 2026-11-25 — QA: modales y tablas de ventas y compras

- Listados transaccionales con tabla única desplazable, acciones Ver/Editar/Eliminar según permiso y estado Borrador, apertura XL del mismo formulario y detalle existente. Confirmaciones de borrador/confirmación/eliminación/anulación y comprobantes; revalidación del tenant, permisos y estado, cancelación sin mutaciones. Se preservan cálculos, rutas directas, auditoría, documentos y API. Los detalles en modal mantienen la factura disponible por enlace; no se cambia su ruta todavía.
- Prueba Playwright sintética de cancelación, confirmación, permisos, tabla en móvil/escritorio y preservación de ruta. Pendiente CI exact-SHA; no modifica datos ni backend, DEV o MAIN.

## 2026-11-25 — QA: estándar único de campos y modales, corrección de regresión visual

- Se elimina el doble anillo de foco de Material sin eliminar el foco accesible de controles nativos; contorno, etiqueta y caret consumen token de contraste del tema. Se consolidan los estilos de foco y chrome de diálogo en `styles/_institutional-controls.scss`; se restituye padding superior del contenido (Material lo suprime tras el título), color legible de encabezado y botones y foco inicial en el diálogo.
- Regresión Playwright de edición de talla en 1280/390/320 px: geometría de etiquetas, foco de texto/número/textarea, contraste de título/botones, cancelación y no mutación. Referencias originales SKREF-10 Angular (6808966993bf2b2d455d9b6245e960a59a01b9a9) y SKREF-03 Impeccable (2149fcce39a90bb409df5f16515f316a76dc6199), sin ejecutar herramientas externas. Sin cambio de dependencias, API, datos, DEV o MAIN. CI y revisión autenticada exact-SHA pendientes.

# QA — 2026-11-25 — Regresión visual institucional y contexto de editores

- Catálogos y métodos de pago retienen contexto verificado al abrir el formulario y lo revalidan antes de escribir; no se autoriza el guardado con otra empresa.
- Playwright dirigido a tallas: dos viewports, tabla alineada sin desborde de página, consulta y confirmación sin cierre accidental, conservación de datos al cancelar, y POST/PATCH solo tras aceptar. API sintética, sin mutaciones de datos reales. Se incorporan al CI QA existente y se guardan capturas.
- La certificación efectiva depende del resultado del workflow exacto y no sustituye revisión autenticada de otros módulos.

# QA — 2026-11-25 — Recuperación de acciones de variantes en diálogo institucional

- Productos conserva acceso visible a variantes y existencias, apertura XL con autorización y contexto de empresa, confirmaciones de guardado/estado/galería, y actualización del listado al cerrar. Detalle conserva acciones autorizadas como operaciones independientes.
- No cambia la API, existencias ni datos de usuarios; rutas anteriores permanecen disponibles. Prueba de cancelación de edición añadida. La certificación del nuevo SHA requiere CI y revisión de interfaz.

## 2026-11-25 — QA: usuarios, edición y membresías en modales institucionales

- Ver M, crear/editar L y empresas/roles XL; confirmación previa de cambios, bloqueo y eliminación, revalidación de contexto/permiso, restablecimiento de estado visual si se cancela. Conserva protecciones de usuario actual y permisos separados de rol y contraseña. Tabla única con filtros y scroll. Sin cambios de RBAC backend, datos o API. Pruebas y revisión visual pendientes.

## 2026-11-25 — QA: tablas institucionales de productos, categorías, roles y medios de pago

- Productos conserva columnas, miniaturas, acciones, filtros y paginación en tabla única desplazable. Categorías y roles incorporan filtros de búsqueda/estado, conteo y tabla compartida; acciones de eliminación/duplicado revalidan contexto y permiso. Métodos de pago agrega filtros, bloquea reordenación mientras hay filtrado y usa control compartido para confirmaciones.
- Sin cambios de API o datos; CI y revisión visual exact-SHA pendientes.

## 2026-11-25 — QA: almacenes y ubicaciones internas migrados

- Apertura de formularios en modal L con permisos, confirmación de altas/ediciones/estado/eliminación; scroll propio y tabla institucional única, conservando filtros, paginación, relaciones padre y sucursal. Sin cambios de inventario, datos o API. CI y revisión visual pendientes.

## 2026-11-25 — QA: corregir compilación de duplicación de descuentos e impuestos

- Las entradas de texto de duplicación pasan por el controlador institucional y revalidan permiso/contexto, incluyendo la segunda etapa de código único de impuestos. Corrige TS2339 detectado por CI del SHA 42ccc639.

## 2026-11-25 — QA: clientes, clasificaciones y sucursales migrados

- Modales reutilizables XL/M/L, confirmaciones de guardado y estado, confirmación del crédito y sus operaciones sensibles, validación de contexto y permisos. Se conserva estado original del cliente durante edición, controles de sistema/predeterminado de clasificación y ownership de sucursales. Tablas únicas con scroll y filtros, sin retirar paginación/exportación/segmentación.
- Sin cambios de API, datos, DEV ni MAIN; CI y revisión visual exact-SHA pendientes.

## 2026-11-25 — QA: proveedores, descuentos e impuestos migrados

- Formularios reutilizados en modales institucionales M/L, confirmación antes de crear/editar/activar/desactivar/eliminar y revalidación de permisos/contexto. Tabla única con scroll, búsqueda, estado, acciones y pie compartidos. Se preserva estado original del proveedor al editar y se bloquea edición si falla carga. Pruebas del control compartido incluidas en QA CI.
- Referencias aplicadas: Governance, SKREF-10 Angular y SKREF-03 Impeccable desde pin registrado. Sin cambios de API/datos, DEV ni MAIN. Certificación exact-SHA y visual pendientes.

## 2026-11-25 — QA: control reutilizable de acciones institucionales

- Adaptador compartido para abrir editores protegidos, confirmar acciones y revalidar contexto/permiso tras la respuesta. Pruebas negativas de cancelación, revocación y cambio de empresa. Sin cambios de API o datos.

## 2026-11-25 — QA: categorías y roles en modales institucionales

- Categorías y roles abren creación/edición en modales L/M respectivamente, reutilizan formularios y conservan rutas protegidas. Confirmación previa de guardado y cambio de estado, con permisos revalidados y contexto de empresa verificado. Se preservan galería, rol de sistema y duplicación con nombre confirmado.
- Sin cambios de backend, RBAC, datos, DEV ni MAIN. Pruebas y revisión visual exact-SHA pendientes.

## 2026-11-25 — QA: productos en modales institucionales

- Lista de productos: ver, crear y editar abren el modal XL y conservan las rutas protegidas para accesos directos. El detalle modal es consultivo, conserva imágenes y exportación autorizada, y el editor reutiliza su formulario y validaciones de variantes/inventario sin duplicar lógica. Se exige confirmación de guardado y cambio de estado; eliminar usa modal S. Los cierres por cambio de contexto se conservan como protección de datos.
- No cambia API, inventario, permisos, base de datos, DEV ni MAIN. CI y validación visual autenticada pendientes; rollback por revert del changeset en QA.

## 2026-11-25 — QA: catálogos y métodos de pago adoptan modales institucionales

- Colores, tallas, marcas y modelos: formulario mediano, confirmación explícita al guardar o cambiar estado, filtros de búsqueda/estado y tabla institucional con scroll propio, alineación coherente y pie. Conserva validación de tallas de un carácter.
- Métodos de pago: formulario grande, confirmaciones para guardar, activar/desactivar y reordenar; tabla y pie compartidos. Se conserva el orden y las reglas de negocio. Regresión de cancelación de guardado agregada al test de catálogos; certificación visual y CI pendientes.

## 2026-11-25 — QA: base institucional de modales y tablas

- Cuatro tamaños reutilizables, configuración Material centralizada con bloqueo de cierre accidental, cabecera y pie con color secundario y contraste calculado. Consulta individual y alertas existentes adoptan el estándar.
- Estilos compartidos para tabla, filtros, encabezados, pie y alineación por columna. Migración de consumidores y revisión visual autenticada pendientes; sin cambios de backend, datos, DEV ni MAIN. Rollback: revertir este changeset en QA.

## 2026-11-25 — QA: consulta individual y auditoría de acciones administrativas

- Consulta individual reutilizable de solo lectura con campos explícitos, foco de diálogo, cierre al cambiar contexto de empresa/usuario/rol y galería de categorías mediante API existente. Incorporada en catálogos maestros, sucursales, almacenes, ubicaciones, clientes, proveedores, roles, métodos de pago, descuentos, impuestos y registros operativos seleccionados de inventario, finanzas, caja y pagos. Se preservan los permisos de mutación, la protección del último administrador y la eliminación lógica.
- Catálogo de permisos separado de la asignación a roles: consulta y búsqueda aunque no existan roles no administradores; errores explícitos, bloqueo de cambios durante carga/guardado, rechazo de respuestas obsoletas al cambiar rol. No se habilitan permisos nuevos ni se cambian endpoints.
- Regresión de consulta, catálogo sin roles editables y tabla única de clientes incluida en QA CI. Auditoría por código fuente; certificación visual y operativa pendiente de CI y validación autenticada. Sin cambios de backend, base de datos, Render, configuración general, DEV ni MAIN. Rollback: revertir este changeset en qa.

## 2026-11-25 — QA: corregir NETSDK1004 en ensayo de migración

- Restaurar NuGet y compilar API Release antes de generar SQL EF10. Run 45708742692: respaldo y restore PASS; escritura QA omitida. Se conserva el control de SQL y certificación física; nuevo intento limitado al SHA padre.

## 2026-11-25 — QA: ejecución única autorizada de migración de galería

- Workflow de aplicación única restringido al repositorio, rama QA y SHA padre aprobado. Respaldo cifrado nuevo y restauración comprobada, generación EF10 del delta exacto, whitelist de SQL, ensayo aislado y certificación postmigración sin relajar fingerprints. Sin migración automática en Render, sin DEV/MAIN ni credenciales nuevas. La ejecución real y las pruebas Cloudinary quedan sujetas a evidencia de los respectivos jobs.

## 2026-11-25 — QA: preflight de activación de la galería

- El backup cifrado con restore aislado reconoce únicamente dos estados exactos: baseline anterior (137 tablas incluyendo historial, 108 migraciones) o baseline con galería (138 tablas, 109 migraciones, marcador y tabla presentes). No se amplían tolerancias para otros drifts.
- Runbook QA de migración, backup, certificación y despliegue manual del backend. No se habilita aplicación automática de migraciones.

## 2026-11-25 — QA: galería de categorías por empresa

- Hasta cinco imágenes por categoría, portada elegida por orden, vista previa, retirada y edición con control de concurrencia; almacenamiento de imágenes validado y separado por empresa.
- Nueva tabla aditiva `CategoriasGalerias` y migración Oracle EF10 `20261125212000_CategoriasGalerias`; conserva las categorías existentes. Certificación QA de esquema read-only mantiene fingerprints de la baseline y exige estructura y marcador de la nueva tabla.
- Portadas reales en inicio/listado público y galería en detalle; fallback visual cuando no hay fotos. Carga optimizada, imágenes contenidas, contrato anterior compatible.
- Validaciones dirigidas backend y frontend incorporadas. Aplicar migración únicamente en QA tras respaldo verificado y revisar certificación antes de desplegar backend. Sin activar migraciones automáticas en arranque. DEV y MAIN no se modifican.

## 2026-11-25 — QA: densidad visual de portada y tarjetas de categoría

- Ajuste móvil de jerarquía tipográfica, espacios, imagen hero y etiqueta destacada sin solapamiento; tarjetas de categoría reducidas y destacados verticales con altura mínima adaptable al contenido, título ajustado, descripción y precio visibles. Imágenes con contain dentro de su marco. Se conserva identidad, funciones y el ancho al 75% de destacados. Regresión Playwright ampliada para comprobar geometría de título, descripción, precio e imagen a 320/390/768/1366px. No se cambian API, datos, permisos ni dependencias. Scope Lock DEV 562cb93 run 45699418085 PASS; rollback mediante revert del changeset exclusivamente en qa.

## 2026-11-25 — QA: corrección TS2345 del formulario de variantes

- Run 45697121191: higiene y backend SUCCESS; frontend falló en `npm run lint` porque `editar()` usaba `FormGroup.setValue` sin el control nuevo `almacenInicialId`. Se inicializa explícitamente a null tanto al editar como al cancelar, manteniendo el bloqueo de cantidad en edición y evitando reutilizar el almacén de otra alta. Se conserva el formulario tipado, sin casts ni relajación de validaciones.
- Regresión unitaria dirigida a edición de variante, limpieza al cancelar y rechazo de stock positivo sin almacén, incorporada a QA CI antes del build; no se suprimen controles. Sin cambios de API, datos, dependencias, arquitectura, permisos o ramas dev/main. Scope Lock DEV 76484e42: run 45696324947 PASS; validación del nuevo SHA QA pendiente. Rollback: revertir sólo este changeset en qa.

## 2026-11-25 — QA: alta de stock físico y disponibilidad del Storefront

- Alta de producto y de variante: selección explícita de tienda/bodega activa para unidades iniciales positivas desde la interfaz; registro físico por variante en la misma transacción de creación, sin modificar reservas, tránsito ni movimientos existentes. Verifica Inventario.Crear, Almacenes.Ver y empresa autorizada antes de escribir. Campo API aditivo para conservar clientes legacy; sin fallback de cantidad para variantes sin existencia física.
- Los filtros Agotado/SoloDisponibles reutilizan la elegibilidad del repositorio de inventario público. La invalidación de caché existente de ExistenciaVariante se conserva. Sin migración, cambios de datos históricos, cambios de dependencias ni escrituras en dev/main.
- Prueba de controlador para 5 unidades, almacenes operativos/no operativos y aislamiento entre empresas; QA CI pendiente. El stock de productos previamente registrados debe reconciliarse en su almacén físico real; no se asume ubicación ni se duplican existencias. Rollback: revertir únicamente este changeset en qa.

## 2026-11-25 — QA: proporciones de destacados y galería del Storefront

- Corrección autorizada exclusivamente en qa: ancho de destacados al 75% del anterior por breakpoint, altura de medio y espaciados reducidos proporcionalmente, sin reducir tipografía ni cambiar identidad; tarjeta vertical. Detalle: columna de miniaturas solamente si hay varias imágenes, miniaturas de tamaño uniforme con 8px de separación y scroll propio, imagen completa con contain y alineación de las cuatro áreas en escritorio, reflow móvil.
- Regresión Playwright dirigida a una imagen, tres imágenes, stock publicado de cinco (fixture, no certificación de datos QA), tamaño destacado y 320/390/768/1024/1366px; integrada en QA CI. No cambia API, datos, autorización, arquitectura, dependencias ni dev/main. Scope Lock DEV run 45696324947 success y frescura PASS; ejecución del nuevo SHA pendiente. La discrepancia entre cantidad de compatibilidad y existencia física requiere reconciliación separada; no se habilita venta por fallback. Rollback: revertir exclusivamente este changeset en qa.

## 2026-11-25 — QA: tabla de Clientes con desplazamiento propio

- Corrección visual autorizada exclusivamente en qa. El propietario rechazó las tarjetas de clientes en móvil y pidió conservar la tabla original de nueve columnas con scroll horizontal propio. Se elimina la segunda representación de filas y la regla que ocultaba la tabla hasta 920px. El contenedor conserva el ancho disponible, admite foco y desplazamiento táctil/teclado; la tabla mantiene un mínimo de 900px para legibilidad. Filtros, segmentación, acciones y paginador se conservan; el paginador permanece fuera del scroll. No se alteran el shell global, diseño de otros módulos, API, datos, RBAC, backend ni ramas dev/main.
- Regresión Angular de tabla única, estado vacío y permisos incorporada a QA CI; Playwright M5 verifica 320/390/768/920/1024/1440px, acceso a última columna y ausencia de desborde del documento. Ejecución pendiente: no se certifica captura móvil ni E2E hasta obtener evidencia. Rollback: revertir exclusivamente este changeset en qa.

## 2026-11-25 — QA: contrato MySQL 8.4.11

- Autorización explícita del propietario, exclusivamente rama qa: corregir QA_MYSQL_PATCH_MISMATCH del run 45684532918. Versión observada 8.4.11 por el propietario. Guard de Render por entorno, configuración Staging, Blueprint QA y workflows QA de esquema y backup/restore homologados; DEV/PROD conservan 8.4.8 y appsettings base intacto.
- No cambia API/DTO, proveedor Oracle EF10, esquemas, datos, migraciones, RBAC/JWT, TLS, CORS, secretos, integraciones ni automatizaciones DEV. El control de esquema sigue fail-closed: versión exacta 8.4.11 (incluye sufijo de distribución), 136 tablas, hashes de topología, baseline Oracle, triggers y CHECK. Pruebas de rechazo de parches no autorizados, cruce de entornos y migraciones QA; se conserva paridad de claves y se registra fingerprint distinto por versión. La ejecución CI/certificación y el despliegue QA aún no están acreditados. Rollback: revertir solo este changeset en qa y coordinar el valor de Render con el SHA restaurado, sin downgrade del servidor MySQL.

## 2026-11-25 — QA: permitir tallas de un carácter

- Solicitud expresa del propietario: corrección exclusivamente en qa. El formulario de catálogos y la validación de creación/edición del backend permiten tallas como S, M, L y 0 (1–120 caracteres; sin espacios solos). Marcas, colores y modelos conservan su mínimo de 2. Sin cambios de API, DTO, persistencia, migraciones, JWT, RBAC, auditoría, aislamiento, integraciones ni ramas dev/main.
- Pruebas dirigidas: formulario (creación, edición, longitud, valores vacíos y otros catálogos), servicio (creación/edición, duplicados, longitud máxima y rechazo sin persistencia); QA CI ejecuta regresión frontend y suite backend. Evidencia de ejecución pendiente en este SHA; no se certifica despliegue. Rollback: revertir exclusivamente este changeset en qa.

## 2026-11-25 — QA: normalización documental de la identidad autorizada

- Corrige exclusivamente las dos referencias al nombre anterior del equipo Vercel introducidas en el changeset 163fe61; la identidad canónica del proyecto nuevo sigue siendo `prj_BIjoIFQz2oSHCosjj7lcc5blck9E`, dominio `https://solqarynqa-nu.vercel.app`, cuenta personal autorizada sólo para QA. No se modifica el guard ni se autoriza infraestructura retirada.
- Evidencia: jobs 139376244606 y 139376251238 fallaron por el mismo patrón documental; frontend y backend CI del changeset previo aprobaron. Sin modificación de runtime, pruebas, secretos, ramas dev/main, infraestructura ni configuración de despliegue. Revalidación de Scope Lock/CI pendiente en el nuevo SHA.

## 2026-11-25 — QA: homologación del nuevo proyecto Vercel y servicio Render

- Scope expresamente autorizado por el propietario: sólo qa, base `ad47c41dd6a3afc139b5daa44c183891d1480e24`. Project ID y dominio verificados en la vista del proyecto Vercel; servicio Render `srv-dc3390c0916s73fi7q30` verificado en rama qa. Nuevo binding `prj_BIjoIFQz2oSHCosjj7lcc5blck9E` -> QA -> `https://solqaryn.onrender.com`; origen `https://solqarynqa-nu.vercel.app`. Retira la identidad anterior de la allowlist de QA, sin fallback.
- Actualiza guard de startup, rama de build, pruebas positivas/negativas, workflow de certificación viva para los endpoints nuevos y documentación canónica. Blueprint QA refleja el servicio nuevo con auto-deploy Off; no se aplica Blueprint ni se modifican recursos/secretos. Se conservan DEV/PROD, API/DTO, datos, migraciones desactivadas en Staging, JWT, base/usuario QA, Cloudinary, SMTP y 28 claves administradas.
- Evidencia previa: despliegue Vercel de `ad47c41dd6a3afc139b5daa44c183891d1480e24` observado READY desde qa; Scope Lock DEV exact-SHA `ee5fd6e3b6f7f12febc66d926c36ce503571a693`, run 45661942743 SUCCESS y prueba de frescura SUCCESS. El nuevo SHA aún requiere CI, CORS, Production Branch qa, despliegue manual backend y readiness/proxy/noindex; no se certifica operatividad. Rollback por revert del changeset en qa y restitución explícita de la configuración QA correspondiente, sin reactivar recursos retirados.

## 2026-11-25 — QA: compatibilidad acotada del toolchain Vercel

- Por orden expresa del propietario, incorpora selectivamente el validador, la política y sus pruebas desde DEV `6523c8099fd73d2b18676686548a2d937d11cdce` a QA `288a29b86989ae2efa8e8d1acc2752dac7f4dd71`, sin merge de ramas. La segunda instalación de Vercel del 25-nov reportó Node 24.22.3 y npm 11.19.1 tras compilar Angular correctamente.
- Se preservan los pins exactos Node 24.21.0 y npm 11.19.0 en CI/local y las declaraciones del manifiesto; únicamente en Vercel se admite Node 24.x desde 24.21.0 y npm 11.19.x. Las versiones fuera del contrato siguen rechazadas. Sin modificación de dependencias, API, DTO, datos, migraciones, auth, secretos, automatizaciones o PROD. Sin cambio de arquitectura.
- Evidencia anterior a publicación: Scope Lock DEV exact-SHA run 45659173082 SUCCESS; frescura de skill PASS. Pruebas puras de política 5/5 PASS en Node 22.16.0 del entorno de inspección (no certificación de toolchain real); blobs de política y pruebas comprobados por hash Git. Caso observado 24.22.3/11.19.1 aceptado en modo Vercel y rechazado en CI/local. CI y despliegue QA del nuevo SHA pendientes; rollback por revert en QA.
- No se cambian los bindings de proyecto ni los dominios QA: requieren el nuevo Project ID y origen frontend verificados.

## 2026-11-25 — QA: contención responsive del listado de Clientes

- Aplica solo las dos vistas/estilos del commit 39203b5961ae7a7961e1a74c3cdf14a6d98688a9 (PR #4062, todavía abierto contra main), tras comprobar que las versiones base HTML y SCSS de QA coinciden con el padre de la corrección. No fusiona ramas ni altera TypeScript, permisos, API, datos o descarga de imágenes.
- La tabla tiene desplazamiento interno accesible, y pantallas de hasta 920 px muestran tarjetas. Se verificará compilación en el SHA de QA y el comportamiento visual tras el despliegue de QA.

## 2026-11-24 — QA: corrección acotada de dependencias npm

- Aplica los manifiestos validados por GitHub Actions, corrida 45514234636. fast-uri 3.1.9, undici 8.12.4 y zod 4.6.6; mantiene Angular CLI 22.2.1. Los dos hashes Git se verificaron contra el job 138869432468 antes de publicar.
- Retira el workflow temporal del candidato. Queda por verificar la CI ordinaria del nuevo SHA y los despliegues, acceso e integraciones de QA. No importa cambios de dev/main ni modifica producción.

## 2026-11-24 — QA: evidencia aplicable del lockfile validado

- El candidato 45513745524 pasó en QA. El job emite el delta limitado a los dos manifiestos y sus hashes Git para que el cambio se pueda aplicar y comprobar sin ejecutar el ZIP. Solo después de las mismas auditorías, lint, build y routing; no despliega ni escribe desde CI.

## 2026-11-24 — QA: candidato reproducible para auditoría npm

- Basado exclusivamente en QA `0cb199d1`; la corrida 45513062216 verificó el scope y falló en la auditoría frontend de fast-uri, undici y zod (arrastrado por Angular CLI).
- Añade una ejecución de evidencia limitada a QA, sin secretos, permisos de escritura ni despliegue. Genera el lockfile candidato en el runner, mantiene el pin de Angular CLI y publica solo los manifiestos si instalación, auditorías, lint, build y routing aprueban. No modifica todavía las dependencias de la rama ni certifica QA.

## 2026-11-24 — QA: readiness JSON acotado y alcance de evidencia

- Autorización expresa del propietario: reparar exclusivamente qa sin importar dev/main. Base QA 5cedcc91bfb2b69562e7093bc1fa3d1251fa31f3.
- Causa: run 39841881271 falló con jq parse error en el proxy después de aceptar HTTP 200. La espera ahora requiere JSON ready/database connected, mantiene header QA y tiene timeouts por petición y reintentos acotados. Los cuerpos de error no se imprimen en la nueva espera del proxy.
- La certificación viva se limita a refs/heads/qa. QA CI se ejecuta también al cambiar esa certificación. El resultado distingue disponibilidad/sonda DB de SHA desplegado y flujos autenticados, que este workflow no acredita.
- Impacto: dos workflows QA; sin cambios de API, DTO, dependencias, auth, migraciones, secretos, servicios compartidos ni automatizaciones dev. La sonda DB preexistente conserva únicamente su tabla temporal QA. Rollback: revertir este commit en qa preservando historia.
- Evidencia previa: QA CI 39841881249 aprobó compilación/lint/auditoría npm y pruebas backend no Integration el 22-oct; no equivale a validación actual. Vercel QA dpl_CWHe9q9dwFFBSZweWVR4CtmQYLa6 y Render QA dep-db6kbd5g1s2s73couoog servían f935cc0c93add0ce321245ee8fa3c6a5a874f2f2 al revisar. La repetición del job antiguo fue rechazada por GitHub por antigüedad superior a un mes.
- Validación: CI nueva pendiente tras publicación; aislamiento efectivo/grants, credenciales propias QA, Cloudinary y login con usuario mínimo siguen pendientes. No certifica QA listo ni autoriza promoción.
- Gobierno: skill canónica e01f126082e00352aed39e52660f065c25175474 verificada con Scope Lock 45509576023 (self-tests de frescura PASS); STANDARD Drive canónico consultado. SKREF-06 leído desde blader/humanizer@9862685f575c65a8247f90369951df1b3416e3d6/SKILL.md para esta entrada. Sin cambio Angular/UI, modelado de amenazas ni profiling: referencias correspondientes NO_APLICA.

## 2026-10-12 — QA Oracle EF10: esquema, backup cifrado y adopción certificada

- QA recibió únicamente los controles operativos de schema y respaldo por excepción de bootstrap, sin desplegar aplicación nueva; el guard de PR de promoción `dev → qa` permanece vigente. PR #3572 cerrado sin merge al detectar el guard.
- Auditoría QA: 136 tablas de app; 107 migraciones históricas; marcador Oracle inicialmente ausente; fingerprints tablas/FK/índices, triggers (2) y CHECK (1) idénticos a DEV. Evidencia runs 38302451112 y 38302585075.
- Respaldo QA transaccional AES-256 y restore MySQL efímero `137/137` tablas con conteos exactos: 38302947961. Ensayo oficial Oracle EF10 `adopt` sobre restore PASS, seguido de adopción real de solo metadata (historial EF `107→108`, tablas de negocio `136` sin cambios) y readback PASS: 38303606678. Se retiró el job temporal de adopción.
- Preflight QA read-only independiente `QA_ORACLE_SCHEMA_CERT=PASS`, `QA_DATABASE_WRITES=0`: run 38304163633. Se versionan los workflows seguros en DEV y el registro auditable: `docs/evidencias/modernizacion/QA_ORACLE_EF10_CERTIFICACION_2026-10-12.md`.
- Fase 11 **todavía no es 100%**: falta promoción de código por PR #3567, despliegue/smoke QA exact-head y autorización explícita QA→PROD. SMTP real y `solqaryn.com` aplazados; 11 imágenes Cloudinary DEV pendientes de normalización física. MySQL Aiven 8.4.8 y servicios Free sin cambios.

## 2026-10-12 — Readback exact-head de auditoría Cloudinary DEV y decisiones diferidas

- El run [38298651685](https://github.com/solqaryn/Solqaryn/actions/runs/38298651685) verificó en Aiven MySQL 8.4.8, lectura exclusiva, 11 imágenes de producto en rutas DEV no canónicas, 1 comprobante sin archivo, 2 fotografías de perfil canónicas y 3 usuarios sin fotografía; ningún origen QA/PROD entre los 17 registros examinados. Normalización física NO certificada; originales intactos.
- Se actualizó el documento Cloudinary con desglose del artefacto sin exponer URLs/PublicId y con plan de migración segura reversible. Se preserva confirmación del propietario de descarga individual y ZIP funcionales.
- Se formaliza SMTP real como excepción operativa `DEFERRED_BY_OWNER`, **NO PASS**, sin compras; `solqaryn.com` permanece aplazado; las 10 automatizaciones VAEP pausadas no cambian; Render Free no cambia.
- La revisión de `html5-qrcode@2.3.8` se completó sin reemplazo: última npm, sin vulnerabilidades directas conocidas en Snyk, mantenimiento inactivo; seguimiento condicional y tests npm/Playwright permanentes.
- Sólo documentación DEV, sin efectos en runtime, rutas, secretos, QA, PROD o DNS. QA Oracle real, promoción exact-head QA y autorización independiente PROD siguen pendientes.

## 2026-10-12 — Reconciliación del cierre de descargas DEV y auditoría de Cloudinary sin costes

- La corrección de imágenes del PR #3569 se integró en `dev` (`71bcfbee`) tras 15/15 checks `SUCCESS`. Vercel DEV `READY` y Render DEV `live` están en ese commit. El propietario verificó descarga de imágenes y ZIP en su sesión; el readback de binarios y normalización física quedan separados.
- Se moderniza exclusivamente el inventario de locators Cloudinary de DEV: clasifica los `PublicId`/URL del cloud `riyrzmob` por superficie contra las carpetas reales del código, protege secretos con GitHub Environment DEV y publica **solo contadores agregados**. No mueve imágenes, no escribe en MySQL ni ejecuta cambios en Cloudinary.
- Se ejecutan pruebas puras en PR sin secretos y el inventario SQL read-only sólo en push a `dev`. MySQL Aiven 8.4.8 queda congelado y el código QA/PROD continúa sin promoverse.
- Las decisiones aplazadas se preservan: `solqaryn.com`, SMTP real, Render paid/always-on, VAEP 10 tareas pausadas y evaluación futura de html5-qrcode. No se compra nada ni se usa TinyFish. El cierre de Fase 11 integral sigue pendiente de esquema Oracle de QA, exact-head QA y autorización PROD.

## 2026-10-12 — Corrección de descarga de imágenes de productos Cloudinary (DEV, sin compras)

- Incidencia reportada: `GET /api/productos/7/imagenes/9/descargar` devuelve 400 por mismatch entre la carpeta persistida de Cloudinary DEV y el folder canónico actual. Evidencia aportada por el propietario, sin divulgar secretos.
- `CloudinaryImageStorageService`: mantiene la validación de origen/cuenta/folder; habilita **solo para descarga en DEV** una ruta alternativa de assets ya registrados cuyo patrón conserva `solqaryn_dev/productos/empresas/{tenant}` y versión, restringida al producto y tenant autorizados. Upload/delete, QA y PROD continúan fail-closed y sin aliases de negocio.
- `ProductosController`: obtiene `StorageTenantContext` desde el permiso tenant-autorizado y revalida la membresía activa; descarga individual y ZIP pasan el contexto al storage. El ZIP falla completo si falta cualquier recurso, sin reporte falso de éxito ni contenido parcial.
- `producto-detail.component.ts`: mensajes de error por tipo HTTP y extensión JPG/PNG/WebP según el Blob recibido.
- Pruebas de validación de URL, tenant, ambiente, cuenta y ausencia de permiso de borrado. Certificación requiere CI PR y exact-head DEV, seguido de smoke HTTP autenticado. **No se declara aún reparación live ni migración de activos.**
- Se conserva MySQL Aiven 8.4.8 aprobado. No se usan TinyFish, compras ni cambios a Render Cloudinary, Aiven persistente, QA, main o PROD. La normalización física posterior se mantiene separada con backup/readback/rollback.

## 2026-10-10 — Fase 11: preflight QA sin cambios de datos ni costes

- DEV origen `b11ce636`: 9/9 workflows SUCCESS. PR de promoción `dev -> qa` #3567 en borrador; QA no promovido ni certificado. Se preserva Aiven MySQL **8.4.8** aprobado y Render Free, sin compras.
- `.github/workflows/qa-ci.yml`: ejecutar QA backend, frontend, lint, build y npm audit también en PRs hacia QA, antes de integrar 485 commits modernizados sobre la rama divergente.
- `.github/workflows/qa-schema-recovery.yml`: retirar el recovery automático obsoleto que intentaba migraciones Pomelo sobre QA y reemplazarlo por un preflight Oracle EF10 **100 % solo lectura**, con fail-closed por esquema, baseline, contrato N0.6 o versión/binding MySQL. Sin SQL DDL/DML ni backups expuestos en PR.
- Evidencia causal y condición de rollback: `docs/evidencias/modernizacion/FASE_11_CERTIFICACION_DEV_Y_PREFLIGHT_QA_2026-10-10.md`.
- No declarar Fase 11 al 100 % hasta resolver adopción/migraciones y smoke QA exact-head y el requisito SMTP OAuth2 real expresamente solicitado; el aplazamiento previo del transporte en Render Free no equivale a PASS E2E. Sin cambios en QA, `main`, PROD, secretos o servicios.

## 2026-10-10 — Fase 11: readiness real Render Free y reintento limitado en smoke DEV

- El `DEV - Certificación funcional final` ejecutado tras el PR #3565 en el HEAD `26f358aee5fc6c049547691d0fbdd7ca9ec9a85a` falló en el gate de identidad/categorías/productos con HTTP 502, después de que las rutas HTML habían pasado. Los logs de Render documentaron el arranque posterior del runtime DEV y la conexión a Aiven `solqaryn_dev`.
- Corrección exclusivamente del workflow DEV: espera fail-closed de readiness HTTP directa Render y por proxy Vercel, comprobando JSON `status=ready` y `database=connected`, durante un número limitado de intentos. Las tres llamadas JSON de identidad/tienda tienen reintentos limitados para errores transitorios. Si el runtime no responde correctamente, sigue siendo fallo certificable, no se ignora el estado 502.
- Se rearmó el checkpoint de certificación DEV para ejecución automática después de integrar el fix en `dev`. Aiven sigue en MySQL `8.4.8`; no se compra/actualiza ningún servicio; no se cambia producto, API, schema, credenciales, QA, main ni PROD.
- `FASE_11_INTEGRAL` no puede declararse `CERTIFIED` por este cambio aislado: se exige posterior CI exact-head, smoke real completo, SMTP OAuth2 real y QA según el alcance aprobado. Reversión: `git revert` del commit de corrección del gate en DEV.

## 2026-10-10 — Fase 11: prearm de smoke real DEV y backup/restore de Aiven a efímero

- Se actualizan únicamente los checkpoints canónicos `.github/checkpoints/dev-final-functional-certification` y `.github/checkpoints/backup-request` para ejecutar tras su promoción controlada a `dev` los workflows existentes de smoke público, Cloudinary/branding, routing Vercel/Render, MySQL, backup cifrado real DEV y restore same-artifact en runner local descartable.
- El cierre posterior exige `DEV - Certificación funcional final` y `SOLQARYN - Backup/restore topology exactness` en `SUCCESS` exact-head; el último se activa solo si el mensaje de squash incluye el marker `[SOLQARYN-BACKUP-TOPOLOGY]`. `SOLQARYN - Backup operativo de DEV` no debe ejecutar su job real sin el marker distinto `[SOLQARYN-BACKUP-REAL]`.
- Aiven permanece en MySQL 8.4.8 aprobado. La lectura real de `solqaryn_dev` puede producir solo un respaldo cifrado efímero; la restauración destructiva se limita a MySQL local del runner. No se actualiza el motor, no se escribe en Aiven ni se toca QA/PROD.
- Estas pruebas no sustituyen la certificación SMTP OAuth2 real ni autorizan `dev -> qa` / `qa -> main`; si hay fallos de HTTP o de integridad se aplica STOP y recovery del scope en DEV antes de cualquier promoción.
- Rollback de los checkpoints: revert normal en `dev`; no se revierten datos ni se toca otro entorno.

## 2026-10-10 — Decisión de Aiven MySQL 8.4.8 para certificación integral

- El propietario ratifica **MySQL Aiven 8.4.8**; 8.4.11 no estaba disponible en Aiven. El servicio compartido `solqaryn-mysql` de DEV/QA/PROD queda **sin actualización, sin mantenimiento iniciado y sin cambios de credenciales/esquemas/datos**.
- `.github/workflows/modernization-phase1-aiven-mysql.yml` fija el objetivo de inspección a 8.4.8 y aplica fail-closed si `SELECT VERSION()` difiere del pin aprobado; conserva verificación de identidad, metadatos Aiven de solo lectura, backup cifrado y conteos antes/después. Los artefactos históricos que describen la propuesta 8.4.11 no se reescriben.
- La certificación post-merge debe aportar workflow Fase 1 `SUCCESS` al HEAD exacto de `dev`; no se promueve a QA antes del cierre de todos los gates exigidos para Fase 11 (incluido SMTP OAuth2 real).
- Rollback: revert normal del changeset documental/de workflow en DEV, nunca `maintenance-start` en el servicio compartido ni actualización automática de MySQL.

## 2026-10-10 — Fase 11: reparación del gate de backup/restore ante Oracle EF10

- El gate `.github/workflows/backup-restore-dev.yml` deja de crear el esquema con migraciones Pomelo retiradas; adopta `Solqaryn.DatabaseBootstrap` en modo `fresh` y verifica 136 tablas, `OracleBaseline`, EF `pending-model=0`, SDK 10.0.401 y `dotnet-ef 10.0.12`.
- Las pruebas vuelven a ejecutar en PR contra `dev` y en push DEV cuando cambia el contrato de backup/restore o su schema Oracle. Se preservan cifrado GPG, checksum, retención, integridad de sentinels, restore destructivo **solo local efímero**, arranque de API restaurada y pruebas fail-closed contra PROD/bases no descartables.
- Se elimina de este fixture la antigua variable de logo global y se impide la aplicación automática de migraciones al arrancar la API recuperada. No se modifica el runtime de producción, provider Oracle, schema persistente ni las scripts de backup reales.
- Este changeset no autoriza ni ejecuta `dev -> qa` o `qa -> main`. La certificación integral Fase 11 sigue condicionada a CI exact-head, smoke real y los demás requisitos definidos por el propietario; SMTP OAuth2 real no se presume aprobado.
- Rollback: revertir únicamente el changeset del workflow en `dev`; no se reescribe historial, no se restauran bases persistentes.

## 2026-10-10 — Fase 10: modernización aislada de testing .NET

- `Microsoft.NET.Test.Sdk 17.10.0 → 18.10.1` y `Moq 4.20.70 → 4.21.0` únicamente en el proyecto de pruebas. EF InMemory/SQLite mantienen las versiones 10.0.12 ya alineadas con EF productivo.
- xUnit permanece en v2 (`xunit 2.8.1` y `xunit.runner.visualstudio 2.8.2`) sin migrarlo a v3. Su eventual evaluación 4.0.1 es un changeset independiente y no forma parte de esta fase.
- Nuevo gate permanente `.github/workflows/modernization-phase10-testing-net.yml`: scope lock, pinning exacto, build Release, suite de unitarios completa, regresión focalizada EF SQLite/InMemory/Moq, audit NuGet directa/transitiva y dictamen fail-closed; integración Oracle/MySQL y tenancy cubiertos también por gates Fase 6/Fase 7 y DEV en el mismo SHA.
- Impacto limitado a tooling/test, CI y documentación. No cambia runtime productivo, API, seguridad, schema, migraciones, credenciales ni entornos `main`, QA o PROD.
- **Cierre condicionado:** exigir PR y push post-merge con gates `SUCCESS` exact-head y P0/P1=0; preservar referencias y recuentos en la conversación GitHub del PR. Contrato de pruebas en `docs/evidencias/modernizacion/FASE_10_TESTING_NET_2026-10-10.md`.

## 2026-10-10 — Recovery del CI ERP-N0.6 sobre Oracle EF Core 10

- Se elimina de la validación activa N0.6 el replay de migraciones Pomelo que ya no pertenecen al runtime de `dev`. El workflow verifica la autoridad Oracle EF 10.0.9 / EF Core 10.0.12 con `OracleBaseline` sobre MySQL 8.4 efímero.
- Toolchain fijado mediante `backend/.config/dotnet-tools.json`, `dotnet tool restore` y comprobación `dotnet-ef 10.0.12`; cadena de conexión CI con `SslMode=Disabled` y `PROJECT_SCOPE_LOCK` verificado.
- Cobertura fail-closed: bootstrap fresh canónico, scripts de lectura C1/C2/C3, integraciones `MovimientoInventarioOrigenTipadoIntegrationTests`, constraints/FKs/triggers y ausencia de drift EF.
- Exclusivamente CI en `dev`; no modifica datos persistentes, migraciones, provider de producción, API, RBAC, tenancy, `main`, QA ni PROD.
- La certificación exige run de PR y post-merge `SUCCESS` en HEAD comprobado; sin ambos no se declara cerrado. Rollback: revertir únicamente el changeset del workflow.

## 2026-10-07 — Fase 9: QuestPDF aislado 2026.9.1

- Changeset exclusivo QuestPDF: `2024.3.6 → 2026.9.1`; sin cambios de EF/provider, schema, DB, Cloudinary, SMTP, main, QA o PROD.
- Baseline 2024.3.6 preservado como artifact inmutable y comparado contra 22 PDFs candidate reales sobre los mismos fixtures: siete perfiles de factura en corto/largo/Unicode más reporte administrativo.
- Fuentes Lato preservadas; QuestPDF 2026 queda con `UseSystemFonts=false`, `ThrowOnMissingFontFamilies=true` y `ThrowOnMissingTextGlyphs=true`.
- Dimensiones/paginación, POS58/POS80, caracteres especiales, reporte PDF, adjunto de correo, concurrencia y regresión NuGet resultaron técnicamente verdes.
- QR dentro de PDF y attachments embebidos son N/A porque no existen en la superficie productiva; PDF/UA permanece no habilitado y no se declara compliance.
- El propietario confirmó la elegibilidad declarada para QuestPDF Community 2026; `Dictamen Fase 9` pasó sobre el HEAD post-merge `03c889be18a1266bed7eed30e8c8c5e46ee74809`, junto con Fases 6/7/8, compilación DEV, aceptación integral y scope lock.
- Fase 9 queda cerrada y certificada en `dev` con `P0=0`, `P1=0`; Fase 10 no iniciada.

## 2026-10-07 — Hotfix seguridad: retiro de ImageSharp 3.1.12

- NuGet/GitHub Advisory empezó a reportar vulnerabilidades nuevas sobre SixLabors.ImageSharp 3.1.12, incluyendo severidad high, durante la revalidación de Fase 9.
- Se retira SixLabors.ImageSharp del runtime productivo y se migra exclusivamente `ImagenUploadSecurity` a SkiaSharp 4.152.1 + `SkiaSharp.NativeAssets.Linux.NoDependencies` 4.152.1.
- Se preservan JPG/PNG/WebP, firma/MIME/extensión, límites 10 MB/4096 px/16 MP, decode real y re-encode desde píxeles para eliminar metadatos del archivo de entrada.
- No cambia DB, schema, EF/provider, QuestPDF, Cloudinary, SMTP, auth, RBAC, tenancy, QA, main ni PROD.
- Fase 7 y Fase 8 siguen exigiendo cero vulnerabilidades conocidas; no se añadió supresión de advisories.

## 2026-10-07 — Fase 8: modernización NuGet .NET 10

- FluentValidation sube de 11.9.2 a 12.1.1; se elimina FluentValidation.AspNetCore 11.3.0 y la validación MVC se reemplaza por un filtro async propio que resuelve `IValidator<T>` desde DI y preserva ModelState.
- BCrypt.Net-Next sube de 4.0.3 a 4.2.0 con compatibilidad de hashes existentes certificada.
- Swashbuckle.AspNetCore sube de 6.6.2 a 10.2.3; OpenAPI/Bearer y multipart `IFormFile` quedan cubiertos por smoke real.
- CloudinaryDotNet sube de 1.25.1 a 1.29.3 y ClosedXML de 0.104.2 a 0.105.1.
- IdentityModel queda alineado en 8.23.0, incluido OpenIdConnect/Protocols; JwtBearer permanece 10.0.12.
- SixLabors.ImageSharp permanece en 3.1.12: 4.1.2 exige licencia válida en build para dependencia directa y no se introduce una obligación/licencia nueva sin autorización. 3.1.12 permanece bajo el gate de vulnerabilidades.
- Microsoft.AspNetCore.Http.Features no existe como PackageReference; FormOptions proviene de ASP.NET Core 10. Caching.Memory 10.0.12 y System.Text.Json permanecen en el shared framework/transitivas sin referencias directas redundantes.
- Gate permanente: `.github/workflows/modernization-phase8-nuget.yml`. Alcance exclusivo dev; sin main, QA, PROD ni Fase 9.

## 2026-10-06 — Cierre post-merge Fase 7 y reconciliación N2.3

- HEAD post-merge técnicamente certificado: `7013a55cd7491c3c79d6808df5db9ba0b8580f40`.
- Fase 7 `37540172636`, Fase 6 `37540172761`, DEV CI `37540172730`, aceptación `37540172606`, Fase 4 `37540172583` y Fase 5 `37540172750`: PASS.
- Fase 7: 2388/2388 unitarios, 27/27 integración, fresh bootstrap 136 tablas, pending=0, Docker health/readiness PASS, tenancy PASS, NuGet vulnerability gate PASS.
- Fase 6 post-Fase7: provider productivo Oracle, 107 migraciones Pomelo preservadas, replay Oracle=false, P0=0, P1=0.
- Se corrige el workflow N2.3 de `SslMode=None` a `SslMode=Disabled`, valor compatible con Oracle Connector/NET, y se habilita su validación en PR hacia `dev`.
- Se reconcilian las evidencias Fase 6/Fase 7 y autoridades arquitectónicas para reflejar el estado real integrado en `dev`.
- Sin promoción a `main`, QA o PROD.

## 2026-10-06 — Fase 7: .NET 10 + EF Core 10 + Oracle MySQL

- Se ejecutó el retarget del backend a `net10.0`/C# 14 con SDK 10.0.401 y runtime/ASP.NET 10.0.12.
- EF Core, Design y `dotnet-ef` quedan en 10.0.12; JwtBearer en 10.0.12; provider productivo Oracle `MySql.EntityFrameworkCore` 10.0.9.
- Se retiraron Pomelo/MySqlConnector de los proyectos productivos; las 107 migraciones Pomelo permanecen como historia auditable fuera del runtime y la cadena activa usa `OracleBaseline`.
- Bootstrap fresh Oracle certificado: 136 tablas y cero pending model changes. Exact-head previo al cierre documental `ce66441e5c58435571ea774a424c8c8f21e33225`: Fase 7 run `37520039924` PASS con 2388/2388 unitarios, 27/27 integración, tenancy PASS, NuGet vulnerable=0 y Docker .NET 10 health/readiness PASS. Fase 6 post-Fase7 run `37520039999` también PASS con `P0=0` y `P1=0`. Evidencia persistida en `docs/evidencias/modernizacion/FASE_7_DOTNET10_EF10_2026-10-06.md`.
- Se añadió gate permanente `.github/workflows/modernization-phase7-dotnet-ef.yml` y se alinearon workflows operativos de backend a SDK 10.0.401 / dotnet-ef 10.0.12; probes históricos explícitos se mantienen aislados para reproducibilidad.
- No se promovió `main`, QA ni PROD; no se escribieron datos productivos ni secretos.

## 2026-10-05 — Punto 27: reconciliar arquitectura con el exact-head vigente

- `ARCHITECTURE.md`, `PROJECT_CONTEXT.md`, `PROJECT_INDEX.md`, `ARCHITECTURE_CHANGELOG.md` y este changelog reflejan Oracle EF10/net10 como runtime productivo de `dev`; Pomelo/net8/EF8 queda como historia pre-Fase7.
- Fase 6 exact-head `37330696772`, HEAD `425f9cab0ed291401c081d7946289875eb11e798`: `success`, `FASE_6_MYSQL_EF_PROVIDER=PASS`, `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`; scope lock `37330696444` también `success`.
- El toolchain vigente de `dev` es SDK 10.0.401/runtime 10.0.12 y EF Core/Design/CLI 10.0.12 con Oracle EF 10.0.9; Fase 7 está ejecutada.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_27_DOCUMENTACION_ARQUITECTONICA_2026-10-05.md`.

## 2026-10-05 — Revalidación del Punto 6: bootstrap Oracle desde SQL package

- Probe `37280729749`, HEAD `cf0607908701e5a9e3015dcc463f2a6beb87b2cf`: `success`; SQL bootstrap de base vacía produjo 136 tablas, equivalencia SQL/EF y baseline `true`, adopción sin DDL, `has-pending-model-changes` y rollback a Pomelo con 107 migraciones preservadas.
- Artefacto `oracle-baseline-candidate-37280729749`, 237,107 bytes, SHA-256 `309175859be6cc938e2a4edfdc3a162055a79c20fce31cb1828b79ccbde626a8`, expiración 2027-01-03.
- Punto 6 cerrado. Únicamente CI efímero; sin uso de bases persistentes ni Fase 7.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_6_ORACLE_CLEAN_BOOTSTRAP_2026-10-04.md`.

## 2026-10-05 — Revalidación del Punto 5: historial Pomelo preservado

- Inventario actual: 107 fuentes timestamped, 107 atributos `[Migration]` únicos y cero duplicados; 67/107 contienen tokens de provider MySQL/Pomelo.
- No hay diferencias de las migraciones ni del `.csproj` de Infrastructure entre el baseline del probe y `b86bf80b9cd2f3ca223fa3c59b810e123781db7a`.
- Probe Oracle baseline `37280097642` sobre ese HEAD pasó; aplicó la historia y el rollback dejó `pomelo_history=107` con esquema/datos intactos.
- Punto 5 cerrado; sin reescribir historia, cambiar producción o iniciar Fase 7.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_5_MIGRATION_HISTORY_PRESERVED_2026-10-04.md`.

## 2026-10-05 — Cierre del Punto 4: Oracle baseline, paquete SQL y rollback

- Probe exact-head `37279558796`, HEAD `3dbc3d33f1ee79466a7b53e9ce6e323f492e071e`: success.
- Bootstrap del SQL package en base vacía creó 136 tablas; equivalencia física SQL/EF y baseline `true`; adopción sobre esquema Pomelo sin DDL `PASS`.
- Rollback Oracle→Pomelo preservó esquema, datos, usuario semilla, 107 migraciones históricas y marcador Oracle; `has-pending-model-changes` pasó tras bootstrap/rollback.
- Punto 4 queda cerrado. Sólo MySQL efímero; sin cambios productivos ni Fase 7.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_4_ORACLE_BASELINE_ADOPTION_2026-10-04.md`.

## 2026-10-05 — Reapertura del Punto 4 por ampliación del probe Oracle baseline

- La certificación histórica `37230813349` fue exitosa en su SHA, pero el workflow añadió posteriormente SQL bootstrap en base vacía, comparación física ampliada y prueba de rollback Oracle→Pomelo. El éxito viejo no cubre esos pasos.
- Se amplió el disparador de push a `backend/**`; se reejecutará el workflow actualizado como parte de la revalidación del Punto 4.
- El punto queda abierto hasta la nueva corrida. No se toca producción ni se ejecuta Fase 7.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_4_ORACLE_BASELINE_ADOPTION_2026-10-04.md`.

## 2026-10-05 — Cierre del Punto 3: probe EF9/Pomelo9 net8 y net10

- Tras conservar el fallo `37277207917` (límite de 64 caracteres en el lock EF de una base efímera), se añadió el test nuevo a la transformación de nombres temporales del probe.
- Rerun `37278090999`, HEAD de código `dc063110fca28eb7e715322ab3aff214ab211cc9`: `success`; unitarios 2388/2388 e integración 28/28 en net8 y net10; auditor tenant certificado en ambas lanes; migraciones, `has-pending-model-changes` y comparación de columnas/índices aprobados.
- Punto 3 queda PASS. EF9/Pomelo9 permanece como puente efímero; el stack productivo no cambia y Fase 7 sigue sin ejecutarse.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_3_EF9_POMELO9_SOLO_PUENTE_2026-10-04.md`.

## 2026-10-05 — Punto 3: corregir fixture de longitud de base efímera

- El probe exact-head `37277207917` aisló el fallo a un test MySQL de concurrencia agregado recientemente: el nombre temporal más el sufijo del lock EF excedía el límite de 64 caracteres. Net8 unitarios pasaron 2388/2388 e integración 27/28; se conserva esta corrida fallida como evidencia.
- Se añade `SecuenciaDocumentoConcurrencyIntegrationTests.cs` a la lista que acorta identificadores sólo dentro del checkout efímero del probe. Revalidación pendiente del commit correctivo; Punto 3 sigue abierto.
- No cambia producción, `.csproj`, historial de migraciones ni Fase 7.

## 2026-10-05 — Reapertura del Punto 3 por deriva en inputs del probe

- La auditoría comprobó que el probe EF9/Pomelo9 `37216002726` fue exitoso en su HEAD, pero quedó desactualizado: el workflow endureció el tenant audit con `--require-certified` y cambiaron tests de concurrencia/retry utilizados por la matriz.
- Se amplió su disparador permanente en `dev` para backend, el proyecto probe y el auditor tenant; el run nuevo determinará el resultado. El Punto 3 queda abierto hasta esa certificación.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_3_EF9_POMELO9_SOLO_PUENTE_2026-10-04.md`. No se modifica el stack productivo ni se ejecuta Fase 7.

## 2026-10-05 — Reconciliación de evidencia de Fase 2 Node/npm

- El informe de Fase 2 decía todavía “en certificación” pese a existir el run exact-head `37130894429` sobre `1b34ec476722bc83cd4362eba6cf4391bb492f70`: tres jobs exitosos, Node 24.21.0, npm 11.19.0, Angular 20.3.33 intacto, E2E canónico, lint, build PROD y audit productivo high+ con cero vulnerabilidades.
- El dictamen histórico se actualizó a `FASE_2_NODE_NPM=PASS`; se acotó el readback Vercel a configuración `24.x` y no a prueba de patch runtime.
- Evidencia: `docs/evidencias/modernizacion/FASE_2_NODE_NPM_2026-10-02.md`. Esta reconciliación no cambia versiones ni ejecuta Fase 7.

## 2026-10-05 — Cierre formal del Punto 30: Fase 6 STOP → PASS

- Gate exact-head `37268035079`, HEAD `877af434ee15c8fd3a08f974bf58a62c91c03179`: `FASE_6_MYSQL_EF_PROVIDER=PASS`, `P0=0`, `P1=0`, `TARGETFRAMEWORK_CHANGE=ALLOWED_AFTER_PHASE6_CLOSE`, `PHASE7_EXECUTED=false`; los cinco jobs terminaron `success`.
- Aceptación funcional integral DEV `37268035136`, Fase 5 tooling/E2E `37268035072`, Scope Lock `37268035185` y VAEP admission guard `37268035138` terminaron `success` sobre el mismo HEAD.
- Fase 6 queda formalmente cerrada y deja de emitir STOP. El runtime sigue net8/EF8/Pomelo; Fase 7 no se inició y sus cambios productivos continúan pendientes de iniciar esa fase.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_30_FASE6_STOP_A_PASS_2026-10-05.md`.

## 2026-10-05 — Auditoría del Punto 28: PR check sin filtro de paths; enforcement pendiente

- El workflow de Fase 6 ahora dispara en cada pull request hacia `dev`, sin `paths`, para que `Dictamen Fase 6` siempre exista como check requerido candidato.
- El ruleset activo `22829243` sólo protege borrado y force-push; no exige PR ni status checks. El punto 28 permanece abierto hasta configurar y leer de vuelta enforcement obligatorio en GitHub.
- La conexión GitHub disponible en esta sesión es de lectura para rulesets; no se cambió ni se afirmó haber cambiado esa configuración.
- Evidencia actualizada: `docs/evidencias/modernizacion/PUNTO_28_GATE_CI_PERMANENTE_PROVIDER_2026-10-05.md`.

## 2026-10-05 — Punto 27: documentación arquitectónica reconciliada

- Los cinco documentos requeridos reflejan la decisión definitiva de Fase 6 y separan explícitamente runtime vigente `net8.0`/EF8/Pomelo 8 de la ruta futura certificada Oracle EF10/net10, aún aislada.
- Referencia técnica vigente al momento de esta reconciliación: gate `37268913820`, HEAD `2d84babb2863cbaadf0e201b9ff03ed113ecd476`; Fase 7 continúa sin ejecutar.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_27_DOCUMENTACION_ARQUITECTONICA_2026-10-05.md`.

## 2026-10-05 — Cierre del Punto 29: certificación exact-head integrada

- HEAD `c8cf5e23704c3da6c17b9eab6782bb78d02b281a`: aceptación funcional DEV, Fase 4 Angular 22, Fase 5 frontend y Fase 6 MySQL/EF completaron en success sobre el mismo SHA.
- Runs Fase 4 `37266823462`, Fase 5 `37266823544`, aceptación `37266823477` y Fase 6 `37266823449`; el dictamen de Fase 6 fue `PASS`, `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`.
- Scope lock `37266823494` y VAEP admission guard `37266823620` también pasaron en el mismo HEAD.
- Se mantuvo fail-closed la infraestructura Aiven: no se inició maintenance ni se repitió un backup de datos reales en esta revalidación. Evidencia: `docs/evidencias/modernizacion/PUNTO_29_CERTIFICACION_EXACT_HEAD_2026-10-05.md`.

## 2026-10-05 — Corrección de disparadores para certificación exact-head

- La auditoría del punto 29 detectó que el workflow frontend Fase 5 espera el E2E canónico de aceptación sobre el mismo SHA, pero cambios de documentación disparaban sólo Fase 5 y no `catalogos-aceptacion.yml`.
- Se alinearon sus filtros para que los cambios que disparan Fase 5 (frontend/backend, evidencias de modernización y changelogs) disparen también aceptación DEV; así el E2E exact-head no espera un run que nunca se creó.
- Este cambio es sólo CI; no ejecuta Fase 7 ni modifica runtime, migraciones o infraestructura.

## 2026-10-05 — Implementación inicial del workflow del Punto 28 (sin enforcement obligatorio)

- La implementación original disparaba `modernization-phase6-mysql-ef-provider.yml` en push relevante a `dev` y en PR hacia `dev`, con opción manual.
- La auditoría posterior detectó que el filtro de paths podía omitir PRs y que el ruleset activo no exigía PR/check. Se quitó el filtro PR; el enforcement obligatorio continúa abierto hasta actualizar y leer de vuelta el ruleset.
- Push automático histórico `37265475905` sobre `a5c93f14d0a3ee29573e7f0dcd23d4addeddd699`: los jobs de esa ejecución pasaron, pero eso no prueba que GitHub exigiera el check para integrar.
- Estado actual y evidencia: `docs/evidencias/modernizacion/PUNTO_28_GATE_CI_PERMANENTE_PROVIDER_2026-10-05.md`.
- Fase 7 no ejecutada.

## 2026-10-05 — Reconciliación exact-head: Fase 6 PASS (puntos 20–26)

- El `STOP` consignado inicialmente en el cierre del Punto 20 fue superado por ejecuciones posteriores; no es el estado vigente. El gate más reciente exact-head `37264684835` sobre `d3a408487...` completó con éxito y dictaminó Fase 6 `PASS`.
- Evidencia del gate: provider productivo único Pomelo 8.0.2; integración MySQL 8.4 28/28; lane Oracle EF10/net10 portable 22/22; unitarios del candidato 2,336/2,336; tooling EF alineado 10.0.12; rollback a Pomelo sin cambio de esquema ni datos.
- Los 107 archivos de migración histórica Pomelo permanecen intactos; Oracle usa baseline/adopción SQL y no intenta reproducir esa historia. El runtime continúa net8/EF8/Pomelo.
- La discrepancia de concurrencia anterior (21/22) fue resuelta y reemplazada por la certificación posterior; véanse `PUNTO_20_INTEGRACION_MYSQL_COMPLETA_2026-10-05.md` y los informes de puntos 21–26.
- Fase 7 sigue sin ejecutar. El resultado certifica la puerta de provider, no migra proyectos productivos ni promueve QA/PROD.

## 2026-10-05 — Cierre del Punto 20: suite completa de integración MySQL

- Exact-head de código `6cb63f4918`: gate Fase 6 ejecutó `Category=Integration` completo contra MySQL 8.4: 28/28, sin fallos ni skips.
- Lane Oracle EF10/net10 adaptó y pasó 22/22 pruebas portables; cuatro pruebas ligadas al replay/rollback del historial MySQL se clasifican explícitamente como no portables y siguen cubiertas por Pomelo.
- El DDL de CHECK se conserva desde `SHOW CREATE TABLE` y el bootstrap de esquemas paralelos se serializa por base temporal.
- Nota histórica: el primer gate compuesto registró 21/22 por una discrepancia de concurrencia. La deuda fue resuelta en la certificación exact-head posterior `37264684835` (commit `d3a408487...`), que pasó el gate completo; por tanto, ese `STOP` ya no es vigente. Fase 7 permanece sin ejecutar.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_20_INTEGRACION_MYSQL_COMPLETA_2026-10-05.md`. Fase 7 no ejecutada.

## 2026-10-04 — Cierre del Punto 19: tenancy fail-closed en provider lanes

- La certificación tenant es obligatoria en CI y distingue el procesador Outbox tenant-bound de los workers hospedados (actualmente: 0).
- Identidad, scope, autorización, persistencia, reportes, archivos, caché y Outbox: `PASS` en Pomelo y Oracle EF10/net10.
- Exact-head `b52e063bbd222e7ed9e74ed150a8b457a0b66e27`: pruebas dirigidas 107/107; integración MySQL 28/28; Fase 6 `PASS`, `P0=0`, `P1=0`; Fase 7 no ejecutada.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_19_TENANCY_FAIL_CLOSED_2026-10-04.md`.

## 2026-10-04 — Cierre del Punto 11: migraciones forward y modelo sin drift

- Pomelo aplicó la historia histórica vigente y `dotnet-ef 8.0.8 migrations has-pending-model-changes` pasó en el gate de Fase 6 exact-head `37237921281` (`915c4853d0c2bd695adc79bb5386a3fe64032be8`).
- Oracle EF10.12 generó y aplicó su baseline/adopción desde el modelo actual; `has-pending-model-changes` pasó antes/después en el run `37232938573` y no se cambió modelo, snapshot ni migraciones desde ese run.
- Se preservan las 107 migraciones Pomelo; la ruta Oracle no intenta replay incompatible.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_11_MIGRATIONS_PENDING_MODEL_ORACLE_EF10_2026-10-04.md`.
- Fase 7 no ejecutada ni despliegues a QA/main/PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 10: LINQ ejecutado en la lane final Oracle EF10

- La lane Oracle EF10/net10 ahora ejecuta al menos 34 probes sobre Producto, Cliente, ExistenciaVariante, Compra y Venta: búsqueda, filtros, todas las ramas de ordenamiento de producto, paginación, includes, scope, normalización y agregados.
- Exact-head `37237322033` sobre `87cce67c7846e361448c390810366d9126ffb490`: `repositoryLinqProbes=34`, runtime PASS y tenant PASS.
- Gate Fase 6 `37237322283`: 5/5 jobs success, `P0=0`, `P1=0`; Fase 7 no ejecutada.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_10_LINQ_ORACLE_EF10_2026-10-04.md`.
- No se cambiaron dependencias ni frameworks productivos.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 9: duplicate key 1062 mantiene contrato funcional

- Pomelo/MySqlConnector y Oracle EF10/Connector/NET preservan la traducción específica del índice al mismo `UniqueConstraintViolationException`, nombre funcional y mensaje.
- Las pruebas fijan 1062, excepción Oracle interna, intento único, preservación de excepción y rechazo de traducir otros índices.
- Gate exact-head `37235823306` en commit `41753c563381280ae07387dc611d839d347ea342`: cinco jobs success, `P0=0`, `P1=0`; Fase 7 no ejecutada. Lane Oracle EF10 `37235823229` success.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_9_DUPLICATE_KEY_1062_CONTRATO_FUNCIONAL_2026-10-04.md`.
- Sin cambios productivos ni despliegues a QA/main/PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 8: retry transitorio independiente del provider

- El `UnitOfWork` mantiene retry sólo para MySQL 1205/1213, máximo tres intentos y sin exponer tipos de providers fuera de Infrastructure.
- La lane Oracle Connector/NET comprobó lock wait 1205 real y retry 1213 para el tipo Oracle `MySqlException`; su resultado ahora es condición obligatoria del contrato provider-neutral.
- Run exact-head `37234393499` sobre `9a93e43110430123364710d49f91ec741d9e2e84`: cinco jobs de Fase 6 en success, `exception_contract=true`, `P0=0`, `P1=0`; Fase 7 no ejecutada.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_8_RETRY_TRANSITORIO_PROVIDER_NEUTRAL_2026-10-04.md`.
- Sin cambio de dependencias productivas, sin despliegues a QA/main/PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 7: errores MySQL aislados del provider

- El clasificador de Infrastructure cubre MySqlConnector y Oracle Connector/NET por el contrato público `Number`; Application/Domain no contienen referencias a tipos de ninguno de los providers.
- La lane Oracle EF10 exact-head `37232938552` pasó duplicate key 1062 → excepción de Application y retry 1205 vía UnitOfWork; Phase 6 terminó success en sus cinco jobs.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_7_MYSQL_EXCEPTION_CONTRACT_PROVIDER_NEUTRAL_2026-10-04.md`.
- Sin dependencias productivas nuevas, sin Fase 7 ni despliegue a QA/main/PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 6: bootstrap Oracle EF10 de base limpia certificado

- Run exact-head `37232587801` sobre `0e4b552ed058b538f9b7bbe38d642a28191e7720`: 21/21 pasos success; paquete SQL aplicado a una base MySQL 8.4 vacía, baseline EF10 registrado y `has-pending-model-changes` verde.
- El comparator coteja metadatos físicos de tablas, columnas, índices, constraints, FK, CHECK, vistas, triggers, rutinas y eventos frente al esquema Pomelo vigente; adopción de schema existente sin DDL también pasó.
- Paquete CI `oracle-baseline-candidate-37232587801` (227,854 bytes) disponible 90 días y regenerable desde CI; sin datos de entornos reales ni Fase 7.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_6_ORACLE_CLEAN_BOOTSTRAP_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 5: se preservan las 107 migraciones históricas

- Inventario DEV: 107 archivos de migración, 107 IDs únicos, 0 duplicados; 67 fuentes incluyen metadata/anotaciones MySQL/Pomelo.
- La sonda Oracle EF10 exact-head `37231172751` sobre `0b92db7a7829aaf3353635d52d7e7899e7700e9` aplicó la historia intacta para formar el esquema canónico y pasó baseline/adopción Oracle sin editarla.
- El gate ahora se activa ante cambios en ambos directorios de migraciones. El bootstrap operativo empaquetado queda para el Punto 6.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_5_MIGRATION_HISTORY_PRESERVED_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 4: Oracle EF10 adopta baseline físico sin reescribir historia

- El probe exact-head `37230813349` sobre `4ea2142fb76458d58c0f699e782395e44e3a85c1` terminó success en sus veinte pasos con Oracle EF10.12/Connector/NET 10.0.9.
- Restauración de baseline canónico, migración/adopción Oracle, equivalencia de columnas/índices/FK/CHECK y adopción sin DDL sobre esquema existente Pomelo pasaron.
- Oracle no se declara drop-in para las 107 migraciones históricas: se preservan, con una ruta explícita de baseline y adopción. El empaquetado operativo de bootstrap queda para el Punto 6.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_4_ORACLE_BASELINE_ADOPTION_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 3: EF9/Pomelo9 queda sólo como puente de CI

- Probe EF9.0.20/Pomelo9.0.0/MySqlConnector 2.6.2 final `37216002726` SUCCESS para net8 y copia net10; dos intentos previos fallidos no se cuentan como aprobación.
- Los proyectos productivos siguen net8/EF8/Pomelo8; el probe sólo retargetea una copia temporal. No hay cambios posteriores al run en workflow/proyectos que afecten sus inputs.
- El gate de Fase 6 exact-head `37228972369` pasó y selecciona Oracle EF10, no el puente EF9/Pomelo9. Fase 7 no se ejecutó.
- Evidencia detallada: `docs/evidencias/modernizacion/PUNTO_3_EF9_POMELO9_SOLO_PUENTE_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Revalidación exact-head del Punto 2 de Fase 6

- El feed oficial de NuGet confirma que Pomelo.EntityFrameworkCore.MySql llega a 9.0.0 estable y no ofrece release estable 10.x.
- Run exact-head `37228315030` sobre `04b71f798680a64d300084f26135d3d16ebe6030`: cinco jobs exitosos; Oracle EF10 net10 y dictamen final incluidos.
- Punto 2 confirmado PASS; Pomelo 10 sigue no bloqueante, sin cambios al runtime productivo ni ejecución de Fase 7.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Revalidación exact-head del Punto 1 de Fase 6

- Se confirmó que la ruta Oracle EF Core 10.0.12 / MySql.EntityFrameworkCore 10.0.9 pasa en el HEAD vivo `228df9cff10e6c3003e949f47d2cf951768dfdc1` mediante el run `37226132134`; los cinco jobs de la certificación terminaron `success`.
- Se actualizó la evidencia individual del punto 1, que sólo citaba el HEAD anterior `4069ce1a074145d10e68003c110296a4b39b655a`.
- Sin cambios al runtime, `.csproj` productivos, QA, `main`, PROD ni datos; Fase 7 permanece sin ejecutar.

## 2026-10-04 — Hardening cierre Punto 2 Pomelo 10 DEV

- El dictamen exact-head de Fase 6 materializa explícitamente `P0=0` y `P1=0` cuando la ruta Oracle EF10 pasa y Pomelo 10 queda clasificado como no bloqueante.
- Sin cambios funcionales, paquetes productivos, TargetFramework, QA, main ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre Punto 2: Pomelo 10 deja de ser dependencia bloqueante DEV

- El gate conserva el probe explícito de `Pomelo.EntityFrameworkCore.MySql 10.0.0`, pero su disponibilidad pasa a ser informativa y no participa en la condición de éxito de la ruta .NET 10.
- Ausencia actual: `UNAVAILABLE_NON_BLOCKING`; una futura release estable se clasifica como alternativa no seleccionada y exige certificación independiente.
- La ruta objetivo permanece `net10.0 + EF Core 10.0.12 + MySql.EntityFrameworkCore 10.0.9` y debe pasar en el mismo gate exact-head.
- Se añaden contratos explícitos `POINT_2_POMELO10_DEPENDENCY=PASS`, `POMELO10_BLOCKS_MODERNIZATION=false` y `POMELO10_REQUIRED_FOR_TARGET_ROUTE=false`.
- Fase 7 no se ejecuta; sin cambios a QA, main, PROD, datos reales ni secretos.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre Punto 1: ruta estable de provider para .NET 10 DEV

- Run causal `37222690061` sobre HEAD `4069ce1a074145d10e68003c110296a4b39b655a` cerró el dictamen final en SUCCESS con `P0=0` y `P1=0`.
- Stack vigente Pomelo/EF8/net8 recertificado; lane objetivo `net10 + EF Core 10.0.12 + MySql.EntityFrameworkCore 10.0.9` certificada en copia efímera del backend real.
- La ruta preserva el historial Pomelo mediante baseline físico canónico y adopción Oracle sin DDL, con contratos provider-neutral para 1062/1205/1213.
- `TARGETFRAMEWORK_CHANGE=ALLOWED_AFTER_PHASE6_CLOSE`; Fase 7 no se ejecuta en este cierre y los proyectos productivos continúan en `net8.0`.
- Alcance exclusivo DEV/CI; sin QA, main, PROD, datos reales ni secretos.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Lane Oracle adopta baseline físico canónico MySQL DEV

- La historia Pomelo se congela como SQL físico MySQL generado desde una base descartable creada exclusivamente por las migraciones certificadas.
- Una base nueva se restaura primero desde ese baseline exacto; Oracle agrega después una migración baseline no-op/fail-closed y conserva el snapshot para migraciones futuras.
- Una base histórica Pomelo adopta la misma migración Oracle sin DDL físico; se verifica hash antes/después excluyendo únicamente el historial EF.
- Se preservan tablas, columnas, defaults, generated columns, índices, FK, CHECK, triggers/routines/events y datos sembrados por migraciones, sin reescribir las migraciones históricas.
- El baseline se escanea contra patrones de secretos y se publica como artifact con SHA-256 para revisión antes de versionarlo.
- Fase 7 y TargetFramework permanecen bloqueados hasta certificar esta lane exact-head y persistir el baseline canónico.

## 2026-10-04 — Oracle baseline normaliza nombres físicos MySQL DEV

- El contexto efímero Oracle aplica a foreign keys e índices la misma regla física observada en el SQL Pomelo vigente: máximo 64 caracteres con truncación determinista.
- El probe falla cerrado si la migración baseline contiene cualquier identificador FK/IX/UX/CK/PK superior a 64 caracteres.
- No se renombran constraints productivos ni se modifica el modelo o historial Pomelo; la adaptación permanece aislada a la lane Oracle de Fase 6.

## 2026-10-04 — Oracle baseline respeta límite MySQL de identificadores DEV

- El contexto efímero Oracle fija `Relational:MaxIdentifierLength=64`, igualando el límite físico de MySQL y evitando FK/índices generados con nombres inválidos.
- La regla vive sólo en el probe de baseline: no renombra constraints productivos ni modifica el modelo/migraciones Pomelo vigentes.
- Fase 7 y `TargetFramework` permanecen bloqueados hasta que el baseline Oracle complete equivalencia física y adopción sin DDL.

## 2026-10-04 — Normalización DDL Oracle para defaults longtext DEV

- El probe Oracle detectó que Connector/NET genera `DEFAULT '{}'` para las dos columnas `longtext` JSON-text de `ConfigEmpresas`, sintaxis rechazada por MySQL 8.4.
- El baseline Oracle efímero normaliza exclusivamente esas dos operaciones a un default SQL parentizado equivalente, sin modificar el modelo canónico ni las migraciones históricas Pomelo.
- El gate falla cerrado si aparecen más o menos de dos defaults a normalizar, evitando parches silenciosos ante drift futuro.

## 2026-10-04 — Probe de baseline Oracle preservando historia Pomelo DEV

- Se añade un gate aislado para generar una migración baseline Oracle desde el modelo vigente sin editar las migraciones históricas Pomelo.
- El gate exige bootstrap desde cero, `has-pending-model-changes` verde, equivalencia física de columnas/índices/FK/CHECK y adopción sin DDL sobre un esquema ya creado por Pomelo.
- La migración Oracle se genera únicamente en `RUNNER_TEMP`; el runtime productivo sigue en net8/EF8/Pomelo y Fase 7 permanece bloqueada.
- Alcance exclusivo DEV/CI; QA, main, PROD, Aiven real, secretos y datos reales no se modifican.

## 2026-10-04 — Desacoplamiento de errores MySQL para modernización de provider DEV

- `UnitOfWork` deja de depender en compile-time de `MySqlConnector.MySqlException` para clasificar 1205/1213/1062.
- Se introduce un clasificador fail-closed con allowlist exclusiva de `MySqlConnector.MySqlException` y `MySql.Data.MySqlClient.MySqlException`; excepciones arbitrarias con propiedad `Number` siguen rechazadas.
- El probe Oracle de Fase 6 exige ahora traducción real de 1062 y retry transitorio real mediante Connector/NET, sin añadir Oracle al runtime productivo.
- No se cambian paquetes productivos, EF, migraciones, `TargetFramework`, QA, main ni PROD.

## 2026-10-04 — Modernización Fase 6 MySQL/EF Provider Gate DEV

- Pomelo 8.0.2 + EF Core 8.0.2 + MySqlConnector 2.3.7 queda certificado como provider estable del baseline vigente net8.
- Gate profundo: 107 migraciones, 137 tablas, SQL forward/model snapshot, decimal/fecha/JSON/collation/índices/FK/CHECK, transacciones, 9/9 retry/exception tests, 27/27 integración MySQL y tenant audit PASS.
- Oracle MySql.EntityFrameworkCore 8.0.28 queda rechazado como drop-in: no reconstruye el historial desde cero y rompe los contratos actuales MySqlConnector de 1062/1205/1213.
- El probe net10 compila la copia efímera pero EF8 falla en runtime LINQ con TypeLoadException/ReadOnlySpan; Pomelo 10.0.0 estable no está disponible en el probe.
- Dictamen fail-closed: provider actual Pomelo certificado, pero Fase 6 emite STOP para cambiar TargetFramework hasta disponer de una lane EF/provider net10 estable y certificada.
- Alcance exclusivo dev; QA, main, PROD, datos, secretos y .csproj productivos no se modifican.

## 2026-10-04 — Hardening exact-head Fase 5 Tooling frontend DEV

- Eliminado warning Angular de Reactive Forms en filtros de reportes de compras: el estado disabled ahora se modela desde FormGroup y no mediante [disabled] sobre formControlName.
- El E2E canónico ahora prueba explícitamente @playwright/test 1.63.0, playwright-core 1.63.0 y CLI Playwright 1.63.0 antes de instalar Chromium y ejecutar la aceptación integral.
- Se conserva Vitest 5.0.3, jsdom 30.0.1 y html5-qrcode 2.3.8; no se amplía Fase 5 a releases posteriores de jsdom.
- Alcance exclusivo dev; QA, main y PROD no se modifican.

## 2026-10-04 — Modernización Fase 5 Tooling frontend DEV

- Playwright Test actualizado 1.62.1 -> 1.63.0.
- Vitest actualizado 4.1.11 -> 5.0.3.
- jsdom actualizado 29.1.1 -> 30.0.1 exactamente según el alcance autorizado.
- html5-qrcode permanece en 2.3.8; se registra evaluación futura de mantenibilidad sin reemplazo actual.
- Angular 22.2.1 y su matriz asociada se preservan.
- Cierre condicionado a audit completo/productivo, unit 58/58 + 218/218, lint, build y Playwright canónico 100/100 exact-head.
- Alcance exclusivo dev; QA, main y PROD no se modifican.

## 2026-10-03 — Hardening quirúrgico Fase 4 Angular 22 DEV

- Eliminadas dependencias directas obsoletas no consumidas: @angular-devkit/build-angular y @angular/platform-browser-dynamic; SOLQARYN permanece sobre @angular/build.
- Lockfile refrescado sin cambiar la matriz Angular 22.2.1 / TypeScript 6.0.3 / RxJS 7.8.2 / tslib 2.8.1 / Zone.js 0.16.3.
- Certifier Fase 4 endurecido con npm audit completo high+, además del audit productivo.
- Corregidos warnings propios Angular 22: RouterLink no usados, allowSignalWrites deprecado, NG8011 de proyección Material y config Vitest ESM.
- Alcance exclusivo dev; QA, main y PROD no se modifican.

## 2026-10-03 — Modernización Fase 4 Angular 21 → 22.2.1 DEV

- Precondición: Fase 3 Angular 21 exact-head cerró SUCCESS en run `37144981807`, incluido E2E canónico.
- Run causal `37146078214` ejecutó `ng update` oficial Core/CLI 21→22 y Material/CDK 21→22 sin `--force`.
- Versiones finales: Angular Core/CLI/Material/CDK/build/compiler-cli 22.2.1, TypeScript 6.0.3, RxJS 7.8.2, tslib 2.8.1, Zone.js 0.16.3 y Vitest 4.1.11.
- Zone.js permanece deliberadamente activo: polyfill `zone.js` + `provideZoneChangeDetection`; no se realizó conversión a zoneless.
- Antes de publicar en `dev` pasaron npm ci limpio, 58/58 archivos + 217/217 unit tests, lint/contratos, npm audit productivo high+ y build Angular configuration production sin deploy.
- Se retiró el migrador una vez consumido y la certificación permanente de Fase 4 exige exact-head + Playwright canónico 100/100.
- Alcance exclusivo DEV. No se modificaron QA, `main`, PROD, bases productivas, secretos, DNS ni infraestructura productiva.
- Recovery exact-head: Angular CLI 22 heredó `PORT=5005` del harness API y `ng serve` intentó colisionar con la API; el harness DEV aísla el proceso frontend del `PORT` backend para preservar frontend `4200` + API `5005`, y se recertifica sobre el mismo HEAD.

## 2026-10-03 — Hardening final de certificación Angular 21 DEV

- Corregido el workflow permanente de Fase 2 que seguía exigiendo Angular 20.3.33 después de la migración; ahora valida el baseline vigente Angular 21.2.25 / CLI 21.2.24.
- Retirados los workflows temporales de diagnóstico y migración 20→21 para evitar reejecuciones stale contra un árbol ya migrado.
- La evidencia histórica del run causal 37141861945 se preserva; no se toca QA, main/PROD, datos, secretos ni infraestructura productiva.
- La certificación final permanece exact-head y exige Fase 3 + E2E canónico verdes.

## 2026-10-03 — Modernización Fase 3 Angular 20 → 21 DEV

- Migración publicada por el run causal `37141861945`, que ejecutó `ng update` oficial Core/CLI 20→21 y Material/CDK 20→21 antes de publicar.
- Versiones resultantes: Angular Core/framework 21.2.25, CLI/build-angular/angular-build 21.2.24, Material/CDK 21.2.14, TypeScript 5.9.3 y Vitest 4.1.11.
- Se preservan Node 24.21.0, npm 11.19.0, RxJS 7.8.1 y el alcance DEV.
- Antes del push pasaron versiones exactas, 58/58 archivos y 217/217 unit tests, lint/contratos, audit productivo high+ y build PROD.
- La certificación final vuelve a ejecutar esos gates y consume el E2E canónico 100/100 sobre el HEAD final.
- QA, main/PROD, bases, migraciones EF, RBAC, tenancy, secretos, Aiven y Render no se promueven ni modifican.

## 2026-10-02 — Modernización Fase 2 Node 24.21.0 + npm 11.19.0 DEV

- Toolchain frontend migrado a Node.js `24.21.0` LTS y npm `11.19.0` sin modificar Angular `20.3.33`.
- `frontend/package.json` declara `engines.node=24.x`, `engines.npm=11.19.0` y `packageManager=npm@11.19.0`; `.nvmrc`/`.node-version` fijan el patch local exacto.
- 36 workflows operativos que usaban Node 20 fueron migrados a `actions/setup-node@v4` con `24.21.0`. El workflow histórico de Fase 0 conserva Node 20 únicamente para reproducir el baseline pre-modernización.
- Se añadió `frontend/scripts/verify-toolchain.mjs` y el workflow causal `Modernización - Fase 2 Node 24 npm 11 DEV` con npm ci, lint, audit productivo, build PROD y Playwright completo.
- Vercel DEV se gobierna por `engines.node=24.x`; Vercel sólo permite seleccionar la versión major y resuelve automáticamente el patch 24.x disponible.
- Alcance exclusivo DEV. QA, main/PROD, datos, secretos y Aiven no se modifican.

## 2026-10-02 — Hardening quirúrgico Fase 0/Fase 1 Aiven compartido

- La revisión de topología confirmó que Aiven usa un único servicio MySQL `solqaryn-mysql` para las bases aisladas DEV/QA/PROD; no existen tres servicios MySQL independientes.
- Se elimina del gate Fase 1 cualquier ejecución automática de `maintenance-start`: un mantenimiento es service-wide y podría afectar PROD desde un workflow DEV.
- Si `8.4.11` aparece disponible, el gate falla cerrado con `BLOCKED_SHARED_SERVICE_REQUIRES_EXPLICIT_PROD_AUTH_OR_TOPOLOGY_SPLIT`; si no aparece, certifica no-cambio.
- Fase 0 se vuelve a disparar en el mismo HEAD que Fase 1 para recuperar certificación exact-head después del hardening.
- No se modifica QA, `main`, PROD, datos, secretos, grants ni configuración Aiven en este changeset.

## 2026-10-02 — Modernización Fase 1 Aiven/MySQL cerrada sin cambio

- Se añadió el gate `Modernización - Fase 1 Aiven MySQL 8.4.11 DEV` para verificar el servicio canónico `solqaryn-mysql` y aplicar mantenimiento únicamente si Aiven expone exactamente `8.4.11` como disponible.
- El readback vivo del control-plane expuso únicamente MySQL `8.4.8`; `8.4.11` no apareció en metadata de mantenimiento ni del servicio, por lo que se aplicó fail-closed y no se inició mantenimiento.
- MySQL DEV permaneció `8.4.8 -> 8.4.8`; se preservaron 137 tablas, 109 migraciones EF, 8 productos y 2 categorías, con `productionTouched=false` y cero secretos expuestos.
- El backup previo fue corregido para funcionar con el usuario de mínimo privilegio mediante `--skip-lock-tables --no-tablespaces --set-gtid-purged=OFF`, sin ampliar grants, y quedó almacenado cifrado como artifact.
- Revalidación exact-head posterior al hardening: run `37067448903` sobre `ffe3ac936cbcdaa65e513042b1efa9242805b28a`, `SUCCESS`; mismo HEAD que Fase 0 `37067448864`.
- Evidencia causal: runs `37066644421`/`37067448903` y `docs/evidencias/modernizacion/FASE_1_AIVEN_MYSQL_2026-10-02.md`.
- Dictamen: `FASE_1_AIVEN_MYSQL=PASS_NO_CHANGE_TARGET_NOT_AVAILABLE`. QA, `main` y PROD no fueron tocados.

## 2026-10-02 — Limpieza integral de identidad legacy en DEV

- Se ejecutó un barrido repository-wide sobre todos los archivos versionados de texto y se normalizaron **378 archivos** que aún contenían terminología o identificadores retirados.
- Se retiraron paths legacy, documentación obsoleta y nomenclatura inglesa heredada del dominio de inventario; el módulo funcional vigente permanece en español bajo `/inventario/...`.
- `scripts/verify-project-scope.mjs` ahora aplica un gate fail-closed sobre **todo el árbol versionado**, no sólo sobre código operativo: cualquier reintroducción de identidades retiradas o de la terminología inglesa prohibida falla CI.
- El árbol vigente no contiene paths de identidades retiradas y la verificación repository-wide del sweep terminó en `PASS`.
- Alcance: exclusivamente `dev`. No se modificaron QA, `main`, PROD, bases de datos, secretos ni infraestructura productiva.

## 2026-10-02 — Reconciliación canónica de pendientes vigentes

- `docs/DETALLES_PENDIENTES.md` queda reconciliado como fuente canónica de pendientes deliberadamente diferidos/activos.
- Se consolidan cinco puntos vigentes: Render paid/always-on; certificación SMTP real end-to-end; cutover `solqaryn.com` -> PROD; diez automatizaciones VAEP pausadas; y continuidad del Plan Maestro/ERP como roadmap normal de producto.
- DEV/QA/PROD permanecen certificados bajo Render Free con contrato 28/28, aislamiento DB y binding Vercel -> API; Free se acepta temporalmente y no se declara always-on.
- No se modifica main/PROD, secretos, datos, DNS, planes ni automatizaciones en este changeset documental.
- Tras contrastar las fuentes canónicas actuales, no se identifica otro pendiente deliberadamente aplazado fuera de esos cinco puntos; el trabajo funcional futuro queda englobado por el Plan Maestro vigente.

## 2026-10-02 — Smoke QA alineado al contrato storefront vigente

- La certificación viva QA aún esperaba `data.nombreComercial`, forma previa al bootstrap tenant-aware actual.
- El contrato vivo de `GET /tienda/bootstrap` expone la identidad bajo `data.identidad.nombreComercial`; el gate se actualiza a esa ruta sin cambiar API ni datos.
- El cambio evita un falso negativo después de promover la build QA con attestation `x-solqaryn-environment`.
- Sin cambios en main/PROD, secretos, grants ni datos.

## 2026-10-02 — Certificación QA preserva historial EF válido

- El recovery QA confirmó backup cifrado, 137 tablas, 107 filas de historial EF y cero migraciones pendientes; no fue necesario aplicar migraciones nuevas.
- El gate anterior exigía igualdad byte-a-byte entre archivos de migración actuales e historial persistido, lo que rechazaba 18 IDs históricos legítimos ya ejecutados cuyos archivos fueron retirados del árbol vigente.
- El gate ahora falla si falta cualquier migración versionada actual y también rechaza IDs históricos con timestamp posterior al conjunto vigente, pero preserva filas históricas anteriores sin borrar ni reescribir `__EFMigrationsHistory`.
- No se modifican datos de negocio, grants, secretos ni PROD; el cambio se promueve primero DEV → QA y se recertifica exact-head.

## 2026-10-02 — Recovery de promoción controlada DEV → QA

- El PR #3512 fue integrado mediante merge normal para preservar los fixes propios de QA y absorber el baseline DEV vigente; tras el merge, QA quedó `behind_by=0` respecto de DEV.
- La certificación post-merge detectó dos defectos de infraestructura de prueba, no de datos ni negocio: `mysqldump` intentaba `FLUSH TABLES` bajo el usuario mínimo QA y el smoke esperaba una attestation HTTP que el proxy sólo enviaba hacia el upstream.
- El backup QA fija `--set-gtid-purged=OFF` para evitar exigir privilegios globales `RELOAD/FLUSH_TABLES`; se mantiene el principio de mínimo privilegio y no se amplían grants de `solqaryn_qa_user`.
- El proxy Vercel devuelve ahora `x-solqaryn-environment` con el entorno resuelto por `VERCEL_PROJECT_ID`, y el validador de routing exige esa attestation canónica.
- Este recovery se publica primero en `dev`; `main`/PROD aún no se modifica hasta que QA complete nuevamente todos los gates.

## 2026-10-01 — Validación post-limpieza SMTP DEV y corrección de fallback de logo

- Readback Render DEV posterior a la limpieza manual: el nuevo deployment ya no detecta las siete claves SMTP legacy retiradas; el único extra restante es `AppSettings__LogoPublicUrl` (29 observadas vs 28 canónicas), por lo que el guard abortó el deployment nuevo sin sustituir la instancia sana.
- Se confirmó en código que `Smtp__PasswordSmtp`, `Smtp__OAuth2TokenEndpoint`, `Smtp__OAuth2Scope`, `Smtp__UsarSsl`, `Smtp__RequiereAutenticacion`, `Smtp__CorreoRemitente` y `Smtp__CorreoRespuesta` no son requeridas por Render: OAuth2 usa refresh token/client id, endpoint/scope son constantes seguras, TLS/autenticación default a true y remitente/Reply-To derivan de `Smtp__UsuarioSmtp`.
- Añadida prueba dirigida que certifica `SmtpEmailService` con únicamente las nueve claves SMTP canónicas desplegadas.
- La auditoría de facturas reveló que `AppSettings__LogoPublicUrl` aún era leído como fallback y que, sin logo, QuestPDF mostraba un monograma fijo de cliente. Se eliminó ese fallback global: la autoridad pasa a `EmpresaConfiguracion.LogoUrl` y la ausencia de logo usa monograma derivado de `EmpresaNombre`.
- El bootstrap vivo DEV y PROD devuelve actualmente `logoUrl=null`; por tanto, el fallback tenant-derived es necesario para evitar branding fijo de un cliente.
- Durante la misma verificación viva, QA reveló una deuda independiente de esquema: `solqaryn_qa.EmpresaConfiguraciones` no existe y `/api/tienda/bootstrap` devuelve 500. Queda abierto recuperar el esquema QA antes de certificar los tres entornos.
- No se tocaron datos PROD en este changeset.

## 2026-10-01 — Hardening y certificación estructural de infraestructura DEV/QA/PROD

- Añadido `RenderEnvironmentContractGuard`: el backend Render exige exactamente las 28 claves canónicas, valores requeridos no vacíos y constantes públicas coherentes; registra sólo conteo/fingerprints no sensibles.
- `EnvironmentDatabaseGuard` ahora cubre Development/Staging/Production y exige el endpoint Aiven corporativo `solqaryn-mysql-solqaryn.h.aivencloud.com:14402` con TLS requerido, además de base/usuario exclusivos.
- Añadido workflow reutilizable `Environment infrastructure parity` para DEV/QA/PROD: 4 variables DB + 3 secretos requeridos, binding real MySQL, cross-access DENY, mínimo privilegio, token Aiven y passphrase de backup.
- DEV: run `36954462879` certificó GitHub/Aiven; el deploy Render `dep-davh89id0e5s73800o9g` falló cerrado al detectar ocho variables legacy extra y conservó la instancia sana anterior.
- QA: run `36954576441` certificó GitHub/Aiven; Render `dep-davh760u01pc73eomtg0` quedó LIVE con 28 claves y readiness conectado; CI QA `36954576416` terminó SUCCESS.
- QA Vercel sigue bloqueado únicamente en control-plane: el deployment nuevo está READY pero el alias canónico permanece en un deployment anterior porque el proyecto aún no promueve `qa` como Production Branch.
- La evidencia viva y los bloqueos externos se registran en `docs/evidencias/INFRA_PARITY_DEV_QA_PROD_2026-10-01.md`.
- No se exponen valores secretos ni se ejecutan migraciones/datos productivos en este changeset.

## 2026-10-01 — Cloudinary QA certificado y probe temporal retirado

- Render QA desplegó `4d01204d0303875437edb97a7500ef3312147e77` como `dep-davgkfpsrm7s73bu69r0` y quedó `LIVE`.
- Certificación runtime: `CLOUDINARY_QA_CERT=PASS` con cloud `riyrzmob`, prefijo `solqaryn_qa`, autenticación API real, upload bajo namespace QA y cleanup inmediato del activo temporal.
- Evidencia persistida en `docs/evidencias/CLOUDINARY_QA_CERTIFICACION_2026-10-01.md`.
- El probe temporal fue retirado de `dev` inmediatamente después de capturar la evidencia; no queda hook diagnóstico permanente.
- No se modificaron `main`, PROD, datos productivos, DNS, certificados ni activos DEV/PROD.

## 2026-10-01 — Cierre operativo GitHub + Aiven QA

- GitHub Environment `QA` quedó restringido a la rama `qa`, con protection rule activa y sin bypass administrativo.
- Variables QA canónicas: host, port, database y user de `solqaryn_qa`/`solqaryn_qa_user`.
- Secretos QA provisionados: `SOLQARYN_QA_DB_PASSWORD`, `SOLQARYN_AIVEN_TOKEN` y `SOLQARYN_QA_BACKUP_PASSPHRASE`.
- El token Aiven QA queda reservado exclusivamente a control-plane/GitHub Actions; no se expone al backend Render.
- Aiven quedó certificado con mínimo privilegio por usuario: DEV sólo `solqaryn_dev.*`, QA sólo `solqaryn_qa.*`, PROD sólo `solqaryn_prod.*`.
- Sin cambios en `main`, datos PROD, DNS, certificados ni servicios pagos.

## 2026-10-01 — Cierre de aislamiento Aiven QA y contrato GitHub Environments

- Certificado con MySQL real que `solqaryn_dev_user` conserva únicamente `USAGE ON *.*` + `ALL PRIVILEGES ON solqaryn_dev.*`; run DEV `36932283653` en verde y sin acceso a QA/PROD.
- Auditoría autoritativa con `avnadmin` confirmó que `solqaryn_prod_user` conserva únicamente `USAGE ON *.*` + `ALL PRIVILEGES ON solqaryn_prod.*`; no tiene grants sobre DEV/QA.
- `solqaryn_qa_user` fue recreado preservando su password vigente, con `mysql_grants=[]`, y recibió después únicamente `ALL PRIVILEGES ON solqaryn_qa.*`; run `36932132076` = SUCCESS y `AIVEN_QA_LEAST_PRIVILEGE=PASS`.
- QA ya no conserva `WITH GRANT OPTION`, `ROLE_ADMIN`, `REPLICATION_APPLIER` ni grants cruzados hacia `solqaryn_dev`/`solqaryn_prod`.
- Los workflows permanentes de aislamiento DEV/QA ahora fallan si reaparecen grants administrativos o referencias a otra base.
- Añadido `docs/GITHUB_ENVIRONMENT_CONTRACT.md`: QA usa exactamente cuatro variables DB y un único secreto DB; no se duplican Aiven token, backup passphrase ni URLs sin consumidor real.
- La regla de deployment esperada para QA queda restringida exclusivamente a la rama `qa`.
- Sin cambios en `main`, datos PROD, DNS, certificados ni servicios pagos.

## 2026-10-01 — Paridad estructural del GitHub Environment QA

- `qa-live-certification.yml` dejó de requerir variables redundantes de URL; los endpoints canónicos QA quedan fijados en el workflow.
- El Environment `QA` vuelve al contrato estructural de cuatro variables DB: host, port, name y user, más el password como secret.
- La regla de protección esperada para QA queda ligada exclusivamente a la rama `qa`; no se autoriza cruce DEV/QA/PROD.
- Sin cambios en `main`, PROD, datos productivos, DNS, certificados ni servicios pagos.

## 2026-10-01 — Fundación QA persistente y aislamiento DEV/QA/PROD

- Incorporado QA persistente al contrato técnico: rama `qa`, Vercel `solqaryn-qa`, Render `solqaryn-api-qa`, base/usuario esperados `solqaryn_qa`/`solqaryn_qa_user` y prefijo Cloudinary `solqaryn_qa`.
- Añadido binding Vercel por `VERCEL_PROJECT_ID` para QA, guard fail-closed de Render `Staging`, CI/certificación viva QA y guard de promoción `dev -> qa -> main`.
- Corregida la ruta Dockerfile declarativa de Render QA a `./backend/Dockerfile` para mantener paridad con DEV/PROD.
- Reconciliados `PROJECT_CONTEXT.md`, `docs/ENTORNOS_DEV_PROD.md` y `docs/RENDER_ENVIRONMENT_CONTRACT.md` con la topología de tres entornos.
- En Render QA se aplicaron únicamente variables no sensibles del entorno; el servicio permanece fail-closed hasta provisionar/conectar sus secretos y recursos QA propios.
- Sin cambios en `main`, configuración PROD, datos productivos, DNS, certificados ni servicios pagos.

## 2026-09-30 — Fase 4: reconciliación final de documentación de entornos

- Corregidas referencias stale en `docs/ENTORNOS_DEV_PROD.md`: Vercel PROD ya existe, la migración histórica PROD ya está cerrada y el custom domain continúa aplazado.
- Alineado `docs/RENDER_ENVIRONMENT_CONTRACT.md` con la decisión vigente de SMTP aplazado/no bloqueante sobre Render Free; no se introduce compra ni requisito artificial de keep-alive.
- Cambio documental únicamente; sin runtime, `main`, PROD, datos, secretos, DNS ni Plan Maestro.

## 2026-09-30 — Fase 4: cierre técnico DEV y runbook de promoción futura

- Consolidada evidencia exact-head del runtime DEV `7452c43c489f467727ab2569f34d43074ce3e06a`: CI, aceptación integral, recuperación MySQL, Vercel DEV y Render DEV certificados.
- Añadido `docs/DEV_CIERRE_TECNICO_PROMOCION.md` con snapshot de datos, aislamiento, rollback y precondiciones de una futura promoción independiente `dev -> main/PROD`.
- Corregido `docs/ENTORNOS_DEV_PROD.md` para reflejar el estado corporativo vigente de Vercel PROD y la migración histórica ya cerrada.
- El Plan Maestro no fue modificado. La regla reforzada de aislamiento y la revisión de `SQ-350`/`SQ-351` quedan reservadas para una actualización mayor posterior y no adquieren autoridad ejecutable por este changeset.
- Sin cambios de runtime, `main`, PROD, datos, secretos, DNS ni compra de servicios.

## 2026-09-30 — Evitar metadata locks al adoptar DDL Fase 12 ya existente

- El smoke DEV mostró que CREATE TABLE IF NOT EXISTS todavía podía quedar esperando metadata lock sobre tablas ya materializadas.
- La recuperación Fase 12 ahora consulta INFORMATION_SCHEMA antes de cualquier DDL de tabla: si la tabla existe, no ejecuta CREATE TABLE; si falta, la crea.
- Índices siguen el mismo patrón y la validación final de tablas, columnas, índices y FK permanece fail-closed.
- No se borran ni reescriben filas; el cambio busca únicamente convergencia segura de esquema e historial.
- Sin main, PROD, secretos ni servicios pagos.

## 2026-09-30 — Reconciliación fail-closed de StorefrontFase12CuentaCliente en DEV

- El segundo smoke de Render DEV demostró que la deriva histórica también incluía las tablas de cuenta de storefront ya materializadas sin su fila de historial EF.
- 20260919011500_StorefrontFase12CuentaCliente ahora crea únicamente tablas/índices ausentes y después valida que existan las cuatro tablas, 32 columnas requeridas, siete índices y cinco relaciones FK esperadas.
- Si una estructura preexistente no coincide, la migración provoca un fallo explícito y no registra el historial como convergente.
- La recuperación no borra ni reescribe filas de cuentas, favoritos, direcciones, sesiones o productos.
- Se añadió prueba contractual para impedir regresar a CreateTable/CreateIndex no idempotentes.
- Scope exclusivo DEV; sin main, PROD, secretos ni servicios pagos.

## 2026-09-30 — Recuperación idempotente de StorefrontFase7ProductoDestacado en DEV

- El smoke exact-head de Render DEV detectó deriva histórica: `Productos.EsDestacado` existía físicamente mientras `20260918162000_StorefrontFase7ProductoDestacado` faltaba en `__EFMigrationsHistory`.
- La migración se volvió idempotente ante DDL parcial: comprueba `INFORMATION_SCHEMA` y sólo crea la columna o índice si realmente faltan.
- No se elimina, sobrescribe ni migra contenido de productos; la recuperación completa estructura faltante y permite que EF registre su historial.
- Se añadió prueba contractual para impedir volver a una operación `AddColumn/CreateIndex` no idempotente en esta migración.
- Scope exclusivo DEV; sin cambios en `main`, PROD, secretos ni servicios pagos.

## 2026-09-30 — QA Fase 3: fail-closed de base/usuario por entorno Render

- Durante QA DEV se detectó que el binding Vercel→API ya fallaba cerrado, pero el backend aún aceptaba cualquier base MySQL sintácticamente válida.
- Se añadió `EnvironmentDatabaseGuard` y se conectó al startup únicamente cuando `RENDER=true`.
- Render Development exige `solqaryn_dev` + `solqaryn_dev_user`; Render Production exige `solqaryn_prod` + `solqaryn_prod_user`.
- Se agregaron pruebas para binding válido, base cruzada, usuario cruzado, entorno ambiguo/no canónico y cadena sin base.
- Cambio sólo en `dev`; no se modificó `main`, Render PROD, datos, migraciones, secretos, DNS ni servicios pagos.

## 2026-09-30 — Aislamiento Vercel DEV: bloqueo de previews cruzados hacia proyecto PROD

- El guard `frontend/scripts/vercel-ignore-build.mjs` ahora usa `VERCEL_PROJECT_ID` para impedir que commits de la rama `dev` creen builds/previews dentro del proyecto Vercel `solqaryn-prod`.
- El bloqueo usa identidad inmutable de proyecto y no hostname/alias; `solqaryn-dev` continúa construyendo DEV normalmente.
- `validate-environment-routing.mjs` valida también esta frontera cross-project además del binding `SOLQARYN_ENV + API_UPSTREAM` y del fail-closed DEV/PROD.
- Cambio exclusivo en `dev`; no se modificó `main`, configuración/variables de PROD, datos, DNS, secretos ni servicios pagos.

## 2026-09-30 — Corrección final de ownership VAEP Javier/Alex

- Se confirmó que las cinco Supervisor canónicas pertenecen físicamente a la cuenta de Alex Morales con IDs: :05=6abd62255ae88191a2dba6e1b00d3b4d, :17=6abd6235e100819195785fc76a44a8e0, :29=6abd6241c3e48191a8856ed7b0f42c5c, :41=6abd624e5e108191bef6bb879559328c, :53=6abd625b397c8191a49904227946a20f.
- Las cinco Primary canónicas permanecen en Javier Mejía y fueron repareadas a esos IDs de Alex: :00=6aa15346f5408191bdd9043fd26ff7aa, :12=6aa1534deee481918280def1343adcfa, :24=6abd70e42cb4819190b3b28916dc9dbb, :36=6aa1535a51508191a610e6cdb90a2a4d, :48=6aa1535f8cd48191b73e10f17843372a.
- Las cinco Supervisor creadas por error en la cuenta de Javier (IDs 6abd7946e7c881919c60ed6b3bf9a81a, 6abd79517d908191b08f770920ae63d4, 6abd795d81d08191b58518eddd62ffac, 6abd7970c2288191ac452301b3bc4df2, 6abd797bbf008191a9939cc2ccc11a06) quedaron RETIRADAS, deshabilitadas y marcadas explícitamente DO_NOT_RUN.
- `_AUTOMATION_SOURCE` ya contiene los IDs reales de Alex, responsables correctos, parejas bidireccionales y 0/10 habilitadas.
- `docs/VAEP_AUTHORITY.md` fue reconciliado nuevamente para apuntar exclusivamente a los IDs reales de Alex.
- No se activó ninguna automation ni se ejecutaron runs nuevos durante esta corrección.

## 2026-09-30 — Reconstrucción y resincronización de las cinco Supervisor VAEP

- Se detectó que el Sheet canónico conservaba las cinco Supervisor, pero los objetos runtime ya no estaban presentes en el inventario vivo.
- Se recrearon las cinco Supervisor canónicas :05/:17/:29/:41/:53 con RESPONSABLE_OPERATIVO=ALEX_MORALES, zona America/Tegucigalpa, horarios canónicos y estado deshabilitado.
- Nuevos IDs Supervisor canónicos: :05=6abd7946e7c881919c60ed6b3bf9a81a, :17=6abd79517d908191b08f770920ae63d4, :29=6abd795d81d08191b58518eddd62ffac, :41=6abd7970c2288191ac452301b3bc4df2, :53=6abd797bbf008191a9939cc2ccc11a06.
- Las cinco Primary fueron repareadas a estos IDs y permanecen deshabilitadas.
- _AUTOMATION_SOURCE fue actualizado con los IDs nuevos y las relaciones cruzadas; las vistas derivadas continúan 0/10 habilitadas.
- docs/VAEP_AUTHORITY.md fue actualizado para eliminar los cinco IDs Supervisor retirados.
- Las cinco Supervisor recreadas tienen last_run_time=null; no se ejecutó ningún run durante la reconstrucción.
- No se tocó main, PROD, datos productivos, secretos, DNS, certificados ni servicios pagos.

## 2026-09-30 — Recreación controlada de SOLQARYN VAEP Primary :24

- La tarea `SOLQARYN VAEP Primary :24` fue eliminada accidentalmente desde la cuenta de Javier y recreada con el mismo horario `:24`, mismo responsable operativo, mismo contrato VAEP y estado PAUSADO.
- Nuevo ID canónico de Primary :24: `6abd70e42cb4819190b3b28916dc9dbb`.
- Se actualizó el Sheet operativo y las autoridades canónicas actuales para sustituir el ID retirado `6aa153545c5c819199047566bda1cdac`.
- Las cinco Primary de Javier permanecen pausadas; no se activó ninguna automatización.
- La Supervisor :29 de Alex debe releer/actualizar su `PRIMARY_PAIR_ID` al nuevo ID antes de declarar certificación runtime 10/10 definitiva.

## 2026-09-30 — Reparto operativo VAEP Javier/Alex y sustitución de Supervisor canónicas

- Workspace ChatGPT Business: `SOLQARYN`, con dos miembros humanos: Javier Mejía y Alex Morales.
- Javier conserva como canónicas únicamente las cinco Primary `:00/:12/:24/:36/:48`.
- Alex Morales aporta las cinco Supervisor canónicas `:05/:17/:29/:41/:53` con IDs `6abd62255ae88191a2dba6e1b00d3b4d`, `6abd6235e100819195785fc76a44a8e0`, `6abd6241c3e48191a8856ed7b0f42c5c`, `6abd624e5e108191bef6bb879559328c`, `6abd625b397c8191a49904227946a20f`.
- Las cinco Supervisor equivalentes de la cuenta de Javier fueron marcadas RETIRADA y permanecen inactivas; no deben reactivarse.
- Las cinco Primary de Javier fueron repareadas a los IDs Supervisor de Alex y permanecen inactivas.
- El Google Sheet operativo actualizó `_AUTOMATION_SOURCE`, `AUTOMATIZACIONES`, `TAREAS_PROGRAMADAS` y `TAREAS_DE_SUPERVISION`; readback confirma 5 Primary/Javier + 5 Supervisor/Alex y `0/10` habilitadas.
- `SOLQARYN - AUTORIDAD OPERATIVA VAEP`, `AGENTS.md`, `docs/VAEP_AUTHORITY.md`, `PROJECT_CONTEXT.md` y el inventario de plataformas fueron reconciliados con el nuevo reparto.
- No se tocó `main`, PROD, datos productivos, secretos, DNS, certificados ni servicios pagos.

## 2026-09-30 — Rebase integral del control-plane al Plan Maestro único SOLQARYN

- Se certificó como único roadmap vivo el Google Doc nativo `PLAN MAESTRO SOLQARYN` (ID `1YdQlNJ312HuziyKb9E-GEt55dcgSmuFGgfsHxyzPUaw`), con 354 objetivos continuos `SQ-000..SQ-353`.
- El antiguo Doc rector VAEP con contenido ERP-N/M0-M13/V5/Jules fue retirado de la carpeta operativa y preservado sólo en backup histórico.
- Se creó `SOLQARYN - AUTORIDAD OPERATIVA VAEP` (ID `1frrmekon0pBTrLcXk0yUZSJa4uISjEzrwrni3ja5y38`) como contrato operativo auxiliar; explícitamente no es un segundo Plan Maestro.
- `Notas SOLQARYN_DEV.docx` queda definida como bandeja de observaciones no ejecutables hasta aprobación e incorporación al Plan Maestro único.
- El Sheet `SOLQARYN - PLAN MAESTRO DE AUTOMATIZACIONES` fue limpiado de COLA/PLAN_MAESTRO/BITACORA históricos y rebasado a fuentes nuevas: `_MASTER_SOURCE`, `_RUNTIME_SOURCE`, `_AUTOMATION_SOURCE`, `_EVENTS_SOURCE`.
- PLAN_MAESTRO y COLA visibles ahora contienen exclusivamente los objetivos SQ del Maestro actual y estado runtime derivado por fórmulas; BITACORA visible parte vacía y deriva únicamente eventos nuevos.
- DASHBOARD, CONFIG, LEYENDA, TAREAS_PROGRAMADAS, CONTROL_TOWER, AUTOMATIZACIONES y TAREAS_DE_SUPERVISION fueron reconciliadas al modelo actual; se retiraron N8/ERP-N/M0/Jules como autoridad vigente.
- Las 14 pestañas del Sheet tienen protección administrativa; las cuatro fuentes técnicas permanecen ocultas. Nota técnica: Google Drive siempre conserva al propietario capacidad final de edición, por lo que la prohibición absoluta de edición manual se implementa como política + protección + vistas derivadas, no como imposibilidad criptográfica para el propietario.
- Las diez Tasks canónicas fueron repunteadas al nuevo Plan Maestro/contrato operativo y permanecen deliberadamente **INACTIVAS (0/10)**.
- No se tocó `main`, PROD, datos productivos, secretos, DNS, certificados ni servicios pagos.

## 2026-09-29 — Punto 10: Render Free y ruta comercial

- Readback vivo: DEV y PROD continúan en Render `free`; no se compró ni activó ningún plan.
- Auditoría del repo: no existen keep-alives, UptimeRobot ni cron/pings públicos para mantener Render despierto; los `curl /health` existentes son sólo CI local.
- Añadida guarda `scripts/validate-render-free-policy.mjs` al workflow `SOLQARYN Project Scope Lock` para impedir futuros pings artificiales a `*.onrender.com`.
- Logs DEV demuestran cold start: bootstrap 3371.5 ms con sólo 130.6 ms DB y 2608.6 ms con 89.1 ms DB; después 13.5 ms y 1.7 ms con 0 queries.
- DEV puede permanecer Free aceptando warm-up; PROD no se declara always-on mientras siga Free.
- El tamaño de un futuro plan always-on se decidirá por métricas; no hay evidencia actual que justifique CPU/RAM grande.
- Sin compras, upgrades, cambios Aiven, datos, secretos, `main` o tráfico PROD.
- Evidencia: `docs/evidencias/DEV_ANALISIS_PUNTO_10_RENDER_FREE_ALWAYS_ON_2026-09-29.md`.

## 2026-09-29 — Punto 9: Aiven/topología evaluados después de reducir queries

- La decisión se tomó después de optimizar el read path: listado público en 5 queries por miss y hits de cache en 0 queries.
- Pasadas calientes DEV observadas: 216.5–254.1 ms total con 107.5–112.3 ms DB.
- Readback vivo: único workspace Render `SOLQARYN`; DEV `oregon/free/dev` y PROD `virginia/free/main`; Aiven permanece `do-sfo`.
- Logs DEV recientes reconfirman productos en 5 queries y ~207–257 ms calientes, con hits de cache en 0 queries.
- Render no expuso series HTTP de latencia/request-count en la ventana consultada, por lo que la distancia PROD Virginia ↔ San Francisco queda como riesgo no cuantificado, no como fallo demostrado.
- DEV se mantiene en Oregon; no existe evidencia que justifique mover Aiven o DEV y no se ejecutó ningún cambio productivo.
- Si una medición futura confirma penalización material, la vía definida es backend PROD oeste en blue/green, smoke/read-only, comparación causal y cutover únicamente con autorización explícita.
- Sin compras, upgrades, migraciones, cambios de datos, secretos, `main`, tráfico PROD ni cambios Aiven.
- Evidencia: `docs/evidencias/DEV_ANALISIS_PUNTO_9_AIVEN_TOPOLOGIA_2026-09-29.md`.

## 2026-09-29 — Punto 8: Angular medido y adelgazado

- Añadido build productivo con `stats.json`, baseline raw/gzip/Brotli y desglose por paquete/módulo.
- Baseline inicial real Angular CLI: 730.17 kB raw / 171.55 kB transfer estimado.
- El shell raíz dejó de importar Material Button/Icon; la navegación conserva iconos con la fuente ya existente y botones nativos accesibles.
- `provideAnimations()` pasó a `provideAnimationsAsync()`; `@angular/animations` (~62.7 kB antes) queda fuera del grafo inicial.
- Portada SOLQARYN: contenido bajo el fold usa `@defer (on idle)`; catálogo, detalle y categorías usan preload selectivo sólo tras estabilidad. `PreloadAllModules` permanece prohibido.
- Resultado causal: 580.96 kB raw / 137.46 kB transfer estimado; reducción de 20.4% raw y 19.9% transfer. `main` baja de 126.32 a 66.94 kB (-47.0%).
- Budget `initial` endurecido de 1 MiB/2 MiB a 650 kB warning / 750 kB error y protegido por `validate-angular-bundle-policy.mjs`.
- Workflow post-optimización `36650833149`: SUCCESS.
- No se compró ningún servicio; sin DB, secretos, `main` ni PROD.
- Evidencia: `docs/evidencias/DEV_CERTIFICACION_PUNTO_8_ANGULAR_BUNDLE_2026-09-29.md`.

## 2026-09-29 — Punto 7 implementado: Cloudinary delivery responsive

- Añadido helper central de delivery Cloudinary con `f_auto,q_auto,c_limit` y variantes 320/480/640/800.
- `app-producto-imagen` y el storefront público usan `srcset`/`sizes`, dimensiones explícitas, lazy/async fuera del viewport y prioridad alta sólo para la imagen LCP de cada vista.
- Cobertura storefront: home, catálogo, categoría, detalle, miniaturas, relacionados, carrito y lightbox.
- El backend ya cumplía el contrato ligero: listados/destacados retornan `TiendaProductoResumenDto` con `ImagenPrincipalUrl`; las galerías completas quedan reservadas al detalle.
- Añadida guarda `validate-cloudinary-responsive.mjs` al lint canónico.
- Sin migración de Cloudinary, sin cambios de uploads/assets/credenciales, sin DB, secretos, `main`, PROD ni servicios pagos.
- Evidencia: `docs/evidencias/DEV_PUNTO_7_CLOUDINARY_DELIVERY_RESPONSIVE_2026-09-29.md`.
- Validación runtime aún no se declara LISTO: Vercel reporta `build-rate-limit` y el entorno local de ejecución no pudo clonar GitHub por ausencia de DNS. No se realizará upgrade ni compra para resolverlo.

## 2026-09-29 — Punto 6 certificado: cache HTTP + ETag + compresión

- Certificación DEV cerrada en `docs/evidencias/DEV_CERTIFICACION_PUNTO_6_HTTP_CACHE_ETAG_COMPRESION_2026-09-29.md`.
- Backend: Response Compression con Brotli/Gzip sobre HTTPS para JSON/text, sin servicio externo.
- Seguridad: `private, no-store, max-age=0` es el default de toda respuesta API; sólo GET públicos explícitos del storefront pueden sobrescribirlo, y cualquier request autenticado/Authorization vuelve a `no-store`.
- `PublicHttpCacheAttribute` emite perfiles diferenciados, ETag débil SHA-256, `Vary: Accept-Encoding` y 304 ante `If-None-Match`.
- Identidad/tema/WhatsApp/categorías usan TTL moderado + SWR; bootstrap usa TTL corto por contener destacados; productos usan TTL corto + must-revalidate.
- Contexto de carrito, checkout, endpoints autenticados y administración permanecen fuera de cache público.
- Vercel: bundles Angular hashados reciben `public, max-age=31536000, immutable`; rewrites `/api/*` habilitan caching para respetar exclusivamente las políticas upstream.
- Guardas en `validate-http-cache-contract.mjs` y pruebas backend verifican ETag/304, no-store de errores/autenticación y exclusión de rutas sensibles.
- Scope Lock + SOLQARYN Fases 1–7: **SUCCESS** sobre el HEAD exacto `6b364c7c3e1fd24374fbc02cface54ad3f977bee`.
- PR `#3481` integrada en `dev` como `f3d1119133c1991b742575f8a675c9f012b9b42e`; el fallo intermedio de pruebas fue sólo un harness MVC sin `RouteData` y quedó corregido/revalidado.
- Runtime DEV certificado: Render `dep-dau37vvlot8c739g9s6g` está `live`; Vercel `dpl_E1h8BhRAVcE97JcnKJjMfcozWjB3` está `READY` y sirve `solqaryn-dev.vercel.app`; el workflow canónico `36638217740` pasó ETag/304, Brotli, Gzip y no-store.
- CDN DEV verificado: bundles hashados `immutable` por un año y `/api/tienda/bootstrap` conserva Cache-Control, ETag, Brotli y `Vary: Accept-Encoding`.
- Sin migraciones, datos, secretos, `main`, entorno PROD ni servicios pagos. **Punto 6 LISTO en DEV.**

## 2026-09-29 — Punto 5 certificado: cache público tenant-aware en dos niveles

- Certificación DEV publicada en `docs/evidencias/DEV_CERTIFICACION_PUNTO_5_CACHE_DOS_NIVELES_2026-09-29.md`.
- Angular comparte identidad en vuelo y categorías entre rutas con replay; backend usa `IMemoryCache` tenant-aware con lock por key e invalidación generacional.
- TTL: identidad/tema/categorías 5 min; destacados 30 s; listados 15 s. Detalle/contexto/checkout permanecen fuera de cache.
- Scope Lock y regresiones SOLQARYN Fases 1–7: SUCCESS sobre el HEAD final de la PR.
- Render DEV desplegó `10f77f08226bd97d966f20fb53ed8b56022d2fb6` y quedó `live`.
- Runtime: bootstrap hit observado hasta **1.0 ms / 0 queries**; listado hit **1.3–2.3 ms / 0 queries**; categorías compartidas **0.8 ms / 0 queries**.
- Separación de parámetros comprobada: `pageSize=24` y `pageSize=12` generan misses independientes y cada repetición posterior cae a 0 queries.
- Vercel preview `dpl_DoZuHfXdPM91YEbyFaVLJopSeqns` validó el preview runtime-equivalente y luego `dpl_J5KYkQ7FmVs81pMBQsvzsXhw5H7r` quedó READY como deployment canónico de `solqaryn-dev.vercel.app`, sin upgrade ni pago.
- Sin migraciones, datos productivos, cambios de RBAC/tenancy, secretos, PROD, `main` ni servicios pagos.
- Punto 5: **LISTO técnicamente en DEV**; no requiere compra de servicios.

## 2026-09-29 — Punto 4 certificado: bootstrap único del storefront

- Certificación DEV publicada en `docs/evidencias/DEV_CERTIFICACION_PUNTO_4_BOOTSTRAP_STOREFRONT_2026-09-29.md`.
- `GET /tienda/bootstrap` consolida identidad pública mínima, WhatsApp público, tema, hasta 6 categorías de navegación y 4 destacados ligeros.
- Angular comparte una única carga inicial con `shareReplay`; la prueba Playwright exige 1 request bootstrap y 0 requests iniciales separados a identidad, WhatsApp, tema, categorías y destacados.
- Scope Lock y regresiones SOLQARYN Fases 1–7: SUCCESS.
- Render DEV desplegó el functional HEAD `3ad6450e037466e78c25aa07f37ff4e77e5ec109` y quedó `live`.
- Vercel `solqaryn-dev` desplegó el mismo functional HEAD y quedó `READY` sin upgrade; el rate limit temporal no bloqueó el merge final.
- Bootstrap runtime: 5 queries internas; pasadas calientes estables observadas de 215.0–332.0 ms, con picos 543.8–836.1 ms asociados a mayor tiempo DB/infraestructura gratuita.
- Sin migraciones, escrituras de datos de negocio, cambios de RBAC/tenancy, secretos, PROD, `main` ni servicios pagos.
- Punto 4: **LISTO en DEV**; no requiere acción manual del propietario.

## 2026-09-29 — Punto 3 certificado: read models públicos ligeros

- Certificación DEV publicada en `docs/evidencias/DEV_CERTIFICACION_PUNTO_3_READ_MODELS_PUBLICOS_LIGEROS_2026-09-29.md`.
- Listados/destacados usan `TiendaProductoResumenDto` + `ProductoCatalogoResumenReadModel`; detalle conserva el contrato rico con galería completa.
- `TiendaController` exige el read path público dedicado y ya no puede caer al repositorio administrativo ni a un mapper público legacy.
- Render DEV desplegó el functional HEAD `3d2af21c83403fd7f4fd4f3039a26058be64bf54` y quedó `live`.
- Runtime real confirmó que el listado no devuelve galerías y que `/tienda/productos/{slug}` sí devuelve la galería rica.
- Pasadas calientes posteriores: 216.5–254.1 ms con 5 queries, dentro del target inicial <=500 ms y una query menos que el read path previo.
- Vercel alcanzó el límite de builds del plan en commits posteriores; la equivalencia Angular quedó demostrada con preview READY previo y no se compró ni cambió ningún plan.
- Sin migraciones, datos escritos, RBAC/tenancy, secretos, PROD o `main`.
- Punto 3: **LISTO en DEV**; no requiere acción manual del propietario.

## 2026-09-29 — Punto 3: read models públicos ligeros

- Listados y destacados del storefront usan `TiendaProductoResumenDto` y `ProductoCatalogoResumenReadModel`, separados del DTO/read model rico de detalle.
- La proyección paginada elimina la query intermedia de IDs y no materializa galerías de variantes, color, talla ni descripción completa; conserva sólo los datos necesarios para tarjetas, selector de variante, precio/oferta y disponibilidad.
- `/tienda/productos/{slug}` conserva la galería y detalle completo; carrito/cuenta siguen usando contexto por IDs y no se amplía su alcance.
- Angular usa `mapearProductoResumen()` en home, catálogo, categoría y relacionados; el mapper rico queda para detalle/contexto.
- Sin migraciones, escrituras de datos, cambios de RBAC/tenancy, secretos, PROD, `main` ni servicios pagos. La certificación runtime DEV se registra después del deploy causal.

## 2026-09-29 — Punto 2 certificado: catálogo público sin descarga completa

- Certificación DEV publicada en `docs/evidencias/DEV_CERTIFICACION_PUNTO_2_CATALOGO_ACOTADO_2026-09-29.md`.
- El storefront ya no expone ni consume `obtenerCatalogo()`; catálogo, categoría, detalle, carrito, checkout y cuenta usan paginación/filtros server-side o contexto acotado por IDs.
- Render DEV y Vercel DEV verificaron el HEAD funcional `ff8743aa14ef018450ebacafb74272076e6ab269` como `live`/`READY`.
- Baseline de `GET /tienda/productos`: 2912.0 ms antes; pasadas calientes posteriores de 264.9–497.2 ms en la muestra certificada, con reducción aproximada de 83%–91%.
- Sin migraciones, datos escritos, cambios de RBAC/tenancy, secretos, PROD, `main` ni servicios pagos.
- Punto 2: **LISTO en DEV**; no requiere acción manual del propietario.

## 2026-09-29 — Catálogo remoto distingue vacío real de filtros sin coincidencias

- El catálogo paginado server-side ya no confunde una respuesta de cero resultados causada por filtros con un catálogo público realmente vacío.
- Con filtros activos se conserva el estado “No encontramos coincidencias” y la acción “Limpiar filtros”; sin filtros y sin productos se mantiene el empty state real.
- Corrección causal de la regresión Fase 8 detectada tras reemplazar la descarga completa del catálogo.
- Sin cambios de backend, datos, PROD, RBAC, tenancy ni servicios pagos.

## 2026-09-29 — Regresiones E2E alineadas con contexto reducido del carrito

- Las regresiones públicas Fases 4/5/6/9/12 mockean `POST /tienda/productos/contexto` cuando usan catálogo real.
- Se conserva la prueba de rehidratación segura tras reload sin volver a depender de descargar el catálogo completo.
- El cambio es de QA; no altera lógica de negocio, datos, PROD ni contratos públicos de runtime.

## 2026-09-29 — Rendimiento storefront: read models y lecturas acotadas

- Se añadió un read path público ligero para SOLQARYN/SOLQARYN, separado de `ProductoRepository.ConIncludes()`.
- Listado: paginación, búsqueda, categoría, disponibilidad, rango de precio y orden se envían al backend; el filtro de ofertas evalúa candidatos ligeros server-side y devuelve sólo la página solicitada.
- Detalle: carga únicamente el producto solicitado con su galería/variantes.
- Carrito, checkout, categorías y cuenta: rehidratan sólo los productos cuyos IDs están persistidos o referenciados; no descargan el catálogo completo.
- Categoría y relacionados: consultan páginas pequeñas por `categoriaId`.
- Se actualizaron gates estáticos del storefront para prohibir la reintroducción de `obtenerCatalogo()`.
- Sin migraciones, sin datos escritos, sin cambio de RBAC/tenancy, sin secretos, sin PROD y sin servicios pagos.
- Medición comparativa DEV queda pendiente del deploy exact-head de este changeset.

## 2026-09-29 — Primera captura real del baseline DEV

- Render DEV live sobre `02ec7994430812543e43371387318cfa9822e7dd` confirmó la instrumentación API/DB.
- Identidad caliente observada en 120.0–182.9 ms y categorías calientes en 44.7–184.9 ms: ambas dentro del target inicial <=300 ms.
- `GET /tienda/productos` observado en 2912.0 ms con 7 queries y 210.4 ms acumulados de DB: falla el target <=500 ms y muestra que la mayor parte del tiempo está fuera de ejecución SQL medida.
- Build Angular exact-head: 724.32 kB raw / 169.88 kB estimated transfer inicial; cumple el warning vigente de 1 MiB.
- LCP/INP/CLS y requests/bytes por pantalla quedan instrumentados y requieren únicamente captura real de navegador DEV; no se compró ni contrató ningún servicio.

## 2026-09-29 — Baseline browser DEV endurecido para Render Free

- El capturador frontend conserva una muestra rápida a 3 s y añade una muestra `settled` a 10 s para incluir requests lentas que todavía estén en vuelo.
- La primera navegación mide recursos desde el inicio del documento, evitando subcontar recursos iniciales anteriores al bootstrap Angular.
- Alcance exclusivo DEV/local; PROD, datos, secretos, RBAC, tenancy y lógica de negocio permanecen sin cambios.

## 2026-09-29 — Recuperación causal responsive durante baseline DEV

- Las regresiones Fase 10/11/12 detectaron que una tablet táctil con viewport ancho recibía el header de escritorio aunque el catálogo permanecía en layout táctil.
- Se alineó el breakpoint del header con la política mobile-first ya usada por el catálogo: el layout de escritorio requiere además `(hover: hover) and (pointer: fine)`.
- Cambio acotado a CSS responsive; no modifica negocio, datos, backend, PROD, `main` ni la instrumentación del baseline.

## 2026-09-28 — Baseline de rendimiento DEV sin servicios pagados

- Se instrumentó DEV para registrar duración total API, cantidad y tiempo de queries MySQL por request y correlación `Server-Timing`, sin registrar SQL, parámetros, PII ni secretos.
- Angular DEV captura TTFB, requests/bytes por pantalla, LCP/INP/CLS y mantiene las muestras en `window.__SOLQARYN_PERF_BASELINE__`; no envía telemetría a terceros.
- Se añadió `npm run perf:bundle-baseline` para medir bundle inicial y chunks en raw/gzip/Brotli.
- Targets iniciales: API pública caliente <=500 ms; identidad/categorías calientes <=300 ms; LCP <=2.5 s; INP <=200 ms; CLS <=0.10.
- La instrumentación queda habilitada por `appsettings.Development.json`; PROD, `main`, datos, secretos e infraestructura productiva no se modifican.

## 2026-09-28 — Contexto canónico reconciliado con cierre PROD

- `PROJECT_CONTEXT.md` deja de marcar Vercel PROD como pendiente: `solqaryn-prod` ya está activo y certificado sobre `main`.
- El contexto canónico registra que la migración histórica de SOLQARYN hacia PROD ya fue ejecutada y certificada.
- Cloudflare queda descrito en su estado real: `solqaryn.com` delegado, con cutover del dominio personalizado deliberadamente aplazado y no bloqueante.
- No hubo cambios de código, datos, secretos, runtime ni infraestructura; la corrección es exclusivamente documental.
- `docs/DETALLES_PENDIENTES.md` permanece sin cambios y conserva únicamente los tres aplazamientos deliberados vigentes.

## 2026-09-27 — Retiro de repositorio personal legacy y deudas cerradas

- El repositorio personal privado `jmejia31/SOLQARYN` fue eliminado por el propietario y la API de GitHub confirma `404 Not Found`.
- El repositorio corporativo vigente continúa siendo `solqaryn/Solqaryn`.
- Las ramas temporales de migración/auditoría ya fueron retiradas; permanecen únicamente `main` y `dev`.
- `solqaryn-prod` en Vercel ya existe y la certificación final del frontend PROD fue cerrada; por ello se retiró ese ítem de `docs/DETALLES_PENDIENTES.md`.
- Se eliminó del documento de pendientes la deuda de retiro de recursos GitHub legacy, ya que dejó de ser pendiente.

## 2026-09-26 — Identidad SOLQARYN y legado bloqueados

- Autoridad operativa fijada en `SOLQARYN / solqaryn/Solqaryn / dev`.
- El único artefacto heredado permitido como fuente futura es el respaldo verificado de la base histórica de SOLQARYN.
- Infraestructura, cuentas, deployments, repositorios, dominios y variables legacy no son dependencias ni fallback de SOLQARYN.
- SOLQARYN permanece como primer tenant/cliente, no como identidad de plataforma.
- Los defaults de `EmpresaConfiguracion` fueron neutralizados para no imponer la marca de un tenant a nuevas empresas.
- Runbooks de entornos, rollback, equivalencia, producción y migración fueron actualizados a la topología SOLQARYN vigente.
- Las entradas históricas inferiores se conservan únicamente como trazabilidad; no tienen autoridad operativa.

## 2026-09-26 — SMTP y variables Render normalizados en DEV

- DEV y PROD quedan definidos con el mismo contrato canónico de 28 variables en `render.yaml`; solo cambian valores propios del entorno.
- SMTP de SOLQARYN usa Outlook.com + OAuth2 exclusivamente para autenticación real.
- Se retiró del backend el camino de autenticación SMTP por contraseña y también el uso de client secret OAuth2.
- Se retiraron del contrato desplegado las variables redundantes documentadas en `docs/RENDER_ENVIRONMENT_CONTRACT.md`.
- El refresh token continúa siendo secreto independiente por entorno.
- No hubo migración de base de datos.
- PROD no se cambia en runtime hasta certificar DEV con build/deploy, `SMTP_OK` y envío real controlado.

## 2026-09-25 — Retiro DEV personal: auditoría destructiva previa

- Vercel personal DEV `identidad-retirada-desarrollo`: ya eliminado previamente; el team corporativo sólo contiene `solqaryn-dev`.
- Render: workspace corporativo visible = `SOLQARYN`; servicios visibles = `solqaryn-api-dev` y servicio reservado PROD. El DEV histórico `solqaryn-api-desarrollo` / `srv-d9jblq7avr4c73c74jng` no es accesible desde ese workspace y su hostname público ya no resuelve. No se ejecutó delete.
- Aiven: workflow read-only `DEV - Inventario Aiven para retiro legacy`, run `36193976802`, SUCCESS. El token corporativo ve únicamente proyecto `solqaryn` y servicio `solqaryn-mysql`; `legacyProjectNames=[]`. Esto prueba aislamiento de la cuenta corporativa, pero NO prueba que PROD legacy no consuma el Aiven personal. Borrado Aiven personal queda bloqueado hasta auditoría de PROD legacy desde la cuenta antigua.
- Cloudinary: el cloud nuevo `riyrzmob` ya sirve DEV; el cloud personal legacy no se elimina hasta confirmar cero consumidores de PROD legacy.
- Cloudflare corporativo: cuenta `Solqaryn.platform@outlook.com's Account`; zona `solqaryn.com` pending; sólo dos TXT `_acme-challenge`; cero aliases DEV legacy en la zona corporativa.
- GitHub: permiso efectivo observado `jmejia31=admin`, `morales35alex=write`. Se mantiene la decisión ratificada: `jmejia31` es Owner secundario/de recuperación, no acceso residual.
- Producción no fue modificada.

## 2026-09-25 — DEV: certificación funcional final PASS

- Workflow canónico: `DEV - Certificación funcional final`.
- Run: `36192919335` → SUCCESS.
- `/login`: HTTP 200 y shell/SEO SOLQARYN.
- `/dashboard`: HTTP 200 y shell/SEO SOLQARYN; la evidencia visual autenticada del propietario muestra el administrativo SOLQARYN operativo.
- `/SOLQARYN` y `/SOLQARYN/productos`: HTTP 200.
- API identidad: SOLQARYN / “Eleva tu mundo digital”.
- API categorías: 2 categorías.
- API productos: 4 productos públicos migrados y stock reconciliado.
- Imágenes: URLs canónicas `res.cloudinary.com/riyrzmob/.../solqaryn_dev/...` verificadas con HTTP 200.
- Render: `/health/ready` HTTP 200.
- Aiven DEV: escritura + lectura sobre tabla temporal dentro de `solqaryn_dev` → PASS, sin cambio persistente.
- Runtime source gate: cero referencias a `identidad-retirada-desarrollo`, `identidad-retirada-mysql-identidad-retirada.c.aivencloud.com` y `SOLQARYN_desarrollo`.
- Logs Render actuales: conexiones únicamente a `solqaryn_dev` en `solqaryn-mysql-solqaryn.h.aivencloud.com`; búsqueda del host Aiven personal y del proyecto Vercel legacy devolvió cero logs.
- PROD touched: FALSE.

## 2026-09-25 — Cloudflare DEV/DNS cerrado como N/A runtime

- Vercel DEV canónico `solqaryn-dev` fue leído por API y expone únicamente dominios administrados por Vercel: `solqaryn-dev.vercel.app`, `solqaryn-dev-solqaryn.vercel.app` y `solqaryn-dev-git-dev-solqaryn.vercel.app`.
- Render DEV canónico expone únicamente `https://solqaryn-api-dev-fxx8.onrender.com`.
- El repositorio no contiene una integración/configuración Cloudflare ni un dominio `solqaryn.com` activo para DEV.
- No existe actualmente un CNAME/A/AAAA custom de DEV que deba transferirse para mantener operativa la plataforma.
- Conclusión: Cloudflare no forma parte de la cadena crítica DEV actual; el punto Cloudflare DEV/DNS queda **N/A / CERRADO** para el cierre de DEV.
- La titularidad de la cuenta Cloudflare y cualquier zona futura/productiva se auditarán por separado al preparar dominios propios/PROD; no se realizó ningún cambio DNS ni certificado.

## 2026-09-25 — DEV: reconciliado stock administrativo vs storefront

- Causa confirmada: el listado administrativo proyecta `ProductoVariante.Cantidad` como bridge de compatibilidad; el storefront y checkout usan `ExistenciaVariante.StockDisponible` como autoridad física.
- Diagnóstico read-only run `36188235798`: 9 variantes legacy, una sola existencia física, 8 variantes legacy con stock positivo y 7 de ellas sin existencia; total bridge 57 vs stock físico 10. En productos activos/no eliminados, el desfase era 52 vs 10.
- Antes de escribir se ejecutó backup cifrado real + restore drill del mismo artifact: run `36188392969` SUCCESS.
- Reconciliación fail-closed run `36190745792`: único almacén operativo activo `UAT-ALM-001`; 6 filas `ExistenciaVariante` creadas para productos activos, sin sobrescribir la existencia ya correcta del UAT.
- Postcheck transaccional: stock activo `ProductoVariante.Cantidad=52` y `ExistenciaVariante.StockFisico=52`; 0 variantes activas sin existencia; 0 diferencias.
- Verificación API pública posterior: Cargador 26, Laptop 15, Funda para samsung 1, UAT Producto 001 10; todos con disponibilidad coherente.
- Se dejaron fuera dos variantes de productos eliminados que suman 5 unidades legacy; no se reactivaron ni se convirtieron en stock público.
- PROD no fue tocado.

## 2026-09-25 — Cloudinary DEV: upload canónico validado e inventario legacy cuantificado

- El upload real desde la aplicación DEV creó un asset en el cloud `riyrzmob` bajo `solqaryn_dev/Solqaryn/productos/empresas/1/`; la API pública devuelve la URL nueva.
- Render DEV quedó `live` después de configurar `Cloudinary__CloudName=riyrzmob`, la key DEV y `Cloudinary__EnvironmentPrefix=solqaryn_dev`.
- Inventario read-only run `36182095589` / artifact `cloudinary-dev-legacy-inventario-36182095589` detectó 13 filas lógicas aún dependientes del cloud legacy: 10 imágenes de producto, 1 documento de compra y 2 fotos de perfil.
- No hubo escrituras en el inventario ni se tocó PROD.
- Decisión: no eliminar todavía el Cloudinary personal. El siguiente subpaso es migrar esas 13 referencias y revalidar cero dependencias.

## 2026-09-25 — Cloudinary DEV conectado a Render y redeploy validado

- Captura de Render `solqaryn-api-dev` confirma las variables `Cloudinary__ApiKey`, `Cloudinary__ApiSecret`, `Cloudinary__CloudName=riyrzmob` y `Cloudinary__EnvironmentPrefix=solqaryn_dev`.
- API Key y API Secret permanecen ocultos; la key destinada es `solqaryn_dev`.
- Render lanzó el deploy manual `dep-darcsc0jo6nc73fffmtg`, que terminó `live` el 2026-09-25T19:41:55Z.
- El health `/health/ready` del nuevo instance respondió HTTP 200 después del redeploy.
- Falta únicamente el upload funcional de un activo DEV para demostrar que el PublicId/URL nuevo queda bajo el cloud `riyrzmob` y prefijo `solqaryn_dev/`.

## 2026-09-25 — Cloudinary keys DEV/PROD creadas

- Evidencia visual confirma tres API keys activas en el cloud `riyrzmob`: `Root`, `solqaryn_dev` y `solqaryn_prod`.
- `Root` queda reservada para administración/recuperación.
- `solqaryn_dev` queda destinada exclusivamente a Render DEV.
- `solqaryn_prod` queda reservada para la futura fase PROD; no se conecta ni usa todavía.
- Los API Secret permanecen ocultos y no se registraron en repositorio/chat.

## 2026-09-25 — Cloudinary DEV: inventario de API keys

- Captura de `Cloudinary -> Product environment settings -> API Keys` para cloud `riyrzmob` muestra una sola key activa llamada `Root`, creada el 2026-09-22.
- No existe todavía una key dedicada llamada `solqaryn_dev`.
- El valor de API Secret no fue revelado ni registrado.
- Decisión: no reutilizar la key Root como credencial operativa DEV; crear una API key dedicada `solqaryn_dev`, mantener Root para administración/recuperación y luego configurar Render DEV con la key dedicada.
- PROD no se toca.

## 2026-09-25 — Cloudinary DEV ownership confirmado

- Capturas del panel confirman perfil `Solqaryn Platform` con correo `solqaryn.platform@outlook.com`.
- Existe un único Product Environment activo: cloud name `riyrzmob`, ID `7ab9e3e6de660a0b70eb4a5bacf331`.
- La Media Library del nuevo cloud muestra solo assets de ejemplo; no se consideran migrados los medios históricos de SOLQARYN.
- Próximo gate: revisar API Keys, certificar la key DEV y demostrar mediante upload que Render DEV escribe bajo `solqaryn_dev/`.
- No borrar todavía credenciales/assets del Cloudinary legacy.

## 2026-09-25 — Vercel DEV legacy eliminado de la cuenta personal

- El propietario eliminó manualmente el proyecto `proyecto Vercel DEV legacy retirado` del workspace personal `workspace Vercel personal legacy`.
- Evidencia visual posterior muestra que en ese workspace ya sólo permanece `SOLQARYN`.
- `SOLQARYN` se mantiene congelado para la futura fase PROD.
- Resultado: Vercel DEV nuevo `solqaryn-dev` continúa como único DEV canónico bajo SOLQARYN y la dependencia Vercel DEV de la cuenta personal queda retirada.

## 2026-09-25 — Vercel legacy DEV: variables ambientales auditadas antes de eliminación

- Captura de `proyecto Vercel DEV legacy retirado -> Environment Variables` confirma `No Environment Variables Added`.
- El proyecto legacy DEV no contiene variables de entorno de proyecto que deban migrarse o conservarse.
- Junto con la auditoría previa de dominios (solo `alias automático Vercel DEV retirado`), el proyecto `proyecto Vercel DEV legacy retirado` queda autorizado para eliminación manual desde la cuenta personal.
- `SOLQARYN` PROD permanece fuera de alcance y no debe tocarse.

## 2026-09-25 — Vercel legacy DEV: dominios auditados antes de eliminación

- Captura del proyecto personal `proyecto Vercel DEV legacy retirado` confirma que la sección Domains contiene únicamente `alias automático Vercel DEV retirado`.
- No se observan dominios personalizados adicionales en ese proyecto.
- El dominio es el alias automático de Vercel del proyecto legacy y no necesita migración.
- El proyecto aún NO se elimina hasta revisar Environment Variables.
- `SOLQARYN` PROD permanece fuera de alcance.

## 2026-09-25 — Vercel legacy personal inventariado antes del retiro DEV

- Captura del propietario confirma que la cuenta/workspace Vercel personal `workspace Vercel personal legacy` mantiene dos proyectos: `proyecto Vercel DEV legacy retirado` y `SOLQARYN`.
- Alcance de cierre DEV: auditar y retirar únicamente `proyecto Vercel DEV legacy retirado`.
- `SOLQARYN` queda explícitamente fuera de alcance y congelado hasta la fase PROD.
- No se ha eliminado ningún proyecto en este paso.

## 2026-09-25 — Vercel DEV cerrado con ownership corporativo confirmado visualmente

- Evidencia visual del dashboard `vercel.com/solqaryn` muestra el workspace/team activo `SOLQARYN` y la sesión `solqarynplatform-5337` asociada a `solqaryn.platform@outlook.com`.
- Esto completa la comprobación de ownership que el conector Vercel no podía exponer por API.
- El proyecto nuevo `solqaryn-dev` queda **CERRADO / PASS** en Vercel DEV.
- Permanece pendiente únicamente retirar `proyecto Vercel DEV legacy retirado` desde la cuenta Vercel personal antigua, tras inspeccionar que no tenga dominios/variables que deban conservarse.
- `SOLQARYN` de Producción no se toca en la fase DEV.

## 2026-09-25 — Vercel DEV técnicamente certificado; cierre de ownership/legacy requiere panel

- Team leído por el conector: `SOLQARYN` / `team_owJ2SudSPWiEzeiDthSVV063`.
- Único proyecto visible: `solqaryn-dev` / `prj_1Anhx5mWyXEBX89lWC24Py6JXe7A`.
- Dominio canónico: `solqaryn-dev.vercel.app`; deployments `READY` desde `solqaryn/Solqaryn`, rama `dev`.
- Rutas `/`, `/login`, `/dashboard`, `/SOLQARYN` y `/SOLQARYN/productos` responden HTTP 200.
- APIs de identidad, categorías y productos responden HTTP 200 con los datos migrados de SOLQARYN.
- Vercel reporta cero runtime errors en las últimas 24 horas.
- El conector no expone el email del owner del team ni tiene acceso al proyecto personal legacy `proyecto Vercel DEV legacy retirado`; el propietario debe confirmar el email del team y, al final del punto, eliminar el proyecto legacy desde la cuenta personal.
- Se observan URLs Cloudinary históricas en el catálogo; se trasladan al punto Cloudinary y no se borran activos aún.

## 2026-09-25 — Render DEV certificado bajo SOLQARYN

- Workspace leído directamente por el conector Render: `SOLQARYN`, email `solqaryn.platform@outlook.com`.
- Servicio canónico: `solqaryn-api-dev`, rama `dev`, repositorio `solqaryn/Solqaryn`, auto deploy condicionado a checks, Dockerfile `./backend/Dockerfile`.
- URL canónica: `https://solqaryn-api-dev-fxx8.onrender.com`; health path `/health/ready`; maintenance OFF; servicio no suspendido.
- Logs actuales confirman que el backend usa la base `solqaryn_dev` en `solqaryn-mysql-solqaryn.h.aivencloud.com`.
- Logs actuales de `/health/ready` responden HTTP 200.
- Punto Render DEV: **CERRADO**. La eliminación de cualquier Render DEV legacy personal requiere únicamente localizar ese recurso en la cuenta antigua y comprobar cero consumidores.

## 2026-09-25 — Aiven DEV certificado bajo SOLQARYN

- Run canónico: `36175275439` — `DEV - Certificación canónica Aiven` — SUCCESS.
- Artifact: `aiven-dev-certification-36175275439`.
- Aiven API confirmó el proyecto `solqaryn`, servicio `solqaryn-mysql`, estado `RUNNING` y que `solqaryn.platform@outlook.com` pertenece a la organización que contiene el proyecto.
- MySQL real confirmó `DATABASE()=solqaryn_dev` y usuario efectivo `solqaryn_dev_user` sobre MySQL 8.4.8.
- Inventario observado: 137 tablas base, 107 migraciones EF, 8 productos y 2 categorías.
- No se imprimieron secretos ni se tocó Producción.
- Punto Aiven DEV: **CERRADO**. La eliminación de Aiven legacy personal queda condicionada únicamente a comprobar que PROD legacy no lo consume.

## 2026-09-25 — Certificación canónica Aiven DEV preparada

- Se añade un gate repetible de solo lectura para certificar que el project `solqaryn` y el service `solqaryn-mysql` corresponden al endpoint DEV configurado.
- El gate comprueba mediante Aiven API que `solqaryn.platform@outlook.com` pertenece a la cuenta que contiene el proyecto canónico, sin imprimir tokens ni contraseñas.
- El gate comprueba mediante MySQL real que DEV opera sobre `solqaryn_dev` con el usuario efectivo `solqaryn_dev_user`, además de verificar esquema/migraciones y presencia de catálogo migrado.
- No realiza escrituras de aplicación ni toca Producción.

## 2026-09-25 — Ratificación de ownership GitHub y colaboradores canónicos

**Decisión explícita del propietario; supersede la nota operativa anterior que proponía retirar a `jmejia31`.**

- Repositorio canónico: `solqaryn/Solqaryn`, dentro de la organización `solqaryn`; no se regresa a un repositorio personal.
- Identidad corporativa primaria para cuentas/proveedores de SOLQARYN: `solqaryn.platform@outlook.com`.
- `jmejia31` permanece intencionalmente como **Owner secundario/de recuperación** de la organización. Su permiso efectivo `admin` sobre el repositorio es esperado y no constituye deuda de migración.
- `morales35alex` permanece como colaborador externo con permiso `write`.
- No remover, degradar ni tratar a `jmejia31` como acceso residual sin una nueva autorización explícita del propietario.
- Esta decisión queda documentada en `PROJECT_CONTEXT.md`, `docs/ENTORNOS_DEV_PROD.md` y `docs/COLABORATIVO.md` para que cualquier conversación/agente nuevo recupere el criterio correcto desde el repositorio.

## 2026-09-25 — Inicio controlado de migración DEV legacy de SOLQARYN

- Se añade un workflow aislado que usa el environment `LEGACY_DEV_MIGRATION` para extraer únicamente `SOLQARYN_desarrollo` desde el Aiven legacy.
- El backup se cifra antes de publicarse como artifact, incluye SHA-256, conteos por tabla, metadata y referencias externas, y se restaura en MySQL 8.4 descartable para verificar integridad.
- El workflow no toca `defaultdb`, Producción, `solqaryn_dev`, `solqaryn_prod` ni recursos legacy de Vercel/Render.
- No se versionan passwords ni passphrases; los valores viven únicamente en GitHub Environment secrets.

## 2026-09-25 — Auditoría DEV: proxy Vercel, CI y endpoint Render canónico

- Vercel DEV deja de apuntar al hostname inexistente `solqaryn-api-dev.onrender.com` y usa `solqaryn-api-dev-fxx8.onrender.com`.
- La raíz `/` ya no reescribe bots al SEO de SOLQARYN; SOLQARYN conserva su identidad de plataforma y el cliente vive bajo `/SOLQARYN`.
- Se corrigieron gates CI que todavía exigían `solqaryn-api-desarrollo` o el hostname Render anterior.
- Runbooks operativos y auditoría M13 quedaron alineados al hostname DEV real.
- `Database__ServerVersion` declarativo se alinea con MySQL 8.4.8 observado en Aiven DEV.

## 2026-09-25 — Shell DEV desacoplado de la identidad de SOLQARYN

- El storefront obtiene una frontera propia `SOLQARYNIdentidadService`: su identidad comercial se carga desde la configuración pública y, ante indisponibilidad, degrada a `Tienda` sin presentar SOLQARYN como si fuera el cliente.
- `/login` y demás rutas públicas de plataforma restablecen la identidad SOLQARYN y eliminan overrides visuales de empresa; una identidad de empresa solo se aplica al storefront o a una sesión autenticada con tenant verificado.
- Se retiraron fallbacks comerciales hardcodeados de SOLQARYN en header/footers/checkout/SEO; los datos reales persistidos siguen teniendo prioridad.
- Alcance deliberado: separación de contextos para el primer cliente sin migraciones ni cambios productivos. Antes de publicar un segundo storefront debe existir resolución pública tenant-addressed (dominio/slug -> Empresa) para identidad, tema y catálogo.

- El shell global del frontend ahora identifica a `SOLQARYN` en `index.html` (title, description y Open Graph).
- Se retiró el favicon global `assets/SOLQARYN-logo.png`; el activo de SOLQARYN permanece únicamente como activo de su cliente/storefront donde corresponda.
- La identidad fallback de `EmpresaIdentidadService` ahora es SOLQARYN y ya no cae a SOLQARYN cuando la configuración pública no está disponible.
- La ruta raíz `/` deja de abrir directamente el storefront de SOLQARYN y redirige a `/login`; el cliente SOLQARYN continúa disponible explícitamente bajo `/SOLQARYN`.
- Se actualizó la validación de Fase 11 para exigir que el shell global sea SOLQARYN sin alterar las pruebas SEO específicas del cliente SOLQARYN.
- Alcance: frontend DEV. No se modificó `main`, Producción, datos, secretos, dominios ni infraestructura productiva.
- MAPA_ARQUITECTURA: separación de identidad de plataforma vs. cliente en el shell global y fallback frontend; las rutas y SEO específicos de SOLQARYN se preservan como funcionalidad de cliente.

## 2026-09-23 — Configuración externa SOLQARYN generalizada

- La configuración operativa de GitHub Actions dejó de usar nombres ligados a una fase histórica.
- Environment canónico: `Desarrollo`.
- Variables canónicas: `SOLQARYN_DESARROLLO_BACKUP_SCHEDULE_ENABLED`, `SOLQARYN_DESARROLLO_DB_HOST`, `SOLQARYN_DESARROLLO_DB_PORT`, `SOLQARYN_DESARROLLO_DB_NAME`, `SOLQARYN_DESARROLLO_DB_USER`.
- Secrets canónicos: `SOLQARYN_DESARROLLO_DB_PASSWORD`, `SOLQARYN_DESARROLLO_BACKUP_PASSPHRASE`, `SOLQARYN_AIVEN_TOKEN`, `SOLQARYN_DESARROLLO_DB_CONNECTION`.
- Los scripts y workflows activos de backup/restore se renombraron por propósito; la documentación de la fase histórica quedó marcada como evidencia histórica.
- Se eliminaron dependencias operativas restantes a `jmejia31/Solqaryn` en workflows activos.
- Los valores secretos no fueron leídos ni copiados; la migración de valores debe completarse desde GitHub Settings/Aiven y validarse antes de retirar los nombres antiguos.
- MAPA_ARQUITECTURA: NO_APLICA — cambio de naming/gobierno de configuración operativa, sin cambio de dominio ni persistencia de producto.

## 2026-09-23 — Identidad canónica SOLQARYN consolidada

- Repositorio canónico: `solqaryn/Solqaryn`.
- Identidad de proyecto: `PROJECT_ID=SOLQARYN`.
- Se normalizaron rutas, namespaces, scripts, documentación, guards y referencias operativas a SOLQARYN.
- La rama canónica continúa siendo `Desarrollo`.
- La migración no reescribe el historial Git; el árbol vigente queda gobernado únicamente por SOLQARYN.
- MAPA_ARQUITECTURA: identidad/namespaces actualizados sin cambiar las fronteras funcionales del dominio.

## 2026-09-23 — Modelo definitivo: una skill local + nueve referencias originales

- SOLQARYN mantiene exactamente una skill local: `.agents/skills/solqaryn-project-governance/SKILL.md`.
- Las nueve capacidades adicionales no se copian ni instalan como skills locales; quedan registradas como referencias externas autorizadas a sus fuentes originales.
- Registro canónico: `docs/REGISTRO_REFERENCIAS_SKILLS_SOLQARYN.md`.
- Allowlist canónica: `docs/PROJECT_EXTERNAL_CONTEXT_ALLOWLIST.md`.
- Se verificó la existencia de los ocho repositorios externos y sus pins fijados; las rutas oficiales de especificación/`SKILL.md` quedaron registradas.
- La referencia oficial de autoría integrada se resuelve directamente en ChatGPT/OpenAI cuando la tarea de skills la requiere.
- Queda prohibido sustituir una fuente original por una copia, fork, mirror o reutilización alojada dentro de otro proyecto.
- Se retiraron las nueve copias locales creadas durante la iteración previa; el gate ahora exige `LOCAL_SKILL_COUNT=1`.
- Los 18 puntos operativos declaran el registro externo y la única skill local.
- `scripts/verify-project-scope.mjs` valida una sola skill local, nueve fuentes originales autorizadas y sus pins/resoluciones.
- Consultar una referencia externa no autoriza instalar dependencias, ejecutar scripts/binarios ni modificar arquitectura, seguridad o Producción.
- MAPA_ARQUITECTURA: NO_APLICA — cambio de gobierno de skills y fuentes; no modifica dominio, persistencia, tenancy ni deployment.

## 2026-09-23 — Namespace exclusivo de skills SOLQARYN

- La única skill de gobierno activa del proyecto queda identificada como `.agents/skills/solqaryn-project-governance/SKILL.md`.
- Convención obligatoria: directorio y frontmatter de toda skill deben comenzar por `solqaryn-`; el nombre visible debe comenzar por `SOLQARYN`.
- Se eliminó la ruta anterior de la skill y no se conserva alias.
- Los 18 archivos operativos de gobierno apuntan exclusivamente a la skill SOLQARYN.
- `scripts/verify-project-scope.mjs` rechaza skills sin namespace SOLQARYN, identidades de proyecto no canónicas, repositorios no autorizados y URIs externas de skills.
- `docs/PROJECT_SCOPE_LOCK.md` y `docs/PROJECT_EXTERNAL_CONTEXT_ALLOWLIST.md` quedaron vinculados a SOLQARYN.
- Auditoría de referencias de proyecto ajenas en el repositorio: sin coincidencias detectadas para los identificadores previamente contaminantes ni para URIs externas de skills.
- Paquete de la skill SOLQARYN validado correctamente.

`PROJECT_SCOPE_LOCK=STRICT`  
`SKILL_NAMESPACE=solqaryn-`

MAPA_ARQUITECTURA: NO_APLICA — cambio de gobierno y aislamiento de contexto; no modifica dominio, datos, tenancy ni deployment de la aplicación.

## 2026-09-23 — Blindaje estricto de aislamiento de proyecto y skill propia de Solqaryn

**Objetivo:** impedir que chats, agentes, automatizaciones o scripts de Solqaryn consulten o utilicen skills, documentación, repositorios, chats, memorias o gobierno de otros proyectos sin autorización explícita del propietario.

- Se creó la política canónica `docs/PROJECT_SCOPE_LOCK.md`.
- Se creó `docs/PROJECT_EXTERNAL_CONTEXT_ALLOWLIST.md` con estado inicial sin excepciones activas.
- Se creó la skill propia `.agents/skills/solqaryn-project-governance/SKILL.md`, exclusiva de `solqaryn/Solqaryn`.
- Se agregó `scripts/verify-project-scope.mjs` como gate fail-closed.
- Se agregó `.github/workflows/project-scope-lock.yml` para validar el aislamiento en push/PR.
- Los 18 archivos operativos solicitados declaran `PROJECT_SCOPE_LOCK=STRICT` y `EXTERNAL_PROJECT_CONTEXT=DENY_BY_DEFAULT`.
- `.githooks/pre-commit` ejecuta el scope validator y bloquea el commit si falla.
- `.githooks/post-commit` bloquea el auto-push cuando el scope validator falla.
- Se verificó mediante lectura remota que los 18 archivos, la política, la allowlist y la skill contienen el lock y no contienen referencias conocidas al gobierno FUENTE_EXTERNA_RETIRADA.
- Un permiso externo persistente solo existe si queda versionado como `ACTIVE` en la allowlist; en caso contrario, el default es DENY.

`PROJECT_ID=SOLQARYN`  
`REPOSITORY=solqaryn/Solqaryn`  
`PROJECT_SCOPE_LOCK=STRICT`

- El validador fue endurecido para rechazar cualquier `PROJECT_ID` distinto de `SOLQARYN`, cualquier `REPOSITORY` distinto de `solqaryn/Solqaryn`, URIs `skills://` en gobierno del proyecto y referencias GitHub a repositorios ajenos en la superficie canónica.
- La política declara explícitamente que cada chat/sesión nueva nace con el scope lock activo y no debe descubrir skills específicas de otros proyectos.

MAPA_ARQUITECTURA: NO_APLICA — cambio de gobierno, aislamiento de contexto y controles de repositorio; no modifica arquitectura funcional, datos, tenancy ni deployment de la aplicación.

## 2026-09-23 — Migración operativa GitHub a organización solqaryn

**Objetivo:** cerrar la dependencia operativa del repositorio respecto a la cuenta personal `jmejia31`.

- Propietario canónico del repositorio: `solqaryn/Solqaryn`.
- Rama de trabajo: `Desarrollo`.
- Se actualizaron gates, hooks, scripts de sesión, documentación canónica, autoridad VAEP y runbooks activos para usar `solqaryn/Solqaryn`.
- `.github/CODEOWNERS` dejó de exigir a `@jmejia31` como aprobador obligatorio.
- La evidencia histórica conserva referencias antiguas cuando corresponden a hechos pasados; no constituye autoridad operativa.
- La instalación GitHub de la organización `solqaryn` existe para este repositorio.
- La cuenta autenticada actual `jmejia31` todavía conserva permiso `admin`; esto es acceso personal residual y debe retirarse desde la configuración de la organización cuando exista al menos otro owner/admin organizacional confirmado.

MAPA_ARQUITECTURA: NO_APLICA — cambio de ownership/gobernanza GitHub, sin modificación de arquitectura de aplicación.

## 2026-09-15 — Cierre visual SMTP — materialización de capturas

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se materializaron como PNG las pantallas reales de Render (servicio Live, Environment con secretos ocultos, arranque y logs del envío) y Solqaryn (facturación, FAC-000003, historial y evidencia persistente posterior al único envío). Se incorporaron la captura de recepción, el PDF A4 y la captura final del inventario de la carpeta en `docs/evidencias/cierre-correo-smtp/2026-09-15_1048/`. No hubo cambios de código, nuevas ventas, nuevos correos, cambios de variables, Producción ni WhatsApp. La única reapertura diagnóstica permitida mostró un fallo transitorio y quedó descrita sin fabricar un PASS.
# CHANGELOG_AI — Solqaryn

Bitácora colaborativa de cambios realizados por Javier Mejía, Codex, AntiG/Antigravity, ChatGPT, Chat B (ChatGPT Business) y futuros agentes autorizados.

No reemplaza `git log`: registra intención, alcance, validaciones y handoff. Todo changeset intencional debe incluir una entrada breve; no modificar otros colaborativos si su contenido no cambió.


## 2026-09-24 — Cierre de configuración Aiven/GitHub canónica DEV/PROD

**Responsable:** ChatGPT/VAEP con autorización expresa del propietario.

- Aiven quedó normalizado al proyecto `solqaryn`, servicio MySQL Free único `solqaryn-mysql`, bases `solqaryn_dev` y `solqaryn_prod`.
- Los usuarios `solqaryn_dev_user` y `solqaryn_prod_user` fueron limitados exclusivamente a su base; las pruebas cruzadas devolvieron Access denied en el entorno opuesto.
- GitHub recibió los Environments canónicos `Desarrollo` y `Produccion` con variables/secrets separados y tokens Aiven independientes.
- La prueba `N8.8.G - Aiven DEV Environment Token Scope Proof` pasó en el run `35959515163`.
- El primer backup real detectó un defecto legítimo del script al consultar `__EFMigrationsHistory` sobre una base nueva sin esquema. Se corrigieron backup/restore para soportar una base canónica vacía sin degradar integridad: tabla de migraciones opcional y archivo de conteos vacío permitido solo cuando `baseTableCount=0`.
- El run `35959731072` terminó con provider proof, backup cifrado real y restore same-artifact descartable en SUCCESS; artifact `solqaryn-backup-desarrollo-35959731072` generado.
- Se actualizaron `ARCHITECTURE.md`, `PROJECT_CONTEXT.md`, `PROJECT_INDEX.md`, `ARCHITECTURE_CHANGELOG.md` y `docs/ENTORNOS_DESARROLLO_PRODUCCION.md` para reflejar la topología real.
- No se desplegó Produccion, no se modificó `main`, no se escribieron datos productivos y no se expusieron secretos.

## 2026-09-15 — Reconciliación de cola N8.5/N8.6

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se registró el receipt de cierre de los bloqueos externos sustituidos por evidencia SMTP existente y el modo WhatsApp `USER_INITIATED_HANDOFF`. La validación visual CUA queda pendiente por ausencia de sesión; no se fabricó evidencia. No se modificó `N8.7.A`, su lease ni las automatizaciones.

## 2026-09-15 — WhatsApp — fallback visible ante popup bloqueado

El flujo de factura conserva el enlace `wa.me` seguro y lo muestra como fallback cuando el navegador bloquea la apertura automática.

## 2026-09-15 — WhatsApp — erratum de contrato de auditoría

Se corrigió el doble enmascarado: factura envía el teléfono normalizado de forma transitoria y el backend aplica la máscara una sola vez antes de persistir. Se añadió manejo visible de error de auditoría y cobertura frontend/backend del contrato. No se enviaron mensajes reales ni se tocaron `N8.7.A` o las automatizaciones.

El receipt correctivo quedó fijado al HEAD funcional exacto de la corrección.

## 2026-09-15 — WhatsApp — UX veraz del popup y auditoría desacoplada

Se aisló el booleano real de `window.open`: el fallback depende solo de la apertura aceptada y el error de auditoría usa wording neutral. Se añadió el contrato ejecutable Factura→Service con casos popup aceptado, bloqueado y auditoría fallida.

Se añadió el addendum y receipt final de N8.6 con el contrato UX veraz, sin capturas fabricadas y sin interferencia con `N8.7.A`.

## 2026-09-15 — WhatsApp — handoff canónico sin API de proveedor

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se consolidó `WhatsAppShareService` y `WhatsAppSharePolicy` para normalización multi-país con fallback Honduras, enlaces `wa.me` URL-encoded, apertura oficial y destinatarios enmascarados. El historial acepta únicamente estados de handoff y rechaza afirmaciones de entrega/lectura. Facturas, catálogo público y checkout consumen la misma política. No se añadieron APIs pagadas, tokens, secretos, envíos reales ni cambios al scheduler.

Validación: 24 pruebas backend dirigidas, 4 pruebas Vitest de política frontend, `npm run lint`, `npm run build:prod` y `git diff --check` superados.

## 2026-09-15 — Responsive — paneles globales de select y autocomplete

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Los paneles de Angular Material para selects y autocompletado ahora tienen un ancho mínimo legible y un máximo ligado al viewport, con opciones de altura flexible y texto envolvente. El gate responsive abre un select real por ruta cuando existe y falla si el panel u opciones quedan fuera, estrechos o recortados.

## 2026-09-15 — Responsive — corrección de campos de detalle en Nueva venta

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

La fila de detalle móvil de `Ventas/Nueva venta` tenía una columna automática que comprimía `Cantidad` y dejaba el outline del campo junto a `Precio unitario`. La grilla ahora usa dos columnas fluidas reales para ambos controles, manteniendo producto/variante/acción y evitando colisiones. El gate global añade detección de campos de detalle demasiado estrechos y solapamientos entre outlines.

Validación: build productivo y lint del frontend superados antes del cambio; la verificación remota se repetirá sobre la ruta desplegada sin crear una venta ni enviar correo.

## 2026-09-15 — Responsive global — foundation y gate automático

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se consolidó la base responsive global del frontend: shell con drawer móvil, topbar y contenedores fluidos, controles y medios que respetan su contenedor, diálogos limitados al viewport y primitivas compartidas para grids, filtros, detalle, KPI, acciones y tablas. Se eliminó la dependencia de `overflow-x: hidden` en `body`. Se añadió `docs/FRONTEND_RESPONSIVE_STANDARD.md` y el gate `npm run test:responsive`, que compara el inventario de rutas fuente y recorre 320/360/375/390/412/430/768/1024/1440 px comprobando overflow, clipping, tablas, objetivos táctiles, accesibilidad y drawer.

Validación real: `npm run lint`, `npm run build:prod` y `git diff --check` superados. El build conserva únicamente advertencias Angular preexistentes de proyección/imports; no hubo cambios de backend, secretos, Producción, `main`, WhatsApp ni flujos transaccionales.

## 2026-09-15 — UX — eliminación de diálogos nativos en flujos empresariales

**Responsable:** ChatGPT/VAEP, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se reemplazaron todos los `window.confirm`, `confirm`, `window.prompt` y `prompt` de `frontend/src/app` por el `AppAlertService` compartido. Las acciones de compras, ventas, facturación, pagos, inventario, productos, solicitudes, órdenes, preparaciones, cargas masivas y administración usan ahora modales propios con texto semántico, motivos obligatorios cuando aplican, cancelación accesible y estado de confirmación sin ventanas nativas del navegador.

Validación real: barrido `rg` sin diálogos nativos de producción; `npm run lint` y `npm run build:prod` superados. El build backend Release superó 0 advertencias/0 errores; la ejecución local de pruebas .NET quedó impedida por la directiva de Control de aplicaciones del host al cargar `Solqaryn.Tests.dll`, sin resultado PASS inventado.

## 2026-09-15 — N8.1.G — evidencia de UAT delegado y reconciliación pendiente

**Responsable:** ChatGPT/VAEP, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se registró el intento de UAT delegado sobre `c3e2b5fc34d2f51738a33a04d092104ecf2bf1c7`: la sesión CUA disponible quedó en `/login` después del redeploy y no se fabricaron capturas, DOM ni aceptación humana. La evidencia conserva el PASS existente de Inventario, los PASS técnicos previos de los otros grupos, el alcance interno provider-neutral/fail-closed de Integrations y el barrido de diálogos nativos en cero. La reconciliación del Sheet queda explícitamente pendiente por falta de acceso conectado.

## 2026-09-15 — N8.1.G — validación técnica de los seis grupos restantes

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se validaron Compras, Ventas/Facturación, Tesorería/Finanzas, BI/Reportes y Multiempresa/RBAC con UAT autenticado, contratos dirigidos y regresión completa. La evidencia consolidada está en `vaep/evidence/reviews/N8.1.G_CODEX_TECHNICAL_UAT_REMAINING_6_20260915T074247Z.json`; la preparación de sign-off está en `vaep/evidence/reviews/N8.1.G_READY_FOR_FINAL_HUMAN_SIGNOFF_20260915T074247Z.json`.

Se corrigió el defecto causal `N8.1.G-FIN-001`: al registrar o anular un pago de factura, `FacturaService` ahora sincroniza el estado del movimiento financiero automático de la Venta y cuenta con regresión dirigida. No se modificaron `main`, Producción, secretos, dominios ni PR #2.

Validación real: build backend 0 advertencias/0 errores; 2269 pruebas backend no-Integration superadas; filtros dirigidos 294/82/131 superados; lint y build productivo frontend superados. Integrations queda `BLOCKED_EXTERNAL` sólo por falta de sandbox/proveedores externos; no se inventaron credenciales. Falta la aceptación humana autorizada para los seis grupos restantes, por lo que N8.1.G no se marca `LISTO_REAL`.

## 2026-09-11 — ERP-N6.2.H — recuperación documental y REVIEW_FIRST

**Responsable:** CHATGPT_VAEP como first detector/correction owner.

El ATTEMPT1 J1 terminó con patch sobre `CHANGELOG_AI.md` y `TASKS.md`, pero el contrato terminal falló: `TASKS.md` es control-plane prohibido para Jules y faltaban las evidencias de self-review/tests. REVIEW_FIRST descartó íntegramente el fragmento de `TASKS.md`, corrigió la narrativa de cierre y materializó la reconciliación canónica en `docs/N6.2_TENANT_AWARE_DATA_MODEL_PREFLIGHT.md`.

La evidencia A–G quedó enlazada de forma source-backed; N6.3 (Empresa→sucursales), N6.4 (membresías/roles por empresa) y N6.5 (aislamiento anti-leakage completo) permanecen explícitamente fuera de N6.2. No hubo cambio de comportamiento productivo, esquema, migración, API, frontend, workflow, secrets, `main`, Producción ni PR #2.

Estado: `REVIEW_FIRST_ACCEPTED_AFTER_CONTROLLER_DIRECT_FIX__P0_0__P1_0__PENDING_EXACT_HEAD_GATES__NOT_LISTO_REAL`. No se consumió R2; R3 permanece prohibido.

## 2026-09-08 — Chat B + reconciliación canónica de estado VAEP

**Responsable:** Codex, por orden explícita del propietario.

**Equipo:** se incorporó Chat B (ChatGPT Business) como peer controller/QA full-access dentro de `Desarrollo`, con REVIEW_FIRST, QA_TAKEOVER, corrección, integración, CI, certificación, rollup y failover bajo `docs/VAEP_AUTHORITY.md`. No es una quinta lane Jules y no puede saltar gates, crear R3+, tocar `main`/Producción/secretos ni falsear evidencia.

**Repositorio:** se actualizó el MAESTRO y los documentos colaborativos para que Chat B consuma la misma autoridad única. El remoto avanzó concurrentemente a `0d0ba5e9` con `dispatch-admission=CLOSED`; se corrigió a `FROZEN`, el único valor contractual válido para contención por REVIEW_FIRST pendiente, conservando `allowExistingActiveSessions=true`.

**Drive compartido:** se reconciliaron CONFIG, DASHBOARD, COLA, PLAN_MAESTRO, TAREAS_PROGRAMADAS, EJECUCION_MANUAL y LEYENDA. El estado vigente es `CURRENT_PARENT=N4.11.H`, `FUNCTIONAL_HEAD=b30b949e`, `HEAD=5ed9b3d6` como descendiente de control-plane, `dispatch-admission=FROZEN`, `N4.11.B–G=LISTO_REAL` con evidencia, y `N4.11.H=VALIDANDO` por REVIEW_FIRST/QA_TAKEOVER pendiente. No se despachó ningún Jules manual ni se fabricó backlog.

**Documento rector compartido:** se añadió un bloque de vigencia al inicio de `Plan Maestro ERP V5 — Solqaryn — FUENTE RECTORA VAEP`, con chip nativo de fecha y precedencia explícita del MAESTRO versionado sobre contenido histórico.

**Verificación:** readback de todas las celdas objetivo, readback nativo del documento (incluido `dateElement` y estilos), `git diff --check`, rama default GitHub `Desarrollo`, `main` sin cambios. Pendiente externo: no se concedió una cuenta GitHub/Drive adicional porque no existe un email/login verificable de Chat B; el rol operativo quedó registrado sin inventar credenciales.

## 2026-08-25 — ERP-N3.5 Venta/factura — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25 Closure Governor.

**Objetivo/alcance:** registrar el cierre formal del bloque N3.5 (Venta y Factura), confirmando que dichas entidades conservan su autoridad existente y que `PedidoVenta` (N3.2) permanece estrictamente desacoplado, sin introducir una conversión directa (`PedidoVenta` ↔ `Venta`), FKs cross-document, idempotencia, ni orquestación nueva.

**Evidencia:** las microtareas fueron concluidas y validadas según su dominio:
- N3.5.A #516 `LISTO`
- N3.5.B #517 `LISTO` N/A domain grounded
- N3.5.C #518 `LISTO` N/A persistence grounded
- N3.5.D #519 `LISTO` N/A Application/API grounded
- N3.5.E #520 `LISTO` N/A frontend grounded
- N3.5.F #521 `LISTO` N/A security/audit grounded
- N3.5.G #522 `LISTO` N/A QA/CI grounded

**Certificación funcional:** el control reporta la certificación `56a422f0bf0e882fa6c9d800061154031f701091`, TASKS `a298bf537c98da8a9f1e31f4a2d8f8e6cc50e572`, con baseline funcional en `a167434880eab07c3b08ca651ae9309da964c23b` tras M13 #32809392404 en `SUCCESS`. P0/P1 atribuibles conocidos a la fecha: 0.

## 2026-08-24 — Codex — ejecutor Jules v3.25

- Se alineó `.github/scripts/vaep-jules-worker-v320.sh` con semántica v3.25 conservando el nombre por compatibilidad con cuatro workflows.
- Los lanes Jules A/B/C/D ahora identifican v3.25; se preservaron v4.6, ATTEMPT1+R2, R3 prohibido, QA takeover, doble revisión, artefactos/Issues, `Desarrollo` y prohibición de push/merge/deploy Jules.
- Se retiró del ejecutor el sprint vencido y se añadió cierre por padre con checkpoints `:00/:15/:30/:45/:55`.
- Se añadió `--static-self-test` para validar guardrails sin red, secretos, sesión ni attempt. La prueba de integración real no se ejecutó porque un dispatch crea sesión y consume attempt.

## 2026-08-24 — Codex — autoridad VAEP/Jules v3.25

- Se unificó la gobernanza documental en `V3.25_CURRENT`, cierre por padre y checkpoints `:00/:15/:30/:45/:55`, preservando control-plane global v4.6.
- v3.20/v3.21 quedaron marcados como historia; continúan ATTEMPT1+R2, R3 prohibido, QA takeover, HEAD freeze, evidencia causal y protección de `Desarrollo`/main/Producción.
- Se aclaró que el Sheet registra/describe automatizaciones y el sistema de tareas ejecuta; no se modificó ni afirmó ejecución de una automatización real.
- Cambio exclusivamente documental; sin código, workflows, infraestructura, secretos ni Sheet.

## 2026-08-24 — Codex — reconciliación documental ChatGPT/VAEP

- Se amplió `docs/CONTEXTO_CHATGPT_VAEP.md` con roles, ciclo automático, mutex/actividad/CI/handoff, fuentes de verdad, consulta selectiva, estado local observable y mejoras priorizadas.
- Se documentó fail-closed el conflicto Jules v3.20/v3.21 en `docs/VAEP_AUTHORITY.md`, `PLAN_EJECUCION_AUTONOMA.md`, `PROJECT_CONTEXT.md` y `TASKS.md` sin reescribir el historial.
- No se consultó Sheet/Drive ni se afirmó estado externo fresco; no se modificaron código, workflows o infraestructura.

## 2026-08-24 — Codex — guía operativa por dominio

- Se amplió `PROJECT_INDEX.md` con mapa por capas, matriz por dominio, flujos transversales y límites de inspección para cambios locales.
- Se corrigió el mapa de datos para reflejar las dos ubicaciones históricas reales de migraciones.
- Se registró el cambio en `ARCHITECTURE_CHANGELOG.md`; no se modificó código ni configuración.

## 2026-08-24 — Codex — contexto ChatGPT/VAEP

- Se incorporó `docs/CONTEXTO_CHATGPT_VAEP.md` como referencia histórica/operativa de Solqaryn.
- Se enlazó desde `PROJECT_INDEX.md` y se registró en `ARCHITECTURE_CHANGELOG.md`.
- Se documentaron VAEP, validación causal, cadena compras-recepciones-reservas-facturación, no duplicación y consulta selectiva sin presentarlos como estado no verificado.
- Cambio exclusivamente documental; no se ejecutó ni modificó código de producción.

## 2026-08-24 — Codex — mapa técnico persistente

- Se consolidó `PROJECT_INDEX.md` como mapa rápido con índice de decisión, puntos de entrada y comandos verificados.
- Se creó `ARCHITECTURE_CHANGELOG.md` y se enlazó la convención de mantenimiento desde el contexto y la arquitectura canónicos.
- Se alineó la declaración `PROJECT_ID: SOLQARYN` con el guard obligatorio de inicio de sesión.
- Cambio exclusivamente documental; no se ejecutó ni modificó código de producción.

## 2026-08-23 — ERP-N3.1 Cotizaciones — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.21 mediante PARENT-CLOSURE-FIRST y QA takeover documental.

**Objetivo/alcance:** cerrar N3.1.A-H con Cotización como documento comercial previo al Pedido de Venta, snapshots de cliente/producto y lifecycle `Borrador → Enviada → Aceptada/Rechazada → Convertida`, sin adelantar el dominio de Pedidos N3.2.

**Validación final:** baseline funcional `d4d296e229d266a1442de3bc4e07b03bfab35a9f`; HEAD de control `eea11fb0e3ba1f1afc3010362f87caecf89f6c22` con Development `#32687639976`, Acceptance `#32687639981`, Fase 8 `#32687640010`, M13 `#32687640016` y Recovery MySQL `#32687640017` en SUCCESS. El único delta entre ambos era un manifest evidence-only de cierre Jules A, sin cambio funcional. P0/P1 bloqueantes conocidos=0.

**Cierre documental/control:** certificación canónica `docs/CERTIFICACION_N3_1_COTIZACIONES.md`; `TASKS.md` reconciliado. El dispatch Jules A de cierre no produjo sesión ni actividad útil dentro del umbral y quedó `BOOTSTRAP_STALLED_NO_SESSION / ACTIVE=NO`, sin consumir ATTEMPT1 funcional; ChatGPT/VAEP cerró H directamente. Parent40 avanza `29→30/40`, GAP `11→10`, y el selector fail-closed promueve inmediatamente `N3.2.A — Pedidos de venta / Auditoría y preflight`.

## 2026-08-23 — ERP-N2.9 Evaluación de proveedores — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.21 mediante QA takeover y cierre canónico parent-first.

**Objetivo/alcance:** N2.9.A-H completadas; la evaluación factual de proveedores cubre tiempos/cumplimiento de entrega, diferencias, devoluciones, costos y calidad sin inventar fórmulas de scoring, pesos, umbrales ni rankings.

**Validación final:** paquete canónico `af3439ea00a7ff09333926e79f5668e0f2c8e1e9`; baseline de control `13f59ee7c6272bb3a8d02e293c20f7b645bb7017` con Development #32634001803 SUCCESS, Acceptance #32634001793 SUCCESS, Fase8 #32634001797 SUCCESS, M13 #32634001794 SUCCESS y Recovery MySQL #32634001786 SUCCESS. P0/P1 bloqueantes conocidos=0.

**Control:** Parent40 avanza 21→22/40 y GAP 19→18 únicamente tras review/CI causal de este cierre de changelog; `GATE-N2` es el siguiente padre dependency-valid y ERP-N3 no puede promoverse antes de `GATE-N2=LISTO`. Jules A agotó ATTEMPT2/2 en el cierre documental y quedó liberado; R3+ permanece prohibido.

## 2026-08-22 — ERP-N2.8 Cuentas por pagar — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.21 mediante cierre canónico parent-first; artifacts Jules se usaron únicamente como evidencia revisada cuando correspondió y no sustituyen el DoD causal.

**Objetivo/alcance:** cerrar formalmente ERP-N2.8 Cuentas por pagar con N2.8.A–H completadas: preflight, dominio/contratos, persistencia y migración, Application/API, frontend/UX, RBAC/auditoría/seguridad/observabilidad, QA/regresión/CI y documentación/certificación. El alcance cubre obligación financiera por factura de proveedor, contado/crédito, vencimientos, pagos parciales, anticipos, retenciones y saldo, sin adelantar evaluación de proveedores de N2.9.

**Validación final:** HEAD documental `360ff3303af3587810c21e32ceeeb88fcc9e51d3`; Development #32607259773 SUCCESS; Acceptance #32607259650 SUCCESS; Fase8 #32607259716 SUCCESS; M13 #32607259703 SUCCESS; Recovery MySQL #32607259695 SUCCESS. `TASKS.md` ya declara ERP-N2.8 cerrado y la bitácora queda ahora reconciliada. P0/P1 bloqueantes conocidos=0.

**Control:** `N2.8.A–H` quedan formalmente cerrados. Parent40 avanza 13→14/40, GAP 27→26. La siguiente MICROTAREA dependency-valid es `N2.9.A — Evaluación de proveedores — Auditoría y preflight`; reutilizar su evidencia histórica existente y no repetir preflight redundante. `main`, Producción, PR #2 merge/auto-merge, ramas nuevas, force-push, secretos y despliegues permanecen intactos.

## 2026-08-22 — ERP-N2.7 NotaCreditoProveedor — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP mediante QA takeover v3.21, reutilizando únicamente el contenido documental validado del artifact Jules D #348; el resultado Jules no se integró por incumplir el gate de self-review independiente.

**Objetivo/alcance:** cierre formal canónico de ERP-N2.7 Nota de crédito de proveedor, con N2.7.A-H completadas, sin adelantar trabajo de N2.8.

**Validación:** baseline funcional `42f83b365392f45de39bd0e0ca4fa0638dd0eb10` y paquete documental `c466ec3099c2a498c2353af82b99ce0be9d46e29`; Development #32574284665, Acceptance #32574284640, Fase8 #32574284638 y M13 #32574284639 SUCCESS. El HEAD de control-plane `e72f709bdade0dbec6198fa483aaa213a5e6c66d` también terminó Development #32576077991, Acceptance #32576077933, Fase8 #32576077965, M13 #32576077925 y recovery MySQL #32576077970 en SUCCESS. P0/P1 bloqueantes conocidos=0.

## 2026-08-19 — ERP-N2.2 OrdenCompra — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive, con exclusión total del scope reservado de Jules.

**Objetivo/alcance:** cerrar formalmente ERP-N2.2 después de completar preflight, dominio/contratos, persistencia/migración, aplicación/API, frontend/UX, RBAC/auditoría/seguridad/observabilidad, QA/regresión/CI y documentación. `OrdenCompra` queda como documento empresarial independiente que representa el compromiso comercial con el proveedor; no representa recepción física, stock, Kardex, costeo, factura de proveedor ni obligación financiera.

**Resultado funcional:** lifecycle `Borrador → PendienteAprobacion → Aprobada` con cancelación controlada, moneda ISO, proveedor/snapshots, detalles, descuentos/impuestos, fecha esperada, observaciones e idempotencia durable `Idempotency-Key + SHA-256`. La API `/ordenes-compra` exige autenticación y grants relacionales `Compras:Ver/Crear/Editar/Confirmar/Aprobar/Anular`. Frontend cubre listado, creación/edición, detalle, aprobación/cancelación, errores fail-closed, paginación y performance. La migración canónica `20260818204700_N2_2_OrdenCompraPersistencia` crea tablas dedicadas con guards y rollback bloqueado cuando existen documentos.

**Trazabilidad:** A `73ef31c49f08c8bff9732978ffc86dbe74e0a116`; B `88047cde42929c1b2dcd8faf77da1c6543a2f2a9` + fix `f17983ef49bb8f5032e6fb328564f36c02f103b9`; C `adff03723b4336b570328179e468e8470e611b95`; D hasta `a5340f991b0f93438ac184afeac41cc9ed82a756`; E.1 `26a7eada...`, E.2 `9ede060d...`, E.3 `f9000061...`; F hasta `1eb26cf60a3d4e1e37f9c89b60929f432de3c1ac`; G.1 `23fa5ac6...`; G.2/G.3 baseline `b4d477e2de25077c459d02b479968c93c93bc910`. Paquete H: `e59b7bb59cf51b99ae14665cee18c1fe70220bbb`, `6d53ae43f4a9fa54b41f1981704cb03c427d2a74`, `74ebbe969b22b9d8e0130ea733ae0c9fa9f18891`, `821431340afceb70b93f5431a719b8adc2ab6717` y candidato documental `736683476714300d6bf29406967e17c312abac7d`; `TASKS.md` reconciliado en `da05e6625ec6caf98f4e7e4a6dc4912d284dd805`.

**Validación:** baseline funcional `b4d477e2...`: Development `32218997006`, Acceptance `32218996971`, Fase 8 `32218996994`, M10 `32218996973` y M13 `32218996978` SUCCESS. Persistencia N2.2.C: M12 `32184108722` SUCCESS en MySQL 8.4. Sobre el candidato documental `73668347...`, Development `32227719896` terminó SUCCESS completo —backend/unitarias, frontend, higiene, Docker, aplicación de migraciones, integración MySQL y SQL forward— y recovery MySQL `32227719707` SUCCESS; el diff H es exclusivamente documental/colaborativo y no modifica aplicación ni workflows.

**Documentación:** `docs/ERP_N2_2_ORDEN_COMPRA.md`, `docs/RUNBOOK_N2_2_ORDEN_COMPRA.md`, `docs/ADR_N2_2_ORDEN_COMPRA_AUTORIDAD_DOCUMENTAL.md`, `docs/OPENAPI_N2_2_ORDEN_COMPRA.md` y `docs/CERTIFICACION_N2_2_ORDEN_COMPRA.md`, más el preflight histórico `docs/ERP_N2_2_ORDEN_COMPRA_PREFLIGHT.md`.

**Control:** `N2.2.A–H` quedan formalmente cerrados. El siguiente foco FINISH_FIRST elegible es `N2.3.A — Recepción de mercancía — Auditoría y preflight`, donde recién debe materializarse el incremento de stock por recepción real. El scope Jules no fue editado ni integrado. `main`, Producción, merge/auto-merge del PR #2, ramas nuevas, force-push, secretos e infraestructura productiva permanecen intactos.

## 2026-08-18 — ERP-N2.1 SolicitudCompra — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive, preservando cambios concurrentes publicados en `Desarrollo`.

**Objetivo/alcance:** cerrar formalmente ERP-N2.1 después de completar preflight, dominio y contratos, persistencia/migración, Application/API, frontend/UX, RBAC/auditoría/seguridad/observabilidad, QA/regresión y documentación. `SolicitudCompra` queda como documento empresarial independiente con lifecycle `Borrador → Solicitada → Aprobada/Rechazada` y sin efectos de stock, Kardex, costeo o finanzas.

**Decisiones y seguridad:** una solicitud aprobada continúa siendo documental y no crea implícitamente una `Compra`; la materialización posterior pertenece a `N2.2` y siguientes. Update/Enviar/Aprobar/Rechazar se serializan con transacción y lock pesimista. La autorización usa grants relacionales sin bypass efectivo por `EsAdministrador`. Crear/Editar/Enviar/Aprobar/Rechazar registran auditoría estricta dentro de la unidad transaccional, sin copiar notas u observaciones sensibles. Correlation ID, health/readiness y configuración segura reutilizan la infraestructura transversal existente.

**Trazabilidad:** D `01770a23cbf9a50e7d21a0a7913f32e31ce6070a`; E.1 `f52f9f746427d18675073ba769c2a78c2f13d900`; E.2 `112ef6b8660fb12c80d6981eac81b55f6c32bdec`; E.3 hasta `07275df6af316aff83f250c6cf9d9b1b1ad335d3`; F.1 `d3f039efafe0bf7ccfd487ba4ca7c66e07625fc3`; F.2 `adea50ac65bacceff42cd23c110afea77817ca44`; F.3 `12b26459004dc01a17b5b2af4602dbb906470bae`; G baseline `a1a6f699cbad0186d0e0d7d7ac7f366c51009f7c`; paquete documental H `d8760bff2e9322e6f09612f64a89c2de888aa9d8`.

**Validación:** baseline funcional `a1a6f699cbad0186d0e0d7d7ac7f366c51009f7c`; Development #32172981351 SUCCESS incluido frontend, backend y MySQL con 994/994 pruebas backend. Sobre el commit documental `d8760bff2e9322e6f09612f64a89c2de888aa9d8`, Development `32177459360`, Fase 8 `32177459423`, M10 `32177459382`, M12 `32177459385`, backup operativo `32177459445`, backup/restauración `32177459455` y recuperación MySQL `32177459334` terminaron SUCCESS; los workflows históricos ERP-N0 que fallen por incompatibilidades de su propio alcance no se usan como gate causal de N2.1.

**Documentación/riesgos residuales:** fuentes canónicas `docs/ADR_N2_1_SOLICITUD_COMPRA_INDEPENDIENTE.md`, `docs/ERP_N2_1_SOLICITUD_COMPRA.md` y `docs/RUNBOOK_N2_1_SOLICITUD_COMPRA.md`. Riesgo residual deliberado: la conversión `SolicitudCompra → OrdenCompra/Compra`, impuestos/moneda/condiciones y recepción pertenecen a microtareas posteriores; no se adelantan en N2.1. No quedan bypasses temporales conocidos atribuibles a N2.1.

**Control:** `N2.1.A–H` quedan formalmente cerrados tras reconciliar `TASKS.md`, esta bitácora y VAEP. El siguiente foco FINISH_FIRST elegible es `N2.2.A — Orden de compra — Auditoría y preflight`. `main`, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push y ramas nuevas permanecen intactos.

## 2026-08-17 — ERP-N1.9 Series, lotes y vencimientos — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar formalmente ERP-N1.9 después de completar auditoría/preflight, dominio y contratos, persistencia/migración, aplicación/API, frontend/UX, RBAC/auditoría/seguridad, QA/regresión y documentación. La capacidad queda deliberadamente opt-in por `ProductoVariante`: Lote, Número de Serie y Fecha de Vencimiento no se imponen a todos los productos y `ExistenciaVariante` continúa siendo la única autoridad cuantitativa del stock físico.

**Resultado funcional:** `LoteInventario` y `SerieInventario` funcionan como subledger de identidad trazable, no como una segunda autoridad de cantidad. La persistencia es aditiva y preserva históricos con flags desactivados por defecto, sin inventar backfill de lotes/series/vencimientos. La API y UI permiten configurar la política por variante, capturar/listar lotes y series y controlar vencimientos. La seguridad usa RBAC relacional de `MovimientosInventario`, auditoría estricta transaccional e idempotente, correlation saneado y contratos HTTP protegidos. Durante QA se detectó y corrigió causalmente la falta de límite de longitud de `NumeroSerie`; el dominio ahora rechaza valores de más de 120 caracteres antes de mutar estado.

**Documentación:** paquete canónico compuesto por `docs/ERP_N1_9_SERIES_LOTES_VENCIMIENTOS.md`, `docs/ADR_N1_9_AUTORIDAD_TRAZABILIDAD.md`, `docs/ERD_N1_9_TRAZABILIDAD.md`, `docs/RUNBOOK_N1_9_TRAZABILIDAD.md`, `docs/OPENAPI_N1_9_TRAZABILIDAD.md`, `docs/RUNBOOK_N1_9_MIGRACION.md` y `docs/CERTIFICACION_N1_9_TRAZABILIDAD.md`. El baseline funcional de QA es `4b5a5c9a8b495fcef62464bf50010ac69117fe48`; el baseline documental certificable es `7bc4b7935cc92e15d24f90a79f3915ab14e2d243`.

**Validación final de `7bc4b793...`:** Development `32089179243` SUCCESS; Acceptance `32089179228` SUCCESS incluido Playwright integral + SMTP/PDF; Fase8 `32089179144` SUCCESS; M10 `32089179156` SUCCESS; M13 `32089179175` SUCCESS completo, incluido Backend/MySQL/migraciones/upgrade, Frontend, Docker/backup, Secretos/Higiene, Runtime/Playwright, SMTP/PDF/logs y `Dictamen automatizado M13` SUCCESS exigiendo todos los gates verdes.

**Control:** `TASKS.md` queda reconciliado con VAEP, incluyendo el desfase histórico de `N1.7.H` que ya estaba `LISTO` en el tablero. `N1.9.A–H` quedan formalmente cerrados. `main`, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push y ramas nuevas permanecen intactos.

## 2026-08-17 — ERP-N1.8 Reservas de inventario — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar formalmente ERP-N1.8 después de completar auditoría/preflight, dominio y contratos, persistencia/migración, backend/API, frontend/UX, RBAC, auditoría crítica, seguridad/observabilidad, regresión integral y documentación. El objetivo empresarial queda cumplido: diferenciar stock físico, reservado y disponible e impedir overselling sin crear una segunda autoridad cuantitativa.

**Resultado funcional:** `ExistenciaVariante` permanece como autoridad única de cantidad por clave física `ProductoVarianteId + AlmacenId + UbicacionAlmacenId`; `ReservaInventario` y sus detalles explican el compromiso reservado y su lifecycle. Activar/consumir/liberar/expirar/cancelar opera bajo lock pesimista y transacción; la auditoría crítica es obligatoria y usa `RegistrarEstrictoAsync` dentro de `IUnitOfWork`, por lo que una mutación no puede confirmarse si su evidencia falla. Frontend y API conservan RBAC relacional, CorrelationId saneado, estados físico/reservado/disponible y protección de rutas/acciones.

**Documentación:** `docs/ERP_N1_8_RESERVAS.md`, `docs/ADR_N1_8_RESERVAS_STOCK_RESERVADO_Y_OVERSELLING.md`, `docs/RUNBOOK_N1_8_RESERVAS.md` y `docs/ERD_N1_8_RESERVAS.md`, publicados en `11865b97f00f662728f7fe85a7466af89a9084df`. El baseline funcional previo es `95baf2763b912e1015a3bdd25a37aca649e34c37`.

**Validación final del HEAD documental `11865b97...`:** Development `32037186026` SUCCESS 5/5; Acceptance `32037186011` SUCCESS incluido Playwright/SMTP/PDF; Fase8 `32037186066` SUCCESS; M10 `32037186054` SUCCESS; M13 `32037186024` SUCCESS completo, incluido backend/MySQL/migraciones/upgrade histórico, frontend, Docker/backup, secretos/dependencias, seguridad HTTP, runtime/Playwright, SMTP/PDF/logs y `Dictamen automatizado M13` SUCCESS exigiendo todos los gates verdes.

**Control:** `TASKS.md` queda reconciliado con VAEP, incluyendo el desfase histórico de `N1.7.H` que ya estaba `LISTO` en el tablero. `N1.8.A–H` quedan formalmente cerrados. `main`, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push y ramas nuevas permanecen intactos. Siguiente foco FINISH_FIRST: `N1.9.A — Series, lotes y vencimientos — Auditoría y preflight`.

## 2026-08-14 — ERP-N1.3 Ubicaciones internas de almacén — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** completar `UbicacionAlmacen` como topología física jerárquica interna de cada Almacén para pasillos, estantes, racks, secciones, bins y otras ubicaciones, sin introducir todavía existencias, cantidades ni semántica WMS avanzada.

**Resultado funcional:** `UbicacionAlmacen.AlmacenId` es la única relación organizacional persistida; `SucursalId` y `EmpresaId` se derivan transitivamente. Padre opcional restringido al mismo Almacén, prevención de ciclos directos/indirectos, protección de descendientes al mover/desactivar/eliminar, código operativo único por Almacén, soft-delete y estados idempotentes. MySQL 8.4 conserva la invariante anti-self-parent mediante triggers porque un CHECK no puede referenciar el `Id AUTO_INCREMENT`. API `/ubicaciones-almacen` soporta búsqueda, Almacén, padre/raíz, tipo, estado, paginación, CRUD y operaciones de estado. Frontend incorpora listado responsive, filtros server-side, formulario jerárquico, selectores de Almacén/padre, rutas y menú protegidos por RBAC.

**RBAC/auditoría/seguridad:** módulo `UbicacionesAlmacen`, permisos `Ver/Crear/Editar/Activar/Desactivar/EliminarLogico`, auditoría de mutaciones con referencia de entidad y pruebas que congelan los 9 contratos de autorización. Se reutilizan Correlation ID, ProblemDetails, headers de seguridad y health/readiness globales. N1.3 no contiene campos de stock; `ExistenciaVariante` queda reservado para ERP-N1.4.

**Trazabilidad:** D backend `4d2cc04b363df602f6de97b7f5ea876ea35a6196`, run `31843085895`, job `94903923345` SUCCESS; E frontend `91f878ef3cbc56219b637e9b62c99bdd1109a9df`, run `31846161956`, job `94912936660` SUCCESS; F/G baseline `4a6be38683f03fc2076f18a71115480c930ba79b`.

**QA real:** run agregado `31846485117` SUCCESS: higiene `94913888918`, Backend Release/unitarias `94913888850`, frontend producción `94913888865`, Docker `94913888808` y MySQL 8.4/integración `94913888844`; el job MySQL aplicó migraciones actuales, ejecutó `Category=Integration`, verificó snapshot/variantes/cargas y generó SQL forward sin regresiones.

**Documentación/control:** preflight `docs/ERP_N1_3_UBICACIONES_PREFLIGHT.md`; cierre canónico `docs/ERP_N1_3_UBICACIONES_ALMACEN.md`; TASKS, CHANGELOG y tablero VAEP reconciliados preservando historial. `main`, Producción, merge/auto-merge del PR #2, secretos y force-push permanecen intactos. **ERP-N1.3 queda formalmente cerrado** y el siguiente foco FINISH_FIRST es `N1.4.A — ExistenciaVariante — Preflight y diseño`.

## 2026-08-14 — ERP-N1.2 Almacenes empresariales — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** implementar y certificar `Almacen` como maestro hijo obligatorio de `Sucursal`, con tipos Tienda/Bodega/Transito/Devolucion/Cuarentena, persistencia MySQL, API, RBAC relacional, auditoría, observabilidad, frontend responsive/accesible y QA dedicado, sin adelantar ubicaciones N1.3, existencias por almacén N1.4 ni multiempresa N6.

**Resultado funcional:** `Almacen.SucursalId` queda como única jerarquía organizacional de N1.2; una introducción concurrente de `EmpresaId` duplicada fue detectada y corregida forward-only en `85f2b845ca60d8e797425bd5b0f9a7d597a6cfa8`. Persistencia final con FK Restrict a `Sucursales`, código activo único, índices/checks y rollback fail-closed. API `/almacenes` soporta CRUD, filtros/paginación, catálogo de tipos, activos y operaciones de estado. Crear/mover/reactivar falla cerrado si la Sucursal no existe o está inactiva. RBAC `Almacenes=29`, auditoría `Entidad=Almacen` y métrica P50/P95 sin término/PII quedan integrados. Frontend ofrece lista server-side, selector Sucursal/tipo, rutas y menú protegidos, tabla/cards responsive y formulario sin stock ni EmpresaId.

**Trazabilidad:** B final `85f2b845ca60d8e797425bd5b0f9a7d597a6cfa8`; C `bebafe3abb2ddc66448c805b107f8d1f8ee3f3e9`; D `5a97bf3844069a565e1aecf39e4b8001c10f386b`; E `3a1b8004f2120c4be6459bb46fd120eff8704fe9`; F `30c7e9ff1dedf69eb860916b92b1d5bee0941084`; G base `f6f51bb6d0d5d1910e9561de30d934b30fa79b`, corrección harness `3049cfdf637eb1c1d2fb0be7f9881e517a3cf13f` y corrección routing/final funcional `053152ae51de3617bf30a4e9987574c7879e3049`.

**QA real:** el primer certificado `31836552560` dejó 6 pruebas API verdes y detectó que el harness levantaba API en 5006 mientras Angular consumía 5005; se corrigió sin alterar la app. El segundo `31836970704` confirmó el login y detectó que `provideRoutes(ALMACENES_ROUTES)` registraba Almacenes después del wildcard `**`; se corrigió a `provideRouter([...ALMACENES_ROUTES, ...routes])`. El certificado final `31837394309`, job `94886619205`, terminó `SUCCESS`: build `-warnaserror`, 376 tests backend, API+migraciones MySQL 8.4+health, npm ci/lint/build, Angular y Chromium/Playwright `8 passed / 0 failed / 0 skipped`.

**Documentación/control:** fuente canónica `docs/ERP_N1_2_ALMACENES.md`; TASKS, CHANGELOG y tablero VAEP se reconcilian en N1.2.H. `main`, Producción, PR #2 merge/auto-merge, secretos y force-push permanecen intactos. **ERP-N1.2 queda formalmente cerrado** y el siguiente foco FINISH_FIRST es `N1.3.A — Ubicaciones internas / auditoría y preflight`.

## ERP-N1.1 — Sucursales empresariales

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** implementar y certificar el primer maestro de ERP-N1, `Sucursal`, de extremo a extremo: dominio/contratos, persistencia MySQL forward-only, API, RBAC relacional, auditoría, observabilidad, frontend responsive/accesible y QA específico. `EmpresaId` queda nullable como reserva de compatibilidad futura, sin FK ni semántica tenant antes de ERP-N6; Almacenes/Ubicaciones/Existencias permanecen en N1.2/N1.3/N1.4.

**Resultado funcional:** tabla `Sucursales` con código activo único mediante columna computada, índices de EmpresaId/estado, soft-delete y rollback fail-closed; API `/sucursales` con búsqueda/filtros/paginación, CRUD, activar/desactivar idempotente y baja lógica; `ModuloSistema.Sucursales=28` con grants persistidos `Ver/Crear/Editar/Activar/Desactivar/EliminarLogico`; auditoría `Entidad=Sucursal`; métricas P50/P95 de búsqueda sin término/PII; frontend con lista server-side, estados loading/error/vacío, formulario, permisos runtime, tabla desktop/cards móvil y rutas protegidas.

**Trazabilidad:** B `0a576db21e583a76418ce037ca53f8c30d3b7eb1`; C persistencia `3ca70a8b41125ba501b9d94261e43d9dcd269df9` + snapshot `65785999934d8f02ffdf947fa24f48ceb9059076`; D aplicación/API `c511039680938fb758c60cf199a0c665462c7e79` + pruebas `805818140ef78183e52a17d196f36c452d39ebc2`; E `d3009e051ffea91631673dc764e56fdf8cab70b2`; F `9ead42f594aea12c20612d7c15e21768c090f828`; G base `704d451e216ab4a48042ae8bfaca5995d77e9cdb`; fix QA `b82c8d8325866fdf4408e22424fefe692965b8d9`; certificado G `42a241162dc54c8fddf040a7321d57dd229f7e5b`.

**Defecto descubierto por E2E:** el primer certificado dedicado `31829945647` creó correctamente la Sucursal pero encontró `HTTP 500` al filtrar Auditoría por `accion=Crear`; `AuditoriaRepository` usaba `enum.ToString()` dentro de LINQ, no traducible de forma segura por EF/MySQL. Se corrigió forward-only a `Enum.TryParse<TEnum>` + comparación tipada y filtro inválido fail-closed; además `AuditoriaRepository.cs` quedó incluido en los paths del workflow N1.1 para impedir regresión silenciosa.

**Validación real final:** workflow permanente `ERP-N1.1 - Certificación Sucursales`, run `31830346962`, job `94864277702`, `SUCCESS`: restore, build Release `-warnaserror`, unit tests, API, migraciones MySQL 8.4, health/ready, npm ci, lint, build producción, Angular, Chromium/Playwright y E2E específico. El E2E valida 401 anónimo, correlation ID, alta/normalización, duplicados, auditoría, filtros/paginación, idempotencia, edición sin mutar estado, reactivación, UI móvil sin overflow y soft-delete. M10 del frontend también quedó verde en `31829186290`.

**Documentación/control:** fuente canónica `docs/ERP_N1_1_SUCURSALES.md`; `TASKS.md`, CHANGELOG y tablero VAEP reconciliados. `main`, Producción, merge/auto-merge del PR #2, secretos y force-push permanecen intactos. **ERP-N1.1 queda formalmente cerrado** y el siguiente foco autorizado es `N1.2.A — Almacenes / auditoría y preflight`.

## 2026-08-14 — ERP-N0.8 Migraciones y limpieza — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar ERP-N0.8 después de consolidar el preflight de saneamiento, materializar la relación `Compras.MetodoPagoId`, reconciliar las FKs tipadas de `MovimientoInventario` con el modelo EF, retirar el raw SQL como autoridad normal de origen, migrar Compra hacia el catálogo relacional de métodos de pago y eliminar la lista hardcodeada de pagos del formulario de Compras. El saneamiento fue deliberadamente conservador: una columna legacy solo se retira físicamente cuando históricos, reversión y consumidores permiten demostrar que el DROP es seguro.

**Resultado funcional:** `Compras.MetodoPagoId` se backfillea por `MetodosPago.Codigo` estable —nunca por equivalencia de IDs— y queda protegido por FK; Compra crea/edita/confirma mediante catálogo activo y falla cerrado ante métodos no representables. El bridge legacy es one-way y bajo lock: una fila histórica válida con FK nula converge al catálogo antes de confirmar, sin convertir el enum en autoridad. `MovimientoInventario` persiste/consulta `CompraId`/`VentaId`/`ConsumoInsumoId`/`AjusteInventarioId` mediante EF; `ReferenciaTipo/ReferenciaId` quedan solo como snapshot/correlación. El frontend de Compras consume `/metodos-pago/activos`, muestra el nombre, envía el código estable y bloquea Guardar ante loading/error/0 métodos/inactividad.

**Persistencia/rollback:** migración `20260814155400_N0_8_PersistenciaLimpiezaTransicional`, postcheck `backend/scripts/postdeploy-erp-n0-8-c-persistencia.sql` y snapshot EF reconciliado. La migración es forward-only: el rollback seguro exige respaldo/restauración compatible o corrección forward; no se autoriza un DROP improvisado de la nueva FK. `Producto.Cantidad/Costo`, `Compra.MetodoPago`, `MovimientoInventario.ReferenciaTipo/ReferenciaId` y `MovimientoFinanciero.ModuloOrigen/ReferenciaId` permanecen únicamente donde cumplen una función histórica/snapshot/bridge demostrada, no como autoridad primaria.

**Trazabilidad A–G:** A `c7d39903eb978337d501a37c4d9c32b506c450f3`; B `c20151391d696ebe1d172ae3341e579cc371c35f`; C `b7b1db8746beac2a6e3f25c68afcafd8768383c8`; D cierre dirigido `633d8fc36e2b825a6362f418c01254c8886f37fe`; E `4693502282f54e3adfeee97669e0ca7ffa10b3ae`; G/funcional final `369158761ad05671b9a1859d17796c8ca4a09bf8`. La regresión específica `frontend/e2e/n0-8-compras-metodos-pago-regresion.spec.ts` cubre método administrable dinámico y catálogo no disponible fail-closed.

**Validación final sobre `369158761ad05671b9a1859d17796c8ca4a09bf8`:** CI principal `31821172124` SUCCESS completo; M10 `31821172381` SUCCESS; Fase 8 `31821172230` SUCCESS; aceptación integral `31821172223` SUCCESS incluido Playwright/SMTP/PDF; M13 `31821172341` SUCCESS completo incluido historial MySQL, integración, SQL forward, upgrade histórico, frontend, seguridad HTTP, Playwright, SMTP/PDF/logs y `Dictamen automatizado M13` SUCCESS. No quedan P0/P1 conocidos atribuibles a ERP-N0.8.

**Documentación/control:** fuente final `docs/ERP_N0_8_MIGRACIONES_LIMPIEZA.md`; preflight `docs/ERP_N0_8_MIGRACIONES_LIMPIEZA_PREFLIGHT.md`; `TASKS.md`, CHANGELOG y tablero VAEP se reconcilian en N0.8.H. No se tocó `main`, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push ni ramas nuevas. El siguiente foco debe seleccionarse únicamente desde el gate/dependencias VAEP.

## 2026-08-14 — ERP-N0.7 AjusteInventario formal — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar formalmente ERP-N0.7 después de completar el agregado `AjusteInventario`, persistencia/snapshots, API y frontend, RBAC, auditoría crítica, correlación HTTP, regresión y certificación. Durante N0.7.H se detectó que los endpoints legacy `ajustes-stock`, aunque ya tenían el permiso correcto, todavía conservaban `InventarioAjusteService` como segunda autoridad de mutación. El cierre se detuvo y la arquitectura se corrigió antes de certificar.

**Corrección final:** `InventarioAjusteService` queda como adaptador puro hacia `IAjusteInventarioService`; el servicio formal concentra la única autoridad de stock. La compatibilidad legacy crea y confirma el `AjusteInventario` dentro de una sola transacción, conserva `CantidadActualEsperada` como precondición comprobada bajo lock y falla cerrada antes de movimiento/mutación si la lectura del cliente está obsoleta. Confirmar/Anular mantienen auditoría `RegistrarEstrictoAsync` dentro de la misma transacción y movimientos con origen tipado `AjusteInventarioId`.

**Cadena correctiva H:** `554c9f24902e12388c00e8ca093aa29b533c2ac1`, `3416e47e811a2f7c7387bbdaf9964e745a0f6021`, `28a0fe5a945c2071fe160bd208ca9cfc4a07013d`, `d0bd3b18f092d189efea5ee69b229bce669387f5`, `f26b7513cfb34ce9a9be54202b2363c1f19e712c`, `6e17376837e13fb70960da7b523785f54c23b04b`, `7079263f86461bae136b509151da491d2b8bfcbe` y SHA funcional final `cd5c1f058fc7a24fd477a4c9e8cda7cff4c99850`. El run sobre `7079263f...` reveló un test histórico que aún construía el adaptador con seis dependencias eliminadas; se corrigió forward-only en `cd5c1f05...`, sin ocultar el fallo.

**Validación final sobre `cd5c1f058fc7a24fd477a4c9e8cda7cff4c99850`:** CI principal `31808933744` SUCCESS completo, incluida integración MySQL 8.4; aceptación integral `31808933692` SUCCESS completo, incluido Playwright/SMTP/PDF; M13 `31808933833` COMPLETED/SUCCESS, incluido backend/MySQL/migraciones/upgrade histórico, frontend, Docker/backup, secretos/dependencias, seguridad HTTP, runtime/Playwright, SMTP/PDF/logs y `Dictamen automatizado M13` SUCCESS exigiendo todos los gates verdes.

**Documentación/control:** fuente canónica `docs/ERP_N0_7_AJUSTE_INVENTARIO.md`; `TASKS.md`, CHANGELOG y tablero VAEP quedan reconciliados. N0.7.A–H quedan cerrados y el siguiente foco FINISH_FIRST elegible es `N0.8.A`. No se tocó main, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push ni ramas nuevas.

## 2026-08-13 — ERP-N0.6 Referencias polimórficas críticas — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar formalmente ERP-N0.6 después de migrar la autoridad de origen de movimientos de inventario desde `ReferenciaTipo/ReferenciaId` hacia relaciones tipadas `CompraId`/`VentaId`/`ConsumoInsumoId`, preservando los campos legacy sólo como snapshots/bridge de transición. En finanzas se confirmó que `CompraId`/`VentaId`/`FacturaId` siguen siendo la autoridad y `ModuloOrigen/ReferenciaId` permanecen únicamente para auditoría/correlación.

**Resultado:** dominio tipado `Compra`/`Venta`/`ConsumoInsumo`; preflight y backfill fail-closed; C2/C3 y boundary typed-first; productores Compra/Venta/ConsumoInsumo migrados; contrato DTO/API tipado; frontend y nueva superficie RBAC marcados N/A por inspección dirigida; QA/regresión N0.6 cerrada sin crear pruebas redundantes. La fuente canónica final es `docs/ERP_N0_6_REFERENCIAS_POLIMORFICAS.md`; el preflight inicial permanece como antecedente histórico.

**Validación final sobre `0e35a9f75c49b6ddfbd5ef21d426521e2b559c40`:** ERP-N0.6 `31754907625` SUCCESS; Desarrollo build/tests `31754907682` SUCCESS; recovery MySQL `31754907598` SUCCESS; M11 backup/restore `31754907601` SUCCESS; Fase 8 `31754907626` SUCCESS; aceptación integral `31754907600` SUCCESS; M13 `31754907614` SUCCESS. Las pruebas críticas demuestran que la FK tipada manda aunque el snapshot legacy discrepe, que el bridge sólo cubre escritores legacy sin FK y que un mismatch tipado/legacy falla cerrado.

**Control:** N0.6.G y N0.6.H quedan cerrados, `TASKS.md` y VAEP se reconcilian y el siguiente foco FINISH_FIRST es N0.7.A — AjusteInventario formal / auditoría y preflight. No se tocó main, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push ni ramas nuevas.

## 2026-08-13 — ERP-N0.5 MetodoPago — CIERRE FORMAL

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar formalmente ERP-N0.5 después de completar frontend/selectores, RBAC/auditoría, reportes/facturas/PDF, regresión integral, workflow dedicado y recertificación M13. Se crea `docs/ERP_N0_5_METODOS_PAGO.md` como documento canónico y se reconcilia `TASKS.md` contra la evidencia real de COLA/GitHub.

**Correcciones de recertificación:** N0.5.14 detectó incompatibilidad con MySQL administrado/Aiven cuando `sql_require_primary_key=ON`. Se reemplazaron snapshots temporales `CREATE TEMPORARY TABLE ... AS SELECT` por tablas explícitas con PK y tipos históricos exactos en `20260812023600_N0_5_BackfillMetodoPagoHistorico.cs` (`20b3c3b42c8dbeff884a71493d4e1f9b33ad2394`) y, como regresión transversal descubierta por M13, en `20260812083000_N0_6_OrigenTipadoMovimientoInventario.cs` (`1bbccd9cccdcc181ab8c1e842ea0ff8343831197`). No se alteró el significado funcional ni el backfill histórico.

**Validación real final sobre `1bbccd9cccdcc181ab8c1e842ea0ff8343831197`:** ERP-N0.5 `31753406161` SUCCESS; recovery MySQL/Aiven-like `31753406119` SUCCESS; M11 backup/restore `31753406267` SUCCESS; Desarrollo build/tests `31753406190` SUCCESS; aceptación funcional integral `31753406328` SUCCESS; M13 `31753406059`, attempt 2, SUCCESS. M13 cubrió historial desde cero con MySQL estricto, integración, SQL forward, upgrade representativo, preservación histórica, frontend, runtime/Playwright, SMTP/PDF, seguridad/auditoría, Docker y vigencia de backup.

**Documentación:** `docs/ERP_N0_5_METODOS_PAGO.md` documenta contrato canónico, códigos históricos estables, migraciones, backend/API, frontend, históricos/snapshots, trazabilidad N0.5.09–N0.5.14, CI y riesgos residuales. `TASKS.md` queda reconciliado con los puntos ya certificados.

**Control:** ERP-N0.5 queda funcionalmente cerrado; N0.5.15 completa el cierre documental. No se tocó `main`, Producción, merge/auto-merge del PR #2, secretos, infraestructura productiva, force-push ni ramas nuevas.

## 2026-08-12 — N0.5.08 Backend/API/CRUD/DTOs MetodoPago — LISTO

**Responsable:** ChatGPT mediante conexiones autorizadas GitHub + Google Drive.

**Objetivo/alcance:** cerrar el backend administrable del catálogo relacional `MetodoPago` sin reintroducir el enum legacy como autoridad. Quedaron integrados DTOs, contratos e implementación de repositorio/servicio, API CRUD, activar/desactivar, reordenamiento, validación/canonicalización de metadata, DI, RBAC relacional y auditoría de mutaciones.

**Correcciones durante validación:** el CI inicial sobre `90fa101dca265c936f9007bf26209f903e24e4e3` detectó que los atributos runtime `MetodosPago:*` todavía no podían seedearse desde `CatalogoPermisosBase`; se incorporó el módulo con el mantenimiento completo en `b94aa0d9346f6efafe73b7911f07673ef07aceee`. Después se añadieron pruebas dirigidas del servicio en `016cfa1ff5712ad1d1e14d06f179de470d6a07c1`; dos fallos estrictamente de prueba —ambigüedad entidad/enum y analyzer xUnit sobre `DateTime` no nullable— se corrigieron forward-only en `d35030bfaa10018fa1a74b6e1efeca11d5cb5bd3` y `5827e610cf9cae1b6a3d5745d10e1cee59df6c78`.

**Cobertura dirigida:** crear normaliza código/canoniza metadata y audita; código duplicado falla cerrado sin persistir; editar registra usuario/auditoría; activar-desactivar preserva eliminación lógica; eliminar aplica trazabilidad; reordenamiento rechaza IDs duplicados antes de persistir. La prueba runtime de catálogo RBAC vuelve a garantizar que todos los permisos exigidos por controladores existen en el catálogo base.

**Validación real:** ERP-N0.5 run `31650122695` terminó `SUCCESS` completo: restore/build/pruebas backend, esquema relacional, historia representativa, fail-closed, preflight, backfill histórico, postcheck y snapshot EF quedaron verdes. El CI general `31650122667` terminó `SUCCESS` completo en sus cinco jobs: Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene.

**Control:** `N0.5.08` queda `LISTO` y habilita `N0.5.09`, `N0.5.10` y `N0.5.11` según dependencias de `COLA`. No se tocó `main`, Producción, merge/auto-merge de PR #2, force-push ni ramas nuevas.

## 2026-08-12 — VAEP v2.2 EXECUTION_TRUTH + CI sin push funcional de GITHUB_TOKEN — CONFIGURADO

**Responsable:** ChatGPT mediante conectores autorizados GitHub + Google Drive + Programación.

**Problema detectado:** la corrida programada de las 13:02 terminó después de publicar la reparación EF, pero `RUNNER_MUTEX_STATE` quedó `RUNNING` con heartbeat 13:03, lo que podía confundirse con actividad real. Además, la reparación canónica de `N0.5.07B2` fue publicada por el workflow temporal `vaep-ef-snapshot-repair.yml` con `permissions: contents: write`; el HEAD `fc2ca060bbc7eefd84ead93ea370b292e3e200f2` quedó técnicamente actualizado, pero los workflows `pull_request` asociados aparecieron `action_required` y sin jobs, por lo que no constituyen evidencia de fallo funcional ni de CI ejecutado.

**Corrección de gobierno:** `PLAN_EJECUCION_AUTONOMA.md` evoluciona a VAEP v2.2 `EXECUTION_TRUTH`: el mutex deja de ser equivalente a actividad; se incorporan `RUNNER_ACTIVITY_STATE`, `RUNNER_LAST_REAL_ACTION_AT`, `STOP_REASON`, `RESUME_POINT` y un PRE-FINAL GATE obligatorio. Una respuesta final queda prohibida cuando la invocación todavía tiene capacidad, no hay CI activo y existe trabajo recuperable. Si la plataforma termina la invocación, debe declararse `IDLE_PLATFORM_LIMIT`/`WAITING_CI` según corresponda en vez de fingir ejecución continua.

**Corrección CI:** queda prohibido usar workflows temporales con `contents: write` para commitear/pushear cambios funcionales o migraciones mediante `GITHUB_TOKEN`. Actions podrá generar artefactos, pero la publicación final debe realizarla el Runner mediante el conector GitHub normal y fast-forward. `action_required` con jobs vacíos debe investigarse inmediatamente y no dejarse esperando hasta la siguiente hora.

**Continuidad B2:** `N0.5.07B2` continúa `VALIDANDO`; el snapshot/migración EF canónicos de Banco permanecen en `fc2ca060...`. El siguiente changeset operativo retira el workflow temporal escritor mediante el conector GitHub normal para provocar una sincronización ordinaria del PR y obtener CI real. No se toca `main`, Producción, merge/auto-merge de PR #2, force-push ni ramas nuevas.

## 2026-08-12 — VAEP v2.1 FINISH_FIRST: cerrar árbol foco antes de abrir hermanos

**Responsable:** ChatGPT mediante conectores autorizados GitHub + Google Drive + Programación.

**Objetivo/alcance:** corregir la selección que permitía dejar `N0.5` parcialmente abierto mientras el runner avanzaba `N0.6`. Se alinea `PLAN_EJECUCION_AUTONOMA.md`, `CONFIG` y el prompt de `Solqaryn VAEP v2 Runner` para priorizar el punto padre más antiguo ya iniciado y terminar todos sus hijos/subhijos antes de abrir un hermano.

**Cambios de gobierno:** `MAX_MICROTAREAS_POR_CORRIDA=SIN_TOPE_FIJO`; `REGLA_BLOQUEO=NO_SALTAR_ARBOL_FOCO`; política `RUNNER_SELECTION_POLICY=FINISH_FIRST`; locks propios stale deben reconciliarse/recuperarse; padres deben reflejar estado de hijos; un bloqueo real conserva el foco y detiene la corrida en vez de saltarlo. `RUNNER_CURRENT_RECOVERY_TARGET=N0.5` congela nuevas aperturas de N0.6 hasta cerrar N0.5, preservando intacto todo lo ya certificado en N0.6.

**Evidencia:** protocolo versionado en commit `9efbfbe7d7d8a701d86b1aa60940321747c61783`; tablero CONFIG/BITACORA actualizado y Runner horario actualizado en sitio. Cambio exclusivamente documental/de gobierno, con `[skip ci]`; no modifica código funcional, main, Producción, PR #2, auto-merge ni ramas.

## 2026-08-12 — N0.6.D2B/D2: productores tipados cerrados — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** reconciliar y cerrar la cadena `N0.6.D2` después de certificar los tres productores documentales de `MovimientoInventario`, sin tocar `N0.5.07B/07B1`, contratos DTO/API ni persistencia adicional. Esta entrada supersede el estado operativo antiguo de D2A que quedó registrado abajo como `VALIDANDO`: la solución finalmente certificada fue el boundary `typed-first` del repositorio, no el intento incompleto de mapping EF.

**Resultado:** `D2A` quedó certificado mediante `6eadf19a27a0c7c90b0cec54262070f896209738` y CI `31587640123`; `D2B1` Compra mediante `e62b0667f4faace2d8d6520f753547b3e2624a1d` / pruebas `c76124980914edbea57ad7ff97eaa705171a2d58` / CI `31589093189`; y `D2B2` Venta mediante `bac4d61b34813168b087fd7e9caf740a518c354a` / pruebas `06dea3390e0c40bef94e80f2e0ce30f482cac1f2` / CI `31589968458`; y `D2B3` ConsumoInsumo mediante `8648cc61f29a878d213ff2ddcce4e3731a81ff43` con correcciones de prueba hasta `ed570bb842ae4fbeb57b981bd596dfafbecf6072`.

**Validación real:** el CI general `31594243722` sobre `ed570bb842ae4fbeb57b981bd596dfafbecf6072` terminó `SUCCESS` completo en Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene. Los intentos previos `31593684786` y `31593975660` fallaron por defectos de prueba/build (`mapping EF` asumido y API `SqlQueryInterpolated` no disponible) y fueron corregidos sin modificar el servicio funcional; la verificación final usa ADO.NET contra MySQL real.

**Control:** `N0.6.D2B3`, `N0.6.D2B` y `N0.6.D2` quedan `LISTO`; `N0.6.D3` queda habilitada. `N0.5.07B/07B1` conserva su lock concurrente. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.D2B1: productor Compra migra a origen tipado — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** migrar exclusivamente el productor de movimientos de inventario de Compras al boundary `typed-first` ya certificado en D2A, sin tocar Venta, ConsumoInsumo, EF, migraciones ni contratos HTTP. D2B se subdividió adaptativamente en D2B1 Compra, D2B2 Venta y D2B3 ConsumoInsumo para mantener un concern por changeset.

**Resultado:** `CompraService.ConfirmarAsync` y `AnularAsync` escriben mediante `IMovimientoInventarioRepository.AddConOrigenTipadoAsync` con `OrigenMovimientoInventario.DesdeCompra(compra.Id)`. La anulación usa `CausaMovimientoInventario.AnulacionCompra`, por lo que el repositorio deriva el snapshot legacy `CompraAnulada` sin recuperar autoridad desde `ReferenciaTipo/ReferenciaId`.

**Pruebas dirigidas:** `CompraServiceTests` cubre confirmación/anulación con origen tipado y ausencia del writer legacy en confirmación.

**Validación real:** CI general `31589093189` terminó `SUCCESS` completo sobre `c76124980914edbea57ad7ff97eaa705171a2d58`: Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene. La integración dirigida quedó incluida en el job MySQL.

**Control:** `N0.6.D2B1` queda `LISTO`; habilita `N0.6.D2B2`. `N0.5.07B/07B1` conserva su lock concurrente y no fue intervenido. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.D2A: mapear origen tipado de MovimientoInventario en dominio/EF — VALIDANDO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** incorporar al modelo de dominio y metadatos EF las columnas `CompraId`, `VentaId` y `ConsumoInsumoId` que C2/C3 ya crearon y certificaron físicamente. Esta microtarea no crea DDL nuevo ni modifica todavía los productores.

**Resultado:** `MovimientoInventario` expone las tres FKs nullable; `MovimientoInventarioConfiguration` las mapea hacia `Compra`, `Venta` y `ConsumoInsumo` con `DeleteBehavior.Restrict`, los nombres reales de constraints N0.6 y los índices existentes. Se añadió una prueba de metadatos EF para verificar propiedades y principales relacionales.

**Control:** estado `VALIDANDO` hasta CI real. Las columnas `ReferenciaTipo/ReferenciaId` permanecen como snapshot de compatibilidad y D2B sigue pendiente. No se tocó N0.5.07B/07B1, main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.D1: repositorio y consultas de MovimientoInventario usan origen tipado — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** retirar `ReferenciaTipo/ReferenciaId` como autoridad decisoria en las consultas de inventario usadas por anulación de compras, manteniendo el fallback legacy únicamente para el provider InMemory de pruebas hasta que D2 migre productores.

**Resultado:** `MovimientoInventarioRepository` consulta `CompraId` en el provider relacional para localizar el movimiento original de compra y para determinar las claves de movimientos posteriores. La prueba de integración aislada fuerza desacuerdo entre el snapshot legacy y `CompraId` y demuestra que MySQL sigue la FK tipada.

**Evidencia funcional:** `2a2e093f66899b9c02c18026ecd3f270b6a730c1`. El primer CI general `31585321041` falló exclusivamente porque el fixture generaba un `NumeroCompra` más largo que la columna; el defecto de prueba quedó corregido en `c19aa5005ef7262d91f118f5f4adf7b78aaf41e9`, sin ocultar el fallo inicial.

**Validación real:** CI general `31585718867` terminó `SUCCESS` completo sobre `c19aa5005ef7262d91f118f5f4adf7b78aaf41e9`: Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene. La integración dirigida `MovimientoInventarioOrigenTipadoIntegrationTests` quedó incluida en el job MySQL que finalizó en verde.

**Control:** `N0.6.D1` queda `LISTO`; habilita `N0.6.D2`. Los locks concurrentes `N0.5.07B/07B1` no se intervinieron. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.C3: postcheck, constraints e integridad histórica — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** cerrar la persistencia/migración N0.6 con postcheck y constraints de origen tipado, preservando el bridge transitorio desde `ReferenciaTipo/ReferenciaId` y sin retirar todavía las columnas legacy.

**Resultado:** después del primer intento de C3, el CI general detectó ocho integraciones incompatibles con una restricción demasiado amplia. La corrección final `01c1116e6db4e839b56176333251e3992fa09d77` acota la obligatoriedad del origen tipado a movimientos documentales mapeables (`Compra`, `Venta`, `ConsumoInsumo`) y permite que ajustes no documentales conserven temporalmente cero FKs tipadas. Se mantiene exclusividad, equivalencia con `ReferenciaId`, triggers transitorios de bridge y fail-closed frente a combinaciones inválidas.

**Evidencia funcional:** C3 evolucionó mediante `48ec0e9b9251e95522194e1580c0702a100e026c`, `e68184b2fccc9fd3e5e8c8950e261dce2d1c3e04` y corrección final `01c1116e6db4e839b56176333251e3992fa09d77`. El fallo inicial del CI general `31580565994` quedó corregido, no ocultado.

**Validación real:** CI general `31581993565` terminó `SUCCESS` en Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene. ERP-N0.6 `31581993553` terminó `SUCCESS`: preflight C1 fail-closed, historia representativa, aplicación C2/C3, integridad tipada, bridge legacy→FK, constraint permanente fail-closed y snapshot EF sin drift.

**Control:** `N0.6.C1/C2/C3` y el padre `N0.6.C` quedan `LISTO`. La siguiente tarea propia del punto es `N0.6.D`; no se inicia en esta corrida porque el usuario limitó la ejecución a una única tarea independiente. `N0.5.07B/07B1` mantiene lock concurrente y no fue intervenido. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.B: contrato de origen tipado de MovimientoInventario — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** introducir exclusivamente el contrato de dominio e invariante del origen tipado definido por el preflight N0.6.A, sin adelantar persistencia, configuración EF, backfill ni consumidores de N0.6.C/D.

**Resultado:** se añadieron `TipoOrigenMovimientoInventario` y el value object `OrigenMovimientoInventario`. El contrato representa `Compra`, `Venta` o `ConsumoInsumo`, expone el identificador tipado correspondiente y falla cerrado si no existe origen, existen varios orígenes o el identificador no es positivo. La operación concreta continúa separada en `TipoMovimientoInventario`/`CausaMovimientoInventario`; no se codifican anulaciones/reversiones en strings del origen.

**Pruebas dirigidas:** `OrigenMovimientoInventarioTests` cubre los tres orígenes admitidos, exclusividad del ID tipado, cero orígenes, múltiples orígenes e IDs no positivos.

**Evidencia funcional:** `5fe605cc93470a4f4b90f73185016b9e15bc622e`, publicado por fast-forward exclusivamente en `Desarrollo`.

**Validación real:** CI general run `31575657900`: `Backend Release y pruebas` terminó `SUCCESS`, incluyendo restore, build Release y pruebas backend no-integración; `Frontend producción`, `Higiene del repositorio` y `Docker y aislamiento de entornos` también terminaron `SUCCESS`. El job MySQL continuaba ejecutándose al cierre proporcional de B y no se usa como evidencia de cierre porque esta microtarea no modifica EF ni persistencia.

**Concurrencia/control:** `N0.5.07B/07B1` mantiene lock de otro runner y no fue intervenido. `N0.6.C` queda habilitada por dependencia; deberá añadir persistencia nullable, preflight/backfill/constraints/postcheck sin retirar aún las columnas legacy. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.6.A: preflight de referencias polimórficas críticas — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** auditoría dirigida del punto N0.6 sin cambios funcionales. Se confirmó que `MovimientoInventario` todavía usa `ReferenciaTipo + ReferenciaId` como autoridad de origen sin FK tipada y que esa pareja participa en la seguridad de anulación de compras. Los productores confirmados son compra/compra anulada, venta/venta anulada y consumo/reversión de insumos. El DTO/API de movimientos también expone el contrato legacy.

**Finanzas:** `MovimientoFinanciero` ya dispone de `CompraId`, `VentaId` y `FacturaId`; su configuración EF declara esas FKs como autoridad y conserva `ModuloOrigen/ReferenciaId` únicamente como snapshot de auditoría/correlación. N0.6 no debe deshacer esa migración ni eliminar snapshots antes de certificar históricos.

**Diseño de transición:** `N0.6.B` debe separar origen tipado de operación/reversión y preparar como mínimo `CompraId`, `VentaId` y `ConsumoInsumoId` en inventario. `N0.6.C` deberá añadir persistencia nullable de transición, preflight fail-closed sobre valores históricos, backfill determinista, constraints/postcheck y mantener columnas legacy hasta limpieza posterior segura en N0.8.

**Evidencia:** `docs/ERP_N0_6_REFERENCIAS_POLIMORFICAS_PREFLIGHT.md` contiene alcance, archivos afectados, riesgos, rollback y matriz de validaciones. `TASKS.md` registra N0.6.A cerrado y la continuidad B→C→D–H.

**Validación real:** validación documental proporcional: inspección dirigida de entidades, EF, repositorio, productores Compra/Venta/ConsumoInsumo, DTO/servicio/API y finanzas; no se ejecutaron builds ni tests porque el changeset es exclusivamente documental/preflight y no modifica app, workflows, migraciones ni entorno. Publicación exclusivamente en `Desarrollo` con `[skip ci]` conforme a `AGENTS.md`.

**Concurrencia/control:** `N0.5.07B/07B1` estaba tomado por otro runner ChatGPT y no fue intervenido. `N0.6.A` es independiente de ese lock; el Plan Maestro declara N0.6 dependiente de N0.0. No se tocó main, Producción, PR #2, auto-merge ni ramas nuevas.

## 2026-08-12 — N0.5.07A: elegibilidad Activo + preservación histórica — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo/alcance:** primer hijo de N0.5.07. Los resolvers de `VentaRepository`, `FacturaRepository` y `MovimientoFinancieroRepository` solo devuelven métodos `Activo && !Eliminado` para operaciones nuevas. El límite de persistencia financiera rechaza también una FK/navegación directa inactiva o eliminada. Las lecturas históricas no filtran la navegación, por lo que relaciones existentes continúan visibles tras desactivar el catálogo; las reversiones históricas conservan su relación original.

**Pruebas dirigidas:** `MetodoPagoElegibilidadRepositoryTests` cubre resolver activo/inactivo/eliminado en los tres consumidores, lectura histórica de un método inactivo y fail-closed de una nueva operación financiera con catálogo inactivo.

**Validación real:** CI general `31571200414` terminó `SUCCESS` en backend/pruebas, integración MySQL, Docker, frontend e higiene; ERP-N0.5 `31571200316` terminó `SUCCESS` completo. Evidencia funcional `11c958ead2a7a8cc5a3b1db4b502cbe63e8efba7`.

## 2026-08-11 — N0.5.06 C: MovimientoFinanciero migra a autoridad relacional — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Resultado:** `MovimientoFinanciero.MetodoPago` legacy dejó de ser autoridad persistente/operativa sin adelantar N0.5.07. `IMovimientoFinancieroRepository` resuelve catálogo por código/nombre; todas las lecturas cargan `MetodoPagoCatalogo`; el límite de persistencia normaliza cualquier entrada legacy transitoria hacia `MetodoPagoId` y limpia el enum antes de guardar. La reversión pagada de compra copia exclusivamente FK/navegación relacional y falla cerrada si el original carece de relación. `FinanzasService` resuelve movimientos manuales contra catálogo y sus DTOs leen el nombre relacional.

**Pruebas dirigidas:** `FinanzasServiceTests` cubre persistencia/lectura relacional y fail-closed de método inexistente; `MovimientoFinancieroRepositoryTests` cubre normalización legacy→FK, carga de navegación y reversión sin propagación del enum.

**Evidencia funcional:** commit `0f14b9b9f5248a01cb6c98fa456cd306fe38ae19` publicado en `Desarrollo`. El temporal accidental `NOPE_DO_NOT_CREATE` fue eliminado de la punta efectiva mediante fast-forward, sin force-push.

**Validación real:** workflow dedicado `ERP-N0.5 - Certificación MetodoPago histórico`, run `31568099373`, terminó `success`: restauración/compilación/pruebas backend, esquema relacional, historia representativa, fail-closed, preflight, backfill histórico, postcheck/preservación 1:1 y snapshot EF quedaron verdes. El CI general run `31568099446` también terminó `success` en sus cinco jobs: Backend Release/pruebas, migraciones e integración MySQL 8.4, Docker, frontend e higiene.

**Control:** `N0.5.06C` y su padre `N0.5.06` quedan `LISTO`; con A1/A2/A3/B/C cerradas, la siguiente tarea de la cadena es `N0.5.07`, dependiente directamente de C.

## 2026-08-11 — N0.5.06 B: FacturaPago migra hacia MetodoPago relacional — LISTO

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Resultado:** `FacturaPago` dejó de usar el enum como autoridad operativa. `IFacturaRepository`/`FacturaRepository` resuelven métodos por código/nombre y cargan `MetodoPagoCatalogo` tanto en pagos como en la venta de origen. `FacturaService.RegistrarPagoAsync` resuelve el DTO temporal contra catálogo y persiste `MetodoPagoId`/navegación; el enum queda solo como proyección de compatibilidad derivada. Los DTOs de factura/pago leen el nombre desde el catálogo relacional.

**Evidencia funcional:** implementación hasta `d5e9a98c17848001fc64387c709a72ce0e379cd3`; fixtures relacionales ajustados en `e8ab2b733affea70ba47b3ea8a7ff450c6b7766f`; cierre resumido en `c53a99150520d25b3a91d4e8aee7d3c6003ccd97`.

**Validación real:** CI general run `31567189353` completó `success` en Backend Release/pruebas, migraciones MySQL, Docker, frontend e higiene. Workflow dedicado ERP-N0.5 run `31567189393` completó su job `metodo-pago-historico` en `success`: backend, esquema, historia representativa, fail-closed, preflight, backfill, postcheck y snapshot EF.

**Control:** el Sheet estaba rezagado en `VALIDANDO` y fue reconciliado contra GitHub. El siguiente punto elegible de la cadena es `N0.5.06C`, retiro de autoridad legacy en `MovimientoFinanciero`.

## 2026-08-11 — N0.5.06 A3: lectura y propagación de Venta migradas a MetodoPago relacional

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Resultado:** microtarea A3 `LISTO`. El commit funcional `c024cc7c96da45f6d2b21867950de3c4dce49fd4` eliminó el uso de `Venta.MetodoPago` como autoridad de lectura/propagación dentro de `VentaService`: `VentaDto.MetodoPago` se obtiene desde `MetodoPagoCatalogo.Nombre` y el `MovimientoFinanciero` automático creado al confirmar una venta recibe `MetodoPagoId`/`MetodoPagoCatalogo`; su enum legacy se deriva únicamente del catálogo cuando existe.

**Pruebas dirigidas:** `05687cffcf9d34b3fdd8efd9becf9d158b61f028` añadió cobertura para comprobar que el DTO usa el nombre del catálogo aunque el enum legacy difiera y que la confirmación propaga FK/navegación al movimiento financiero sin copiar el enum legacy de Venta.

**Validación real:** CI general run `31566541771`: job `Backend Release y pruebas` completó `success`, incluyendo restore, build Release y pruebas backend no-integración; `Frontend producción`, `Higiene del repositorio` y `Docker y aislamiento de entornos` también completaron `success`. El job MySQL seguía ejecutándose al cierre operativo de A3, por lo que no se atribuye un resultado aún no finalizado. El workflow dedicado ERP-N0.5 run `31566541808` fue generado para el mismo SHA y continuaba su certificación histórica.

**Control:** A3 no modifica `FacturaPago` ni el servicio financiero general. El siguiente punto de la cadena es B, que debe retirar la autoridad enum de `FacturaPago` y sus DTOs/flujos sin ampliar todavía reglas operativas de N0.5.07.

## 2026-08-11 — N0.5.06 A2: escrituras de Venta migradas a MetodoPago relacional

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Resultado:** microtarea A2 `LISTO`. El commit funcional `32feca8840122c7eccd58246a6db7196730d8491` migró `VentaService.CreateAsync/UpdateAsync`: el texto temporal del DTO se resuelve contra el catálogo persistente mediante `IVentaRepository.GetMetodoPagoPorCodigoONombreAsync`, se establecen `MetodoPagoId` y `MetodoPagoCatalogo`, y el enum legacy queda únicamente como proyección de compatibilidad derivada. Un método inexistente o vacío produce `BusinessRuleException`; ya no existe fallback silencioso de método desconocido a `Efectivo`.

**Pruebas dirigidas:** `e00e20c614c8c66c34f726c82ef4922d48dc21d8` añadió `VentaMetodoPagoServiceTests` para creación con FK/navegación, rechazo de método inexistente y actualización hacia catálogo relacional.

**Validación real:** workflow `ERP-N0.5 - Certificación MetodoPago histórico` run `31566179324` completó finalmente `success`: restore/build/tests backend, esquema relacional, historia representativa, fail-closed, preflight, backfill, postcheck y snapshot EF quedaron verdes. CI general run `31566179269` fue generado para el mismo SHA; Docker e higiene estaban `success` durante el cierre operativo.

**Control:** A2 no cambia migraciones ni contratos HTTP; `CreateVentaDto/UpdateVentaDto.MetodoPago` sigue siendo adaptador string temporal. N0.5.06 no está cerrado: A3 migra lectura de `VentaDto` y propagación automática hacia `MovimientoFinanciero`.

## 2026-08-11 — Cierre N0.5.06 A1: repositorio Venta preparado para MetodoPago relacional

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Resultado:** microtarea A1 `LISTO`. El commit funcional `d987cb669de6dfbd00b8691a46e27f566e32138c` añadió resolución de `MetodoPago` por código/nombre en `IVentaRepository`/`VentaRepository`, carga `MetodoPagoCatalogo` en lecturas operativas y carga explícita de la navegación en `FOR UPDATE`.

**Validación real:** en el CI general run `31563809556`, el job `Backend Release y pruebas` completó `success`, incluyendo restore, build Release y pruebas backend no-integración; frontend, higiene y Docker también completaron `success`. El workflow dedicado `ERP-N0.5 - Certificación MetodoPago histórico`, run `31563809580`, completó su job `metodo-pago-historico` en `success`: backend, esquema relacional, historia representativa, fail-closed, preflight, backfill histórico, postcheck/preservación 1:1 y snapshot EF quedaron verdes.

**Continuidad:** N0.5.06 no está cerrado. El siguiente punto elegible de esta cadena es A2: migrar escrituras de `VentaService` hacia `MetodoPagoId`/catálogo. A3, FacturaPago y MovimientoFinanciero continúan después según dependencias VAEP.

## 2026-08-11 — N0.5.06 A1: preparar Venta para autoridad relacional de MetodoPago

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo:** iniciar la eliminación de la doble autoridad de métodos de pago con un changeset pequeño y coherente, preparando el repositorio de Venta para que las siguientes microtareas puedan resolver y leer el catálogo relacional sin depender del enum legacy.

**Granularización VAEP:** el punto original N0.5.06 cruzaba Venta, FacturaPago y MovimientoFinanciero y resultó demasiado amplio. Se subdividió en A1 repositorio/carga relacional de Venta, A2 escrituras de Venta, A3 lecturas/propagación de Venta, B FacturaPago y C MovimientoFinanciero. N0.5.07 depende del cierre de C.

**Alcance funcional de A1:**

- `IVentaRepository` expone resolución de `MetodoPago` por código/nombre;
- `VentaRepository` carga `MetodoPagoCatalogo` en consultas operativas normales;
- la lectura transaccional `FOR UPDATE` carga explícitamente la navegación `MetodoPagoCatalogo`;
- se añade resolución dirigida contra el catálogo persistente excluyendo registros eliminados;
- no se cambia todavía el DTO/API, las reglas `Activo/RequiereReferencia/...`, ni se retiran físicamente columnas legacy.

**Validación previa real:** se verificaron de forma dirigida `Venta`, `FacturaPago`, `MovimientoFinanciero`, sus configuraciones EF, `VentaService`, `FacturaService`, `IVentaRepository` y `VentaRepository`. La revisión confirmó que `VentaService` todavía usa el enum como autoridad en creación/edición y que N0.5.06 debía dividirse antes de modificarlo. El build/CI se ejecutará sobre el commit funcional publicado; no se declara éxito de CI en esta entrada antes de que GitHub lo reporte.

**Riesgo/control:** A1 es infraestructura preparatoria y no declara N0.5.06 cerrado. Las escrituras y lecturas de `VentaService` siguen pendientes en A2/A3; GitHub/CI determinarán si A1 puede marcarse `LISTO`.

## 2026-08-11 — VAEP-001: reducir ejecuciones CI redundantes en certificaciones ERP-N0

**Responsable:** ChatGPT mediante conexión GitHub autorizada.

**Objetivo:** evitar que los workflows históricos de certificación ERP-N0.2, N0.3, N0.4 y N0.5 consuman CI ante cambios exclusivamente frontend/documentales/no relacionados, sin reducir cobertura cuando cambien backend, tests, scripts propios o el workflow correspondiente.

**Alcance:** se añadieron filtros `paths` al evento `push` de `.github/workflows/erp-n0-2-ci.yml`, `erp-n0-3-ci.yml`, `erp-n0-4-ci.yml` y `erp-n0-5-ci.yml`, alineándolos con sus filtros de `pull_request`. `workflow_dispatch` permanece intacto y el CI general `desarrollo-ci.yml` no se reduce.

**Validación real:** el commit funcional `d2466a3047e7cd2001f1cf998faa08c4ae229c1b` fue publicado por fast-forward sobre `Desarrollo`. GitHub aceptó los cuatro YAML y generó ejecuciones `push`/`pull_request` para los workflows modificados; por ejemplo ERP-N0.2 run `31562526962` y ERP-N0.5 run `31562526984` fueron creados sobre el mismo SHA. El diff confirma que el cambio funcional se limita a los filtros `paths` de `push`; N0.1 ya estaba filtrado. Los jobs de certificación seguían ejecutándose al momento del cierre documental, por lo que no se atribuye un resultado funcional de esas suites que todavía no había concluido.

**Resultado:** `VAEP-001` queda `LISTO` porque el objetivo de trigger fue implementado y aceptado por GitHub. Los futuros pushes exclusivamente frontend/documentales/no relacionados dejan de disparar estas cuatro certificaciones históricas; cambios en backend, tests, scripts propios y los propios workflows siguen cubiertos.

## 2026-08-11 — VAEP v2: Plan Maestro ERP V5 completo + cola granular

**Responsable:** ChatGPT mediante conectores autorizados GitHub + Google Drive.

**Objetivo:** convertir el Plan Maestro ERP V5 en una ejecución autónoma integral, granular y auditable, evitando changesets gigantes y permitiendo continuidad cuando exista un bloqueo independiente.

**Alcance:** importación del Plan Maestro a Drive, tablero VAEP v2, ERP-N0→N9, gates, T0–T12, backlog futuro no-core, 778 microtareas, granularización adaptativa y bloqueo transitivo.

**Validación real:** fuente rectora y tablero verificados; sin cambios productivos.

## 2026-08-11 — VAEP v1: ejecución autónoma, Drive y dependencias

Estados estrictos, selección por prioridad/dependencias, lock lógico y bloqueo no global.

## 2026-08-11 — Gobierno colaborativo v2

Gate `PROJECT_ID=SOLQARYN`, aislamiento entre proyectos, lectura mínima, evidencia obligatoria y hardening de publicación.

## 2026-08-11 — Gobierno colaborativo y memoria canónica

Creación/alineación de memoria canónica y reglas de continuidad.

## 2026-08-11 — ERP-N0 Punto 5: backfill histórico de MetodoPago

Migración, seed idempotente, backfill, preflight/postcheck y workflow N0.5 certificados.

## 2026-08-11 — Catálogo público SOLQARYN

**Responsable:** Codex. Consulta pública segura y personalización pública.

## Formato futuro

Cada entrada debe contener fecha, agente, objetivo, alcance, validaciones reales, riesgos/pendientes y commit cuando sea útil. No registrar secretos ni datos sensibles.
## 2026-08-12 - N0.5.07B2 - snapshot EF canonico de Banco - VALIDANDO

**Responsable:** ChatGPT / VAEP v2 Runner.

**Correccion:** los CI 31622173253 y 31622173357 demostraron que la logica Banco/fail-closed y las pruebas pasaban, pero dotnet ef migrations has-pending-model-changes detecto drift porque la migracion inicial de Banco no actualizo el snapshot EF canonico. Se reemplaza esa migracion manual por una migracion generada con EF Core 8.0.8, su Designer y AppDbContextModelSnapshot, sin relajar ninguna validacion ni alterar el diseno normalizado.

**Control:** B2 permanece VALIDANDO hasta que los CI reales sobre el changeset canonico terminen en verde. No se toca main, Produccion, PR #2, auto-merge ni ramas nuevas.

## 2026-08-24 — ERP-N3.3 Reserva automática de inventario — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25 mediante PARENT CLOSURE GOVERNOR y ATOMIC_PARENT_PUBLISH documental.

**Objetivo/alcance:** cerrar formalmente N3.3.A-H sin reabrir código funcional. La confirmación de `PedidoVenta` reutiliza `ReservaInventario` y la autoridad física `ExistenciaVariante`; la reserva compromete `StockReservado` sin mover `StockFisico` por el mero acto de reservar y no introduce una segunda autoridad cuantitativa ni selección automática inventada de almacén/ubicación.

**Evidencia:** baseline funcional `960ac07ed1e96d1d2e98a51fdb5dc216fbc8d0f3`; N3.3.D/E/F/G ya estaban `LISTO` en COLA, la regresión E2E `reservation-automatic-flow.spec.ts` fue aceptada por el control VAEP y P0/P1 bloqueantes conocidos atribuibles a N3.3=0. Los fallos de workflows legacy ERP-N0 observados en paralelo no se usan como gate causal sin evidencia directa.

**Documentación/control:** `docs/CERTIFICACION_N3_3_RESERVA_AUTOMATICA.md`, `docs/RUNBOOK_N3_3_RESERVA_AUTOMATICA.md` y el ADR vigente `docs/ADR_N1_8_RESERVAS_STOCK_RESERVADO_Y_OVERSELLING.md`. `TASKS.md` se reconcilia en el mismo commit atómico. Siguiente parent dependency-valid: `N3.4.A — Remisiones/entregas / Auditoría y preflight`.

## 2026-08-26 — ERP-N3.6 Devoluciones de clientes — CIERRE FORMAL

N3.6.A-H formally closed only as the target content being prepared for controller integration.

Approved closure facts:
- baseline functional 6c5a3164ab11a1dcdcdfa9418c61bb0165251239
- Development #32913855654 SUCCESS
- Acceptance #32913854936 SUCCESS
- Fase8 #32913854958 SUCCESS
- M13 #32913854923 SUCCESS
- certification 4fe25e8cf656f82e3883f0585fa29358769aa48c
- runbook d906393fc26b0073ac782721ea08cb0fa35827b5
- TASKS rollup 6efbb72880a15bd6cf7f2d5d6bbb3d1b0d0118d7
- P0/P1 known attributable to N3.6 = 0
- next parent after H is N3.7.A, promotion blocked until H LISTO.

## 2026-08-26 — ERP-N3.7 Nota de crédito de cliente — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25.1 Closure Governor mediante QA takeover documental y hard verify history-preserving.

**Objetivo/alcance:** cerrar formalmente N3.7.A-H sin reabrir código funcional ni inventar semánticas fiscales, stock, Kardex, caja o downstream no certificadas. `NotaCreditoCliente` conserva el alcance y contratos ya certificados por N3.7.A-G.

**Evidencia:** N3.7.A Issue #752 `LISTO_REAL`; N3.7.B `46a250fcc0cfd1562306538375e772a94c39bea5`; N3.7.C `9810cf2e7fd0289a9374a8477a4131f3f73fef38`; N3.7.D `8bcacae8a45fe3c0072bf519610bcc1ec1203a4f`; N3.7.E `f9ef582749a79c8900741d1a40ff393039c7b287`; N3.7.F `943aa0e607af3221ed8987a0edac37a539561696`; N3.7.G Issue #781 `LISTO_REAL`. Los gates causales y P0/P1 atribuibles de esos padres quedaron certificados en sus cierres.

**Cierre documental/control:** `TASKS.md` ya contiene el rollup N3.7 y esta publicación agrega únicamente este bloque a `CHANGELOG_AI.md`, preservando byte por byte todo el blob source `d53c56416ac7ac01beef761adab5172cf5297487` y sin eliminar ni reformular historia previa. Issue #782 es el control de cierre; PR #2 permanece Draft `Desarrollo → main`, sin merge. P0/P1 atribuibles conocidos al cierre: 0.

**Promoción:** con esta publicación N3.7.H queda formalmente `LISTO`; el selector fail-closed puede promover `N3.8.A` y mantener N3.8.B como pipeline SAFE según dependencias.

## 2026-08-26 — ERP-N3.8 Nota de débito de cliente — CIERRE CONDICIONAL/N/A

**Responsable:** ChatGPT/VAEP v3.25.1 Closure Governor.

**Dictamen:** N3.8.A-H se cierra para el alcance actual como N/A con evidencia porque el roadmap condiciona la Nota de débito a una necesidad legal/operativa y no existe todavía requisito autoritativo suficiente para fijar su contrato. No se afirma que `NotaDebitoCliente` haya sido implementada.

**Evidencia:** A=`034ec3305422016d6c571d0ffcf1332e3bbbe6b6`; B=`affb58f2b9e7d8ab25c051fed5b9f4ee5f317584`; C-G=`3a89725e4a76c4d85c0c4adc04f0affa4a61e79a`; certificación=`docs/CERTIFICACION_N3_8_NOTA_DEBITO_CLIENTE.md`. Delta funcional=0 y P0/P1 atribuibles conocidos=0.

**Reapertura:** si legislación/operación exige esta capacidad, reabrir desde N3.8.B con contrato explícito antes de dominio/persistencia/API/UI. El selector puede promover `N3.9.A`.

## 2026-08-26 — ERP-N3.9 Cuentas por cobrar — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25.1 Closure Governor mediante QA takeover documental y hard verify history-preserving.

**Objetivo/alcance:** cerrar formalmente N3.9.A-H con base en hechos certificados. La proyección Cuentas por cobrar está implementada como una vista de solo lectura (GET /cuentas-por-cobrar) sobre la verdad operativa de Factura y FacturaPago, reutilizando el control RBAC existente (Facturacion/Ver) sin introducir libros contables mutables, esquemas propios, endpoints de escritura, lógica de mora/anticipos, ni nuevos permisos.

**Evidencia:** N3.9.A-G están formalmente `LISTO_REAL`. La certificación canónica documental reposa en `docs/CERTIFICACION_N3_9_CUENTAS_POR_COBRAR.md`. P0/P1 atribuibles conocidos al cierre: 0.

**Promoción:** con esta publicación, N3.9.H queda formalmente `LISTO`. El selector fail-closed puede promover el siguiente padre `N3.10.A`, respetando el bloqueo que impedía avanzar antes del cierre de H.

## 2026-08-27 — ERP-N3.10 Crédito del cliente — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25.1 Closure Governor mediante QA takeover documental y hard verify history-preserving.

**Objetivo/alcance:** cerrar formalmente N3.10.A-H con base en las autoridades certificadas, manteniendo la capacidad de crédito integrada a Cliente. Este cierre no introduce una segunda autoridad comercial, motor autónomo de scoring, ledger paralelo, nuevos permisos RBAC ni efectos automáticos adicionales sobre venta, factura, stock, Kardex, caja o contabilidad.

**Evidencia:** N3.10.C=`619a0ba2a53ad70fb332c9f61198eb3b022ddcc1`; N3.10.D=`3c5a2c30a3d8427d0d0764ef1d4bc4e895d4d585`; N3.10.E=`615d1a4878854bf22770b945256db39fea44e08f`; N3.10.F/G=`98b7777555cd6f7ee881edb76321cd1226ca69eb`; certificación canónica=`docs/CERTIFICACION_N3_10_CREDITO_CLIENTE.md`. Los gates causales aplicables de estas autoridades están certificados y P0/P1 atribuibles conocidos al cierre=0.

**Cierre documental/control:** este bloque y el rollup paralelo de `TASKS.md` son exclusivamente aditivos. Todo el contenido histórico previo de ambos archivos debe permanecer byte-prefix intacto; PR #2 continúa Draft `Desarrollo → main`, sin merge.

**Promoción:** con esta publicación `N3.10.H` queda formalmente `LISTO_REAL`; el selector fail-closed puede promover `N3.11.A` y mantener N3.11.B/C como pipeline SAFE según dependencias.

## 2026-08-27 — ERP-N3.11 POS / Venta rápida — CIERRE FORMAL

**Responsable:** ChatGPT/VAEP v3.25.1 Closure Governor mediante QA takeover documental y hard verify history-preserving.

**Objetivo/alcance:** cerrar formalmente N3.11.A-H con base en las autoridades certificadas, reutilizando la autoridad existente de Venta para el alcance de venta rápida. La experiencia existente (ventas/nueva) provee la funcionalidad requerida sin introducir una segunda superficie POS independiente en dominio, persistencia, API, frontend o permisos.

**Evidencia:** N3.11.A-G están certificados para el alcance vigente (LISTO_REAL / QA_TAKEOVER_CERTIFIED). Certificación canónica = `docs/CERTIFICACION_N3_11_POS.md`. P0/P1 atribuibles conocidos al cierre: 0.

**Decisiones pendientes:** cashier/session/terminal, split-tender/change, suspension/reprint, offline, POS-specific idempotency y POS-specific RBAC quedan explícitamente como DECISION_PENDING. No se materializan en el producto hasta un requisito autoritativo futuro.

**Cierre documental/control:** este bloque es exclusivamente aditivo sobre el histórico existente. PR #2 continúa Draft `Desarrollo → main`, sin merge.

**Promoción:** con esta publicación, N3.11.H quedará formalmente LISTO (TARGET_AFTER_PUBLICATION).

## 2026-09-03 — ERP-N4.4 Cuentas por cobrar — CIERRE DOCUMENTAL

Responsable ChatGPT/VAEP v3.25 Closure Governor / Jules A; objective finalización lógica N4.4 A-G; evidence A-F LISTO_REAL and G LISTO_REAL with docs/CERTIFICACION_N4_4_CUENTAS_POR_COBRAR.md and docs/RUNBOOK_N4_4_CUENTAS_POR_COBRAR.md; closure H is NOT declared LISTO_REAL.

## 2026-09-03 — ERP-N4.5 Cuentas por pagar — ROLLUP DOCUMENTAL

Responsable Codex local autorizado; objetivo reconciliar de forma aditiva la certificación N4.5 sin duplicar autoridad financiera ni declarar prematuramente el cierre H. N4.5.A-G quedan respaldadas por `docs/CERTIFICACION_N4_5_CUENTAS_POR_PAGAR.md`, reutilizando la autoridad ERP-N2.8 y el baseline funcional `541ec12b72912c769c6f54b8821771e509818375`. El HEAD posterior contiene únicamente documentación y manifests VAEP/Jules, sin delta productivo. N4.5.H permanece `EN_PROGRESO` hasta obtener gates exact-head terminales y revalidar P0=0/P1=0; `N4.6.A` continúa `PREARMED/PROMOTION_HELD`.

Reconciliación QA append-only: este rollup supersede únicamente el estado operativo stale anterior del bloque N4.4; las menciones históricas `CURRENT_PARENT=N4.4.H` permanecen como evidencia histórica, ya no gobiernan el estado actual y no se reescribe ni elimina ninguna historia previa. El estado operativo vigente de este cierre es `CURRENT_PARENT=N4.5.H`. Certificación documental exacta: commit `fde578dd69cbfe91c054138d33404cec342093f6`; `productBaseHead=541ec12b72912c769c6f54b8821771e509818375`. N4.5.H no se declara `LISTO_REAL` en este rollup.

## 2026-09-03 14:32:52 -06:00 - Optimización controlada CI/CD y Vercel

Responsable: Codex local autorizado en `Desarrollo`; HEAD inicial `1cf6847e4e70e2fe99ef5ec59b57c33f4f7c49d3`.

Alcance: auditoría de los 43 workflows existentes, sin eliminar workflows ni evidencias. `erp-n0-2-ci.yml`, `erp-n0-3-ci.yml`, `erp-n0-4-ci.yml` y `erp-n0-5-ci.yml` quedaron clasificados como certificación histórica y sus triggers genéricos `backend/src/**`/`backend/tests/**` fueron acotados a artefactos, migraciones, pruebas, scripts y workflows propios; todos conservan `workflow_dispatch`. `erp-n0-6-preflight-ci.yml` fue revisado y no modificado porque ya usa paths específicos. `desarrollo-ci.yml` ahora escucha solo áreas técnicas backend/frontend, configuración de build, migraciones e infraestructura asociada; la documentación, VAEP, bitácoras y evidencias no disparan el CI pesado. `vaep-jules-diagnostic.yml` conserva su no-op por ausencia de manifest y ahora filtra PR por `vaep/jules/diagnostic/*.json` y su propio workflow.

Playwright: se agregó `actions/cache@v4` para `~/.cache/ms-playwright`, versionado mediante `hashFiles('frontend/package-lock.json')`, a los 12 workflows que ejecutan `npx playwright install --with-deps chromium`. Se conserva `--with-deps` para las dependencias Linux; no se afirma ahorro cuantitativo sin medición histórica comparable. No se implementó build-once entre jobs porque los jobs de base e integración tienen restores, bases MySQL y artefactos separados; hacerlo en este cambio ampliaría el riesgo.

Vercel: `frontend/vercel.json` usa un `ignoreCommand` local fail-open que solo omite build cuando la comparación Git confirma que todos los archivos son documentación, gobierno, `.github` o `vaep`; cualquier cambio frontend, backend o no clasificado fuerza build. No se modificó el dashboard ni la separación externa de ramas/proyectos (`solqaryn-desarrollo` para `Desarrollo`, `SOLQARYN` para producción); esa configuración queda pendiente de verificación/ajuste externo seguro.

Validaciones realizadas: `git diff --check` sin errores; inspección de diff/stat/status; comprobación de que los workflows históricos conservan `workflow_dispatch`; comprobación estática de que los filtros N0.2-N0.5 ya no contienen los comodines genéricos; comprobación de los 12 caches Playwright y de la conservación de sus instalaciones; sintaxis JavaScript del script Vercel y pruebas de comportamiento fail-open/path-based con SHA document-only y SHA con cambios de código. No se ejecutaron builds o suites completas porque el changeset solo modifica workflows/configuración de CI y Vercel.

Riesgos y pendientes: GitHub Actions debe confirmar en el siguiente run que los filtros coinciden con los paths reales; Vercel debe validar desde cada proyecto que el `ignoreCommand` se ejecuta con el root esperado. La optimización no elimina certificaciones históricas ni sus pruebas manuales, y no demuestra por sí sola un ahorro medido. Sin cambios a `main`, Producción, secretos, bases productivas, dominios, deploys ni PR #2.

## 2026-09-03 15:07:51 -06:00 - RCA P0 Vercel y aislamiento Desarrollo/Producción

Responsable: Codex local autorizado en `Desarrollo`; HEAD inicial de esta auditoría `2658d5b0139e85957463cb227f11ea65f42bef13`. La consulta read-only del equipo `Solqaryn` confirmó dos proyectos Vercel vinculados al mismo repositorio GitHub `jmejia31/Solqaryn`: `solqaryn-desarrollo` (`prj_JkRGpdSnGlMQ4Qc3eqw4bscY4Flu`) y `SOLQARYN` (`prj_djMCand2yYeY3AvaUWsjwHDDJDkM`).

RCA confirmado: `SOLQARYN` acepta pushes de `Desarrollo` mediante Git Integration y crea deployments de fuente `git` con `githubCommitRef=Desarrollo`, `target=null` y alias `SOLQARYN-git-desarrollo-SOLQARYN.vercel.app`. Ocurrió para `eaacb832dfc78723ad9cb7d119d88a32c62a0047` y nuevamente para `2658d5b0139e85957463cb227f11ea65f42bef13`. Por tanto, fijar solamente `Production Branch=main` no basta: debe deshabilitarse la creación de Preview Deployments de `Desarrollo` en el proyecto `SOLQARYN` mediante la configuración de Git Integration/Preview Branches, conservando producción en `main`. El conector read-only no expone ni permite editar esos campos; no se realizó cambio externo.

Estado observado: para `2658d5b...`, `Vercel - solqaryn-desarrollo` quedó `FAILURE` con `Deployment rate limited - retry in 24 hours`; `Vercel - SOLQARYN` quedó `SUCCESS`. `solqaryn-desarrollo` sí generó su deployment para `Desarrollo` (`target=production`, alias `solqaryn-desarrollo-git-desarrollo-SOLQARYN.vercel.app`), consistente con el diseño documentado. La duplicación real de builds/deployments quedó probada en ambos proyectos.

La configuración local `frontend/vercel.json` y `frontend/scripts/vercel-ignore-build.mjs` no se modificó en esta toma: JSON y JavaScript válidos; pruebas del ignore: solo documentación=`exit 0`, frontend/runtime=`exit 1`, diff no clasificable=`exit 1`. El mecanismo es fail-open y basado en paths, pero no puede impedir que un segundo proyecto Git cree el deployment antes de evaluar el ignore; además, un deployment cancelado puede seguir consumiendo cuota.

Ajuste externo pendiente, seguro y reversible: en `SOLQARYN`, confirmar `Production Branch=main`, desactivar Preview Deployments para la rama `Desarrollo` (o excluir explícitamente `Desarrollo` en la regla de ramas de preview), conservar root `frontend` y no cambiar dominio, secrets ni producción. En `solqaryn-desarrollo`, confirmar `Production Branch=Desarrollo`, root `frontend` y que sus previews/runtime apunten únicamente a Desarrollo. La aplicación debe registrar estado antes/después y no usar deploy manual. No se relanzaron workflows, no se cambió `main`, no se tocó N0.2-N0.5, y no se modificó el commit concurrente N4.6.B.

## 2026-09-03 15:33:53 -06:00 - Certificación read-only del aislamiento Vercel

Responsable: Codex local autorizado; HEAD inicial `e5d48ef2f5dfdfabe0866f957beef4b744f9ac33`, repositorio `jmejia31/Solqaryn`, rama `Desarrollo`. El preflight confirmó árbol limpio, `HEAD=origin/Desarrollo` y no hubo fast-forward adicional.

Ajuste externo manual reportado y verificado por el operador: `SOLQARYN` queda con Production Branch/tracking `main` y Preview/Avance `Disabled`; `solqaryn-desarrollo` queda con Production Branch/tracking `Desarrollo` y Preview/Avance `Disabled`. Codex no modificó Vercel, no hizo deployment, rollback, cambio de Git Integration, dominio ni secreto.

Evidencia read-only: el equipo `Solqaryn` mantiene exactamente los proyectos `solqaryn-desarrollo` (`prj_JkRGpdSnGlMQ4Qc3eqw4bscY4Flu`) y `SOLQARYN` (`prj_djMCand2yYeY3AvaUWsjwHDDJDkM`), ambos vinculados a `jmejia31/Solqaryn`. Desde el commit documental anterior `e5d48ef2` no aparecen deployments nuevos en ninguno. El último evento de `SOLQARYN` es el Preview de `Desarrollo` cancelado por `Ignored Build Step`; no existe evidencia posterior que contradiga el ajuste manual.

RCA previo: antes del ajuste, ambos proyectos reaccionaban al mismo repositorio y `SOLQARYN` creaba Preview Deployments desde `Desarrollo`; el ignore podía cancelar el build, pero el deployment ya consumía cuota. El estado manual actual asigna `Desarrollo` únicamente a `solqaryn-desarrollo` y `main` únicamente a `SOLQARYN`, desactivando Preview tracking automático en ambos proyectos.

Limitación de certificación: el conector read-only no expone los campos Production Branch/Preview Tracking y todavía no existe un push legítimo posterior al cambio manual. Por ello, la configuración final se registra como verificada manualmente por el operador y respaldada por ausencia de deployments posteriores, pero la prueba natural definitiva queda pendiente del próximo push legítimo de `Desarrollo`. El resultado esperado es deployment solo en `solqaryn-desarrollo` cuando corresponda y ningún Preview en `SOLQARYN`.

El estado `build-rate-limit` queda documentado como limitación previa de `solqaryn-desarrollo`; no se relanzó ningún workflow/deployment para intentar evadir la cuota. No se modificaron `main`, PR #2, Producción, secretos, BD, dominios, N0.2-N0.5, `frontend/vercel.json` ni `frontend/scripts/vercel-ignore-build.mjs`.

## 2026-09-03 16:10:00 - N4.6.C persistencia de plan de cuentas

Responsable: Codex local autorizado sobre `a85cb962`; la implementación posterior de C en `Desarrollo` fue reconciliada desde los commits concurrentes hasta `f3f92b4b`. La persistencia EF de `CuentaContable` quedó materializada con configuración jerárquica, FK restrictiva, restricciones, índices, migración compatible con MySQL 8.4 y snapshot efectivo.

Evidencia local de la revisión inicial: Infrastructure/API compilaron y las pruebas dirigidas de persistencia pasaron. El controller de cierre registró posteriormente N4.6.C como `LISTO_REAL` en el handoff autoritativo de GitHub, con CI exact-head terminal y P0/P1=0; Codex no sustituye esa evidencia ni duplica el changeset concurrente.

## 2026-09-03 16:35:00 - N4.6.D backend API — candidato local

Responsable: Codex local autorizado; base reconciliada `f3f92b4b`. Se integró y revisó el contrato de DTO/servicio de CuentaContable y se añadió la superficie HTTP protegida de lectura jerárquica, raíces, creación y actualización bajo `ModuloSistema.Finanzas`, reutilizando el repositorio y excepciones existentes. La lectura construye el árbol desde el conjunto completo para no truncar subcuentas profundas.

Validación local: `dotnet test --filter FullyQualifiedName~CuentaContable` PASS (5/5). El artifact Jules D no se integró: su review autoritativo lo rechazó por patch anidado, stubs y pruebas RBAC insuficientes. N4.6.D no se declara `LISTO_REAL` hasta completar security/QA/CI exact-head y revisión del controller; no se afirma evidencia no ejecutada.

## 2026-09-03 17:20:00 - N4.6.E frontend del plan de cuentas

Responsable: Codex local autorizado; se añadió la feature standalone `PlanCuentasComponent`, su modelo/servicio HTTP y la ruta protegida `/plan-cuentas`. La UI presenta el árbol completo, alta/edición, selección de padre sin descendientes cíclicos, tipo, estado, aceptación de movimientos, loading/empty/error states, responsive y navegación bajo permisos de Finanzas. La autoridad de validación permanece en el backend.

Validación real: `npm.cmd run lint` PASS; `npm.cmd run build -- --configuration development` PASS. El build de producción no se pudo completar porque Angular intentó inlining de fuentes externas y el entorno rechazó la conexión; no se cambió configuración de producción ni Vercel.

## 2026-09-04 02:31:00Z - Cierre N4.6 Plan de cuentas

Responsable: Codex local autorizado en `Desarrollo`; cierre documental append-only sobre el exact-head funcional `9d649bbbb4279e41e8cf5b7f5f9b84c26cc362bf`.

N4.6.A-H queda `LISTO_REAL` con persistencia jerárquica EF, repositorio, API protegida, UI Angular, RBAC/auditoría y certificación en `docs/CERTIFICACION_N4_6_PLAN_CUENTAS.md`. Gates reales: Development `#33828121004`, aceptación `#33828121038`, Fase 8 `#33828121029`, M13 `#33828121086` y M10 `#33828121034`, todos `SUCCESS`; `Solqaryn CI` `SKIPPED` no se usa como PASS. P0/P1 atribuibles al alcance: `0/0`.

La ejecución Fase 2 terminó `FAILURE` únicamente por HTTP 503 de `registry.npmjs.org` durante `npm audit`; se clasifica `EXTERNAL_INFRA`, sin evidencia de regresión causal y sin rerun artificial. No se modificaron producción, secretos, dominios, Vercel ni workflows históricos N0.2-N0.5. El siguiente parent dependency-valid es `N4.7.A`; este changeset no inicia su scope.

## 2026-09-04 - VAEP hardening — Bloque 1 admission/schema

Responsable: Codex local autorizado en `Desarrollo`; changeset preparado sobre el cierre N4.6 `d6ca66fd790eb3446d028f84f57bd03ccc5647bf`.

Se añadió `vaep/schemas/jules-dispatch.schema.json` y el validador reutilizable `scripts/vaep/dispatch-preflight.mjs`. La admisión exige identidad Solqaryn, rama `Desarrollo`, task/parent/dependencias, scope protegido, base SHA existente y ancestral, ownership, sesión y attempt válido. `ADMITTED` es el único resultado que puede iniciar ATTEMPT; JSON inválido, dependencia bloqueada, duplicado, scope inválido o conflicto fallan antes del worker sin consumir ATTEMPT. Un base stale ancestral sin solapamiento devuelve `REFRESHABLE`; un stale con solapamiento material devuelve `FAIL_CLOSED`.

Validación real: JSON schema parseable, `node --check` en ambos scripts y `node scripts/vaep/dispatch-preflight-self-test.mjs` con 9/9 casos PASS. No se modifican manifests históricos, código de producto, Producción ni `main`.

## 2026-09-04 - VAEP hardening — Bloque 2 evidence/bundles

Se añadió el schema de fragmentos `vaep/schemas/evidence-fragment.schema.json`, la política de escritura aislada en `vaep/evidence/fragments/`, el agregador `scripts/vaep/aggregate-evidence.mjs` y el planificador `scripts/vaep/bundles.mjs`. Los fragmentos son por task/dispatch; Jules ya no necesita editar `CHANGELOG_AI.md`. El agregador valida evidencia, estado terminal, SHA y P0/P1, ordena de forma determinística, detecta duplicados/colisiones, ofrece `--check`, `--dry-run` y `--apply`, y usa escritura temporal seguida de rename; una repetición con el mismo digest es no-op. El agregador solo deja evidencia para revisión y nunca marca `LISTO_REAL`.

El modo `bundled` agrupa los gates existentes como `CORE=A-D`, `UI_RBAC=E-F` y `E2E_CERT=G-H`, manteniendo cada gate visible y reteniendo los siguientes ante fallo de dependencia. `VAEP_EXECUTION_MODE=legacy` continúa disponible y es el fallback inicial. No se eliminaron filas A-H ni se generaron commits prewarm/filler.

Validación real: `node --check` de los tres scripts, parseo del schema y `node scripts/vaep/block2-self-test.mjs` con 6/6 casos PASS, incluyendo dry-run, apply, idempotencia, tres bundles, retención C/D tras fallo B y fallback legacy.

## 2026-09-04 - VAEP hardening — Bloque 3 sync/reconcile/metrics

Se añadió `scripts/vaep/sync-bitacora.mjs` para payload estructurado GitHub→BITÁCORA con URL/token por entorno, HMAC opcional, timeout, tres retries e idempotency key; sin configuración queda `SKIPPED` explícito y seguro. `scripts/vaep/reconcile-status.mjs` valida exact-head, gates terminales, P0/P1, documentación, dependencias y ownership, pero devuelve únicamente `ELIGIBLE_FOR_CONTROLLER_REVIEW` con `autoPromote=false`; no habilita `SUCCESS -> LISTO_REAL`. `scripts/vaep/metrics.mjs` y `vaep/metrics/baseline.json` dejan contadores observables sin inventar baseline histórico.

Se añadió el workflow liviano `.github/workflows/vaep-engine-ci.yml`, limitado a paths VAEP, con parseo de schemas, syntax checks y self-tests. La documentación canónica queda en `docs/VAEP_PERFORMANCE_HARDENING.md`; `VAEP_EXECUTION_MODE=legacy` continúa como fallback y ningún gate A-H fue eliminado.

## 2026-09-03 — Integración AntiG Reviewer/Fixer automático

Responsable: ChatGPT remoto autorizado en `Desarrollo`.

Se materializó la integración repo-side de Antigravity como reviewer/fixer automático entre Jules y VAEP. Componentes: Custom Agent `.agents/agents/solqaryn-reviewer/agent.md`, contrato `vaep/schemas/antig-review-result.schema.json`, worker `scripts/antig/antig-review-worker.ps1`, instalador `scripts/antig/install-antig-automation.ps1`, self-test `scripts/antig/antig-self-test.ps1` y runbook `docs/ANTIGRAVITY_AUTOMATION.md`.

El worker consume únicamente Issues terminales `[VAEP-JULES*] ... result`, resuelve el workflow causal, descarga su artifact, valida task/dispatch/attempt/scope, invoca Antigravity CLI headless con el agente `solqaryn-reviewer`, permite correcciones menores/medias dentro del mismo scope y produce exclusivamente `READY_FOR_VAEP`, `RETURN_TO_JULES`, `BLOCKED_QA_TAKEOVER` o `NO_ACTION`. `LISTO_REAL` no existe en el schema de decisión AntiG.

La publicación queda separada del agente: el Custom Agent tiene prohibidos commit/push/merge/rebase/reset/checkout/switch. El wrapper solo integra cuando el checkout comenzó limpio y sincronizado, la salida estructurada reporta P0=0/P1=0, no hay blocker ni scope leak, `git diff --check` pasa y `origin/Desarrollo` conserva el exact-head inicial. Nunca se usa force-push ni rebase automático. Si el remoto cambia, falla cerrado y preserva los commits locales para reconciliación humana/controller.

Gobernanza actualizada: ATTEMPT=1 con defecto estructural puede regresar al único R2; ATTEMPT=2 no vuelve a Jules y pasa a `BLOCKED_QA_TAKEOVER`; R3+ permanece prohibido. AntiG prepara `READY_FOR_VAEP`; VAEP/controller conserva la autoridad independiente de certificación.

CI: `.github/workflows/vaep-engine-ci.yml` ahora incluye paths AntiG, parsea el schema estructurado y ejecuta `scripts/antig/antig-self-test.ps1 -StaticOnly`.

Límite real: ChatGPT remoto no tiene shell en la PC autorizada, por lo que no puede registrar por sí mismo el Scheduled Task de Windows ni modificar `~/.gemini/antigravity-cli/settings.json`. La activación física queda reducida a una ejecución local de `scripts/antig/install-antig-automation.ps1`, que valida `agy`, GitHub auth, workspace agent, configura permisos finos, crea watermark para no reprocesar historia y registra `Solqaryn-AntiG-Reviewer` cada minuto. No se tocaron `main`, Producción, Vercel, secretos ni BD productiva.

## 2026-09-03 — Hardening P1 AntiG posterior a auditoría Codex

Responsable: ChatGPT remoto autorizado en `Desarrollo`.

Se corrigieron los P1 que bloqueaban la activación local de AntiG. El worker ya no modifica ni restaura el checkout primario: crea un Git worktree temporal aislado desde el exact-head inicial y elimina únicamente ese worktree al terminar. Se eliminó `git add --all`; la publicación usa staging explícito de la lista exacta de paths autorizados y verifica que staged==delta autorizado.

Se añadió validación causal Issue -> workflow run -> artifact único -> dispatch -> result -> gitpatch -> changes.patch; validación de attempt/base/scope, rutas protegidas, identidad de salida AntiG y compatibilidad controlada entre manifests Jules v3.25 y el contrato estructurado v1.0. Un handoff inválido se cuarentena bajo `.git/vaep-antig/quarantine/` y consume su watermark para que no bloquee Issues posteriores; fallos transitorios continúan fail-closed sin consumo automático.

El self-test ahora ejecuta pruebas funcionales del contrato y una prueba real de aislamiento con Git worktree que confirma que un archivo concurrente del checkout primario sobrevive intacto. El instalador conserva permisos finos y añade rollback transaccional de settings/estado/tarea si falla su fase mutante. La activación física continúa prohibida hasta CI del exact-head final + auditoría final independiente.

## 2026-09-04 - Cierre técnico P1 AntiG [Codex]

Sobre el exact-head inicial `b8905c185df2c40df6f036b1a8f082c36130d260`, se corrigieron los gaps restantes dentro de `scripts/antig/`: causalidad estricta `Issue -> run -> artifact -> dispatch -> result -> gitpatch -> changes.patch`, contrato legacy v3.25 fail-closed, contrato estructurado v1.0 completo, detección staged/unstaged/untracked y staging explícito con igualdad de paths.

Se bloquearon explícitamente `frontend/vercel.json` y `frontend/scripts/vercel-ignore-build.mjs`. Handoffs estructuralmente inválidos se cuarentenan y avanzan watermark; errores transitorios de GitHub/CLI/red permanecen retryables sin consumir watermark. La publicación confirma `evidenceHead` antes de persistir `COMMENT_PENDING`, de modo que un fallo de comentario no republica el mismo patch.

El instalador captura y restaura el XML de una tarea previa, o elimina únicamente una tarea nueva durante rollback. Se ampliaron self-tests funcionales de contrato, patch causal, artifacts ambiguos, staging, aislamiento, watermark/idempotencia y planes de rollback. No se instaló AntiG, no se creó Scheduled Task real y no se tocaron main, Producción, Vercel, secretos ni BD productiva.

La activación local ahora resuelve `agy` desde el PATH o desde `%LOCALAPPDATA%\agy\bin\agy.exe`, evitando dependencia de un PATH interactivo no refrescado. El self-test corrige el manejo de stderr informativo de Git y evalúa el éxito únicamente mediante el exit code nativo.

## 2026-09-04 — ERP-N4.7 Asientos Contables — ROLLUP DOCUMENTAL

**Responsable:** ChatGPT/VAEP bajo `docs/VAEP_AUTHORITY.md`.

**Objetivo/alcance:** reconciliar de forma aditiva/history-preserving el cierre documental de N4.7 sin modificar producto ni adelantar N4.8. La certificación canónica es `docs/CERTIFICACION_N4_7_ASIENTOS.md`; el baseline funcional certificado de A-G es `c8d1e373ba8ea008bf773e69afa10f5f18d6de8b`.

**Evidencia previa al rollup:** N4.7.F `LISTO_REAL @09:49 -06`, N4.7.G `LISTO_REAL @09:50 -06`; REVIEW_FIRST del certificado canónico PASS; exact-head documental previo `6986874048985e4746d21e23254479b391220445` con gates aplicables terminales SUCCESS; `Solqaryn CI=SKIPPED` excluido; P0=0/P1=0.

**Control fail-closed:** este changeset completa exclusivamente el rollup documental `TASKS.md` + `CHANGELOG_AI.md`. `N4.7.H` no se declara `LISTO_REAL` por este texto: permanece pendiente de gates aplicables terminales y revalidación P0/P1=0 sobre el exact-head resultante del rollup. Solo después VAEP puede cerrar H y promover `N4.8.A`. No se modifica `main`, Producción, secretos, deploy, ramas ni PR #2.

## 2026-09-04 — Cierre Fase 0 y Fase 1 de migración VAEP MASTER

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se cerraron formalmente las fases de migración `FASE 0 — EXCLUSIVIDAD` y `FASE 1 — FREEZE + RECONCILIACIÓN`. La autoridad operativa continúa en `docs/VAEP_AUTHORITY.md`; ChatGPT/VAEP conserva controller/REVIEW_FIRST/QA/certificación. No se otorgó autoridad operativa a Codex ni AntiG.

Se restauró el freeze técnico de admisión mediante `vaep/control/dispatch-admission.json` con `newDispatchAdmission=FROZEN` y el guard correspondiente en `.github/scripts/vaep-jules-master.sh`. El runtime trata cero manifests nuevos como `NO_OP`, falla cerrado con múltiples manifests, valida el control state antes de crear sesión/attempt/ownership/recovery y bloquea nuevos dispatches cuando la admisión está congelada. La batería aislada previamente ejecutada para `NO_OP/FROZEN/OPEN/MULTI/INVALID` permanece `PASS`.

La reconciliación operativa conserva `CURRENT_PARENT=N4.7.H` y `N4.8.A=HELD`. Este cierre de migración NO equivale a certificar `N4.7.H=LISTO_REAL`; no se promueve N4.8, no se consume attempt y no se abre trabajo nuevo durante el freeze.

Resultado: `MIGRATION_PHASE_0=CLOSED/PASS`; `MIGRATION_PHASE_1=CLOSED/PASS`; `NEW_DISPATCH_ADMISSION=FROZEN`; `FASE_2=NOT_STARTED`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`. No se modificaron `main`, Producción, secretos, dominios, Vercel ni BD productiva.

## 2026-09-04 — Cierre Fase 2 de migración VAEP MASTER — Política Machine-Readable

Responsable: AntiG/Antigravity (intervención puntual autorizada por Javier exclusivamente para Fase 2).

Se ejecutó la consolidación de la política operativa machine-readable dentro del MAESTRO único `docs/VAEP_AUTHORITY.md` (`AUTOMATION_AUTHORITY=MASTER`):

1. Bloque canónico único: Se embebió exactamente una vez el bloque estructurado delimitado por `BEGIN_AUTOMATION_POLICY` y `END_AUTOMATION_POLICY` con las 6 claves operativas autorizadas.
2. Parser fail-closed: Se implementó `.github/scripts/vaep-policy-parser.sh` en Bash puro sin `eval` ni `source`. Valida unicidad de bloque, 6 keys requeridas, rechazo estricto fail-closed ante claves desconocidas, duplicadas, faltantes o valores inválidos. Emite flags `--env`, `--get`, `--commit-sha`, `--hash` determinístico SHA-256 (`dfebc1a87010bf57742b05dae258ae29b23c9b881e40a9700fed237498fbf599`), y cuenta con suite de validación `--self-test` pasando 100%.
3. Deduplicación de runtime y workflows: `.github/scripts/vaep-jules-master.sh` y `.github/scripts/vaep-jules-worker.sh` consumen la política mediante el parser; se eliminaron hardcodes redundantes. En los 8 workflows `vaep-jules-*.yml` se retiraron overrides de budget conservando `timeout-minutes: 25` exclusivamente como safety-net externo.
4. Consumidores activos alineados: `AGENTS.md`, `docs/VAEP_JULES.md`, `PLAN_EJECUCION_AUTONOMA.md`, `PROJECT_CONTEXT.md`, `docs/COLABORACION_IA.md` y `docs/CONTEXTO_CHATGPT_VAEP.md` apuntan a `docs/VAEP_AUTHORITY.md` (`AUTOMATION_AUTHORITY=MASTER`) sin duplicar reglas. AntiG queda documentado como `RESERVED_INACTIVE`.
5. Protocolos numéricos eliminados en superficies activas (`NUMERIC_PROTOCOL_LABELS=0`).
6. Cierre: `MIGRATION_PHASE_2=CLOSED/PASS`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FASE_3=NOT_STARTED`. Autorización puntual AntiG expirada; sin scheduler ni Scheduled Tasks.

## 2026-09-04 — Corrección final de cierre Fase 2 VAEP MASTER

REVIEW_FIRST posterior al handoff AntiG detectó que la primera publicación de Fase 2 aún conservaba dos defectos de consolidación: `.github/scripts/vaep-jules-worker.sh` repetía límites de retry como literales en prompts y validación, y master/worker consumían `--env` mediante process substitution sin propagar de forma explícita el exit status del parser. Por ello, la afirmación inicial `RUNTIME_POLICY_DUPLICATES=0` no se tomó como evidencia suficiente hasta corregir ambos puntos.

El commit `dd518b608f0404f249a6315b10793da1c500226c` elimina esos gaps sin ampliar scope: master/worker capturan primero la salida del parser y abortan fail-closed si este falla; los self-tests dejan de duplicar los valores canónicos; retry validation, prompts, logs e Issues consumen `JULES_MAX_ATTEMPTS`/`JULES_REWORK_MAX` desde MASTER; los artifacts/resultados incluyen `MASTER_COMMIT_SHA` y `AUTOMATION_POLICY_HASH`.

La evidencia causal del exact-head de código corregido es `VAEP engine lightweight checks #33909740182 = SUCCESS`. `Solqaryn CI=SKIPPED` queda explícitamente excluido como PASS. Los ocho workflows Jules continúan sin overrides de budget y conservan solo `timeout-minutes: 25` como safety-net externo.

Cierre corregido: `MIGRATION_PHASE_2=CLOSED/PASS`; `RUNTIME_POLICY_DUPLICATES=0`; `POLICY_BLOCK_COUNT=1`; `PARSER_FAIL_CLOSED=PASS`; `MASTER_SHA_POLICY_HASH_EVIDENCE=PASS`; `ACTIVE_NUMERIC_PROTOCOL_AUTHORITIES=0`; `FASE_3=NOT_STARTED`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Cierre Fase 3 VAEP MASTER — Runtime Jules

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se implementó el hardening aprobado del runtime Jules A/B/C/D. `.github/scripts/vaep-jules-master.sh` ahora clasifica cero manifests como `NO_OP/exit 0` sin crear sesión/attempt/ownership/recovery y conserva fail-closed para múltiples manifests. El presupuesto interno permanece gobernado exclusivamente por `JULES_LANE_BUDGET_SECONDS` desde MASTER; los ocho workflows A/B/C/D + recovery mantienen `timeout-minutes: 25` únicamente como safety-net externo y no contienen overrides 5400/1080.

El worker persiste estado causal de la sesión antes y después de adquirir sesión Jules. Al timeout, MASTER intenta una señal de detención mediante la operación Jules ya conocida `:sendMessage`; no se inventa un endpoint de cancelación. Independientemente del resultado remoto, el timeout revoca ownership local, marca la sesión `SUPERSEDED`, libera la lane, produce evidence JSON con `MASTER_COMMIT_SHA` + `AUTOMATION_POLICY_HASH`, crea un Issue durable `[VAEP-JULES-SUPERSEDED]` y deriva a `QA_TAKEOVER_AND_ASSIGN_NEXT_SAFE_IMMEDIATELY`.

El worker consulta el ledger de supersession antes de crear/reanudar sesión y nuevamente antes de publicar un resultado. Un resultado tardío superseded se convierte en `LATE_RESULT_SUPERSEDED`, queda `lateResultAutoIntegrationDenied=true` y no puede terminar como COMPLETED integrable.

Los auxiliares stop/session-health/feedback/diagnostic fueron ligados explícitamente a MASTER. Se corrigió además el heredoc YAML inválido preexistente de `.github/workflows/vaep-jules-diagnostic.yml`; el run PR `33911803009` volvió a ejecutar job y terminó SUCCESS. El gate causal del runtime `VAEP engine lightweight checks` push `33911698939` terminó SUCCESS con Validate VAEP/Jules MASTER y todos los VAEP self-tests en SUCCESS. `Solqaryn CI=SKIPPED` queda excluido como PASS.

Resultado: `MIGRATION_PHASE_3=CLOSED/PASS`; `NO_OP=PASS`; `MULTI_MANIFEST_FAIL_CLOSED=PASS`; `TIMEOUT_SUPERSESSION=PASS`; `LATE_RESULT_GUARD=PASS`; `DURABLE_TIMEOUT_EVIDENCE=PASS`; `FASE_4=NOT_STARTED`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Cierre Fase 4 VAEP MASTER — Historical writers

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se retiraron los siete writers históricos aprobados de Fase 4: `vaep-control-plane-ci-guard.yml`, `vaep-n36h-exact-publish.yml`, `vaep-n37h-exact-publish.yml`, `vaep-n38h-exact-publish.yml`, `vaep-n39h-exact-publish.yml`, `vaep-n310h-exact-publish.yml` y `vaep-n311h-exact-changelog-publisher.yml`. Todos contenían autoridad de escritura histórica sobre `Desarrollo` mediante `contents: write`, `git commit`, `git push` y/o `git reset --hard`.

`.github/workflows/ci.yml` fue auditado por separado. Se preservaron sus jobs de backend, frontend y aceptación, sus builds/tests, MySQL temporal, Playwright y artifacts. Se redujo `permissions.contents` de `write` a `read` y se eliminó únicamente el step que publicaba migración/SQL mediante commit/push a `agent/mejoras-solqaryn`.

Después del changeset se auditaron los 38 workflows restantes. Resultado: `contents: write=0`, `git push=0`, `git commit=0`, `git reset --hard=0`, `update-ref/force-push=0`. El CI de producto permanece presente; no se eliminó ninguna validación funcional de backend/frontend/acceptance.

Evidencia causal del commit `e1ff079ef8645da4c1cc4bff8e9967b8d31ed954`: `VAEP engine lightweight checks #33912398582=SUCCESS` y `VAEP Jules Diagnostic #33912398627=SUCCESS`. `Solqaryn CI=SKIPPED` queda explícitamente excluido como PASS.

Resultado: `MIGRATION_PHASE_4=CLOSED/PASS`; `HISTORICAL_GIT_WRITERS=0`; `UNAUTHORIZED_COMMIT_PUSH_RESET=0`; `PRODUCT_CI_PRESERVED=PASS`; `FASE_5=NOT_STARTED`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Cierre Fase 5 VAEP MASTER — Cleanup documental y manifests

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se completó el semantic-diff de los cuatro documentos protocolarios versionados contra `docs/VAEP_AUTHORITY.md`. Resultado: `UNIQUE_LIVE_RULES_NOT_IN_MASTER=0`. Retry cap, pre-session sin consumo de attempt, doble self-review, parent-close, zero-idle/failover, QA takeover y reglas de seguridad ya están representados por MASTER; los objetivos Sprint40/Rolling40 y labels/checkpoints numéricos de esos archivos son evidencia histórica expirada. Por ello se retiraron del árbol activo `docs/VAEP_V320_RETRY_CAP.md`, `docs/VAEP_V320_SPRINT40_QUEUE.md`, `docs/VAEP_V321_PARENT40_QUEUE.md` y `docs/VAEP_V321_PARENT_CLOSURE.md`, preservando íntegramente Git history.

Antes del cleanup existían 2795 manifests JSON dentro de rutas de dispatch activas: A=780, B=693, C=656, D=663 y `.vaep/jules/dispatch`=3. Todos eran artifacts de transporte ya comprometidos/disparados. El estado vigente mantiene `N4.7.A-G=LISTO_REAL`; el único manifest N4.7.H en las rutas canónicas, `VAEP-MASTER-JULES-B-N47H-DOC-CERT-B1-20260904T0952HND`, ya produjo Jules `COMPLETED` con Issue #2654 y quedó bajo REVIEW_FIRST del controller, por lo que tampoco representa trabajo pendiente dentro del filesystem de dispatch.

El commit `e34c148a06a2f054a40c790d28d7aaf01e30eedb` limpia todos los JSON históricos de las cuatro rutas canónicas, mantiene cada ruta con `.gitkeep` y elimina por completo `.vaep/jules/dispatch`. Git/Issues/artifacts conservan la evidencia histórica. La limpieza validó el comportamiento de runtime requerido: A #33913519604, B #33913519565, C #33913519551 y D #33913519538 ejecutaron `VAEP/Jules MASTER` y finalizaron SUCCESS sin artifact, confirmando `NO_OP` frente a un commit de cleanup sin manifest añadido. `VAEP engine lightweight checks #33913519654=SUCCESS` y `VAEP Jules Diagnostic #33913524944=SUCCESS`.

No se utilizó `[skip ci]` como mecanismo de seguridad. Los labels protocolarios numéricos que sobrevivían únicamente dentro de prompts históricos N4.7 salieron de las rutas activas junto con esos manifests. Los próximos dispatches deben nacer desde MASTER.

Resultado: `MIGRATION_PHASE_5=CLOSED/PASS`; `UNIQUE_LIVE_RULES_NOT_IN_MASTER=0`; `ACTIVE_VERSIONED_PROTOCOL_DOCS=0`; `HISTORICAL_MANIFESTS_IN_ACTIVE_PATHS=0`; `DOT_VAEP_DISPATCH=0`; `CLEANUP_TRIGGER=PASS`; `FASE_6=NOT_STARTED`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Cierre Fase 6 VAEP MASTER — AntiG RESERVED_INACTIVE

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se formalizó técnicamente el estado reservado de AntiG sin eliminar su infraestructura. MASTER contiene `ANTIG_STATUS=RESERVED_INACTIVE`, `ANTIG_OPERATIONAL_NOW=FALSE`, `ANTIG_SCHEDULER=DISABLED`, `ANTIG_HANDOFF_PROCESSING=DISABLED`, `ANTIG_AUTHORITY=MASTER`, `ANTIG_CAN_CERTIFY_LISTO_REAL=FALSE` y `ANTIG_FUTURE_REINCORPORATION=EXPLICIT_AUTHORIZATION_REQUIRED`.

Los seis componentes requeridos permanecen en el árbol. El agente está deshabilitado para uso operativo; el worker es un shim fail-closed que no consume handoffs; el instalador no contiene una ruta de creación de scheduler y solo conserva self-test + eliminación de tarea heredada. El schema permanece como contrato técnico dormido y no permite `LISTO_REAL`. El runbook describe únicamente el estado vigente y la reincorporación futura autorizada.

Los tres checkboxes históricos de activación pendiente quedaron cerrados como estado reservado: `ANTIG_CURRENT_QUEUE_ITEM=NO`.

Resultado: `MIGRATION_PHASE_6=CLOSED/PASS`; `ANTIG_STATUS=RESERVED_INACTIVE`; `ANTIG_OPERATIONAL_NOW=FALSE`; `ANTIG_SCHEDULER=DISABLED`; `ANTIG_HANDOFF_PROCESSING=DISABLED`; `ANTIG_CURRENT_QUEUE_ITEM=NO`; `ANTIG_CAN_CERTIFY_LISTO_REAL=FALSE`; `FASE_7=NOT_STARTED`; `CURRENT_PARENT=N4.7.H`; `N4.8.A=HELD`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Certificación final VAEP MASTER — Fases 0 a 7

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

Se certifica el cierre integral de la migración F0-F7 hacia el MAESTRO único `docs/VAEP_AUTHORITY.md`. Durante REVIEW_FIRST final se detectó y corrigió una regresión real: el control técnico `vaep/control/dispatch-admission.json` había sido retirado porque no estaba definido por MASTER. La corrección de Fase 7 incorpora la semántica de admisión dentro del mismo MAESTRO y reintroduce el state machine como consumidor subordinado, eliminando la contradicción de autoridad.

El commit de implementación `66d4ded1fca2f51854a50ca3f6a44725dc6c1ef6` dejó admisión `FROZEN` y pasó `VAEP engine lightweight checks #33917014608=SUCCESS` y `VAEP Jules Diagnostic #33917014756=SUCCESS`. El self-test cubre `NO_OP`, multi-manifest fail-closed, `FROZEN`, `OPEN`, state inválido, clave desconocida y state ausente; el rechazo `FROZEN` ocurre antes de sesión/attempt/ownership/recovery. `Solqaryn CI=SKIPPED` no se usa como PASS.

La certificación integral revalida: un único bloque de política machine-readable; parser fail-closed sin `source`/`eval`; `MASTER_COMMIT_SHA` y `AUTOMATION_POLICY_HASH` en evidencia; runtime Jules con timeout/supersession/late-result guard; cero protocol docs versionados activos; cero manifests históricos en rutas activas; cero historical Git writers; CI de producto preservado; AntiG `RESERVED_INACTIVE`; cinco tareas `VAEP MASTER 00/15/30/45/55` enabled con telemetría reciente y prompts MASTER-bound.

La cadena end-to-end real queda respaldada por el dispatch N4.7.H, Jules B run `33892158842`, artifact `9944920873`, Issue #2654, REVIEW_FIRST + CI y el cierre/handoff registrado en BITACORA/COLA. Estado operativo fresco: `N4.7.H=LISTO_REAL RE-CERTIFIED` y `CURRENT_PARENT=N4.8.A`; snapshots anteriores que todavía mostraban H held quedan superseded como historia de fase.

Tras superar el gate causal de implementación, el control `vaep/control/dispatch-admission.json` se abre con `newDispatchAdmission=OPEN` para el retorno operativo. PR #2 permanece `OPEN+DRAFT`; no hubo merge, force-push ni cambio sobre main/Producción/secrets/deploy.

Resultado final: `MIGRATION_PHASE_7=CLOSED/PASS`; `MIGRATION_F0_F7=CLOSED/PASS`; `NEW_DISPATCH_ADMISSION=OPEN`; `MASTER_UNIQUE=PASS`; `FIVE_AUTOMATIONS=PASS`; `END_TO_END_FLOW=PASS`; `FALSE_PASS=NO`; `FALSE_LISTO=NO`; `SCOPE_LEAK=NO`.

## 2026-09-04 — Remediación post-auditoría Codex

Responsable: ChatGPT/VAEP sobre `Desarrollo`.

La auditoría externa de Codex detectó tres deudas reales de endurecimiento: 54 manifests históricos residuales en `vaep/jules-a/dispatch/`, ambigüedad de snapshots antiguos en `TASKS.md` para parsers ingenuos y tres constantes operativas aún fuera del bloque machine-readable del MAESTRO.

Se eliminó del árbol activo la ruta legacy `vaep/jules-a/dispatch/` con sus 54 JSON, preservando íntegramente Git history. `TASKS.md` ahora declara explícitamente que no es fuente machine-readable de estado vigente; `CONFIG/COLA/BITACORA` frescos siguen siendo la fuente operativa.

El bloque `BEGIN_AUTOMATION_POLICY` conserva una sola instancia y pasa de 6 a 9 claves, incorporando `PARENT_STALL_NO_PROGRESS_MINUTES`, `MAX_VOLUNTARY_IDLE` y `VAEP_CHECKPOINTS`. El parser fail-closed, `vaep-jules-master.sh` y `vaep-jules-worker.sh` fueron actualizados para consumir esas claves; se retiró el literal runtime de checkpoints.

Evidencia causal del hardening: `VAEP engine lightweight checks #33920294318=SUCCESS` y `VAEP Jules Diagnostic #33920294338=SUCCESS` sobre `09ee682712ba29d79d235a62415de20c308db7c9`. `Solqaryn CI=SKIPPED` queda excluido como PASS.

El punto de Codex sobre las cinco automatizaciones era una limitación de auditoría Git-only, no una ausencia operativa: `VAEP MASTER 00/15/30/45/55` están presentes y habilitadas en el control-plane externo. La imposibilidad local de ejecutar Bash en su entorno Windows tampoco se usa como PASS; la validación causal proviene de GitHub Actions.

Resultado: `CODEX_AUDIT_REMEDIATION=PASS`; `LEGACY_JULES_A_MANIFESTS=0`; `MASTER_POLICY_KEYS=9`; `TASKS_MACHINE_CURRENT_STATE=PROHIBITED`; `FIVE_AUTOMATIONS_EXTERNAL_EVIDENCE=PASS`; `FALSE_PASS=NO`.



## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `GATE-N4`; successor: `N5.1.A`.
Base: `560f51596734900edf7fcba73235cda5b96922c7`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.1.B`; successor: `N5.1.C`.
Base: `936eb5d16eb6bde8afdfc9087aa0e10f44984088`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.1.C`; successor: `N5.1.D`.
Base: `ded69fe8f25c2de77e41b0acdf32fc5dbff87726`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.1.H`; successor: `N5.2.A`.
Base: `45f8e9e3da51470cfd4e1b742ee2eba55b8b3bcf`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.2.B`; successor: `N5.2.C`.
Base: `35c87f161819f40e680d9034a202d60fbac2743b`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.3.A`; successor: `N5.3.B`.
Base: `ecadca71adb7a85dfc12666ab7db504cf0d7ddfc`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## VAEP dependency-safe closure reconciliation

Controller: CHATGPT_BUSINESS / canonical checkpoint.
Validated parent: `N5.3.C`; successor: `N5.3.D`.
Base: `0fe20816e5ec5347296cc666ed03e88983850420`. Existing closure receipt and exact-head causal gates validated.
Selector uses explicit roadmap dependencies; no lexical ordering or gate bypass.
Admission transition is guarded; no production, merge or secret changes.


## 2026-09-11 — ERP-N6.4 Usuarios por empresa — cierre documental append-only

**Responsable:** CHATGPT_VAEP / VAEP :12 Recovery.

**Objetivo/alcance:** resolver de forma estrictamente aditiva y byte-preserving el único P1 documental abierto de `N6.4.H`. `TASKS.md` y `docs/CERTIFICACION_N6_4_USUARIOS_POR_EMPRESA.md` conservan la evidencia funcional y de certificación; esta entrada no reabre código de producto ni adelanta `N6.5`.

**Evidencia:** `N6.4.A–G=LISTO_REAL`; functional head final `3f788ec78b03b820592c7a514fa3a63e345b3754`; baseline documental `375c7f76625a2b23b1acbd839e368b3d0e5a11e3`; REVIEW_FIRST bloqueante `vaep/evidence/reviews/N6.4.H_REVIEW_FIRST_20260911T2041Z_SUP24.json`. La lectura conectada confirmó el cuerpo completo de `CHANGELOG_AI.md` y el blob exacto `f30be5c7d586e74fc7ba945f8ab95b60a3cb1cd9` antes del append.

**Control:** esta publicación cierra únicamente el P1 de append history-preserving. No declara por sí sola `N6.4.H=LISTO_REAL`: requiere REVIEW_FIRST fresco P0=0/P1=0, gates causales terminales exact-head o equivalencia demostrada, receipt H y reconciliación canónica antes de promover `N6.5.A`. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-12 — ERP-N6.8 Storage aislado — cierre documental append-only

**Responsable:** CHATGPT_VAEP / Tarea Supervisión :00.

**Objetivo/alcance:** reconciliar de forma estrictamente aditiva/history-preserving el cierre documental de `N6.8.H`, sin reabrir código runtime ni adelantar `N6.9`. La certificación canónica es `docs/CERTIFICACION_N6_8_STORAGE_AISLADO.md`; el functional storage candidate permanece en la evidencia ya certificada de `N6.8.G`.

**Evidencia:** `N6.8.A–G=LISTO_REAL`; candidate de storage/TEST_CI `f5d29e7471762a3fe6fe735ba98c2ad1f0188727`; causal storage-isolation run `34714029058`, job `103607801664=SUCCESS`; material DOC_CERT `dae43dfc5a3211643565c7002abcc67a845ef179`; REVIEW_FIRST bloqueante `6acb02e87d7cbde013fe2bed2ff79a7a9b068482` / `vaep/evidence/reviews/N6.8.H_REVIEW_FIRST_20260912T2002Z.json` con `P0=0/P1=2` exclusivamente por `CHANGELOG_AI.md` y `TASKS.md`.

**Control:** esta publicación resuelve el P1 de `CHANGELOG_AI.md` de forma append-only. No declara por sí sola `N6.8.H=LISTO_REAL`: requiere reconciliar `TASKS.md`, rerun REVIEW_FIRST con P0=0/P1=0, DoD PASS y receipt persistido/releído antes de promover `N6.9.A`. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-13 — ERP-N7.1 Outbox Pattern — cierre documental append-only

**Responsable:** CHATGPT_VAEP / VAEP :12 Recovery.

**Objetivo/alcance:** resolver de forma estrictamente aditiva y byte-preserving el único P1 documental abierto de `N7.1.H`, sin reabrir el runtime de Outbox ni adelantar `N7.2`.

**Evidencia:** `N7.1.A–G=LISTO_REAL`; baseline seguro previo `6a4a8df9b4397a8028c74b50870295ca7d940cd7`; blob fuente exacto de `CHANGELOG_AI.md` `e48e7f339e09f385df329591eb1806fc33978323`. El append se publica sobre el árbol restaurado `5d186f061a3b7bc1545e27002b3fa455aa582bc6` y debe verificarse como único archivo modificado, con `deletions=0`.

**Control:** esta publicación resuelve únicamente el P1 de `CHANGELOG_AI.md`. No declara por sí sola `N7.1.H=LISTO_REAL`: requiere REVIEW_FIRST fresco `P0=0/P1=0`, receipt H persistido/releído y reconciliación canónica antes de promover `N7.2.A`. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-13 — ERP-N7.2 Retry controlado del Outbox — reconciliación documental append-only

**Responsable:** CHATGPT_VAEP / VAEP :12 Recovery.

**Objetivo/alcance:** resolver `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N7.2.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime ni adelantar `N7.3`.

**Evidencia:** `N7.2.A–G=LISTO_REAL`; certificación canónica `docs/CERTIFICACION_N7_2_RETRY.md` en `3fda2525d0a9f0931e25cfa146c372c2e48fb5f5`; N7.2.G candidate congelado `6f297cd6107312ad9e301491d47d9f88b5497539`, gate exact-head run `34757554438`, job `103724457658=SUCCESS`, receipt `vaep/evidence/fragments/N7.2.G_LISTO_REAL_20260913T124538Z.json`. `TASKS.md` quedó reconciliado aditivamente en `e3bc89479493b163c99ccf53e7a52d8047342c44`; REVIEW_FIRST vigente `vaep/evidence/reviews/N7.2.H_REVIEW_FIRST_20260913T140109Z_SUP48.json` sobre control-head `695adaf21df85b872b27d51d9f18822c381793c4` dejó P0=0/P1=1 exclusivamente por `CHANGELOG_AI_ADDITIVE_RECONCILIATION`.

**Control:** esta publicación resuelve únicamente el P1 de `CHANGELOG_AI.md`. `N7.2.H` no se declara `LISTO_REAL` hasta REVIEW_FIRST fresco P0=0/P1=0, gates causales exact-head aplicables PASS y receipt persistido/releído. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-13 — ERP-N7.3 Dead-letter del Outbox — reconciliación documental append-only

**Responsable:** CHATGPT_VAEP / Tarea Supervisión :48.

**Objetivo/alcance:** resolver `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N7.3.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime ni adelantar el sucesor.

**Evidencia:** `N7.3.A–G=LISTO_REAL`; certificación canónica `docs/CERTIFICACION_N7_3_DEAD_LETTER.md`; N7.3.G functional candidate `2c19221fdbb0a3cdfdcf8afdc839999bf8e80265`, REVIEW_FIRST `67be3a7aff8f6ce77bb6de27f1a96187452565ad` con `P0=0/P1=0`, receipt `vaep/evidence/receipts/N7.3.G_LISTO_REAL_20260913T191310Z.json` en `1f5a62910b3a84b99ee90b45d204ee2fcf240f75`; `TASKS.md` quedó reconciliado de forma aditiva/history-preserving en `4ed8cfce16ad00b735194280b73f42c5e28e58a2`. La certificación N7.3 registra 17/17 criterios de aceptación satisfechos.

**Control:** esta publicación resuelve únicamente el P1 de `CHANGELOG_AI.md`. `N7.3.H` no se declara `LISTO_REAL` hasta REVIEW_FIRST fresco `P0=0/P1=0`, gates causales exact-head aplicables PASS y receipt persistido/releído. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-13 — ERP-N7.4 Idempotencia — reconciliación documental append-only

**Responsable:** CHATGPT_VAEP / Tarea Supervisión :48.

**Objetivo/alcance:** resolver `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N7.4.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime ni adelantar `N7.5`.

**Evidencia:** `N7.4.A–G=LISTO_REAL`; certificación canónica `docs/CERTIFICACION_N7_4_IDEMPOTENCIA.md` en `6097f60ff68d163878d5d3d85c590c59f0cd2f75`; functional candidate `1c366562a90c590cc2925a153298fd1b758e8dab`; causal gates `34782712890/103792518381`, `34782712890/103792518352`, `34782712890/103792518396`, `34782712884/103792518243` y `34782712884/103792518046` en `SUCCESS`; receipt G `vaep/evidence/receipts/N7.4.G_LISTO_REAL_20260913T220100Z_SUP48.json`.

**Control:** esta publicación resuelve únicamente el P1 de `CHANGELOG_AI.md`. `N7.4.H` no se declara `LISTO_REAL` hasta resolver también `TASKS_ADDITIVE_STATE_RECONCILIATION`, repetir REVIEW_FIRST con `P0=0/P1=0`, demostrar equivalencia funcional y persistir/releer receipt H. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-14 — ERP-N7.5 Webhooks seguros — reconciliación documental append-only

**Responsable:** CHATGPT_VAEP / recovery byte-exacto N7.5.H.

**Objetivo/alcance:** resolver `TASKS_ADDITIVE_STATE_RECONCILIATION` y `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N7.5.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime de webhooks ni adelantar `N7.6`.

**Evidencia:** `N7.5.A-G=LISTO_REAL`; certificación canónica `docs/CERTIFICACION_N7_5_WEBHOOKS.md`; functional candidate `dbd515909d98893f4924bb73d0a48f74fe9b97c3`; gates causales exact-head `34800735379/103842737649=SUCCESS` y `34800735411/103842739664=SUCCESS`; receipt G `vaep/evidence/receipts/N7.5.G_LISTO_REAL_20260914T030250Z_SUP36.json`. El probe off-ref `350f27db5040be75f7d84e78cbaa8e802f5cbf20` fue rechazado y nunca publicado porque mutaba historia; este recovery usa append de bytes al EOF sobre los blobs exactos vigentes.

**Control:** esta publicación resuelve únicamente los dos P1 documentales mediante append byte-exacto. No declara por sí sola `N7.5.H=LISTO_REAL`: exige REVIEW_FIRST fresco `P0=0/P1=0`, equivalencia funcional, compare de `TASKS.md` y `CHANGELOG_AI.md` con `additions>0/deletions=0`, receipt H persistido/releído y sólo entonces promoción de `N7.6.A`. Sin cambios a `main`, Producción, secretos, deploys ni PR #2.

## 2026-09-14 — ERP-N7.6 Integración API de WhatsApp Business — reconciliación documental append-only

**Responsable:** VAEP / DOC_CERT N7.6.H.

**Objetivo/alcance:** cerrar documentalmente la cadena N7.6 sin reabrir lógica ya certificada ni ampliar alcance. La reconciliación preserva byte-for-byte toda historia previa de `TASKS.md` y `CHANGELOG_AI.md`; el estado machine-readable continúa exclusivamente en `CONFIG/COLA` bajo `docs/VAEP_AUTHORITY.md`.

**Evidencia funcional:** `N7.6.A-G=LISTO_REAL`; candidate funcional final `abb4a3bfdbe0d2896abcf33e5c9547e1dfc1016b`; receipts B-G en `vaep/evidence/receipts/`. El alcance certificado incluye configuración tenant-scoped con referencias opacas a secretos, persistencia/migración, boundary API fail-closed, frontend con tenant verificado/RBAC reactivo/estado truthful, controles de seguridad y regresión exact-head. N7.6.G certificó gates `34864310838/104044575850`, `34864310860/104044621837`, `34864311032/104044562880`, `34864310684/104044559652` y `34864310645/104044379586` en `SUCCESS`, reutilizando además la migración causal N7.6.C `34841294854` sin schema delta posterior.

**Control:** esta publicación resuelve únicamente `TASKS_ADDITIVE_STATE_RECONCILIATION` y `CHANGELOG_AI_ADDITIVE_RECONCILIATION` mediante append byte-exacto. No declara por sí sola `N7.6.H=LISTO_REAL`: exige hard verify de prefijo/tamaño, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional, certificación canónica releída y receipt H persistido/releído antes de promover `N7.7.A`. Sin cambios a `main`, Producción, deploys, secretos ni PR #2.

## 2026-09-14 — ERP-N7.7 Email empresarial — reconciliación documental append-only

**Responsable:** VAEP / DOC_CERT N7.7.H.

**Objetivo/alcance:** cerrar documentalmente N7.7 sin reabrir lógica ya certificada ni ampliar alcance. Esta entrada y el rollup de `TASKS.md` preservan byte-for-byte sus históricos previos.

**Evidencia funcional:** N7.7.A-G=`LISTO_REAL`; candidate funcional `7a0765aa37533b8df2e52807f0a63800872c009d`; receipt G `vaep/evidence/receipts/N7.7.G_LISTO_REAL_20260914T181734Z_SUP12.json`; certificación `docs/CERTIFICACION_N7_7_EMAIL_EMPRESARIAL.md`. N7.7.H no introduce delta de producto ni schema.

**Control:** esta publicación resuelve los P1 documentales mediante append byte-exacto. No declara por sí sola `N7.7.H=LISTO_REAL`: exige hard verify de prefijo/tamaño, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional y receipt H persistido/releído antes de promover N7.8.A. Sin cambios a `main`, Producción, deploys, secretos ni PR #2.


## 2026-09-14 — ERP-N7.8 Pagos online — reconciliación documental append-only

**Responsable:** VAEP / DOC_CERT N7.8.H.

**Objetivo/alcance:** cerrar documentalmente N7.8 sin reabrir lógica ya certificada ni ampliar alcance. Esta entrada y el rollup de `TASKS.md` preservan byte-for-byte sus históricos previos.

**Evidencia funcional:** N7.8.A-G=`LISTO_REAL`; candidate funcional `b217cc00bfa9bfc452674f0bdacbef52e50186a7`; receipt G `vaep/evidence/receipts/N7.8.G_LISTO_REAL_20260914T212600Z_SUP48.json`; certificación `docs/CERTIFICACION_N7_8_PAGOS_ONLINE.md`. N7.8.F resolvió el P1 de checkout inseguro exigiendo URL absoluta HTTPS y añadió prueba negativa dirigida. N7.8.G certificó los gates aplicables; el fallo del run integral `34896693703` quedó probado no causal por pertenecer a suites legacy/global de frontend sin delta frontend atribuible a N7.8. N7.8.H no introduce delta de producto ni schema.

**Control:** esta publicación resuelve los P1 documentales mediante append byte-exacto. No declara por sí sola `N7.8.H=LISTO_REAL`: exige hard verify de prefijo/tamaño, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional y receipt H persistido/releído antes de promover el sucesor dependency-valid. Sin cambios a `main`, Producción, deploys, secretos ni PR #2.

## 2026-09-14 — ERP-N7.9 Ecommerce — reconciliación documental append-only

**Responsable:** VAEP / DOC_CERT N7.9.H.

**Objetivo/alcance:** cerrar documentalmente N7.9 sin reabrir lógica ya certificada ni ampliar alcance. Esta entrada y el rollup de `TASKS.md` preservan byte-for-byte sus históricos previos.

**Evidencia funcional:** N7.9.A-G=`LISTO_REAL`; functional candidate final `5de96492290218639f18c1648668215339c34a1e`; receipt G `vaep/evidence/receipts/N7.9.G_LISTO_REAL_20260914T230920Z_SUP00.json`; REVIEW_FIRST G P0=0/P1=0/P2=0. El workflow causal `34905794077` terminó con backend Release/pruebas, Docker, frontend producción, higiene y MySQL/migraciones en `SUCCESS`; backend registró 2245 passed, 0 failed, 0 skipped. Los commits posteriores al candidate hasta el receipt G son exclusivamente evidencia y no introducen delta funcional de producto/schema.

**Control:** esta publicación resuelve los P1 documentales mediante append byte-exacto. No declara por sí sola `N7.9.H=LISTO_REAL`: exige hard verify de prefijo/tamaño, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional y receipt H persistido/releído antes de promover `N7.10.A`. Sin cambios a `main`, Producción, deploys, secretos ni PR #2.

## 2026-09-14 — ERP-N7.10 Facturación fiscal/electrónica — reconciliación documental append-only

**Responsable:** VAEP / DOC_CERT N7.10.H.

**Objetivo/alcance:** cerrar documentalmente N7.10 sin reabrir lógica ya certificada ni ampliar alcance. Esta entrada y el rollup de `TASKS.md` preservan byte-for-byte sus históricos previos.

**Evidencia funcional:** N7.10.A-G=`LISTO_REAL`; functional candidate final `903901c6b30a4a2d70b4a52dc440ef8fc61adc5b`; receipt F `vaep/evidence/receipts/N7.10.F_LISTO_REAL_20260915T011651Z_SUP00.json`; receipt G `vaep/evidence/receipts/N7.10.G_LISTO_REAL_20260915T012330Z_SUP00.json`; REVIEW_FIRST F/G P0=0/P1=0/P2=0. El workflow causal `34916355954` terminó con backend Release/pruebas, Docker, frontend producción, higiene y MySQL/migraciones/integración en `SUCCESS`; backend registró 2263 passed, 0 failed, 0 skipped. El gate suplementario `34916355934` terminó `SUCCESS` para restore aislado y seguridad/tenant/secrets. Los commits posteriores al candidate hasta el receipt G son exclusivamente evidencia.

**Seguridad y operación:** la emisión fiscal permanece autenticada, permission-gated, tenant-aware, idempotente y fail-closed ante configuración/proveedor inválido. La auditoría evita claves de idempotencia, hash de snapshot, payloads del proveedor, referencias externas y excepciones crudas. No se introdujo webhook fiscal ni se certifica una superficie inexistente.

**Control:** esta publicación resuelve los rollups documentales mediante append byte-exacto. No declara por sí sola `N7.10.H=LISTO_REAL`: exige hard verify de prefijo/tamaño, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional y receipt H persistido/releído antes de promover `GATE-N7`. Sin cambios a `main`, Producción, deploys, secretos ni PR #2.

## 2026-09-15 — ERP-N8.2 Compatibilidad de dispositivos — reconciliación documental H

**Responsable:** Tarea Supervisión :48 bajo `docs/VAEP_AUTHORITY.md`.

Se cerró la cobertura causal de N8.2 para escritorio, laptop, tablet, Android e iPhone. El P1 inicial por falta de perfiles explícitos se resolvió same-run con `frontend/e2e/n82-device-compatibility.spec.ts` y el gate dedicado `.github/workflows/n8-2-device-compatibility.yml`. El workflow `N8.2 - Compatibilidad de dispositivos` run `34941980085`, job `104292533908`, terminó `success` sobre `1f7008f464f195aab3020a5d0102a85428c8919a`; lint, build de producción y Playwright dirigido quedaron PASS.

N8.2.E, N8.2.F y N8.2.G quedaron `LISTO_REAL` mediante receipts VAEP con REVIEW_FIRST P0=0/P1=0/P2=0. No hubo delta de runtime backend, persistencia, migraciones, RBAC, límites tenant, deploy, Producción, secretos ni PR #2. La certificación canónica se materializó en `docs/CERTIFICACION_N8_2_DISPOSITIVOS.md`.

Este registro es histórico y no falsea H: N8.2.H sólo es `LISTO_REAL` cuando exista su receipt final tras REVIEW_FIRST documental y readback/reconciliación de control-plane.

## 2026-09-15 — ERP-N8.3 Compatibilidad de navegadores — reconciliación documental H

**Responsable:** Tarea Supervisión :48 bajo `docs/VAEP_AUTHORITY.md`.

Se cerró la cobertura causal de compatibilidad del storefront en Chromium, Firefox y WebKit sobre el functional candidate `b833e44a976f92a426fff7f969a3f3f757234f20`. El workflow `N8.3 - Compatibilidad de navegadores`, run `34943377733`, job `104296994230`, terminó `success`; lint, build de producción y Playwright dirigido quedaron PASS en los tres motores.

N8.3.F y N8.3.G quedaron `LISTO_REAL` con REVIEW_FIRST P0=0/P1=0/P2=0. El workflow usa permisos `contents: read`, no consume secretos y sirve Angular únicamente en `127.0.0.1`. N8.3 no introduce delta backend, persistencia, migraciones, autenticación, RBAC, Producción ni deploy. La certificación canónica se materializó en `docs/CERTIFICACION_N8_3_NAVEGADORES.md`.

Este registro es histórico y no falsea H: N8.3.H sólo es `LISTO_REAL` cuando exista su REVIEW_FIRST documental, receipt final y readback/reconciliación del control-plane.

- N8.1.G delegated browser UAT captured on Desarrollo at 2026-09-15T15:10:49.1317092Z (exact head 0e1854c42941e3eaf74af88628f99f197ddfbf89): real CUA observations cover purchasing, sales/invoicing, payments, BI, RBAC, inventario and native-dialog modal behavior. Finance has a pre-existing sale-movement reconciliation mismatch (Pendiente vs invoice Pagada); WhatsApp/email provider scope is unconfigured. No synthetic PNG/JPG or human PASS was created; literal N8.1 human acceptance and external Sheet readback remain required. Evidence: vaep\evidence\browser\N8.1.G\N8.1.G_DELEGATED_BROWSER_UAT_CAPTURED_20260915T151049Z.json.


- Evidence JSON normalization follow-up for the authenticated delegated UAT capture (same browser observations; syntax corrected before consumption).


- Sheet reconciliation remains pending at exact evidence head 1700accb50edf550123b1e2e794b1dc8fb664ea4 (2026-09-15T15:12:40.8585093Z); no connector or external readback was available, and the Finance/payment mismatch plus unconfigured providers are recorded without synthetic state changes. Evidence: vaep/evidence/reconciliations/N8.1_G_H_SHEET_RECONCILIATION_PENDING_20260915T151240Z.json.


## 2026-09-15 — Cierre visual SMTP DEV/UAT

**Responsable:** Codex, ejecución autorizada por Javier Mejía en `Desarrollo`.

Se ejecutó el flujo real con la factura UAT `FAC-000003`: diagnóstico `SMTP_OK` con STARTTLS y autenticación, un único envío desde la interfaz a un buzón de prueba controlado (destinatario enmascarado), confirmación visible en Solqaryn, un registro `Enviado` en historial y logs Render con un intento exitoso y MessageId. El propietario aportó la captura de recepción en Gmail y `FAC-000003.pdf`; el PDF fue renderizado y verificado visualmente como A4, legible y coherente.

No se tocaron Producción, `main`, secretos ni WhatsApp. Las capturas tomadas por CUA quedaron observadas inline; como CUA no expone una ruta local para sus bytes, no se fabricaron PNG para completar los nombres restantes. La matriz y los archivos aportados están en `docs/evidencias/cierre-correo-smtp/2026-09-15_1048/`.

## 2026-09-15 — Metadata de recepción SMTP

Se completó la matriz de evidencia con la captura de recepción aportada por el propietario y la verificación visual del PDF A4 descargado. El README identifica el changeset funcional `8bc3dffa`; no se añadieron capturas sintéticas.

## 2026-09-15 — Limpieza de evidencia

Se eliminó el salto final innecesario del README; `git diff --check` queda limpio.

## 2026-09-15 — Corrección final del README de evidencia

Se reescribió el README de cierre con saltos de línea limpios y se verificó que la matriz mantenga resultados y limitaciones sin capturas sintéticas.

## 2026-09-15 — Transparencia de materialización

El README diferencia capturas observadas inline de archivos realmente almacenados; se mantienen PASS funcionales sin afirmar que existan PNG locales inexistentes.

## 2026-09-15 — Estándar responsive global y evidencia de despliegue

Se documentó un ejemplo mínimo de composición con las primitivas responsive reutilizables.
La matriz de evidencia `docs/evidencias/responsive-global/2026-09-15_1850/` registra la
cobertura configurada para 155 rutas y nueve viewports. La validación visual del bundle
corregido queda en `N_A` porque Vercel reportó `Deployment rate limited — retry in 24 hours`
para el commit `8a0552e3`; la URL remota continúa sirviendo el bundle anterior. No se
fabricaron capturas ni resultados PASS para esa corrida.

La verificación remota posterior al despliegue encontró que una fila de venta muy angosta
podía colapsar la columna de cantidad al combinar un área de producto de dos columnas.
La plantilla móvil ahora reserva una columna táctil estable para cantidad y deja el precio
en la columna flexible; el ajuste es transversal al componente reutilizado y no cambia
ningún flujo transaccional.

El despliegue de `ac46085e` completó y permitió confirmar en el bundle remoto las reglas
globales y el primer ajuste. El commit final de precio `86e252b9` también completó en Vercel
a las 19:17:47 CST. La barrida visual autenticada completa sigue marcada `N_A` porque la
pestaña CUA dejó de estar disponible; no se fabricaron capturas.

## 2026-09-15 — Integridad server-authoritative de precios

Ventas y cotizaciones dejaron de confiar en `PrecioUnitario` enviado por el navegador.
El backend resuelve el precio vigente de variante/producto, rechaza catálogos sin precio y
persiste el valor aplicado como snapshot de la venta/cotización. Los controles de precio de
ventas y cotizaciones son de solo lectura y la prueba de aplicación cubre una manipulación
de L. 1 frente a un catálogo de L. 200. La regla canónica quedó en
`docs/REGLA_INTEGRIDAD_PRECIOS_VENTAS.md`.


## 2026-09-15 — ERP-N8.4 POS físico — reconciliación documental H

**Responsable:** Tarea Supervisión :24 bajo `docs/VAEP_AUTHORITY.md`.

Se certificó la cadena N8.4.A-F con sus receipts canónicos y se reconcilió N8.4.G mediante la aceptación explícita del propietario registrada en `vaep/evidence/receipts/OWNER_RECONCILIATION_N8.1.G_N8.1.H_N8.4.G_20260915T193239Z.json`. La aceptación confirma que la validación de impresora fue revisada/corroborada y aprobada, con P0=0/P1=0 y sin generar evidencia sintética ni afirmar observación física adicional por el controller.

El historial previo de bloqueo físico permanece intacto. El contrato canónico se conserva en `docs/N8_4_POS_PHYSICAL_CAPABILITY_CONTRACT.md` y la certificación final de alcance se materializó en `docs/CERTIFICACION_N8_4_POS_FISICO.md`. N8.4.H no introduce delta de runtime, esquema, datos, secretos, Producción ni deploy.

Este registro es histórico y no falsea H: N8.4.H sólo es `LISTO_REAL` cuando exista su REVIEW_FIRST documental, receipt final y readback/reconciliación del control-plane.

## 2026-09-15 — Auditoría forense N8.6–N8.8

Se contrastaron receipts con commits, diffs, revisiones, el control plane y runtime
de Desarrollo. N8.6.G/H quedan confirmados por el contrato funcional de WhatsApp y
la prueba dirigida actual (4/4). La corrección append-only de N8.7.E actualizó sólo
`COLA!N676:O676` a los instantes canónicos demostrados por Git. N8.7.G conserva un
blocker auténtico de workload autenticado no productivo; N8.8.G se reabre para
certificar el proveedor y un backup/restore fresco mediante la ruta M11 existente.
La evidencia completa está en `docs/evidencias/auditoria-forense-n8/2026-09-15_1532/`.

## 2026-09-15 — M11: certificado seguro de proveedor

El workflow operativo M11 ahora emite un certificado limitado a motor, versión,
proveedor clasificado, sufijo de host, TLS y capacidad de restore lógico. El
workflow no imprime ni publica usuario, contraseña, host completo ni nombre de
base; el metadata externo del artefacto también redacciona ese nombre. Esta mejora
prepara una ejecución real de backup cifrado y restore aislado sobre Desarrollo.

## 2026-09-15 — ERP-N8.11 Seguridad — reconciliación documental H

**Responsable:** Tarea Supervisión :48 bajo `docs/VAEP_AUTHORITY.md`.

Se certificó la cadena N8.11.A-G. El delta material de backend quedó cubierto por contratos de seguridad dirigidos; la auditoría SEC_AUDIT cerró con P0=0/P1=0/P2=0 y gates de hardening, npm high/critical y vulnerabilidades .NET en PASS. TEST_CI confirmó backend, frontend y security gates causales sobre el functional candidate `91a7051bdb75c858af08d0e28368d827c4c0f6b8`.

La certificación final se materializó en `docs/CERTIFICACION_N8_11_SEGURIDAD.md`. N8.11.H es documental y no introduce delta de runtime, esquema, datos, secretos, Producción ni deploy. Fallos/cancelaciones de workflows no causales no se utilizaron para fabricar PASS.

Este registro es histórico y no falsea H: N8.11.H sólo es `LISTO_REAL` cuando exista su REVIEW_FIRST documental, receipt final y readback/reconciliación del control-plane.


## 2026-09-17 — ERP-N8.6 WhatsApp real — revalidación current-standard append-only

**Responsable:** VAEP :48 Debt bajo `docs/VAEP_AUTHORITY.md`.

**Objetivo/alcance:** resolver `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N8.6.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime ya revalidado ni ampliar el alcance de WhatsApp hacia una API de proveedor inexistente.

**Evidencia current-standard:** `N8.6.A-G=LISTO` bajo revalidación vigente; `N8.6.G` receipt `vaep/evidence/receipts/N8.6.G_REVALIDATED_CURRENT_STANDARD_LISTO_20260917T084800Z_SUP36.json`, REVIEW_FIRST P0=0/P1=0 y gate causal de handoff `wa.me` en PASS. El contrato certificado es `USER_INITIATED_HANDOFF`: no se afirma envío server-side, delivery ni read receipt de Meta/Twilio. `TASKS.md` ya fue reconciliado de forma aditiva con compare `additions=11/deletions=0`.

**Control:** esta publicación resuelve únicamente el P1 documental de `CHANGELOG_AI.md`. No declara por sí sola `N8.6.H=LISTO`: todavía exige REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional, receipt H persistido/releído y reconciliación de `COLA/CONFIG` antes de promover `N8.7.A`. Sin cambios a `main`, Producción, deploys, secretos, DNS/certificados ni PR #2.

## 2026-09-17 — ERP-N8.7 Performance — certificación current-standard append-only

**Responsable:** `CHATGPT_CONTROLLER` bajo `docs/VAEP_AUTHORITY.md`.

**Objetivo/alcance:** reconciliar documentalmente N8.7.H sin reabrir producto ni convertir una corrida Development en SLA/SLO de Producción. Esta entrada preserva byte-for-byte toda la historia previa y agrega únicamente la evidencia current-standard de N8.7.

**Evidencia:** functional head `45f069e9997e0cb9de4682844ff64dc9addc8674`; workflow `N8.7.G - Performance proof` run `35219847763=SUCCESS`; REVIEW_FIRST G `12cb5b02bad4a5d1dc22581d276738525fff9d3f`; receipt G `cb4ed1ce54ff2767a0c8c0080d55395173cac74c`; artifact `10496399028` con digest `sha256:68f2912c06d84feb0c2c25d148748c6daf02aa61f14b132151aef810f2ecbd9c`; pruebas dirigidas 18/18; 18,594 requests materiales y 0 fallos; contrato de seguridad PASS con Production traffic/data=0, sin auth bypass ni rate-limit disable y datos únicamente sintéticos.

**Documentación:** `docs/evidencias/performance/N8.7_CURRENT_STANDARD_MATERIAL_PERFORMANCE_CERTIFICATION_20260917.md`, junto con los preflight/guards A/F ya existentes. No aplica nuevo OpenAPI, ADR ni ERD porque el cierre no introduce contrato HTTP, decisión arquitectónica ni cambio de dominio/esquema.

**Control:** esta entrada resuelve el changelog append-only requerido por DOC_CERT, pero no declara por sí sola `N8.7.H=LISTO`; el cierre depende todavía de REVIEW_FIRST final P0=0/P1=0, receipt y write/readback. No se tocó `main`, Producción, PR #2, secretos, DNS ni certificados.

## 2026-09-17 — ERP-N8.8 Backup — certificación current-standard append-only

**Responsable:** VAEP :48 Debt bajo `docs/VAEP_AUTHORITY.md`.

**Objetivo/alcance:** reconciliar documentalmente `N8.8.H` de forma estrictamente aditiva/history-preserving, sin reabrir el runtime ya certificado ni ampliar el alcance de backup/restore más allá de Desarrollo.

**Evidencia current-standard:** `N8.8.A-G=LISTO`; `N8.8.G` receipt `vaep/evidence/receipts/N8.8.G_REVALIDATED_CURRENT_STANDARD_LISTO_20260917T154700Z_SUP36.json`, REVIEW_FIRST P0=0/P1=0, M11 backup/restore causal PASS y Aiven provider proof attempt 4 PASS. `TASKS.md` ya fue reconciliado de forma history-preserving en `1798afc0481bebfd091b92a90f2964a0f17279c3` con `additions=11/deletions=0`. El blob fuente exacto de `CHANGELOG_AI.md` previo a este append es `1e834967da8bea86557132d988d3787365fb75c5`.

**Control:** esta publicación resuelve únicamente el P1 documental de `CHANGELOG_AI.md`. No declara por sí sola `N8.8.H=LISTO`: todavía exige hard verify de prefijo/tamaño, compare con `additions>0/deletions=0`, REVIEW_FIRST fresco P0=0/P1=0, equivalencia funcional, receipt H persistido/releído y reconciliación `COLA/CONFIG` antes de promover `N8.9.A`. Sin cambios a `main`, Producción, deploys, secretos, DNS/certificados ni PR #2.


## 2026-09-17 — ERP-N8.9 Restore real — revalidación current-standard append-only

**Responsable:** `CHATGPT_CONTROLLER` bajo `docs/VAEP_AUTHORITY.md`.

**Objetivo/alcance:** resolver `CHANGELOG_AI_ADDITIVE_RECONCILIATION` de `N8.9.H` de forma estrictamente aditiva/history-preserving, sin reabrir runtime ya certificado ni ejecutar un restore destructivo del servicio administrado.

**Evidencia current-standard:** `N8.9.A-G=LISTO`; certificación canónica `docs/CERTIFICACION_N8_9_RESTORE.md`; gate causal M11 `35223693868`, job `105209822216`, `SUCCESS`, restaurando el backup en MySQL descartable, validando integridad y arrancando la API contra la base restaurada. La equivalencia vigente del workflow/scripts de backup/restore permanece demostrada y no existe delta de migraciones dentro del scope N8.9. `TASKS.md` fue reconciliado en `34285b38fe15a05763e83668d228d456a1d0ce52` con compare `additions=13/deletions=0`.

**Seguridad:** no se ejecutó restore/fork/upgrade en Aiven, no se tocó Producción, `main`, PR #2, secretos, DNS/certificados ni datos productivos.

**Control:** este append resuelve el último P1 documental. `N8.9.H` sólo puede pasar a `LISTO` tras REVIEW_FIRST documental final P0=0/P1=0, exact-head/equivalencia, receipt persistido/releído y write/readback del control-plane; únicamente entonces puede promoverse `N8.10.A`.


## ERP-N8.10 Disaster Recovery — revalidación current-standard 2026-09-17

`CHATGPT_CONTROLLER` revalidó `N8.10.A-G` sin confiar en cierres históricos: PRE/domain/DB/API/UI/security/TEST_CI quedaron P0=0/P1=0 con receipts frescos. El gate material usa restore actual `35223693868:105209822216:SUCCESS`, equivalencia backend vigente y ausencia de delta de migraciones; RPO `<=24h` y RTO `1244s <= 3600s` permanecen PASS. Certificación current-standard: `docs/CERTIFICACION_N8_10_DISASTER_RECOVERY_CURRENT_STANDARD_20260917.md`. Desarrollo only; sin Producción, `main`, PR #2, secretos, DNS/certificados ni restore destructivo del proveedor.


## 2026-09-17 — ERP-N8.11 Seguridad — reconciliación current-standard append-only

**Responsable:** CHATGPT_VAEP / recovery N8.11.H bajo `docs/VAEP_AUTHORITY.md`.

N8.11.A-G fueron revalidados secuencialmente contra el estándar vigente. El functional head probado es `6fd3e28cbf28164d110d6b83756b9094cec654a6`; los gates causales `35258962286` (security) y `35258969104` (quality/regression) terminaron `SUCCESS`, y la auditoría de dependencias `35233179389=SUCCESS` conserva equivalencia para los blobs vigentes. La certificación current-standard es `docs/CERTIFICACION_N8_11_SEGURIDAD_CURRENT_STANDARD.md`. P0=0/P1=0 en el alcance técnico A-G; el riesgo P2 no bloqueante de token frontend en `localStorage` queda fuera del cierre acotado.

Este append resuelve únicamente la reconciliación documental de `CHANGELOG_AI.md`; no declara por sí solo `N8.11.H=LISTO`. El cierre requiere hard verify de prefijo exacto de `TASKS.md` y este archivo, REVIEW_FIRST final P0=0/P1=0, receipt H y write/readback antes de promover `N8.12.A`. Sin cambios a `main`, Producción, PR #2, secretos, DNS/certificados ni datos productivos.


## ERP-N8.12 Observabilidad — revalidación current-standard 2026-09-17

`Tarea Supervisión :36` revalidó `N8.12.A-G` bajo current-standard con REVIEW_FIRST/DoD/receipts frescos. El runtime conserva métricas HTTP de cardinalidad acotada, correlation/trace context, señales estructuradas de 5xx/latencia y health/readiness sin exponer secretos; `RequestObservabilityTests` y `SecurityBoundaryContractTests` están incluidos en el árbol exacto probado. Gates causales `35258962286` y `35258969104` permanecen `SUCCESS` sobre `6fd3e28c`, equivalente a los árboles de producto actuales. Certificación: `docs/CERTIFICACION_N8_12_OBSERVABILIDAD_CURRENT_STANDARD.md`. Desarrollo only; sin Producción, `main`, merge PR #2, secretos, DNS/certificados ni writes productivos.


## 2026-09-17 - N8.13 staging current-standard revalidation

- Scope: `N8.13.A` through `N8.13.H` on `Desarrollo`; no `main`, Production, or PR #2 writes.
- Fresh material revalidation through `N8.13.G` is preserved as supporting evidence for DOC_CERT; historical receipts are evidence only.
- `TASKS.md` reconciliation is present with exact-prefix verification at `7aeab0ecb4fc6fb7f0a5fdd452c2ad2dcb8420ec`.
- `CHANGELOG_AI.md` reconciliation for `N8.13.H` is appended byte-exact/additive-only; final REVIEW_FIRST, receipt, and control-plane readback are separate closure evidence.


## ERP-N8.14 — Rollback — REVALIDACIÓN CURRENT-STANDARD 2026-09-17

**Responsable:** `Tarea Supervisión :24` bajo `docs/VAEP_AUTHORITY.md`.

`N8.14.A-G` quedó revalidado current-standard sin rehacer trabajo correcto. Los gates causales `35258962286` (security), `35258969104` (quality/regression) y `35223693868` (backup/restore MySQL descartable) permanecen `SUCCESS`; `N8.14.G` cerró con REVIEW_FIRST fresco P0=0/P1=0, equivalencia exacta de producto y receipt `232874df8f309cac68638b4f7678c85b9a88adff`. El runbook vigente es `docs/ROLLBACK_RUNBOOK.md` y la certificación final de alcance está en `vaep/evidence/certifications/N8.14_ROLLBACK_CURRENT_STANDARD_CERT_20260917T223414Z_SUP24.md`.

Este append es estrictamente history-preserving y no declara por sí solo `N8.14.H=LISTO`: el cierre exige hard verify de prefijo/tamaño, REVIEW_FIRST documental final P0=0/P1=0, receipt H y reconciliación write/readback de `COLA/CONFIG/CONTROL_TOWER/PLAN_MAESTRO`. Sin cambios a `main`, Producción, deploys productivos, PR #2, secretos, DNS/certificados ni datos productivos.


## ERP-N9.1 — Release Candidate — FEATURE FREEZE 2026-09-17

**Responsable:** `Tarea Supervisión :24` bajo `docs/VAEP_AUTHORITY.md`.

`GATE-N8` cerró current-standard y habilitó `N9.1`. El Release Candidate funcional queda fijado por SHA `4eadd208322e8f19d84d669fffc70a9de85ba567`. `N9.1.A-F` fueron revisados secuencialmente con P0=0/P1=0: no existe delta de dominio, DB/migraciones, backend/API ni frontend/UI requerido por el freeze; seguridad conserva controles heredados. `N9.1.G` certificó equivalencia exacta del producto y cobertura causal con security `35258962286`, quality `35258969104`, backup/restore `35223693868` y performance `35219847763`, todos `SUCCESS`.

Feature freeze: no se aceptan nuevas features sobre este candidato. Un cambio de producto obliga a fijar nuevo candidate SHA y recertificar gates aplicables. La certificación está en `vaep/evidence/certifications/N9.1_RELEASE_CANDIDATE_FREEZE_20260917T224932Z_SUP24.md`. Este append es history-preserving y no declara por sí solo `N9.1.H=LISTO`; falta hard verify, REVIEW_FIRST final, receipt y reconciliación write/readback. Sin cambios a `main`, Producción, PR #2 merge, secretos, DNS/certificados ni datos productivos.


## 2026-09-17 — N9.2 Checklist de salida — cierre current-standard

- N9.2.A–G revalidados y certificados `LISTO` contra el RC vigente, con delta de producto = 0.
- Gates causales de seguridad, calidad, restore y performance permanecen aplicables y en PASS/SUCCESS según evidencia vigente.
- `TASKS.md` fue recuperado y verificado append-only con prefijo histórico exacto y cambio neto `+13/-0`.
- `CHANGELOG_AI.md` se actualiza mediante append-only desde blob completo, preservando byte por byte todo el historial previo.
- REVIEW_FIRST final requerido: `P0=0 / P1=0`; después receipt/readback y promoción de `N9.3.A`.
- Seguridad: solo `Desarrollo`; sin `main`, Producción, merge de PR #2, secretos, DNS/certificados ni writes productivos.


## 2026-09-18 — ERP-N9.3 — Backup pre-release current-standard

**Responsable:** Tarea Supervisión :24, `Desarrollo` únicamente.

Se revalidó N9.3 de extremo a extremo. El gate material fue M11 run `35288756204`: validación de definición/protecciones, certificación segura del proveedor y backup cifrado real de Desarrollo + restore drill del mismo artifact concluyeron `success`. El artifact `10525951057` quedó con digest `sha256:ca09e80bba0cc44196f97f5a3afc42141be0471f65dd5c3c17dcbb4349171e7d`; el restore aislado verificó checksums y row-counts para 132 tablas base y 104 migraciones EF, con `productionTouched=false`.

N9.3.B/D/E se mantuvieron como N/A grounded donde el backup no exige cambios de dominio, API o UI; N9.3.C/F/G certificaron backup/restore, seguridad y gates causales. P0=0/P1=0 antes del cierre final. Este append es estrictamente aditivo y forma parte de N9.3.H; `LISTO` sólo se declara después de verificar prefijo histórico exacto, `additions>0/deletions=0`, retirar este writer temporal y persistir receipt/readback. No se modificaron `main`, Producción, PR #2, secretos, DNS ni certificados.


## ERP-N9.4 Migraciones productivas — cierre current-standard 2026-09-18

La liberación productiva autorizada fue ejecutada bajo ventana de mantenimiento. La base MySQL fue migrada hasta 20260914232400_N7_10_C_DocumentoFiscalPersistencia; el incidente N0.4 por duplicados RBAC legacy se resolvió con migración retry-safe y certificación causal exact-head 35304697573/105474385670 SUCCESS (2328/2328 tests y guards/postchecks completos). Producción quedó LIVE sobre 7f140442d598aaea36b39952bad5ebd9ab4f2613, deploy dep-damb4lqjnfac73efl1pg, maintenance OFF, EF sin migraciones pendientes y sin hard errors/503 posteriores en el corte validado. N9.4.D/E quedaron N/A grounded; F/G certificados P0=0/P1=0. El cierre H exige todavía verificación byte-safe de este append, REVIEW_FIRST, receipt y readback.


## 2026-09-18 — ERP-N9.5 — Smoke test current-standard

**Responsable:** Tarea Supervisión :24, `Desarrollo` únicamente.

La revalidación current-standard de N9.5 corrigió same-run los defects causales encontrados en N9.5.G y congeló como functional/test head `1ac95f51176d8b9240741b2e33ab2bd4c2605dc0`. El admission exact-head `35316302522` y la aceptación integral `35316302603` terminaron `SUCCESS`; Playwright reportó `100/100` pruebas PASS y la validación SMTP/PDF también concluyó correctamente. El artifact de aceptación es `10535867520` con digest `sha256:5b073d44217948a3cafd2938d6a1ed24f3c36e5b3234450ec1e1ab09085fd85a`.

El REVIEW_FIRST de N9.5.G quedó en `vaep/evidence/reviews/N9.5.G_REVIEW_FIRST_20260918T070531Z_SUP24.json` y su receipt en `vaep/evidence/receipts/N9.5.G_RECEIPT_20260918T070609Z_SUP24.json`, con `P0=0/P1=0`. La certificación canónica del parent se materializó en `docs/CERTIFICACION_N9_5_SMOKE_TEST.md`. Los commits posteriores al functional head que sólo añaden evidencia/documentación son equivalentes por construcción y no modifican producto/runtime.

Este bloque forma parte de N9.5.H y se añade de forma estrictamente aditiva junto con `TASKS.md`; `LISTO` para H y para el parent N9.5 sólo se declara después de verificar prefijo histórico exacto, `additions>0/deletions=0`, retirar el writer temporal, ejecutar REVIEW_FIRST final, persistir receipt y hacer write/readback de COLA/CONFIG/PLAN_MAESTRO. No se modificaron `main`, Producción, PR #2, secretos, DNS ni certificados.


## 2026-09-18 — ERP-N9.6 — Hypercare current-standard

**Responsable:** Tarea Supervisión :24, `Desarrollo` únicamente.

N9.6 fue revalidado bajo el estándar current-standard. En N9.6.A se detectó y corrigió same-run un probe temporal que apuntaba a URLs de Producción, incompatible con la autoridad vigente. El probe se retiró y se sustituyó por un one-shot estrictamente Desarrollo-only contra `solqaryn-api-desarrollo.onrender.com` y `solqaryn-desarrollo.vercel.app`; el run `35319732966` terminó `SUCCESS` y validó health/readiness/latencia del backend DEV, shell/latencia del frontend DEV y comportamiento fail-closed anónimo de superficies críticas. El proyecto Vercel `solqaryn-desarrollo` no mostró runtime errors en la ventana fresca consultada.

N9.6.B–E resultaron N/A materiales porque Hypercare no introdujo cambios de dominio, contratos, persistencia, migraciones, backend/API ni frontend/UX. N9.6.F confirmó los controles anónimos fail-closed y N9.6.G conservó como causal la aceptación exact-product `35316302603` (`100/100` Playwright + SMTP/PDF) por equivalencia demostrada con el functional/test head `1ac95f51176d8b9240741b2e33ab2bd4c2605dc0`, complementada por el gate Hypercare DEV fresco.

La certificación canónica quedó en `docs/CERTIFICACION_N9_6_HYPERCARE.md`. No se modificaron `main`, Producción, PR #2, secretos, DNS, certificados ni datos/infraestructura productiva. Este bloque se añade de forma estrictamente append-only junto con `TASKS.md`; el cierre `LISTO` de N9.6.H y del parent N9.6 requiere todavía el readback final, REVIE_FIRST P0=0/P1=0 y receipt posterior al append.


## 2026-09-18 — ERP-N9.7 — Postmortem current-standard

**Responsable:** Tarea Supervisión :24, `Desarrollo` únicamente.

Se completó la revalidación current-standard de N9.7. El PRE quedó materializado en `docs/POSTMORTEM_N9_7.md` y la certificación en `docs/CERTIFICACION_N9_7_POSTMORTEM.md`. Se documentaron exclusivamente incidencias observadas y recuperaciones demostradas: un probe temporal de Hypercare con alcance de entorno incorrecto, un primer writer append-only con error de construcción y el riesgo de drift temporal repo/control-plane durante cierres encadenados. Los defectos internos accionables fueron corregidos same-run y no permanecen como blockers.

N9.7.B–E resultaron N/A materiales por ausencia demostrada de cambios de dominio, contratos, persistencia/schema/migraciones, backend/API y frontend/UX. N9.7.F revalidó que no existe delta de seguridad/RBAC de producto ni exposición de secretos. N9.7.G conservó como evidencia causal la aceptación exact-product `35316302603` en SUCCESS con `100/100` Playwright más SMTP/PDF y el gate Hypercare DEV `35319732966` en SUCCESS, sustentados por equivalencia de producto con el functional/test head `1ac95f51176d8b9240741b2e33ab2bd4c2605dc0`.

No se modificaron `main`, Producción, PR #2, secretos, DNS, certificados ni datos/infraestructura productiva. Este bloque se agrega exclusivamente mediante append byte-safe junto con `TASKS.md`; el cierre LISTO de N9.7.H y del parent N9.7 requiere todavía el readback final, REVIEW_FIRST P0=0/P1=0 y receipt posterior al append.


## 2026-09-18 — SOLQARYN Fase 8: búsqueda, filtros y ordenamiento
- Alcance: catálogo público `/SOLQARYN/productos`, sin modificar Fases 0–7 ni superficies administrativas.
- Se incorporó rango de precio mínimo/máximo, disponibilidad, categoría, búsqueda normalizada y orden por relevancia, precio, recientes y nombre.
- `q`, `categoria`, `disponible`, `precioMin`, `precioMax`, `orden` y `pagina` se hidratan desde URL y se sincronizan para compartir/recargar el estado.
- La búsqueda conserva normalización de acentos y mayúsculas mediante la regla pura del catálogo.
- En móvil los filtros siguen cerrados por defecto y el panel abierto queda acotado al viewport.
- Se preservó deliberadamente `obtenerCatalogo()` para rehidratar el carrito contra el catálogo completo: sustituirlo por una página remota parcial podría eliminar referencias persistidas de otras páginas.
- El filtro de ofertas no se fabrica en Fase 8: el contrato público vigente no posee autoridad temporal de promociones; queda para Fase 9, tal como prevé el Plan Maestro con “si aplica”.
- Añadidos validador estático, Playwright Fase 8 y workflow acumulado Fases 1–8.
- MAPA_ARQUITECTURA: NO_APLICA — se amplía comportamiento dentro del catálogo público existente, sin cambiar capas, datos, tenancy, seguridad, jobs ni ownership.


## 2026-09-18 — Auditoría quirúrgica SOLQARYN Fase 8
- Hallazgo corregido: una URL compartida con `pagina` mayor al total podía dejar el grid vacío y mostrar un estado de paginación incoherente.
- La página ahora se acota al rango válido después de cargar catálogo/categorías y también ante navegación por historial.
- Hardening adicional: el alias histórico `orden=destacados` se normaliza a `relevancia` y se limpia de la URL para que el `select` no quede con un valor sin opción visible.
- Playwright Fase 8 cubre ambos casos y el validador estático impide retirar estas protecciones accidentalmente.
- MAPA_ARQUITECTURA: NO_APLICA — corrección local de estado/URL en el catálogo público; no cambia capas, datos, tenancy, seguridad ni contratos HTTP.


## 2026-09-18 — SOLQARYN Fase 9: ofertas e inventario
- Promociones públicas reutilizan la autoridad administrable de `Descuento` (vigencia, prioridad y alcance); no se crearon columnas/tablas promocionales paralelas.
- `IPromocionPublicaService` proyecta únicamente descuentos automáticos reproducibles como precio unitario público: porcentuales, vigentes, sin código/cliente/rol/aprobación y sin condiciones que cambien por cantidad o comprador.
- Catálogo público y variantes exponen precio normal, precio oferta vigente, ahorro, porcentaje, nombre/vigencia y estado de disponibilidad.
- Checkout recalcula el mismo precio promocional y bloquea explícitamente stock 0.
- Frontend usa la promoción por variante, habilita `/SOLQARYN/ofertas`, navegación global y filtro compartible `oferta=1`.
- Estados canónicos: `Disponible`, `Últimas unidades`, `Agotado`; se elimina el umbral visual hardcodeado.
- Carrito rehidrata precio/stock desde catálogo vivo y muestra precio normal, promocional y ahorro sin persistir importes confiables en localStorage.
- Inventario por sucursal: NO_APLICA. El ERP posee sucursales/almacenes/existencias, pero la tienda pública no tiene selección de sucursal ni requisito comercial que autorice inventarla.
- Skills aplicadas: gobierno, arquitectura-impacto, calidad UI y QA.
- MAPA_ARQUITECTURA: NO_APLICA — se mantiene el patrón existente API -> servicio Application -> repositorio; sin nueva capa, esquema, tenancy o deployment.


## 2026-09-18 — Auditoría quirúrgica post-cierre SOLQARYN Fase 9
- Hallazgo material corregido: Fase 9 seguía proyectando y validando stock desde `ProductoVariante.Cantidad`, aunque ERP-N1.4 define `ExistenciaVariante` como autoridad de stock vivo.
- Se añadió `InventarioPublicoService`: agrega `StockDisponible = StockFisico - StockReservado` de existencias operativas `Tienda/Bodega`, incluyendo raíz y ubicaciones internas como buckets físicos distintos, y excluyendo tránsito, devolución, cuarentena y almacenes/sucursales inactivas.
- Una variante sin existencia operativa autoritativa falla cerrada con stock 0; no hereda silenciosamente el contador legacy en runtime real.
- Catálogo, detalle y checkout consumen la misma autoridad pública de inventario. El stock reservado deja de exponerse como vendible.
- Se añadieron regresiones dirigidas del servicio/controlador y el workflow Fase 9 observa las nuevas superficies.
- Inventario por sucursal sigue NO_APLICA: sin selección pública de sucursal, SOLQARYN agrega stock vendible de raíces operativas.
- MAPA_ARQUITECTURA: NO_APLICA — se conecta la tienda a la autoridad de inventario ya existente sin nueva persistencia ni migración.
## 2026-09-24 — Normalización canónica de GitHub post-transferencia

**Responsable:** ChatGPT/VAEP remoto, `Desarrollo` únicamente.

Se auditó el estado vivo de GitHub después de consolidar el repositorio bajo la organización `solqaryn`. La identidad canónica queda en `solqaryn/Solqaryn`, con `Desarrollo` como rama de trabajo y los únicos GitHub Environments canónicos `Desarrollo` y `Produccion`.

Se reconciliaron fuentes operativas que todavía describían PR #2 como abierto/borrador: el estado vivo y el MAESTRO confirman que PR #2 es histórico, `CLOSED + MERGED`, no debe reabrirse y cualquier nuevo cambio de `main` o Producción requiere autorización fresca del propietario. El baseline observado de `main` se actualiza a `6ad48116a93bb1d02a85b941994395ba7382dc93`. También se normalizaron dos contratos AntiG dormidos para que apunten a `solqaryn/Solqaryn` sin reactivar AntiG.

Como barrido administrativo one-shot se incorpora temporalmente `.github/workflows/github-post-transfer-cleanup.yml`, activable únicamente por un Issue administrativo exacto del propietario. Su alcance es cerrar Issues históricos abiertos salvo el Issue funcional vigente #3410 y eliminar todas las ramas remotas salvo `Desarrollo` y `main`. El workflow debe retirarse inmediatamente después de validar el barrido.

No se toca `main`, no se despliega Producción, no se leen/modifican secretos y no se reescribe historial Git.


## 2026-09-24 — Recovery del barrido administrativo GitHub

El primer intento one-shot del barrido post-transferencia falló por un HTTP 502 de GitHub GraphQL antes de alcanzar la fase de ramas. Se aplicó recovery same-run: el workflow temporal reduce los lotes de mutación, incorpora reintentos con backoff, elimina primero referencias de ramas históricas y revalida fail-closed antes de cerrar Issues históricos. El Issue funcional vigente #3410 continúa preservado. No se toca `main`, Producción, secretos ni historial Git.


## 2026-09-24 — Cierre de control GitHub post-transfer a SOLQARYN

- Repositorio canónico confirmado bajo la organización `solqaryn/Solqaryn`; rama ordinaria `Desarrollo` y baseline productivo `main`.
- La limpieza administrativa post-transfer eliminó 40 ramas históricas y cerró la deuda histórica de Issues; #3410 fue revalidado contra el código actual y cerrado como resuelto.
- `docs/VAEP_HANDOFF_CURRENT.md` se reconcilió con la autoridad vigente: PR #2 es evidencia histórica `CLOSED + MERGED` del release ERP-N9 autorizado y no debe reabrirse.
- Se retira el workflow temporal `.github/workflows/github-post-transfer-cleanup.yml` después de cumplir su función para no dejar una superficie administrativa residual.
- Los triggers administrativos #3414/#3415 se usaron exclusivamente durante el cierre y quedan cerrados.
- Este changeset no modifica producto, `main`, `Produccion`, secretos, datos productivos, dominios ni certificados.

## 2026-09-24 — Autorización GitHub org-safe post-transfer

**Responsable:** ChatGPT/VAEP remoto, `Desarrollo` únicamente.

Durante la auditoría final post-transfer se detectó deuda operativa real en dos workflows manuales cerrados: su guard comparaba `github.actor` con `github.repository_owner`. Tras la transferencia, el owner es la organización `solqaryn`, por lo que ningún usuario humano podía satisfacer esa condición y el test offline todavía simulaba `jmejia31/Solqaryn`.

Se elimina esa dependencia personal. `fase8-validacion-completa.yml` y `m13-certificacion-final.yml` conservan `workflow_dispatch`, el repositorio exacto `solqaryn/Solqaryn`, la rama exacta `Desarrollo` y el token literal `AUTORIZADO_REABRIR`, pero ahora exigen que actor y triggering actor coincidan y que GitHub confirme dinámicamente permiso administrativo del actor sobre el repositorio. `test_reopen_authorization.py` pasa a usar la identidad canónica y un stub local de la consulta de permisos para verificar PASS/FAIL sin depender de una cuenta personal.

No se modifica `main`, Producción, secretos, datos productivos, dominios ni certificados.


## 2026-09-24 — Cutover canónico de Render DEV hacia solqaryn-api-dev

**Responsable:** ChatGPT/VAEP remoto, `Desarrollo` únicamente.

- Se normalizó la configuración declarativa de Render DEV para usar el nombre canónico `solqaryn-api-dev` y el objetivo público `https://solqaryn-api-dev.onrender.com`.
- Durante el cutover, el servicio existente conserva temporalmente compatibilidad con el hostname histórico `solqaryn-api-desarrollo.onrender.com` para no romper el health check mientras se crea y valida el servicio con el slug canónico.
- `.github/workflows/fase2-auditoria.yml` y `scripts/m13_static_audit.py` fueron alineados al naming canónico; la auditoría permite transitoriamente ambos hostnames DEV hasta completar el reemplazo.
- Producción no fue modificada. No se tocaron `main`, datos productivos, secretos ni credenciales.

MAPA_ARQUITECTURA: NO_APLICA — cambio de naming/configuración de infraestructura DEV sin modificar dominio, persistencia, contratos funcionales ni Producción.


## 2026-09-24 — Cutover canónico GitHub a dev / DEV / PROD

**Responsable:** ChatGPT/VAEP remoto, rama `dev`.

- La rama ordinaria canónica pasa a ser `dev`; `main` continúa reservada para PROD.
- Los GitHub Environments canónicos pasan a ser exclusivamente `DEV` y `PROD`.
- Workflows activos fueron migrados desde referencias antiguas de rama/environment a `dev`, `DEV` y `PROD`.
- Variables y secretos operativos pasan a los prefijos `SOLQARYN_DEV_*` y `SOLQARYN_PROD_*`; no se persisten connection strings completas como secretos duplicados.
- Scripts operativos de backup/restore fueron renombrados a `scripts/backup_dev.sh` y `scripts/restore_dev.sh`.
- El documento canónico de topología fue renombrado a `docs/ENTORNOS_DEV_PROD.md`.
- SOLQARYN permanece como cliente/módulo funcional: sus pruebas de regresión pueden conservar el nombre del cliente, pero sus triggers operan sobre la rama `dev` y no definen infraestructura de plataforma.
- El Project Scope Lock fue ajustado para el nuevo naming y continúa actuando fail-closed contra identificadores operativos retirados.
- Antes de eliminar los environments antiguos, GitHub debe quedar con default branch `dev` y ruleset activo apuntando a `dev`.

MAPA_ARQUITECTURA: ACTUALIZADO — normalización transversal de gobierno, CI y topología GitHub; no modifica datos de PROD.


## 2026-09-24 — Normalización operativa del endpoint Render DEV

- Se reemplazó el endpoint operativo retirado `https://solqaryn-api-desarrollo.onrender.com` por `https://solqaryn-api-dev.onrender.com` en los consumidores frontend activos.
- Se alineó la auditoría M13 con la topología canónica `dev` / `DEV`, el prefijo `solqaryn_dev` y el endpoint Render DEV canónico.
- Se retiró del gate M13 la expectativa del nombre de servicio `solqaryn-api-desarrollo`.
- No se modificó `main`, el servicio Render PROD, secretos ni datos productivos.
- El control-plane Render conectado muestra actualmente `solqaryn-api-prod` como único servicio existente; la recreación de `solqaryn-api-dev` queda como paso de infraestructura DEV.

MAPA_ARQUITECTURA: SIN_CAMBIO — normalización de configuración operativa y consumidores DEV.


## 2026-09-24 — Retiro de referencias operativas Render Desarrollo

- Runbooks operativos de rollback, smoke e hypercare ya apuntan a `solqaryn-api-dev` en lugar del servicio retirado `solqaryn-api-desarrollo`.
- La guía de aislamiento Cloudinary fue alineada con el prefijo canónico `solqaryn_dev`.
- Se preserva la evidencia histórica inmutable que documenta estados anteriores; solo se corrigieron superficies operativas vigentes.
- PROD no fue modificado.

MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-09-25 — Reset canónico de autoridad a CURRENT-STATE ONLY

- `AGENTS.md`, `docs/VAEP_AUTHORITY.md`, `PROJECT_CONTEXT.md`, `PROJECT_INDEX.md` y la skill local de gobierno fueron alineados a `PROJECT_ID=SOLQARYN`, `REPOSITORY=solqaryn/Solqaryn` y `BRANCH=dev`.
- El MAESTRO vigente se construye exclusivamente desde objetivos, dependencias y estado vivo actuales.
- Ninguna fase, fila, gate, secuencia, protocolo o decisión no incorporada expresamente al MAESTRO vigente puede condicionar el nuevo plan maestro.
- Las diez automatizaciones conservan el modelo `TASKS_ONLY`, leases, REVIEW_FIRST, recovery, tests/gates causales y cierre `LISTO`.
- La libertad para rediseñar o reemplazar implementación no elimina seguridad, RBAC, tenancy, integridad de datos, trazabilidad, rollback ni autorización explícita para `main`/PROD.
- No se reescribió historial Git ni se modificó producto, datos o infraestructura.


## 2026-09-26 — Descarga de imágenes y galería por variante

- Corregida la descarga de imágenes de producto desde Cloudinary: el backend ya no devuelve un stream ligado a una conexión HTTP que se cierra al abandonar el método; ahora materializa el contenido antes de responder al navegador.
- El contrato de descarga compatible con imágenes existentes valida origen HTTPS, host `res.cloudinary.com`, cloud configurado y folder administrado de productos; el ownership continúa comprobándose contra el producto tenant-scoped antes de descargar.
- Se mantiene el límite general existente de 5 imágenes de producto.
- Se confirma y conserva el límite de 5 imágenes propias por variante comercial tanto en backend como en frontend.
- Las variantes sin imágenes propias continúan mostrando la galería general como respaldo.
- La galería de variantes ahora permite descargar tanto imágenes específicas como imágenes generales mostradas como fallback, respetando el permiso `Productos/Exportar`.
- Sin cambios de esquema ni migraciones. Sin cambios en `main` ni PROD.


## 2026-09-27 — Cierre de migración histórica PROD y Cloudinary

- Ejecutado el cutover histórico final de `solqaryn_prod` desde el respaldo certificado, con rollback cifrado verificado antes de la primera escritura.
- Resultado final certificado: 137 tablas, 107 migraciones EF, 1 empresa, 73 productos, 6 usuarios y 351 registros `ProductoImagenes`.
- Preservada la autenticación del usuario bootstrap mediante overlay cifrado; ningún secreto fue persistido en el repositorio ni impreso en logs.
- Ejecutada la migración histórica Cloudinary desde `vyijnqzq` hacia `riyrzmob/solqaryn_prod/Solqaryn/productos/empresas/1`.
- Cloudinary: 351 assets migrados, 0 referencias legacy restantes, 351/351 assets destino alcanzables y activos origen conservados.
- Auditoría final read-only `36329897886`: DB + Cloudinary + runtime smoke = PASS, `PRODUCTION_WRITES=0` durante la auditoría.
- Retirados hooks, servicio y workflows temporales usados exclusivamente para cutover/certificación, conservando evidencia y rollback.
- `docs/DETALLES_PENDIENTES.md` deja de considerar la migración histórica como pendiente.

MAPA_ARQUITECTURA: SIN_CAMBIO — cierre operativo de migración y limpieza de tooling temporal; se conserva la arquitectura vigente.

## 2026-09-27 — SMTP PROD queda aplazado como no bloqueante

- Revalidado `solqaryn-api-prod` en Render: servicio activo sobre plan Free.
- La evidencia vigente permanece: OAuth2/refresh token certificado; Microsoft entrega access token; el transporte SMTP a `smtp-mail.outlook.com:587` termina en `SMTP_TIMEOUT` antes de autenticación.
- Se formaliza el estado operativo como **APLAZADO / NO BLOQUEANTE** y sin acción actual; se retomará únicamente al habilitar conectividad SMTP suficiente o adoptar otra arquitectura de correo.
- No se modifica runtime, secretos, base de datos ni configuración productiva.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-09-27 — Dominio personalizado queda aplazado como no bloqueante

- Se formaliza en `docs/DETALLES_PENDIENTES.md` que el cutover de `solqaryn.com` permanece **APLAZADO / NO BLOQUEANTE**.
- Cloudflare y la delegación del dominio ya estaban certificados; no se ejecuta todavía asignación del dominio hacia Vercel PROD ni backend PROD.
- DEV y PROD continúan operando con las URLs administradas actuales de Vercel y Render.
- Se documenta explícitamente que no existe acción actual y que el corte DNS sólo se retomará con autorización expresa del propietario, incluyendo validación de DNS, TLS, CORS, redirects, smoke E2E y rollback.
- Se normaliza también SMTP DEV como **APLAZADO / NO BLOQUEANTE**, alineado con la decisión vigente de mantener Render Free.
- No se modifica DNS, Cloudflare, Vercel, Render, certificados, secretos ni runtime.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-09-27 — Reconciliación de stock PROD y visibilidad WhatsApp storefront

- Diagnosticado PROD: 73 variantes activas y 101 unidades legacy en `ProductoVariantes`, pero 0 filas en `ExistenciasVariante`; el catálogo público fallaba cerrado y mostraba stock 0.
- Ejecutada reconciliación transaccional y fail-closed hacia `ExistenciasVariante`: 73 existencias creadas, 101 unidades físicas, 0 variantes sin existencia y 0 diferencias postcheck.
- Certificado el API público PROD: 73 productos, 65 con stock > 0, 8 realmente agotados y suma de disponibilidad 101.
- Certificado DEV: 4 productos, 4 con stock > 0 y suma de disponibilidad 52; sin regresión.
- Cloudinary certificado en ambos entornos: PROD usa exclusivamente `riyrzmob/solqaryn_prod` (351 URLs distintas en el catálogo auditado) y DEV `riyrzmob/solqaryn_dev`; 0 referencias al cloud legacy `vyijnqzq`.
- Corregida la regla responsive del header para que WhatsApp sea visible de forma determinista en escritorio desde 1181 px, sin depender de `hover`/`pointer`.
- DEV validado en navegador: WhatsApp visible y enlazado a `wa.me/50497227403`; catálogo e imágenes sin error.
- Retirados los workflows/checkpoints temporales de diagnóstico y reconciliación una vez completados.

MAPA_ARQUITECTURA: SIN_CAMBIO — corrección de datos productivos con guardas y ajuste UI responsive; sin cambio de contratos ni esquema.

## 2026-09-28 — Autorizado retiro controlado de infraestructura personal legacy

- Revalidado el runtime corporativo antes del retiro: Vercel expone `solqaryn-dev` y `solqaryn-prod`; Render expone `solqaryn-api-dev` y `solqaryn-api-prod`; DEV y PROD responden readiness con base conectada y PROD sirve el catálogo migrado.
- El rollback cifrado pre-cutover del destino PROD, artifact `10924897018`, queda autorizado para eliminación controlada o expiración natural tras la aceptación de PROD.
- Se conserva el backup histórico cifrado de la fuente legacy, artifact `10901905430`, con restore verificado y expiración 2026-12-25; este artifact corporativo no depende de la cuenta personal y permanece como copia independiente durante el retiro.
- El propietario autoriza eliminar únicamente recursos SOLQARYN/SOLQARYN que permanezcan en cuentas personales históricas de infraestructura; proyectos personales ajenos permanecen fuera de alcance.
- El cierre definitivo del housekeeping queda condicionado a un postcheck después de la eliminación manual.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-09-28 — Postcheck del retiro de infraestructura personal legacy

- El propietario confirmó la eliminación de los recursos personales legacy de SOLQARYN/SOLQARYN en Aiven, Render, Vercel y Cloudinary.
- Los endpoints Render legacy `solqaryn-api-desarrollo.onrender.com` y `solqaryn-api.onrender.com` y el alias Vercel legacy `SOLQARYN.vercel.app` responden HTTP 404.
- Vercel corporativo conserva únicamente `solqaryn-dev` y `solqaryn-prod`; Render corporativo conserva únicamente `solqaryn-api-dev` y `solqaryn-api-prod`.
- DEV y PROD responden readiness con base conectada; PROD sirve 73 productos y medios desde `riyrzmob/solqaryn_prod`.
- Los logs corporativos del 2026-09-28 no muestran referencias recientes a `defaultdb`, `SOLQARYN_desarrollo`, `vyijnqzq` ni a los hosts Render legacy inspeccionados.
- El artifact pre-cutover `10924897018` todavía existe y no está expirado; es el único housekeeping restante para cierre formal inmediato. El backup histórico `10901905430` también existe y se conserva deliberadamente.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-09-28 — Cierre definitivo del housekeeping de rollback/histórico

- Verificados por API los workflow runs `36298199171` y `36228394479`: ambos devuelven `artifacts: []`.
- Eliminados los artifacts `10924897018` (`solqaryn-prod-empty-rollback-36298199171`) y `10901905430` (`solqaryn-legacy-prod-defaultdb-backup-36228394479`).
- Se conservan los workflow runs únicamente como evidencia de ejecución; ya no contienen archivos de backup descargables.
- El postcheck previo permanece válido: infraestructura personal legacy retirada y runtimes corporativos DEV/PROD operativos.
- `docs/DETALLES_PENDIENTES.md` marca este housekeeping como **CERRADO — POSTCHECK PASS**.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-09-28 — Preparada limpieza de Skills cacheadas de ChatGPT

- Confirmado que la biblioteca instalada de ChatGPT mantenía una copia SOLQARYN con identidad legacy y una segunda skill correspondiente al proyecto retirado.
- Confirmado que la fuente canonica del repositorio en `dev` es `SOLQARYN / solqaryn/Solqaryn / dev`.
- Preparado y validado un `skill.zip` limpio desde `.agents/skills/solqaryn-project-governance`; la validacion no detecta referencias legacy.
- Queda unicamente la accion manual de biblioteca: borrar ambas skills instaladas obsoletas y reinstalar la version canonica; despues se debe revalidar el registro de skills disponible.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-09-28 — Cierre de limpieza de Skills legacy de ChatGPT

- Verificada la biblioteca instalada después de la limpieza manual.
- La skill correspondiente al proyecto retirado ya no está presente.
- `skills://solqaryn-project-governance` quedó reinstalada con identidad canónica `SOLQARYN / solqaryn/Solqaryn / dev`.
- La Skill instalada declara `LOCAL_SKILL_COUNT=1` y ya no contiene identidad, repositorio ni rama legacy del proyecto retirado.
- `COHPUCP Engineering Governance` y `skill-creator` se conservan porque no son residuos de SOLQARYN.
- `docs/DETALLES_PENDIENTES.md` marca este punto como **CERRADO — POSTCHECK PASS**.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-09-28 — Certificación final PROD con frontend y depuración de pendientes

- Revalidado Vercel corporativo: existen `solqaryn-dev` y `solqaryn-prod`; el deployment productivo de `solqaryn-prod` está `READY` sobre `main` @ `0a63764b2298acb21995332d81aeff4c45162526`.
- Revalidado Render PROD: `solqaryn-api-prod` permanece `live` sobre el mismo commit productivo; `/health/ready` devuelve `ready` con `database=connected`.
- Readback vivo del catálogo PROD: 73 productos, 65 con stock, 8 agotados reales, 101 unidades disponibles, 351 URLs de imagen únicas, 0 referencias `vyijnqzq` y 0 URLs fuera de `/solqaryn_prod/`.
- Cloudinary PROD, Aiven PROD, Render PROD, Cloudflare delegado sin cutover y Clover no integrado permanecen certificados conforme a sus evidencias específicas.
- `main` fue absorbido en la ascendencia de `dev` mediante merge seguro y sin reescritura: `main...dev` queda con `behind_by=0`.
- `docs/DETALLES_PENDIENTES.md` fue depurado: contiene únicamente dominio/DNS diferido y SMTP real DEV/PROD diferido; se retiraron del archivo los puntos ya cerrados.
- Actualizada la evidencia de migración PROD para reflejar que los artifacts históricos/rollback ya fueron eliminados.
- Añadida `docs/evidencias/PROD_CIERRE_FINAL_2026-09-28.md` con la certificación consolidada `PROD_COMPLETE_WITH_FRONTEND=PASS`.

MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-09-29 — Release prep: Priority 4 audit aligned with certified Angular budget

- El PR PROD #3486 detectó que `scripts/quality/priority4_quality_audit.py` conservaba el contrato stale de `2mb` para el budget inicial Angular.
- El gate fue alineado al contrato ya certificado del Punto 8: `650kb` warning / `750kb` error, sin relajar límites ni cambiar runtime.
- Alcance: CI/gobernanza de calidad únicamente; sin datos, migraciones, secretos, planes, DNS ni cambios productivos directos.


## 2026-09-30 — VAEP: migración Google corporativa y corrección de las 10 automatizaciones

- Se verificó la cuenta Google corporativa `solqaryn.platform@outlook.com` y la propiedad de los dos artefactos migrados de VAEP.
- Se crearon versiones nativas corporativas para operación segura mediante el conector Google Drive:
  - Sheet `SOLQARYN - PLAN MAESTRO DE AUTOMATIZACIONES`: `1gcVyCoyhLU0jFMwRtf0s5_x8FSnfBs38ojml1QF7Xwk`.
  - Doc `Plan Maestro SOLQARYN - FUENTE RECTORA VAEP`: `1l0sy55GJu5bJAsXWDB8ciXfQOB9jBaNO7Mkx-N80vWk`.
- El Sheet nativo quedó con timezone `America/Tegucigalpa`, nombres canónicos SOLQARYN, fuentes del plan apuntando al Doc corporativo, estado de runtime reconciliado a `0/10` habilitadas y sin CURRENT_PARENT activo durante la pausa.
- Se corrigieron las diez automatizaciones canónicas a `solqaryn/Solqaryn` + rama `dev`, con `docs/VAEP_AUTHORITY.md` como única autoridad operativa, Google Drive corporativo exclusivamente y bloqueo explícito de `javiermejia3112@gmail.com`, `jmejia31/SOLQARYN`, rama `Desarrollo` e infraestructura legacy como fallback.
- Slots canónicos preservados: primarias `:00/:12/:24/:36/:48`; supervisoras `:05/:17/:29/:41/:53`.
- Las 10 automatizaciones permanecen deliberadamente **PAUSADAS (0/10)** por instrucción del propietario. No se ejecutó ninguna activación.
- Tres duplicados legacy adicionales fueron marcados como `RETIRADA` y permanecen inertes para evitar activación accidental.
- Sin cambios en `main`, PROD, datos productivos, secretos, DNS, certificados o servicios pagos.

## 2026-09-30 — Canonicalización técnica SOLQARYN

- Refactor nominal transversal en DEV: proyectos, namespaces, artefactos, storefront, pruebas y scripts quedan bajo identidad técnica SOLQARYN y nombres tenant-neutral.
- Sin cambios de datos productivos, sin migraciones destructivas y sin cambios en main/PROD.

## 2026-09-30 — CI + routing DEV hardening

- Gobierno de matrices alineado al feature tenant-neutral `frontend/src/app/features/storefront` y MATRIX_ID operativo renombrado a `VAEP-MX::CUSTOMERS_COMMERCIAL::STOREFRONT`.
- Priority 4 reconoce `/tienda/*` como superficie pública y deja de depender de nomenclatura histórica.
- Parser VAEP acepta y valida los responsables operativos vigentes Primary/Supervisor.
- EF Snapshot Probe pasa a exact-head read-only con `has-pending-model-changes`; deja de fabricar o publicar migraciones de prueba.
- Angular 20 queda alineado a 20.3.33; `npm ci` y `npm audit --omit=dev --audit-level=high` pasan en CI.
- Vercel elimina selección de API por hostname y fallback DEV: binding por proyecto, proxy local y fail-closed ante cruces DEV/PROD.
- Sin main/PROD, sin migración o borrado de datos y sin compra de servicios.

## 2026-09-30 — Contratos activos de matrices alineados a dev

- `N8_17_H_CERTIFICATION.json` y `N8_18_D_BACKEND_REFACTOR.json` dejan de declarar la rama retirada `Desarrollo` y quedan alineados a la rama canónica `dev` exigida por sus validadores vigentes.
- Cambio documental/CI únicamente; sin runtime, datos, migraciones, PROD ni servicios pagos.


## 2026-10-01 — Corrección versionada del output Vercel Angular para PROD

- Diagnosticado el deployment PROD posterior a la promoción `dev -> main`: Vercel finalizó el build pero falló con `STATIC_BUILD_NO_OUT_DIR` porque la configuración productiva buscaba `browser` en la raíz.
- `frontend/vercel.json` fija ahora `outputDirectory=dist/solqaryn-frontend/browser`, alineado con `angular.json` (`outputPath=dist/solqaryn-frontend`) y el builder Angular Application que emite el bundle navegable bajo `browser`.
- La configuración queda versionada y compartida por DEV/PROD, evitando depender de un valor manual divergente en el dashboard de Vercel.
- Cambio de build/deployment únicamente; sin datos, migraciones, secretos, DNS ni compra de servicios.

MAPA_ARQUITECTURA: SIN_CAMBIO.


## 2026-10-01 — Recuperación PROD: binding Vercel por project id

- El nuevo frontend PROD ya compilaba y quedaba `READY`, pero `/api/*` devolvía 503 porque el runtime esperaba variables manuales de binding que no estaban disponibles en el deployment recién promovido.
- El binding ahora usa `VERCEL_PROJECT_ID` como autoridad primaria: proyecto DEV -> API DEV y proyecto PROD -> API PROD, con origen/SEO canónicos incluidos.
- Overrides manuales permanecen admitidos sólo como controles de coherencia y cualquier cruce/valor incompatible falla cerrado.
- Se amplió `validate-environment-routing.mjs` con pruebas de project IDs conocidos/desconocidos, overrides cruzados y modo explícito local.
- Se actualizaron `ARCHITECTURE.md`, `PROJECT_CONTEXT.md`, `PROJECT_INDEX.md`, `ARCHITECTURE_CHANGELOG.md` y `docs/ENTORNOS_DEV_PROD.md` en el mismo changeset.
- Sin datos, migraciones, secretos, DNS ni compra de servicios.

MAPA_ARQUITECTURA: ACTUALIZADO.


## 2026-10-01 — Corrección de falso negativo E2E en matriz visual

- La aceptación integral fallaba en `/finanzas` aunque la interfaz mostraba correctamente iconos visibles del shell.
- La causa era el helper E2E: sólo buscaba elementos `<mat-icon>`, mientras la navegación canónica usa también `<span class="material-icons">`.
- `matriz-modulos-visual.spec.ts` valida ahora ambos contratos de iconografía visibles sin relajar contraste, tamaño, opacidad ni navegación.
- Cambio exclusivo de prueba E2E; sin runtime funcional, datos, migraciones, secretos, DNS ni servicios pagos.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Retiro de superficies de planificación histórica

- `TASKS.md` deja de almacenar rollups históricos numerados, parents, gates y snapshots de planes retirados; queda como superficie compacta de estado actual.
- Se retiran del árbol vivo los artefactos locales de planificación anteriores que ya no tienen autoridad; la trazabilidad histórica permanece en Git y la evidencia técnica/certificaciones funcionales no se convierten en roadmap.
- Los checks operativos dejan de depender de índices locales de planes históricos y validan directamente la autoridad vigente: Plan Maestro único + `docs/VAEP_AUTHORITY.md` + `CURRENT_STATE_ONLY`.
- Se corrigen referencias operativas residuales a ramas/PRs históricos y se normaliza la colaboración IA al modelo CURRENT_STATE_ONLY sin lanes, fases ni handoffs retirados como autoridad.
- Se endurece el gate de scope para impedir la reintroducción de superficies de planificación retiradas, identificadores operativos históricos o autoridades antiguas en documentos de estado actual.
- Cambio de gobierno/documentación/CI únicamente; sin cambios funcionales de backend/frontend, datos, migraciones, secretos, QA, main ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Fase 0 de modernización: baseline técnico reproducible

- Se incorpora un baseline de estado actual previo a cualquier migración de versiones, sin modificar runtime funcional ni versiones productivas.
- El baseline congela dependencias directas, TargetFramework, imágenes Docker, MySQL configurado y el blob vigente de `frontend/package-lock.json` en `docs/evidencias/modernizacion/BASELINE_FASE_0.json`.
- Se agrega un workflow exact-head que exige scope SOLQARYN, backend Release + tests, Docker, auditoría NuGet, frontend lint/audit/bundle, seguridad/tenancy/secret scan, MySQL 8.4 efímero, Playwright integral, versión MySQL Aiven DEV, backup cifrado real de DEV y restore del mismo artifact en MySQL descartable.
- El workflow también captura las versiones realmente resueltas de Node, npm, .NET SDK, SO del runner, árbol npm directo, hashes SHA-256 y evidencia de bundle.
- Toda operación de base real queda limitada a DEV; el restore está fail-closed a un MySQL local descartable y declara `productionTouched=false`.
- Este changeset sólo crea evidencia/gates de modernización. No cambia Angular, Node, .NET, EF, provider MySQL, datos productivos, QA ni PROD.
- Acta de auditoría retrospectiva y retención de artefactos: `docs/evidencias/modernizacion/FASE_0_BASELINE_2026-10-02.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Recovery Fase 0: aislamiento tenant exacto en Sucursales

- El baseline de modernización detectó un rojo real: el permiso HTTP validaba una Empresa, pero el servicio de Sucursales todavía aceptaba un EmpresaId independiente en query/body y lecturas sin filtro, permitiendo desacoplar el tenant autorizado del recurso consultado.
- El gate de permisos conserva ahora, sólo después de verificar membresía/rol/grant, el EmpresaId efectivamente autorizado en HttpContext; Sucursales consume exactamente ese valor en búsquedas, lecturas y mutaciones.
- Buscar/listar sin EmpresaId queda acotado automáticamente al tenant autorizado; un EmpresaId explícito distinto falla cerrado. Lectura/estado/eliminación de una sucursal de otro tenant se comportan como no encontrada y update/create no pueden cruzar tenants.
- El auditor multi-tenant se corrige para reconocer UsuarioEmpresa como binding canónico, validar el handoff de tenant realmente autorizado, tratar BackgroundService como N/A cuando no existe runtime de background y reconocer la clave de idempotencia de correo acotada por PK global de Factura + usuario + destinatario + clave.
- Se añadieron/ajustaron regresiones tenant-aware y se fuerza una nueva certificación Fase 0 sobre el HEAD exacto del recovery.
- Sin cambios de versiones, migraciones, datos productivos, QA ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Fase 0: cancelar certificaciones stale al avanzar HEAD

- El workflow de baseline pasa a `cancel-in-progress: true` para que una ejecución ya invalidada por un recovery no bloquee la certificación del HEAD vigente.
- La política mantiene una única certificación exact-head activa y evita consumir runners en candidatos que ya no pueden cerrar la Fase 0.
- Sin cambios funcionales, versiones, datos, QA ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Recovery Fase 0: contrato tenant y E2E canónico

- El primer baseline exhaustivo reveló dos clases de rojo: un contrato de Sucursales demasiado acoplado a `EmpresaId` enviado por el cliente y una ejecución Playwright no canónica que mezcló suites históricas/aisladas bajo un único estado compartido.
- Sucursales mantiene fail-closed el tenant autorizado: si el cliente omite `EmpresaId`, se usa el tenant ya autorizado por el gate HTTP; si lo envía, debe coincidir exactamente o la operación falla. Esto conserva compatibilidad sin volver a confiar en un tenant controlado por el body.
- Los validators aceptan `EmpresaId` ausente y sólo rechazan valores no positivos cuando se especifica.
- El baseline E2E se alinea con la suite de aceptación integral vigente, materializa el tenant 1 y una suscripción SaaS descartable, y fija explícitamente `E2E_TENANT_ID`/`PHASE7_EMPRESA_ID`.
- Se mantiene la evidencia de la corrida fallida como diagnóstico; no se oculta ni se reescribe historia. La nueva corrida debe certificar el HEAD exacto antes de cerrar Fase 0.
- Sin cambios de versiones, migraciones persistentes, QA ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Recovery Fase 0: alinear contratos tenant y entorno runtime

- Se corrigen cuatro pruebas N6.2 que aún exigían que el cliente enviara `EmpresaId`, aunque el servicio actual ya resuelve el tenant propietario exclusivamente desde el contexto previamente autorizado del servidor.
- Las regresiones ahora certifican que omitir `EmpresaId` conserva/persiste exactamente el tenant autorizado y que el cliente no puede sustituirlo por otro tenant.
- El runtime E2E de Fase 0 vuelve a `Staging`; el seed canónico no depende de `Development` y Swagger debe permanecer deshabilitado durante la certificación fail-closed.
- Sin cambios de versiones, migraciones, datos productivos, QA ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-02 — Recovery Fase 0: contrato de logs runtime

- El E2E canónico exact-head completó 100/100 pruebas y la validación SMTP produjo evidencia válida, pero el auditor de runtime esperaba sus nombres de log canónicos `fase8-*`.
- El workflow de baseline ahora copia explícitamente los logs `fase0-*` a esos nombres canónicos antes de ejecutar `fase8_validate_runtime.py`; no se rebaja ningún gate ni se omite la auditoría.
- Sin cambios funcionales, versiones, datos, QA ni PROD.

MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-10-04 — Cierre del Punto 12: equivalencia física extendida del esquema

- El comparador Oracle baseline coteja contra la referencia Pomelo tablas, columnas, tipos/defaults/charset/collation/generación/comentarios/SRS, índices (incluyendo expresiones, prefijos, visibilidad y comentarios), particiones, constraints/CHECK y FK/acciones, vistas, triggers, rutinas/parámetros, eventos y defaults de charset/collation de base.
- Los probes `37241337349` y `37241647354` detectaron referencias a campos inexistentes (`PARTITIONS.ENGINE/CREATE_OPTIONS` y `CHECK_CONSTRAINTS.ENFORCED`); se corrigieron. El estado de enforcement queda cubierto por `TABLE_CONSTRAINTS.ENFORCED`.
- Probe exact-head `37241930023` sobre `d0d79c158aef29ae913833e0611e7eb7cfe8db48`: job success, ambos comparativos `equivalent=true`, bootstrap limpio con 136 tablas y adopción sin DDL success.
- Gate integral exact-head `37242192452` sobre `15289cf5557afdc0f39a65f665802fc16f8221d8`: 5/5 jobs success, `P0=0`, `P1=0`, dictamen `FASE_6_MYSQL_EF_PROVIDER=PASS`; `PHASE7_EXECUTED=false`.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_12_ESQUEMA_FISICO_EQUIVALENTE_2026-10-04.md`.
- Sólo metadatos de esquemas efímeros CI; sin cambios a datos/servicios Aiven, QA o PROD; Fase 7 no ejecutada.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 13: contrato real de las tres columnas JSON

- Se añadió `backend/scripts/Solqaryn.JsonProbe.csproj`, usado con el provider vigente y con la copia Oracle EF10, para validar asignaciones exactas (`MetodosPago.Metadata`, `RegistrosAuditoria.ValoresAnteriores/ValoresNuevos`), tipo JSON, guardado/lectura EF y `JSON_EXTRACT` por columna; todo dentro de transacción revertida.
- Gate Fase 6 exact-head `37243621617` sobre `cd90b923a5e42ea22f1ad9d249dc5329409bb1b3`: Pomelo `JSON_PROVIDER_CONTRACT=PASS mappings=3 efRoundTrips=3 sqlExtractions=3 rolledBack=true`; `POMELO_JSON_COLUMNS=3`; main gate success. Oracle EF10 standalone `37243621620` y provider-final `37243621639` success; Oracle reportó el mismo contrato PASS.
- Deuda separada, no atribuida al JSON: el lane informativo EF8/Pomelo bajo net10 registró 8 fallos unitarios y 3 de integración en `37243621617`. Queda explícitamente abierta para auditoría de los puntos 20/21 y no se considera resuelta por el gate JSON.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_13_JSON_PROVIDER_CONTRACT_2026-10-04.md`.
- No se ejecutó Fase 7 ni se cambiaron migraciones o datos persistentes.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 14: precisión decimal exacta

- La sonda ahora exige `Compras.Total=decimal(18,2)` y `CuentasPorPagar.MontoOriginal=decimal(18,4)` tanto en el modelo EF como en `INFORMATION_SCHEMA`; persiste/lee una compra con el máximo `18,2` y comprueba ambos valores máximos exactos con parámetros del provider en transacción revertida.
- Pomelo: gate exact-head `37244974128` sobre `ef3ea812482e4ba7e258ea5dc1cf5d9d56c97db1`; `DECIMAL_PROVIDER_CONTRACT=PASS`, `POMELO_DECIMAL_18_2=54`, `POMELO_DECIMAL_18_4=64`, integración MySQL 27/27 pass. Oracle EF10/net10 `37244974112` PASS; gate provider-final `37244974157` PASS.
- Gate de Fase 6: 5/5 jobs success, `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`.
- La deuda ajena de EF8/Pomelo en net10 sigue abierta para puntos 20/21, según `PUNTO_13_JSON_PROVIDER_CONTRACT_2026-10-04.md`.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_14_DECIMAL_PRECISION_SCALE_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 15: fechas `datetime(6)` y microsegundos

- La sonda compartida Pomelo/Oracle EF10 exige que `Compra.Fecha` esté mapeada como `datetime(6)` en EF y en el esquema físico; guarda y vuelve a leer `2026-10-04 12:34:56.123456` mediante EF, y confirma los microsegundos con `DATE_FORMAT` dentro de una transacción revertida.
- Pomelo/MySQL 8.4.11 y Oracle EF10/net10: `DATETIME6_PROVIDER_CONTRACT=PASS model=Compras.Fecha physical=datetime(6) efRoundTrip=true sqlMicroseconds=123456 rolledBack=true`.
- Run exact-head `37246049107` sobre `32536e867c3ef04021007054762b7d5eeabbe060`: integración MySQL actual 27/27; gate Fase 6 5/5 jobs success, `P0=0`, `P1=0`, `FASE_6_MYSQL_EF_PROVIDER=PASS`, `PHASE7_EXECUTED=false`.
- El lane informativo de EF8/Pomelo retargeteado a net10 mantiene deuda distinta: 8 fallos unitarios (2380/2388 pasan) y 3 fallos de integración (24/27 pasan). Queda abierta para los puntos 20/21; no se oculta ni se atribuye al contrato temporal.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_15_DATETIME6_MICROSECONDS_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 16: collation y sensibilidad a mayúsculas

- Se amplió el contrato MySQL de Pomelo y Oracle EF10: verifica que la columna de código conserve `utf8mb4_bin` aun cuando la tabla usa `utf8mb4_0900_ai_ci`, inserta ambas variantes `CaseProbe`/`caseprobe` bajo índice único, y exige que cada búsqueda exacta devuelva sólo su variante.
- Pomelo y Oracle EF10/net10 reportan `COLLATION_CASE_CONTRACT=PASS column=utf8mb4_bin table=utf8mb4_0900_ai_ci distinctCaseVariants=2`; la suite MySQL actual pasa 27/27.
- Run `37247332277` exact-head sobre `fc44057c93cd3aaf1667aad2d84ca9eb073d3130`: gate Fase 6 5/5 success, `P0=0`, `P1=0`, `FASE_6_MYSQL_EF_PROVIDER=PASS`, `PHASE7_EXECUTED=false`.
- La búsqueda de migraciones/configuración productiva no encontró overrides de collation binaria por columna; el contrato sensible se prueba explícitamente en el harness de provider. No se alteraron collations ni datos productivos. La deuda separada EF8/Pomelo→net10 queda para puntos 20/21: 8 fallos unitarios; integración fluctuó entre 3 y 4 fallos en los runs de código y exact-head documental.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_16_COLLATION_CASE_SENSITIVITY_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 17: transacciones, aislamiento y rollback ante error

- Pomelo y Oracle EF10 prueban nivel `READ-COMMITTED`, commit durable, rollback explícito sin fila parcial y rollback del trabajo previo a un duplicate-key 1062.
- Resultados `POMELO_TRANSACTION_CONTRACT=PASS` y `ORACLE10_TRANSACTION_CONTRACT=PASS`; Pomelo integración MySQL 27/27.
- Gate exact-head `37249770325` sobre `b5ae33500` y lane Oracle aislada `37249770331`: success; gate Fase 6 `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`.
- La sonda inicial reveló que `@@transaction_isolation` refleja el default de sesión, no el override por transacción; se corrigió estableciendo el nivel en la sesión persistente antes de comprobarlo. La captura del error de mysql CLI también distingue el exit code esperado de la prueba.
- El lane EF8/Pomelo retargeteado a net10 conserva 8 fallos unitarios y 3 de integración; permanece en deuda de puntos 20/21. Fase 7 no ejecutada.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_17_TRANSACTION_ISOLATION_ROLLBACK_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.
## 2026-10-04 — Cierre del Punto 18: concurrencia de stock y numeración

- Oracle EF10/net10 verificó serialización del lock de stock `FOR UPDATE` entre conexiones (espera medida 352 ms) y diez reservas documentales simultáneas: números únicos 101–110, contador final 110 y diez auditorías atómicas.
- Se corrigió el agotamiento de ocho intentos CAS bajo esa ráfaga: 32 intentos máximos con backoff aleatorio acotado (1–100 ms), conservando compare-and-swap, rollback y auditoría dentro de la transacción.
- Pomelo/MySQL: integración 28/28, incluida la nueva regresión de diez reservas concurrentes; provider-final y gate Fase 6 exact-head `37251986975`/`37251986973` success, `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`.
- El lane informativo EF8/Pomelo retargeteado a net10 conserva 8 fallos unitarios y 3 de integración (25/28 pasan), pendiente de puntos 20/21. Sin datos persistentes ni despliegues modificados.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_18_CONCURRENCY_STOCK_SEQUENCE_2026-10-04.md`.

MAPA_ARQUITECTURA: SIN_CAMBIO.

- QA 2026-11-28: corregida nomenclatura de los nuevos archivos de certificación residual conforme al Scope Lock, sin cambiar el control ni el runtime desplegado. La ejecución 46145793424 se detuvo en preflight antes de crear datos de prueba.

- QA 2026-11-28: el servicio de imágenes ahora valida el acuse de Cloudinary, solicita invalidación CDN y distingue eliminación nueva de ausencia previa con referencia SHA-256 del locator. Se preserva el aislamiento existente y la reconciliación de galería; añadido test de contrato. Pendiente CI, despliegue y acuse real correlacionado A/B; no se certifica borrado físico todavía.

Ampliación agrupada autorizada por el propietario: se publica junto con el código anterior. El historial online incorpora paginación real de 25 registros con total y validación del envelope; se conserva la clave de inicio en memoria para el mismo intento ante respuestas inciertas y se bloquean operaciones online mientras exista un cobro manual pendiente. La emisión fiscal conserva la clave opaca por usuario, empresa, documento, perfil y snapshot en la sesión, deshabilita edición durante el envío, valida resultado y evita reiniciar una emisión confirmada. El correo revalida acceso antes de reutilizar un resultado y usa bloqueos acotados sin la carrera de eliminación de semáforos. No se cambian contratos API/DTO, esquema, permisos, proveedores ni dependencias. Se adapta únicamente el doble de contexto de la prueba fiscal ya existente al contrato real, sin quitar aserciones ni crear nuevas suites. No se añaden workflows. CI coordinado existente valida el changeset una vez publicado; proveedor real, impresión física y equivalencia poblada LIVE siguen sin acreditación. No se declara cierre integral de QA-UI-01.
